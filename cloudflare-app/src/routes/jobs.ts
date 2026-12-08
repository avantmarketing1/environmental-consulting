import { Hono } from "hono";
import { compactSpatialForD1 } from "../helpers";
import type { WorkerAppEnv } from "../types";

const ALLOWED_JOB_STATUSES = new Set(["precheck", "field", "drafted", "qa", "lodged", "approved"]);

export const jobsRoutes = new Hono<WorkerAppEnv>();

jobsRoutes.get("/consulting/api/jobs", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, project_ref, created_at, updated_at, status, applicant_name, site_address, lot_number, plan_label, lga FROM jobs ORDER BY updated_at DESC LIMIT 100",
  ).all();
  return c.json({ jobs: results ?? [] });
});

jobsRoutes.get("/consulting/api/jobs/:id", async (c) => {
  const id = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT * FROM jobs WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!row) return c.json({ error: "Job not found" }, 404);

  const { results: files } = await c.env.DB.prepare(
    "SELECT * FROM job_files WHERE job_id = ? ORDER BY created_at DESC",
  ).bind(id).all();

  return c.json({
    ...row,
    assessment: JSON.parse(String(row.assessment_json)),
    spatial: row.spatial_json ? JSON.parse(String(row.spatial_json)) : null,
    model_result: row.model_result_json ? JSON.parse(String(row.model_result_json)) : null,
    audit_result: row.audit_result_json ? JSON.parse(String(row.audit_result_json)) : null,
    files: files ?? [],
  });
});

