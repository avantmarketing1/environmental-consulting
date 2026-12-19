import { Hono } from "hono";
import {
  askLegislationWithGeminiRag,
  DEFAULT_GEMINI_MODEL,
  draftCustomReportNarrativesWithGemini,
  draftCustomSeeNarrativesWithGemini,
  draftSpecialistReportWithGemini,
  extractCouncilRfiWithGemini,
  extractStructuredAssessmentWithGemini,
  reviewReportBeforeDraftWithGemini,
  type GeminiFilePart,
} from "../gemini";
import {
  getConsultingAppSettings,
  RECOMMENDED_CONSULTING_MODELS,
  sanitizeModelId,
  saveConsultingAppSettings,
} from "../settings";
import type { WorkerAppEnv } from "../types";

export const aiRoutes = new Hono<WorkerAppEnv>();

async function resolveModel(
  db: D1Database | undefined,
  envDefault: string | undefined,
  override?: unknown,
): Promise<string> {
  const explicit = override ? sanitizeModelId(override, "") : "";
  if (explicit) return explicit;
  const saved = await getConsultingAppSettings(db, envDefault);
  return saved.gemini_model || envDefault || DEFAULT_GEMINI_MODEL;
}

aiRoutes.get("/consulting/api/settings", async (c) => {
  const envDefault = sanitizeModelId(c.env.GEMINI_MODEL, DEFAULT_GEMINI_MODEL);
  const settings = await getConsultingAppSettings(c.env.DB, envDefault);
  const configured = Boolean(c.env.GEMINI_API_KEY && c.env.GEMINI_API_KEY.trim().length > 5);
  const storeName = (c.env.GEMINI_FILE_SEARCH_STORE || "").trim();
  const docsCount = Number(c.env.GEMINI_RAG_DOCS_COUNT || 0) || (storeName ? 20 : 0);
  return c.json(
    {
      ok: true,
      settings,
      default_model: envDefault,
      models: RECOMMENDED_CONSULTING_MODELS,
      api_key_configured: configured,
      rag_enabled: Boolean(configured && storeName),
      rag_docs_count: docsCount,
    },
    200,
    { "Cache-Control": "no-store" },
  );
});

aiRoutes.put("/consulting/api/settings", async (c) => {
  const envDefault = sanitizeModelId(c.env.GEMINI_MODEL, DEFAULT_GEMINI_MODEL);
  const body = await c.req
    .json<{ gemini_model?: string }>()
    .catch(() => ({} as { gemini_model?: string }));
  const saved = await saveConsultingAppSettings(c.env.DB, body, envDefault);
  return c.json(
    {
      ok: true,
      settings: saved,
      default_model: envDefault,
      message: `Default AI model saved as ${saved.gemini_model}.`,
    },
    200,
    { "Cache-Control": "no-store" },
  );
});

aiRoutes.get("/consulting/api/ai/status", async (c) => {
  const configured = Boolean(c.env.GEMINI_API_KEY && c.env.GEMINI_API_KEY.trim().length > 5);
  const storeName = (c.env.GEMINI_FILE_SEARCH_STORE || "").trim();
  const docsCount = Number(c.env.GEMINI_RAG_DOCS_COUNT || 0) || (storeName ? 20 : 0);
  const envDefault = sanitizeModelId(c.env.GEMINI_MODEL, DEFAULT_GEMINI_MODEL);
  const settings = await getConsultingAppSettings(c.env.DB, envDefault);
  return c.json({
    configured,
    model: settings.gemini_model,
    default_model: envDefault,
    updated_at: settings.updated_at || null,
    rag_enabled: Boolean(configured && storeName),
    rag_store_configured: Boolean(storeName),
    rag_docs_count: docsCount,
    rag_embedding_model: "models/gemini-embedding-2",
    supports_multimodal_pdf: true,
    guardrail: "Deterministic OSmodel300614 / RUSLE / VMP / KPoM math locked; Gemini + File Search RAG grounds narratives & statutory citations.",
  });
});

