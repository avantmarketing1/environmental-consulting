import { Hono } from "hono";
import { buildSafeFileResponseHeaders } from "../auth";
import type { WorkerAppEnv } from "../types";

const ALLOWED_FILE_KINDS = new Set([
  "photo",
  "audio",
  "docx",
  "dxf",
  "gis_map",
  "cad_plan",
  "audit_json",
  "client_doc",
]);
const MAX_R2_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB per file

export const filesRoutes = new Hono<WorkerAppEnv>();

filesRoutes.post("/consulting/api/jobs/:id/files", async (c) => {
  const jobId = c.req.param("id");
  const jobExists = await c.env.DB.prepare("SELECT id FROM jobs WHERE id = ?").bind(jobId).first<{ id: string }>();
  if (!jobExists) {
    return c.json({ error: "Job not found" }, 404);
  }

  const form = await c.req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return c.json({ error: "Multipart form field 'file' is required." }, 400);
  }
  if (file.size > MAX_R2_UPLOAD_BYTES) {
    return c.json({ error: `File exceeds maximum allowed upload size (${MAX_R2_UPLOAD_BYTES / (1024 * 1024)} MB).` }, 413);
  }

  const rawKind = String(form.get("kind") ?? "photo").trim();
  const kind = ALLOWED_FILE_KINDS.has(rawKind) ? rawKind : "client_doc";
  const caption = form.get("caption") ? String(form.get("caption")).slice(0, 500) : null;
  const lat = form.get("lat") ? Number(form.get("lat")) : null;
  const lon = form.get("lon") ? Number(form.get("lon")) : null;

  const fileId = crypto.randomUUID();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const r2Key = `jobs/${jobId}/${kind}/${fileId}_${safeName}`;
  const contentType = file.type || "application/octet-stream";

  await c.env.FILES.put(r2Key, file.stream(), {
    httpMetadata: { contentType },
    customMetadata: { jobId, kind, caption: caption ?? "" },
  });

  await c.env.DB.prepare(
    `INSERT INTO job_files (id, job_id, kind, filename, content_type, size_bytes, r2_key, caption, lat, lon)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(fileId, jobId, kind, safeName, contentType, file.size, r2Key, caption, lat, lon)
    .run();

  return c.json(
    {
      id: fileId,
      filename: safeName,
      kind,
      size_bytes: file.size,
      r2_key: r2Key,
      url: `/consulting/api/files/${r2Key}`,
    },
    201,
  );
});

filesRoutes.get("/consulting/api/files/*", async (c) => {
  const key = decodeURIComponent(c.req.path.replace(/^\/consulting\/api\/files\//, ""));
  if (!key || key.includes("..") || !key.startsWith("jobs/")) {
    return c.json({ error: "Invalid file key" }, 400);
  }
  const obj = await c.env.FILES.get(key);
  if (!obj) return c.json({ error: "File not found" }, 404);

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  const safeHeaders = buildSafeFileResponseHeaders(obj.httpMetadata?.contentType, key);
  for (const [k, v] of Object.entries(safeHeaders)) {
    headers.set(k, v);
  }
  headers.set("etag", obj.httpEtag);
  return new Response(obj.body, { headers });
});