jobsRoutes.post("/consulting/api/jobs", async (c) => {
  const body = await c.req.json<Record<string, unknown>>();
  const assessment = (body.assessment ?? body) as Record<string, unknown>;
  const id = crypto.randomUUID();
  const projectRef = String(assessment.project_ref ?? `FTF-${new Date().getUTCFullYear()}-${id.slice(0, 6).toUpperCase()}`);
  assessment.project_ref = projectRef;

  const applicantName = String(assessment.applicant_name ?? "Unnamed Client").trim();
  const siteAddress = String(assessment.site_address ?? "Lismore NSW 2480").trim();
  const lotNumber = String(assessment.lot_number ?? "1").trim();
  const planLabel = String(assessment.plan_label ?? "DP000000").replace(/\s+/g, "").toUpperCase();
  const lga = String(assessment.lga ?? "Lismore City Council").trim();
  const status = String(body.status ?? "precheck");
  const compactSpatial = compactSpatialForD1(body.spatial);

  const existing = await c.env.DB.prepare("SELECT id FROM jobs WHERE project_ref = ?")
    .bind(projectRef)
    .first<{ id: string }>();

  if (existing?.id) {
    await c.env.DB.prepare(
      `UPDATE jobs
       SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
           status = ?,
           applicant_name = ?,
           site_address = ?,
           lot_number = ?,
           plan_label = ?,
           lga = ?,
           assessment_json = ?,
           spatial_json = COALESCE(?, spatial_json),
           model_result_json = COALESCE(?, model_result_json),
           audit_result_json = COALESCE(?, audit_result_json)
       WHERE id = ?`,
    )
      .bind(
        status,
        applicantName,
        siteAddress,
        lotNumber,
        planLabel,
        lga,
        JSON.stringify(assessment),
        compactSpatial,
        body.model_result ? JSON.stringify(body.model_result) : null,
        body.audit_result ? JSON.stringify(body.audit_result) : null,
        existing.id,
      )
      .run();

    return c.json({ id: existing.id, project_ref: projectRef, status, updated: true }, 200);
  }

  await c.env.DB.prepare(
    `INSERT INTO jobs (id, project_ref, status, applicant_name, site_address, lot_number, plan_label, lga, assessment_json, spatial_json, model_result_json, audit_result_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      projectRef,
      status,
      applicantName,
      siteAddress,
      lotNumber,
      planLabel,
      lga,
      JSON.stringify(assessment),
      compactSpatial,
      body.model_result ? JSON.stringify(body.model_result) : null,
      body.audit_result ? JSON.stringify(body.audit_result) : null,
    )
    .run();

  return c.json({ id, project_ref: projectRef, status }, 201);
});

jobsRoutes.put("/consulting/api/jobs/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<Record<string, unknown>>();
  const assessment = (body.assessment ?? body) as Record<string, unknown>;

  const applicantName = String(assessment.applicant_name ?? "Unnamed Client").trim();
  const siteAddress = String(assessment.site_address ?? "Lismore NSW 2480").trim();
  const lotNumber = String(assessment.lot_number ?? "1").trim();
  const planLabel = String(assessment.plan_label ?? "DP000000").replace(/\s+/g, "").toUpperCase();
  const lga = String(assessment.lga ?? "Lismore City Council").trim();
  const status = String(body.status ?? "field");
  const compactSpatial = compactSpatialForD1(body.spatial);

  const res = await c.env.DB.prepare(
    `UPDATE jobs
     SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
         status = ?,
         applicant_name = ?,
         site_address = ?,
         lot_number = ?,
         plan_label = ?,
         lga = ?,
         assessment_json = ?,
         spatial_json = COALESCE(?, spatial_json),
         model_result_json = COALESCE(?, model_result_json),
         audit_result_json = COALESCE(?, audit_result_json)
     WHERE id = ?`,
  )
    .bind(
      status,
      applicantName,
      siteAddress,
      lotNumber,
      planLabel,
      lga,
      JSON.stringify(assessment),
      compactSpatial,
      body.model_result ? JSON.stringify(body.model_result) : null,
      body.audit_result ? JSON.stringify(body.audit_result) : null,
      id,
    )
    .run();

  if (!res.meta.changes) return c.json({ error: "Job not found" }, 404);
  return c.json({ id, updated: true, status });
});

jobsRoutes.patch("/consulting/api/jobs/:id/status", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ status?: string }>().catch(() => ({ status: "" }));
  const status = String(body.status || "").trim().toLowerCase();
  if (!ALLOWED_JOB_STATUSES.has(status)) {
    return c.json({ error: "Invalid status value." }, 400);
  }
  const res = await c.env.DB.prepare(
    `UPDATE jobs SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), status = ? WHERE id = ?`,
  )
    .bind(status, id)
    .run();
  if (!res.meta.changes) return c.json({ error: "Job not found" }, 404);
  return c.json({ id, status, updated: true });
});

jobsRoutes.delete("/consulting/api/jobs/:id", async (c) => {
  const id = c.req.param("id");
  const job = await c.env.DB.prepare("SELECT id, project_ref FROM jobs WHERE id = ?")
    .bind(id)
    .first<{ id: string; project_ref: string }>();
  if (!job) return c.json({ error: "Job not found" }, 404);

  const { results: dbFiles } = await c.env.DB.prepare("SELECT r2_key FROM job_files WHERE job_id = ?")
    .bind(id)
    .all<{ r2_key: string }>();

  const r2Keys = new Set<string>((dbFiles ?? []).map((f) => f.r2_key).filter(Boolean));
  let cursor: string | undefined = undefined;
  do {
    const listed = await c.env.FILES.list({ prefix: `jobs/${id}/`, cursor });
    for (const obj of listed.objects) r2Keys.add(obj.key);
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);

  const keysToDelete = Array.from(r2Keys);
  for (let i = 0; i < keysToDelete.length; i += 500) {
    await c.env.FILES.delete(keysToDelete.slice(i, i + 500));
  }

  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM job_files WHERE job_id = ?").bind(id),
    c.env.DB.prepare("UPDATE enquiries SET converted_job_id = NULL, status = 'archived' WHERE converted_job_id = ?").bind(id),
    c.env.DB.prepare("DELETE FROM jobs WHERE id = ?").bind(id),
  ]);

  return c.json({
    id,
    project_ref: job.project_ref,
    deleted: true,
    deleted_files_count: keysToDelete.length,
  });
});