aiRoutes.post("/consulting/api/ai/extract", async (c) => {
  const apiKey = (c.env.GEMINI_API_KEY || c.req.header("x-gemini-api-key") || "").trim();
  if (!apiKey) {
    return c.json(
      {
        error: "GEMINI_API_KEY is not configured.",
        setup_hint: "Add GEMINI_API_KEY=... to cloudflare-app/.dev.vars (local) or run `npx wrangler secret put GEMINI_API_KEY` (production), or enter a temporary session key in the AI panel.",
      },
      400,
    );
  }

  const form = await c.req.formData();
  const notes = form.get("notes") ? String(form.get("notes")) : "";
  const jobId = form.get("job_id") ? String(form.get("job_id")).trim() : "";
  const modelOverride = form.get("model") ? String(form.get("model")).trim() : "";

  const uploadedEntries = [...form.getAll("files"), ...form.getAll("file")];
  const fileParts: GeminiFilePart[] = [];
  const archivedDocs: Array<{ filename: string; r2_key: string }> = [];

  for (const entry of uploadedEntries) {
    if (entry instanceof File && entry.size > 0) {
      if (entry.size > 18 * 1024 * 1024) {
        return c.json({ error: `File '${entry.name}' exceeds 18 MB inline upload limit.` }, 400);
      }
      const buf = await entry.arrayBuffer();
      const mimeType = entry.type || (entry.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream");
      fileParts.push({ filename: entry.name, mimeType, data: buf });

      if (jobId) {
        try {
          const fileId = crypto.randomUUID();
          const safeName = entry.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const r2Key = `jobs/${jobId}/client_doc/${fileId}_${safeName}`;
          await c.env.FILES.put(r2Key, buf, {
            httpMetadata: { contentType: mimeType },
            customMetadata: { jobId, kind: "client_doc" },
          });
          await c.env.DB.prepare(
            `INSERT INTO job_files (id, job_id, kind, filename, content_type, size_bytes, r2_key, caption)
             VALUES (?, ?, 'client_doc', ?, ?, ?, ?, 'Uploaded client source document (AI intake)')`,
          )
            .bind(fileId, jobId, safeName, mimeType, entry.size, r2Key)
            .run();
          archivedDocs.push({ filename: safeName, r2_key: r2Key });
        } catch (_) {
          // Non-fatal if job isn't persisted in D1 yet
        }
      }
    }
  }

  if (fileParts.length === 0 && !notes.trim()) {
    return c.json({ error: "Attach at least one PDF/image/text file or paste unstructured notes to extract." }, 400);
  }

  try {
    const { extracted, modelUsed } = await extractStructuredAssessmentWithGemini({
      apiKey,
      model: await resolveModel(c.env.DB, c.env.GEMINI_MODEL, modelOverride),
      notes,
      files: fileParts,
    });
    return c.json({
      ok: true,
      model_used: modelUsed,
      files_processed: fileParts.map((f) => f.filename),
      archived_docs: archivedDocs,
      extracted,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: "Gemini extraction failed", detail: message }, 502);
  }
});

aiRoutes.post("/consulting/api/ai/draft", async (c) => {
  const apiKey = (c.env.GEMINI_API_KEY || c.req.header("x-gemini-api-key") || "").trim();
  if (!apiKey) {
    return c.json(
      {
        error: "GEMINI_API_KEY is not configured.",
        setup_hint: "Add GEMINI_API_KEY=... to cloudflare-app/.dev.vars (local) or run `npx wrangler secret put GEMINI_API_KEY` (production), or enter a temporary session key in the AI panel.",
      },
      400,
    );
  }

  const body = await c.req.json<Record<string, unknown>>();
  try {
    const { custom_narratives, modelUsed, ragUsed, ragCitations, ragFallbackReason } =
      await draftCustomReportNarrativesWithGemini({
        apiKey,
        model: await resolveModel(c.env.DB, c.env.GEMINI_MODEL, body.model),
        fileSearchStoreName: c.env.GEMINI_FILE_SEARCH_STORE,
        assessment: (body.assessment ?? {}) as Record<string, unknown>,
        spatial: (body.spatial ?? null) as Record<string, unknown> | null,
        modelResult: (body.model_result ?? {}) as Record<string, unknown>,
        auditResult: (body.audit_result ?? {}) as Record<string, unknown>,
        documentSummary: body.document_summary ? String(body.document_summary) : undefined,
        customInstructions: body.custom_instructions ? String(body.custom_instructions) : undefined,
        mapContext: (body.map_context ?? null) as Record<string, unknown> | null,
        questionnaire: Array.isArray(body.questionnaire) ? body.questionnaire : null,
        followupAnswers: Array.isArray(body.followup_answers) ? body.followup_answers : null,
      });
    return c.json({
      ok: true,
      model_used: modelUsed,
      rag_used: ragUsed,
      rag_citations: ragCitations,
      rag_fallback_reason: ragFallbackReason ?? null,
      custom_narratives,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: "Gemini report drafting failed", detail: message }, 502);
  }
});

aiRoutes.post("/consulting/api/ai/draft-see", async (c) => {
  const apiKey = (c.env.GEMINI_API_KEY || c.req.header("x-gemini-api-key") || "").trim();
  if (!apiKey) {
    return c.json(
      {
        error: "GEMINI_API_KEY is not configured.",
        setup_hint: "Add GEMINI_API_KEY=... to cloudflare-app/.dev.vars (local) or run `npx wrangler secret put GEMINI_API_KEY` (production), or enter a temporary session key in Tab 1.",
      },
      400,
    );
  }

  const body = await c.req.json<Record<string, unknown>>();
  try {
    const { custom_narratives, modelUsed, ragUsed, ragCitations, ragFallbackReason } =
      await draftCustomSeeNarrativesWithGemini({
        apiKey,
        model: await resolveModel(c.env.DB, c.env.GEMINI_MODEL, body.model),
        fileSearchStoreName: c.env.GEMINI_FILE_SEARCH_STORE,
        seeInput: (body.see_input ?? {}) as Record<string, unknown>,
        spatial: (body.spatial ?? null) as Record<string, unknown> | null,
        documentSummary: body.document_summary ? String(body.document_summary) : undefined,
        customInstructions: body.custom_instructions ? String(body.custom_instructions) : undefined,
        mapContext: (body.map_context ?? null) as Record<string, unknown> | null,
        questionnaire: Array.isArray(body.questionnaire) ? body.questionnaire : null,
        followupAnswers: Array.isArray(body.followup_answers) ? body.followup_answers : null,
      });
    return c.json({
      ok: true,
      model_used: modelUsed,
      rag_used: ragUsed,
      rag_citations: ragCitations,
      rag_fallback_reason: ragFallbackReason ?? null,
      custom_narratives,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: "Gemini SEE drafting failed", detail: message }, 502);
  }
});

aiRoutes.post("/consulting/api/ai/draft-specialist", async (c) => {
  const apiKey = (c.env.GEMINI_API_KEY || c.req.header("x-gemini-api-key") || "").trim();
  if (!apiKey) {
    return c.json({ error: "GEMINI_API_KEY is not configured." }, 400);
  }
  const body = await c.req.json<Record<string, unknown>>();
  const reportKind = String(body.report_kind ?? "").toLowerCase();
  if (!["secp", "vmp", "kpom"].includes(reportKind)) {
    return c.json({ error: "Invalid report_kind (expected 'secp', 'vmp', or 'kpom')." }, 400);
  }
  try {
    const { custom_narratives, modelUsed, ragUsed, ragCitations, ragFallbackReason } =
      await draftSpecialistReportWithGemini({
        apiKey,
        model: await resolveModel(c.env.DB, c.env.GEMINI_MODEL, body.model),
        fileSearchStoreName: c.env.GEMINI_FILE_SEARCH_STORE,
        reportKind: reportKind as "secp" | "vmp" | "kpom",
        reportInput: (body.report_input ?? {}) as Record<string, unknown>,
        spatial: (body.spatial ?? null) as Record<string, unknown> | null,
        documentSummary: body.document_summary ? String(body.document_summary) : undefined,
        customInstructions: body.custom_instructions ? String(body.custom_instructions) : undefined,
        mapContext: (body.map_context ?? null) as Record<string, unknown> | null,
        questionnaire: Array.isArray(body.questionnaire) ? body.questionnaire : null,
        followupAnswers: Array.isArray(body.followup_answers) ? body.followup_answers : null,
      });
    return c.json({
      ok: true,
      model_used: modelUsed,
      rag_used: ragUsed,
      rag_citations: ragCitations,
      rag_fallback_reason: ragFallbackReason ?? null,
      custom_narratives,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: `Gemini ${reportKind.toUpperCase()} drafting failed`, detail: message }, 502);
  }
});

aiRoutes.post("/consulting/api/ai/review-before-draft", async (c) => {
  const apiKey = (c.env.GEMINI_API_KEY || c.req.header("x-gemini-api-key") || "").trim();
  if (!apiKey) {
    return c.json({ error: "GEMINI_API_KEY is not configured." }, 400);
  }
  const body = await c.req.json<Record<string, unknown>>();
  const reportKind = String(body.report_kind ?? "").toLowerCase();
  if (!["ossm", "see", "secp", "vmp", "kpom"].includes(reportKind)) {
    return c.json({ error: "Invalid report_kind (expected ossm, see, secp, vmp, or kpom)." }, 400);
  }
  try {
    const { review, modelUsed, ragUsed, ragCitations, ragFallbackReason } =
      await reviewReportBeforeDraftWithGemini({
        apiKey,
        model: await resolveModel(c.env.DB, c.env.GEMINI_MODEL, body.model),
        fileSearchStoreName: c.env.GEMINI_FILE_SEARCH_STORE,
        reportKind: reportKind as "ossm" | "see" | "secp" | "vmp" | "kpom",
        reportInput: (body.report_input ?? {}) as Record<string, unknown>,
        spatial: (body.spatial ?? null) as Record<string, unknown> | null,
        modelResult: (body.model_result ?? null) as Record<string, unknown> | null,
        auditResult: (body.audit_result ?? null) as Record<string, unknown> | null,
        mapContext: (body.map_context ?? null) as Record<string, unknown> | null,
        questionnaire: Array.isArray(body.questionnaire) ? body.questionnaire : null,
        previousFollowups: Array.isArray(body.previous_followups) ? body.previous_followups : null,
        documentSummary: body.document_summary ? String(body.document_summary) : undefined,
        customInstructions: body.custom_instructions ? String(body.custom_instructions) : undefined,
      });
    return c.json({
      ok: true,
      model_used: modelUsed,
      rag_used: ragUsed,
      rag_citations: ragCitations,
      rag_fallback_reason: ragFallbackReason ?? null,
      review,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: "Gemini pre-draft review failed", detail: message }, 502);
  }
});

aiRoutes.post("/consulting/api/ai/extract-rfi", async (c) => {
  const apiKey = (c.env.GEMINI_API_KEY || c.req.header("x-gemini-api-key") || "").trim();
  if (!apiKey) {
    return c.json({ error: "GEMINI_API_KEY is not configured." }, 400);
  }
  const form = await c.req.formData();
  const notes = form.get("notes") ? String(form.get("notes")) : "";
  const modelOverride = form.get("model") ? String(form.get("model")).trim() : "";
  const ctxRaw = form.get("project_context") ? String(form.get("project_context")) : "";
  let projectContext: Record<string, unknown> | undefined;
  try {
    if (ctxRaw) projectContext = JSON.parse(ctxRaw) as Record<string, unknown>;
  } catch {
    projectContext = undefined;
  }

  const uploadedEntries = [...form.getAll("files"), ...form.getAll("file")];
  const fileParts: GeminiFilePart[] = [];
  for (const entry of uploadedEntries) {
    if (entry instanceof File && entry.size > 0 && entry.size <= 18 * 1024 * 1024) {
      const buf = await entry.arrayBuffer();
      const mimeType = entry.type || (entry.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream");
      fileParts.push({ filename: entry.name, mimeType, data: buf });
    }
  }
  if (!notes.trim() && fileParts.length === 0) {
    return c.json({ error: "Attach a Council RFI PDF/letter or paste the RFI items to extract." }, 400);
  }
  try {
    const { rfi, modelUsed, ragUsed, ragCitations, ragFallbackReason } = await extractCouncilRfiWithGemini({
      apiKey,
      model: await resolveModel(c.env.DB, c.env.GEMINI_MODEL, modelOverride),
      fileSearchStoreName: c.env.GEMINI_FILE_SEARCH_STORE,
      notes,
      files: fileParts,
      projectContext,
    });
    return c.json({
      ok: true,
      model_used: modelUsed,
      rag_used: ragUsed,
      rag_citations: ragCitations,
      rag_fallback_reason: ragFallbackReason ?? null,
      rfi,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: "Gemini Council RFI extraction failed", detail: message }, 502);
  }
});

aiRoutes.post("/consulting/api/ai/ask-legislation", async (c) => {
  const apiKey = (c.env.GEMINI_API_KEY || c.req.header("x-gemini-api-key") || "").trim();
  if (!apiKey) {
    return c.json({ error: "GEMINI_API_KEY is not configured." }, 400);
  }

  const body = await c.req
    .json<Record<string, unknown>>()
    .catch(() => ({}) as Record<string, unknown>);
  const question = String(body.question ?? "").trim();
  if (!question || question.length < 4) {
    return c.json({ error: "Please enter a statutory question (at least 4 characters)." }, 400);
  }

  try {
    const { answer, modelUsed, ragUsed, ragCitations, ragFallbackReason } = await askLegislationWithGeminiRag({
      apiKey,
      model: await resolveModel(c.env.DB, c.env.GEMINI_MODEL, body.model),
      fileSearchStoreName: c.env.GEMINI_FILE_SEARCH_STORE,
      question,
      categoryFilter: body.category ? String(body.category).trim() : undefined,
      projectSummary: (body.project_summary ?? null) as Record<string, unknown> | null,
    });
    return c.json({
      ok: true,
      model_used: modelUsed,
      rag_used: ragUsed,
      rag_citations: ragCitations,
      rag_fallback_reason: ragFallbackReason ?? null,
      answer,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: "Legislation RAG query failed", detail: message }, 502);
  }
});
