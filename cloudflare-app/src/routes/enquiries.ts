import { Hono } from "hono";
import { checkRateLimit } from "../auth";
import { buildInitialAssessmentFromEnquiry, compactSpatialForD1 } from "../helpers";
import type { WorkerAppEnv } from "../types";

export const enquiriesRoutes = new Hono<WorkerAppEnv>();

enquiriesRoutes.get("/consulting/api/enquiries", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM enquiries ORDER BY created_at DESC LIMIT 100",
  ).all();
  return c.json({ enquiries: results ?? [] });
});

enquiriesRoutes.post("/consulting/api/enquiries", async (c) => {
  const clientIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "local";
  const rl = checkRateLimit(`enq:${clientIp}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    return c.json({ error: "Too many quote submissions. Please wait a few minutes and try again." }, 429, {
      "Retry-After": String(rl.retryAfterSec),
    });
  }

  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid JSON payload." }, 400);
  }
  const fullName = String(body.full_name ?? "").trim().slice(0, 160);
  const email = String(body.email ?? "").trim().slice(0, 200);

  if (!fullName || !email || !email.includes("@")) {
    return c.json({ error: "Valid 'full_name' and 'email' are required." }, 400);
  }

  const id = crypto.randomUUID();
  const phone = body.phone ? String(body.phone).trim().slice(0, 40) : null;
  const siteAddress = body.site_address ? String(body.site_address).trim().slice(0, 300) : null;
  const lotNumber = body.lot_number ? String(body.lot_number).trim().slice(0, 32) : null;
  const planLabel = body.plan_label ? String(body.plan_label).replace(/\s+/g, "").toUpperCase().slice(0, 32) : null;
  const serviceType = String(body.service_type ?? "ossm_s68").trim().slice(0, 64);
  const bedrooms = body.bedrooms ? Number(body.bedrooms) : null;
  const notes = body.notes ? String(body.notes).trim().slice(0, 4000) : null;
  const spatialJson = compactSpatialForD1(body.spatial_precheck);

  await c.env.DB.prepare(
    `INSERT INTO enquiries (id, full_name, email, phone, site_address, lot_number, plan_label, service_type, bedrooms, notes, spatial_precheck_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, fullName, email, phone, siteAddress, lotNumber, planLabel, serviceType, bedrooms, notes, spatialJson)
    .run();

  if (c.env.SITE_WORKER && body.skip_notify !== true) {
    const sp = (body.spatial_precheck && typeof body.spatial_precheck === "object"
      ? (body.spatial_precheck as Record<string, unknown>)
      : null);
    const summaryParts: string[] = [];
    if (sp?.zone_code) summaryParts.push(`Zone: ${sp.zone_code}`);
    if (sp?.area_ha) summaryParts.push(`Area: ${Number(sp.area_ha).toFixed(2)} ha`);
    if (sp?.bushfire_prone) summaryParts.push("Bushfire Prone");
    if (sp?.flood_prone) summaryParts.push("Flood Prone");
    if (sp?.nearest_watercourse_m != null) summaryParts.push(`Nearest creek: ${Math.round(Number(sp.nearest_watercourse_m))} m`);
    const spatialSummary = summaryParts.join(" · ") || null;

    const notifyPromise = c.env.SITE_WORKER.fetch("https://internal.fieldtoforest/internal/consulting-notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        full_name: fullName,
        email,
        phone,
        site_address: siteAddress,
        lot_number: lotNumber,
        plan_label: planLabel,
        service_type: serviceType,
        bedrooms,
        notes,
        spatial_summary: spatialSummary,
      }),
    }).catch(() => {});
    try {
      c.executionCtx.waitUntil(notifyPromise);
    } catch {
      await notifyPromise;
    }
  }

  return c.json({ id, status: "new", message: "Enquiry received by Field To Forest Environmental Consulting." }, 201);
});

enquiriesRoutes.post("/consulting/api/enquiries/:id/convert", async (c) => {
  const enquiryId = c.req.param("id");
  const enq = await c.env.DB.prepare("SELECT * FROM enquiries WHERE id = ?").bind(enquiryId).first<Record<string, unknown>>();
  if (!enq) {
    return c.json({ error: "Enquiry not found" }, 404);
  }

  const jobId = crypto.randomUUID();
  const shortCode = jobId.slice(0, 6).toUpperCase();
  const projectRef = `FTF-${new Date().getUTCFullYear()}-${shortCode}`;
  const lotNum = String(enq.lot_number ?? "1");
  const planLbl = String(enq.plan_label ?? "DP000000");
  const applicantName = String(enq.full_name ?? "Client");
  const siteAddress = String(enq.site_address ?? `Lot ${lotNum} ${planLbl}, Lismore NSW`);
  const bedrooms = Number(enq.bedrooms ?? 3);
  const serviceType = String(enq.service_type ?? "ossm_s68");
  const parsedSpatial = enq.spatial_precheck_json
    ? (() => {
        try {
          return JSON.parse(String(enq.spatial_precheck_json)) as Record<string, unknown>;
        } catch {
          return null;
        }
      })()
    : null;
  const blockSizeM2 = Number(parsedSpatial?.parcel_area_m2 ?? 10000) || 10000;
  const lga = String(parsedSpatial?.lga_name ?? "Lismore City Council");

  const initialAssessment = buildInitialAssessmentFromEnquiry({
    projectRef,
    applicantName,
    siteAddress,
    lotNum,
    planLbl,
    lga,
    blockSizeM2,
    bedrooms,
    serviceType,
    notes: enq.notes ? String(enq.notes) : "",
  });

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO jobs (id, project_ref, status, applicant_name, site_address, lot_number, plan_label, lga, assessment_json, spatial_json)
       VALUES (?, ?, 'precheck', ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      jobId,
      projectRef,
      applicantName,
      siteAddress,
      lotNum,
      planLbl,
      lga,
      JSON.stringify(initialAssessment),
      enq.spatial_precheck_json ? String(enq.spatial_precheck_json) : null,
    ),
    c.env.DB.prepare("UPDATE enquiries SET status = 'converted', converted_job_id = ? WHERE id = ?").bind(jobId, enquiryId),
  ]);

  return c.json({ job_id: jobId, project_ref: projectRef }, 201);
});
