/**
 * Google Gemini API multimodal + Managed File Search RAG integration
 * for Field To Forest Environmental Consulting.
 *
 * Default model: gemini-helium (configurable via Studio Settings D1 override, GEMINI_MODEL env var, or per-request override).
 * Statutory Knowledge Base: Google Gemini File Search Store (`models/gemini-embedding-2`)
 * indexing 20 current Lismore City Council & NSW planning/wastewater/ecology reference PDFs
 * via the Gemini Interactions API (`POST /v1beta/interactions`, `Api-Revision: 2026-05-20`).
 *
 * Core Compliance Guardrail:
 *   - Stage 1 (extractStructuredAssessment): Converts raw PDFs (architectural plans, SEEs, DA docs),
 *     images, audio notes, and unstructured text into structured JSON for human review.
 *   - Stage 3 (draftCustom* / extractCouncilRfi / askLegislation): Grounded in BOTH deterministic
 *     engineering/planning outputs AND the live Gemini File Search statutory library — NEVER alters
 *     or invents deterministic OSmodel300614, RUSLE, VMP stem, or KPoM offset numbers.
 */

export const DEFAULT_GEMINI_MODEL = "gemini-helium";
const INTERACTIONS_API_REVISION = "2026-05-20";

export interface GeminiFilePart {
  filename: string;
  mimeType: string;
  data: ArrayBuffer;
}

export interface RagCitation {
  title: string;
  doc_code: string | null;
  category: string | null;
  filename: string | null;
  page_number: number | null;
  source_excerpt: string | null;
}

/** Stack-safe chunked ArrayBuffer -> Base64 encoder (< 3 ms CPU on Cloudflare Workers). */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function stripMarkdownJsonFences(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function extractBalancedJson(text: string): string {
  const cleaned = stripMarkdownJsonFences(text);
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

async function callGeminiJson(
  apiKey: string,
  model: string,
  parts: Array<Record<string, unknown>>,
  temperature = 0.15,
): Promise<{ parsed: Record<string, unknown>; modelUsed: string }> {
  const safeModel = (model || DEFAULT_GEMINI_MODEL).trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(safeModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(90_000),
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature,
        responseMimeType: "application/json",
      },
    }),
  });

  const rawBody = await resp.text();
  if (!resp.ok) {
    let detail = rawBody.slice(0, 400);
    try {
      const errJson = JSON.parse(rawBody);
      detail = errJson?.error?.message || detail;
    } catch (_) {}
    throw new Error(`Gemini API (${safeModel}) returned HTTP ${resp.status}: ${detail}`);
  }

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(rawBody);
  } catch (_) {
    throw new Error("Gemini API returned non-JSON envelope.");
  }

  const candidates = (data.candidates as Array<Record<string, unknown>>) || [];
  const first = candidates[0];
  const content = first?.content as Record<string, unknown> | undefined;
  const outParts = (content?.parts as Array<Record<string, unknown>>) || [];
  const text = outParts.map((p) => String(p.text ?? "")).join("").trim();
  if (!text) {
    throw new Error("Gemini API returned an empty response.");
  }

  const cleaned = extractBalancedJson(text);
  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    return { parsed, modelUsed: safeModel };
  } catch {
    throw new Error(`Gemini output was not valid JSON: ${cleaned.slice(0, 260)}`);
  }
}

function normalizeCustomMeta(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw) return out;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        const k = String(rec.key ?? "").trim();
        const v = rec.string_value ?? rec.stringValue ?? rec.numeric_value ?? rec.numericValue ?? "";
        if (k) out[k] = String(v);
      }
    }
    return out;
  }
  if (typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v !== null && v !== undefined) out[k] = String(v);
    }
  }
  return out;
}

function extractCitationsFromInteraction(data: Record<string, unknown>): {
  text: string;
  citations: RagCitation[];
} {
  const steps = Array.isArray(data.steps) ? (data.steps as Array<Record<string, unknown>>) : [];
  const textChunks: string[] = [];
  const citations: RagCitation[] = [];
  const seen = new Set<string>();

  const pushCitation = (raw: {
    title?: unknown;
    fileName?: unknown;
    source?: unknown;
    pageNumber?: unknown;
    meta?: unknown;
  }) => {
    const meta = normalizeCustomMeta(raw.meta);
    const title = String(raw.title || raw.fileName || meta.filename || "Lismore / NSW Reference Document").trim();
    const pageNum = typeof raw.pageNumber === "number" && Number.isFinite(raw.pageNumber) ? raw.pageNumber : null;
    const excerptRaw = raw.source ? String(raw.source).replace(/\s+/g, " ").trim() : "";
    const excerpt = excerptRaw ? (excerptRaw.length > 240 ? `${excerptRaw.slice(0, 237)}...` : excerptRaw) : null;
    const dedupeKey = `${title}|${pageNum ?? ""}|${meta.doc_code ?? ""}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    citations.push({
      title,
      doc_code: meta.doc_code || null,
      category: meta.category || null,
      filename: meta.filename || null,
      page_number: pageNum,
      source_excerpt: excerpt,
    });
  };

  for (const step of steps) {
    const stepType = String(step.type ?? "");
    if (stepType === "model_output") {
      const blocks = Array.isArray(step.content) ? (step.content as Array<Record<string, unknown>>) : [];
      for (const block of blocks) {
        if (block.type === "text") {
          if (typeof block.text === "string") textChunks.push(block.text);
          const annotations = Array.isArray(block.annotations)
            ? (block.annotations as Array<Record<string, unknown>>)
            : [];
          for (const ann of annotations) {
            if (ann.type === "file_citation") {
              pushCitation({
                title: ann.file_name,
                fileName: ann.file_name,
                source: ann.source,
                pageNumber: ann.page_number,
                meta: ann.custom_metadata,
              });
            }
          }
        }
      }
    } else if (stepType === "file_search_result") {
      const results = Array.isArray(step.result) ? (step.result as Array<Record<string, unknown>>) : [];
      for (const r of results) {
        pushCitation({
          title: r.title || r.file_name,
          fileName: r.file_name,
          source: r.text || r.content,
          pageNumber: r.page_number,
          meta: r.custom_metadata,
        });
      }
    }
  }

  return { text: textChunks.join("").trim(), citations };
}

/**
 * Calls the Gemini Interactions API with the managed File Search Store tool enabled
 * and strict JSON response_format. Falls back cleanly to standard generateContent if
 * fileSearchStoreName is unset or inaccessible for the supplied API key.
 */
async function callGeminiJsonWithRag(params: {
  apiKey: string;
  model: string;
  fileSearchStoreName?: string;
  textPrompt: string;
  files?: GeminiFilePart[];
  temperature?: number;
  metadataFilter?: string;
}): Promise<{
  parsed: Record<string, unknown>;
  modelUsed: string;
  ragUsed: boolean;
  ragCitations: RagCitation[];
  ragFallbackReason?: string;
}> {
  const safeModel = (params.model || DEFAULT_GEMINI_MODEL).trim();
  const storeName = (params.fileSearchStoreName || "").trim();
  const temp = params.temperature ?? 0.2;

  const fallbackParts = (): Array<Record<string, unknown>> => {
    const parts: Array<Record<string, unknown>> = [{ text: params.textPrompt }];
    for (const f of params.files || []) {
      const mime = f.mimeType || "application/octet-stream";
      if (mime.startsWith("text/") || mime === "application/json") {
        parts.push({ text: `\n--- ATTACHED FILE: ${f.filename} ---\n${new TextDecoder("utf-8").decode(f.data).slice(0, 60_000)}` });
      } else {
        parts.push({ text: `\n[Attached File: ${f.filename} (${mime})]` });
        parts.push({ inlineData: { mimeType: mime, data: arrayBufferToBase64(f.data) } });
      }
    }
    return parts;
  };

  if (!storeName) {
    const res = await callGeminiJson(params.apiKey, safeModel, fallbackParts(), temp);
    return { ...res, ragUsed: false, ragCitations: [] };
  }

  // Build Interactions API input (string for text-only, typed content array when PDFs/images are attached)
  let inputPayload: unknown = params.textPrompt;
  if (params.files && params.files.length > 0) {
    const blocks: Array<Record<string, unknown>> = [{ type: "text", text: params.textPrompt }];
    for (const f of params.files) {
      const mime = f.mimeType || "application/octet-stream";
      if (mime.startsWith("text/") || mime === "application/json") {
        blocks.push({
          type: "text",
          text: `\n--- ATTACHED FILE: ${f.filename} ---\n${new TextDecoder("utf-8").decode(f.data).slice(0, 60_000)}`,
        });
      } else if (mime.startsWith("image/")) {
        blocks.push({ type: "text", text: `\n[Attached Image: ${f.filename}]` });
        blocks.push({ type: "image", data: arrayBufferToBase64(f.data), mime_type: mime });
      } else {
        blocks.push({ type: "text", text: `\n[Attached Document: ${f.filename}]` });
        blocks.push({ type: "document", data: arrayBufferToBase64(f.data), mime_type: mime });
      }
    }
    inputPayload = blocks;
  }

  const fileSearchTool: Record<string, unknown> = {
    type: "file_search",
    file_search_store_names: [storeName],
  };
  if (params.metadataFilter) {
    fileSearchTool.metadata_filter = params.metadataFilter;
  }

  try {
    const resp = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": params.apiKey,
        "Api-Revision": INTERACTIONS_API_REVISION,
      },
      signal: AbortSignal.timeout(90_000),
      body: JSON.stringify({
        model: safeModel,
        input: inputPayload,
        tools: [fileSearchTool],
        generation_config: {
          temperature: temp,
          thinking_level: "low",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
        },
        store: false,
      }),
    });

    const rawBody = await resp.text();
    if (!resp.ok) {
      let detail = rawBody.slice(0, 350);
      try {
        const errJson = JSON.parse(rawBody);
        detail = errJson?.error?.message || detail;
      } catch (_) {}
      // Fall back cleanly if the File Search Store belongs to a different key or temporarily errors
      const res = await callGeminiJson(params.apiKey, safeModel, fallbackParts(), temp);
      return {
        ...res,
        ragUsed: false,
        ragCitations: [],
        ragFallbackReason: `File Search HTTP ${resp.status}: ${detail}`,
      };
    }

    const data = JSON.parse(rawBody) as Record<string, unknown>;
    const { text, citations } = extractCitationsFromInteraction(data);
    if (!text) {
      throw new Error("Interactions API returned an empty text payload.");
    }

    const cleaned = extractBalancedJson(text);
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    return {
      parsed,
      modelUsed: safeModel,
      ragUsed: true,
      ragCitations: citations,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    const res = await callGeminiJson(params.apiKey, safeModel, fallbackParts(), temp);
    return {
      ...res,
      ragUsed: false,
      ragCitations: [],
      ragFallbackReason: reason,
    };
  }
}

const EXTRACTION_PROMPT = `You are a senior NSW Environmental & Town Planning intake analyst specialising in Lismore City Council Section 68 OSSM approvals, Development Application Statements of Environmental Effects (LEP 2012 & DCP Part A/B), NSW Blue Book Soil & Erosion Control Plans (SECP/SWMP), Vegetation Management Plans (VMP), and Koala Plans of Management (CKPoM 2013 / Koala SEPP Ch. 4).

Inspect ALL attached files (which may include architectural PDF floor/site plans, Statements of Environmental Effects (SEE), DA documentation, survey plans, existing septic approvals, site photos, audio notes, or emails) and any pasted unstructured notes.

Extract structured engineering & planning intake data strictly matching this JSON schema (so ONE upload pre-fills OSSM, SEE, SECP, VMP & KPoM simultaneously):
{
  "applicant_name": string | null,
  "site_address": string | null,
  "lot_number": string | null,
  "plan_label": string | null,
  "block_size_m2": number | null,
  "development_category": "single_dwelling" | "dual_occupancy" | "agritourism_cabins" | "food_processing_commercial" | "mixed_farm_development",
  "development_description": string,
  "bedrooms": number,
  "water_supply": "roof_full_water_saving" | "roof_standard" | "reticulated_full_water_saving" | "reticulated_standard",
  "treatment_system": "secondary_reed_bed" | "composting_toilet_greywater" | "secondary_awts" | "primary_septic" | "secondary_generic",
  "land_application_type": "eta_beds" | "subsurface_drip_irrigation" | "surface_spray_irrigation",
  "wastewater_sources": [
    {
      "label": string,
      "source_type": "dwelling" | "secondary_dwelling" | "agritourism_cabin" | "day_visitors_amenities" | "food_processing_commercial",
      "units": number,
      "bedrooms_per_unit": number,
      "guests_per_unit": number | null,
      "flow_rate_lpd_override": number | null,
      "daily_flow_l_override": number | null,
      "influent_bod_mgl": number | null,
      "requires_grease_trap": boolean,
      "peak_surge_factor": number
    }
  ],
  "grease_arrestor_required": boolean,
  "grease_arrestor_capacity_l": number | null,
  "surge_balance_tank_l": number | null,
  "site_eval_hints": {
    "slope_pct": number | null,
    "aspect": string | null,
    "existing_vegetation": string | null,
    "existing_system_notes": string | null,
    "dist_gully_m": number | null,
    "dist_perennial_watercourse_m": number | null,
    "dist_property_boundary_m": number | null
  },
  "see_hints": {
    "development_type": "dwelling_house" | "dwelling_alterations_additions" | "detached_dual_occupancy_ru1" | "detached_dual_occupancy_r5" | "dual_occupancy" | "secondary_dwelling" | "shed_outbuilding" | "agritourism_farm_stay" | "farm_gate_food_processing" | "subdivision_rural" | "boundary_adjustment" | "rural_landsharing_community" | "commercial_change_of_use" | "other",
    "proposal_title": string | null,
    "proposal_summary": string | null,
    "estimated_cost_aud": number | null,
    "gross_floor_area_m2": number | null,
    "building_height_m": number | null,
    "storeys": number | null,
    "cut_max_m": number | null,
    "fill_max_m": number | null,
    "disturbed_area_m2": number | null,
    "clearing_area_ha": number | null,
    "native_trees_removed": number | null,
    "front_setback_m": number | null,
    "side_setback_m": number | null,
    "rear_setback_m": number | null,
    "proposed_parking_spaces": number | null,
    "operating_hours": string | null,
    "staff_or_guests_max": string | null,
    "adjoining_land_use": "none_pasture" | "macadamia_horticulture" | "macadamia_dehusking" | "cattle_yards" | "rural_industry",
    "near_legacy_cattle_dip": boolean,
    "works_within_40m_waterfront": boolean,
    "new_or_upgraded_driveway_crossover": boolean
  },
  "recommended_deliverables": {
    "ossm": boolean,
    "see": boolean,
    "secp": boolean,
    "vmp": boolean,
    "kpom": boolean,
    "rfi": boolean
  },
  "document_summary": string,
  "missing_info_flags": [string],
  "extraction_notes": string
}

RULES:
1. If the project is a single residential house only, set "development_category": "single_dwelling" and leave "wastewater_sources": [].
2. If the project involves a Dual Occupancy, Secondary Dwelling, Multiple Agritourism Cabins, Day Visitors, Farm-Gate Café, or On-Farm Food Processing Facility, populate "wastewater_sources" with one clean entry per distinct source (e.g., Primary Dwelling, Secondary Dwelling, 4x 1-BR Eco-Cabins, On-Farm Food Processing Shed).
3. Whenever a commercial kitchen, café, farm-gate tasting room, or food processing/washdown facility is detected, set "requires_grease_trap": true on that source and "grease_arrestor_required": true, and estimate realistic daily_flow_l_override and influent_bod_mgl (e.g., 650 mg/L post-grease-trap) if mentioned or infer conservatively and flag it in missing_info_flags.
4. For agritourism cabins or weekend peak operations, set peak_surge_factor between 1.0 and 1.3 where appropriate.
5. Never invent Lot/DP or measurements not present in the source material — use null and list what the consultant must verify on site in "missing_info_flags".
6. Format plan_label cleanly like "DP123456" (no spaces).
7. Return ONLY valid JSON matching the schema above.`;

export async function extractStructuredAssessmentWithGemini(params: {
  apiKey: string;
  model?: string;
  notes?: string;
  files: GeminiFilePart[];
}): Promise<{ extracted: Record<string, unknown>; modelUsed: string }> {
  const parts: Array<Record<string, unknown>> = [{ text: EXTRACTION_PROMPT }];

  if (params.notes && params.notes.trim()) {
    parts.push({ text: `\n--- UNSTRUCTURED CLIENT / FIELD NOTES ---\n${params.notes.trim()}` });
  }

  for (const f of params.files) {
    const mime = f.mimeType || "application/octet-stream";
    if (mime.startsWith("text/") || mime === "application/json" || f.filename.endsWith(".md") || f.filename.endsWith(".txt")) {
      const decoded = new TextDecoder("utf-8").decode(f.data);
      parts.push({ text: `\n--- UPLOADED TEXT DOCUMENT: ${f.filename} ---\n${decoded.slice(0, 60_000)}` });
    } else {
      parts.push({ text: `\n--- ATTACHED FILE: ${f.filename} (${mime}) ---` });
      parts.push({
        inlineData: {
          mimeType: mime,
          data: arrayBufferToBase64(f.data),
        },
      });
    }
  }

  const { parsed, modelUsed } = await callGeminiJson(
    params.apiKey,
    params.model || DEFAULT_GEMINI_MODEL,
    parts,
    0.1,
  );
  return { extracted: parsed, modelUsed };
}

const DRAFTING_PROMPT = `You are a Principal Environmental & Wastewater Consultant writing a formal Lismore City Council Section 68 Local Government Act 1993 On-Site Sewage Management (OSSM) Report for "Field To Forest Environmental Consulting".

STATUTORY LIBRARY (FILE SEARCH TOOL):
Search the attached Lismore & NSW statutory PDF library (Lismore OSSM Strategy 2013, NSW Silver Book 1998, Rous Water On-site Wastewater Management Guidelines 2008, NSW Health Domestic Reed Beds Guidelines, Lismore LEP 2012 Cl. 6.4 Drinking Water Catchments, and NSW s.68 Guide) to verify exact buffer rules, treatment requirements, and statutory clause references before drafting.

STRICT ENGINEERING & COMPLIANCE RULES:
1. NEVER change, recalculate, contradict, or invent ANY numeric value! Every flow rate (L/d), Equivalent Persons (EP), LAA area (m²), septic tank volume (L), reed bed area/count/HRT, grease arrestor volume (L), surge tank volume (L), DLR/DIR (mm/d), soil category, Morand unit, and setback distance MUST match the deterministic MODEL_RESULT and COMPLIANCE_AUDIT JSON verbatim.
2. Tailor the prose specifically to the actual development (e.g., Single Dwelling, Dual Occupancy, Agritourism Cabins with weekend surge equalisation, On-Farm Food Processing with AS/NZS 3500.2 Grease Arrestor & FOG controls, Composting Toilet + Greywater Reed Bed, or Existing Septic Upgrade) and incorporate any relevant planning/site context from the uploaded SEE / client documents.
3. Write in authoritative, crisp Australian environmental consulting prose (Australian spelling: metres, litres, amelioration, equalisation, programme, authorise, odour).
4. Cite exact verified sections from Lismore City Council OSSM Strategy (2013), NSW Silver Book (1998), Rous Water Guidelines (2008) where in Drinking Water Catchment, NSW Health Reed Bed Guidelines where applicable, AS/NZS 1547:2012, AS/NZS 1546.1, and AS/NZS 3500.2.
5. Keep paragraphs concise (2–4 sentences each, separated by blank lines \\n\\n). Do not use markdown headers or bullet symbols inside prose paragraphs.

Return ONLY valid JSON matching this exact schema:
{
  "executive_summary": string,
  "development_context": string,
  "system_selection_justification": string,
  "commercial_trade_waste_notes": string | null,
  "site_soil_interpretation": string,
  "departure_mitigations": string | null,
  "custom_om_notes": string | null
}

- Set "commercial_trade_waste_notes" to a detailed paragraph ONLY if grease_arrestor_min_l > 0, surge_tank_min_l > 0, or commercial/agritourism sources exist; otherwise null.
- Set "departure_mitigations" to a crisp justification paragraph ONLY if departures_from_strategy is non-empty, exceeds_commercial_threshold_2000ld is true, OR SITE_COMPLIANCE_QUESTIONNAIRE contains any item with status "variation"; otherwise null.
- ALWAYS inspect MAP_STUDIO_PINS_AND_CAD_DRAWINGS (placed pins, drawn lines/zones, pinned distances, and multi_system_ossm_summary if 2+ separate OSSM systems exist on the lot) and SITE_COMPLIANCE_QUESTIONNAIRE — explicitly incorporate every confirmed site feature, measured distance, cumulative whole-of-lot load (System 1 + System 2 EP & L/day), inter-LAA separation, and LG Act 1993 s.68 Part C Item 5 (alter/upgrade) vs Item 6 (Approval to Operate) statutory pathway for any existing unapproved system!`;

export async function draftCustomReportNarrativesWithGemini(params: {
  apiKey: string;
  model?: string;
  fileSearchStoreName?: string;
  assessment: Record<string, unknown>;
  spatial: Record<string, unknown> | null;
  modelResult: Record<string, unknown>;
  auditResult: Record<string, unknown>;
  documentSummary?: string;
  customInstructions?: string;
  mapContext?: Record<string, unknown> | null;
  questionnaire?: unknown[] | null;
  followupAnswers?: unknown[] | null;
}): Promise<{
  custom_narratives: Record<string, unknown>;
  modelUsed: string;
  ragUsed: boolean;
  ragCitations: RagCitation[];
  ragFallbackReason?: string;
}> {
  const spatialSummary = params.spatial
    ? {
        lot_id_string: params.spatial.lot_id_string,
        parcel_area_ha: params.spatial.parcel_area_ha,
        land_zoning: params.spatial.land_zoning,
        min_lot_size: params.spatial.min_lot_size,
        flood_planning: params.spatial.flood_planning,
        landslide_risk: params.spatial.landslide_risk,
        acid_sulfate_soils: params.spatial.acid_sulfate_soils,
        drinking_water_catchment: params.spatial.drinking_water_catchment,
        bushfire_prone_land: params.spatial.bushfire_prone_land,
        nearest_watercourse_m: params.spatial.nearest_watercourse_m,
        pre_site_flags: params.spatial.pre_site_flags,
      }
    : null;

  const contextBlob = JSON.stringify(
    {
      ASSESSMENT_INPUT: params.assessment,
      SPATIAL_OVERLAYS: spatialSummary,
      DETERMINISTIC_MODEL_RESULT: params.modelResult,
      COMPLIANCE_AUDIT: params.auditResult,
      MAP_STUDIO_PINS_AND_CAD_DRAWINGS: params.mapContext || null,
      SITE_COMPLIANCE_QUESTIONNAIRE: params.questionnaire || null,
      CONSULTANT_FOLLOWUP_ANSWERS: params.followupAnswers || null,
      UPLOADED_CLIENT_DOCS_SUMMARY: params.documentSummary || null,
      CONSULTANT_CUSTOM_INSTRUCTIONS: params.customInstructions || null,
    },
    null,
    2,
  );

  const fullPrompt = `${DRAFTING_PROMPT}\n\n--- VERIFIED PROJECT DATA (SINGLE SOURCE OF TRUTH) ---\n${contextBlob}`;

  const { parsed, modelUsed, ragUsed, ragCitations, ragFallbackReason } = await callGeminiJsonWithRag({
    apiKey: params.apiKey,
    model: params.model || DEFAULT_GEMINI_MODEL,
    fileSearchStoreName: params.fileSearchStoreName,
    textPrompt: fullPrompt,
    temperature: 0.22,
  });

  return {
    custom_narratives: {
      executive_summary: parsed.executive_summary ?? null,
      development_context: parsed.development_context ?? null,
      system_selection_justification: parsed.system_selection_justification ?? null,
      commercial_trade_waste_notes: parsed.commercial_trade_waste_notes ?? null,
      site_soil_interpretation: parsed.site_soil_interpretation ?? null,
      departure_mitigations: parsed.departure_mitigations ?? null,
      custom_om_notes: parsed.custom_om_notes ?? null,
      source_documents_summary: params.documentSummary || null,
      ai_model_used: modelUsed,
      rag_grounded: ragUsed,
      rag_citations: ragCitations,
    },
    modelUsed,
    ragUsed,
    ragCitations,
    ragFallbackReason,
  };
}

const SEE_DRAFTING_PROMPT = `You are a Principal NSW Town Planner & Environmental Consultant writing a formal Lismore City Council Statement of Environmental Effects (SEE) pursuant to Section 4.12 & Section 4.15 of the Environmental Planning and Assessment Act 1979 (NSW) for "Field To Forest Environmental Consulting".

STATUTORY LIBRARY (FILE SEARCH TOOL):
ALWAYS use your File Search tool over the indexed Lismore & NSW statutory library (Lismore LEP 2012, Lismore DCP Part A & Part B, EP&A Act 1979 Part 4, EP&A Regulation 2021, SEPP Housing 2021, SEPP Primary Production 2021, SEPP Resilience & Hazards 2021, SEPP Biodiversity & Conservation 2021, SEPP Sustainable Buildings 2022, SEPP Exempt & Complying 2008, BC Regulation 2017 Part 7.2, Planning for Bush Fire Protection 2019, Lismore CKPoM, NSW Blue Book Vol. 1) to verify exact zone objectives, clause numbers, subclauses, numeric controls, and exemptions before writing.

STRICT PLANNING & COMPLIANCE RULES:
1. NEVER change, contradict, or invent ANY property measurement, zoning code, hazard overlay, GFA, height, cut/fill depth, parking count, or OSSM wastewater figure! Cite exact figures from SEE_INPUT, SPATIAL_OVERLAYS, and LINKED_OSSM_SUMMARY verbatim.
2. Address Lismore Local Environmental Plan (LEP) 2012 (Zone objectives, Cl. 4.1/4.2A/4.2B Dwelling Entitlement, Cl. 4.2C RU1 Detached Dual Occupancy, Cl. 4.2D Boundary Adj, Cl. 4.3 Height of Buildings, Cl. 5.4, Cl. 5.10 Heritage, Cl. 5.21 Flood Planning, Cl. 6.1 Acid Sulfate Soils, Cl. 6.2 Earthworks, Cl. 6.4 Drinking Water Catchments, Cl. 6.5 Airspace / Cl. 6.6 Aircraft Noise ONLY if near Lismore Airport — NEVER cite Cl. 6.6 for riparian/watercourses!, Cl. 6.7 R5 Detached Dual Occupancy, Cl. 6.8 Rural Landsharing Communities, Cl. 6.9 Essential Services) and Lismore DCP Part A (Ch. 1, 6, 7, 8, 11 Buffers, 14 Vegetation/CKPoM, 15 Waste SWMMP, 22 WSD/Blue Book) & Part B Locality Controls, plus Water Management Act 2000 s.91 (40 m waterfront land), Roads Act 1993 s.138, applicable SEPPs, and Planning for Bush Fire Protection 2019 where triggered.
3. Write in authoritative, crisp Australian town planning prose (Australian spelling: metres, litres, neighbourhood, colour, minimise, equalisation, programme).
4. NEVER output internal enum tokens such as "none_pasture", "macadamia_horticulture", or raw GIS strings like "40 — ha" in prose — write natural English ("rural grazing pasture", "40 ha").
5. On rural zones (RU1/RU2) where SPATIAL_OVERLAYS.height_of_building is empty, NEVER state that the building "complies with Clause 4.3 Height of Buildings" as a numeric LEP standard — instead state that no maximum building height is mapped for Zone RU1/RU2 under Lismore LEP 2012 and the proposed height satisfies Lismore DCP Part A Ch. 1 rural built-form controls. Also explicitly reference LEP Clause 6.3 (Stormwater Management).
6. For Bushfire Static Water Supply (SWS) on non-reticulated Bushfire Prone Land, apply PBP 2019 Table 7.4a / Table 5.3d strictly by lot area: <1,000 m² = 5,000 L; 1,000–10,000 m² (0.1–1.0 ha) = 10,000 L; >10,000 m² (>1.0 ha) = 20,000 L; and SFPP tourist accommodation (Table 6.8c) = 10,000 L min per occupied building (which may be combined into a shared 20,000 L tank for 2 cabins provided <= 70 m unobstructed hose-lay reach from the 4 m hardened Cat 1 truck hardstand to the furthest wall of both buildings is achieved), with 65 mm Storz outlet, metal ball valve, metal external pipes, and 4 m hardened truck access. If MAP_STUDIO_PINS_AND_CAD_DRAWINGS contains multiple RFS SWS tank pins (e.g., separate dwelling tank + shared cabin tank), explicitly describe the exact multi-tank arrangement shown on the plans!
7. MERIT-BASED VARIATION & SITE-PLAN GROUNDING (CRITICAL): Inspect EVERY item in MAP_STUDIO_PINS_AND_CAD_DRAWINGS (building sizes, RFS tanks, 12 m turning areas, 4 m driveways, APZ/VMP polygons, and pinned distance callouts) AND EVERY entry in SITE_COMPLIANCE_QUESTIONNAIRE. Whenever any control is marked "variation" or any numeric guideline is not strictly met (for example: farm-stay cabins < 250 m from a neighbouring building — clearly distinguish Codes SEPP CDC 250 m vs DA merit assessment under Lismore LEP 2012 Cl. 5.24 & DCP Ch. 11; unsealed or < 6 m council roads; < 300 m crossover sight distance; > 200 m PBP rural access; or DCP Ch. 11 agricultural buffers), write a persuasive, clause-cited performance-based merit justification addressing: (a) the exact statutory objective of the control, (b) site-specific physical mitigations (neighbour building type e.g. shed vs dwelling, terrain/ridgeline acoustic shielding, deck/glazing orientation, vegetation screening confirmed OUTSIDE the cleared RFS APZ, and Guest Plan of Management quiet hours/no events), and (c) why the outcome is environmentally and socially acceptable under EP&A Act s.4.15.
8. MULTI-DRIVEWAY & RFS PBP 2019 ACCESS ACCURACY: Inspect MAP_STUDIO_PINS_AND_CAD_DRAWINGS.parametric_site_summary.driveways_individual, max_single_driveway_length_m, and pbp_200m_passing_bay_triggered. NEVER sum separate driveways together when assessing the RFS PBP 2019 > 200 m passing-bay threshold — only trigger passing bays if an INDIVIDUAL continuous driveway exceeds 200 m (pbp_200m_passing_bay_triggered === true). When multiple_separate_driveways === true (2+ separate driveway entrances), state each driveway's individual length and width accurately in proposal_details_narrative and environmental_impacts_and_mitigation, confirm passing bays are not triggered if every individual driveway is <= 200 m, and explicitly explain why dual/multiple access entrances are functionally, environmentally, or safety-wise necessary under Lismore DCP Part A Ch. 7 and Roads Act 1993 s.138 (e.g. separating private residential access from visitor/commercial traffic, avoiding internal creek crossings/steep terrain/tree clearing, or utilising existing lawful crossovers with compliant Austroads/AS 2890.1 sightlines).
9. MULTI-SYSTEM OSSM & EXISTING UNAPPROVED SEPTIC SYSTEMS: When LINKED_OSSM_SUMMARY or multi_system_ossm_summary shows 2+ separate septic/LAA systems on the lot (e.g., an existing unapproved dwelling system alongside a proposed new system for cabins/commercial use), accurately cite BOTH systems and their cumulative lot EP and L/day under LEP Cl. 6.9 Essential Services, and clearly explain the LG Act 1993 s.68 Part C Item 5 (alteration/upgrade or new install) vs Item 6 (Approval to Operate) pathway rather than conflating them into a single system.
10. Keep paragraphs concise (2–4 sentences each, separated by \\n\\n). Do not use markdown headings or bullet symbols inside prose paragraphs.

Return ONLY valid JSON matching this exact schema:
{
  "executive_summary": string,
  "site_and_locality_context": string,
  "proposal_details_narrative": string,
  "statutory_zone_justification": string,
  "environmental_impacts_and_mitigation": string,
  "site_suitability_and_public_interest": string
}`;

export async function draftCustomSeeNarrativesWithGemini(params: {
  apiKey: string;
  model?: string;
  fileSearchStoreName?: string;
  seeInput: Record<string, unknown>;
  spatial: Record<string, unknown> | null;
  documentSummary?: string;
  customInstructions?: string;
  mapContext?: Record<string, unknown> | null;
  questionnaire?: unknown[] | null;
  followupAnswers?: unknown[] | null;
}): Promise<{
  custom_narratives: Record<string, unknown>;
  modelUsed: string;
  ragUsed: boolean;
  ragCitations: RagCitation[];
  ragFallbackReason?: string;
}> {
  const spatialSummary = params.spatial
    ? {
        lot_id_string: params.spatial.lot_id_string,
        parcel_area_ha: params.spatial.parcel_area_ha,
        lga_name: params.spatial.lga_name,
        locality_suburb: params.spatial.locality_suburb,
        dcp_part_b_precinct: params.spatial.dcp_part_b_precinct,
        land_zoning: params.spatial.land_zoning,
        min_lot_size: params.spatial.min_lot_size,
        height_of_building: params.spatial.height_of_building,
        heritage_items: params.spatial.heritage_items,
        flood_planning: params.spatial.flood_planning,
        flood_details: params.spatial.flood_details,
        landslide_risk: params.spatial.landslide_risk,
        acid_sulfate_soils: params.spatial.acid_sulfate_soils,
        drinking_water_catchment: params.spatial.drinking_water_catchment,
        riparian_land: params.spatial.riparian_land,
        terrestrial_biodiversity: params.spatial.terrestrial_biodiversity,
        airport_noise_anef: params.spatial.airport_noise_anef,
        in_lismore_ckpom_area: params.spatial.in_lismore_ckpom_area,
        bushfire_prone_land: params.spatial.bushfire_prone_land,
        nearest_watercourse_m: params.spatial.nearest_watercourse_m,
        pre_site_flags: params.spatial.pre_site_flags,
      }
    : null;

  const fullPrompt = `${SEE_DRAFTING_PROMPT}\n\n--- VERIFIED DA / SEE DATA (SINGLE SOURCE OF TRUTH) ---\n${JSON.stringify(
    {
      SEE_INPUT: params.seeInput,
      SPATIAL_OVERLAYS: spatialSummary,
      MAP_STUDIO_PINS_AND_CAD_DRAWINGS: params.mapContext || null,
      SITE_COMPLIANCE_QUESTIONNAIRE: params.questionnaire || null,
      CONSULTANT_FOLLOWUP_ANSWERS: params.followupAnswers || null,
      UPLOADED_CLIENT_DOCS_SUMMARY: params.documentSummary || null,
      CONSULTANT_CUSTOM_INSTRUCTIONS: params.customInstructions || null,
    },
    null,
    2,
  )}`;

  const { parsed, modelUsed, ragUsed, ragCitations, ragFallbackReason } = await callGeminiJsonWithRag({
    apiKey: params.apiKey,
    model: params.model || DEFAULT_GEMINI_MODEL,
    fileSearchStoreName: params.fileSearchStoreName,
    textPrompt: fullPrompt,
    temperature: 0.22,
  });

  return {
    custom_narratives: {
      executive_summary: parsed.executive_summary ?? null,
      site_and_locality_context: parsed.site_and_locality_context ?? null,
      proposal_details_narrative: parsed.proposal_details_narrative ?? null,
      statutory_zone_justification: parsed.statutory_zone_justification ?? null,
      environmental_impacts_and_mitigation: parsed.environmental_impacts_and_mitigation ?? null,
      site_suitability_and_public_interest: parsed.site_suitability_and_public_interest ?? null,
      source_documents_summary: params.documentSummary || null,
      ai_model_used: modelUsed,
      rag_grounded: ragUsed,
      rag_citations: ragCitations,
    },
    modelUsed,
    ragUsed,
    ragCitations,
    ragFallbackReason,
  };
}

export async function draftSpecialistReportWithGemini(params: {
  apiKey: string;
  model?: string;
  fileSearchStoreName?: string;
  reportKind: "secp" | "vmp" | "kpom";
  reportInput: Record<string, unknown>;
  spatial: Record<string, unknown> | null;
  documentSummary?: string;
  customInstructions?: string;
  mapContext?: Record<string, unknown> | null;
  questionnaire?: unknown[] | null;
  followupAnswers?: unknown[] | null;
}): Promise<{
  custom_narratives: Record<string, unknown>;
  modelUsed: string;
  ragUsed: boolean;
  ragCitations: RagCitation[];
  ragFallbackReason?: string;
}> {
  const prompts: Record<"secp" | "vmp" | "kpom", string> = {
    secp: `You are an Accredited NSW Erosion & Sediment Control Practitioner (CPESC) preparing a Soil & Erosion Control Plan (ESCP / SWMP) for Lismore City Council under Lismore DCP Part A Ch. 22, Northern Rivers Erosion Control & Stormwater Guidelines (Spec D7), and the NSW Blue Book Vol. 1 (Landcom 2004).
Search your File Search statutory library (NSW Blue Book Vol. 1, Northern Rivers Erosion Guidelines, Lismore DCP Ch. 22) to verify exact Standard Drawing numbers (SD 6-8, SD 7-1, SD 4-1), RUSLE management factors, sediment basin sizing rules, and dispersive soil controls.
NEVER change any RUSLE numbers, disturbed area, soil K-factor, or sediment basin volumes — cite them verbatim. Australian spelling, crisp paragraphs separated by \\n\\n.
Return ONLY valid JSON:
{
  "executive_summary": string,
  "site_soils_and_drainage_context": string,
  "erosion_and_sediment_strategy": string,
  "inspection_and_stabilisation_notes": string
}`,
    vmp: `You are a Principal Northern Rivers Bush Regeneration & Ecological Consultant preparing a Vegetation Management Plan (VMP) for Lismore City Council under Lismore DCP Part A Ch. 14, Ch. 11 (Biological Buffers), Biodiversity Conservation Regulation 2017 Part 7.2, SEPP (Biodiversity & Conservation) 2021, and Planning for Bush Fire Protection 2019 (APZ interface).
Search your File Search statutory library to verify exact Lismore DCP Ch. 14 / Ch. 11 buffer widths, revegetation performance criteria, and PBP 2019 APZ separation rules.
NEVER alter zone areas, stem counts, spacing, or APZ exclusions — cite them verbatim. Australian spelling, crisp paragraphs separated by \\n\\n.
Return ONLY valid JSON:
{
  "executive_summary": string,
  "site_vegetation_and_weed_context": string,
  "restoration_and_planting_methodology": string,
  "maintenance_and_monitoring_framework": string
}`,
    kpom: `You are a Principal Northern Rivers Ecologist preparing a Koala Plan of Management (KPoM) for Lismore City Council under the Comprehensive Koala Plan of Management for South-East Lismore (CKPoM) and SEPP (Biodiversity and Conservation) 2021 Chapter 4.
Search your File Search statutory library (Lismore CKPoM Report, SEPP Biodiversity & Conservation 2021 Ch. 4, Lismore DCP Ch. 14, BC Regulation 2017 Part 7.2) to verify exact PKFT species rules, DBH offset ratios, dog/fencing/pool mitigation clauses, and statutory triggers.
NEVER alter PKFT tree counts, DBH measurements, or offset replacement ratios — cite them verbatim. Australian spelling, crisp paragraphs separated by \\n\\n.
Return ONLY valid JSON:
{
  "executive_summary": string,
  "site_habitat_and_pkft_assessment": string,
  "impact_minimisation_and_offset_strategy": string,
  "koala_safe_site_management": string
}`,
  };

  const fullPrompt = `${prompts[params.reportKind]}\n\nInspect MAP_STUDIO_PINS_AND_CAD_DRAWINGS and SITE_COMPLIANCE_QUESTIONNAIRE carefully — reference actual placed features/drawn zones and provide structured merit-based justification for any item marked "variation".\n\n--- VERIFIED SPECIALIST REPORT DATA ---\n${JSON.stringify(
    {
      REPORT_INPUT: params.reportInput,
      SPATIAL_OVERLAYS: params.spatial,
      MAP_STUDIO_PINS_AND_CAD_DRAWINGS: params.mapContext || null,
      SITE_COMPLIANCE_QUESTIONNAIRE: params.questionnaire || null,
      CONSULTANT_FOLLOWUP_ANSWERS: params.followupAnswers || null,
      UPLOADED_CLIENT_DOCS_SUMMARY: params.documentSummary || null,
      CONSULTANT_CUSTOM_INSTRUCTIONS: params.customInstructions || null,
    },
    null,
    2,
  )}`;

  const { parsed, modelUsed, ragUsed, ragCitations, ragFallbackReason } = await callGeminiJsonWithRag({
    apiKey: params.apiKey,
    model: params.model || DEFAULT_GEMINI_MODEL,
    fileSearchStoreName: params.fileSearchStoreName,
    textPrompt: fullPrompt,
    temperature: 0.22,
  });

  return {
    custom_narratives: {
      ...parsed,
      source_documents_summary: params.documentSummary || null,
      ai_model_used: modelUsed,
      rag_grounded: ragUsed,
      rag_citations: ragCitations,
    },
    modelUsed,
    ragUsed,
    ragCitations,
    ragFallbackReason,
  };
}

export async function extractCouncilRfiWithGemini(params: {
  apiKey: string;
  model?: string;
  fileSearchStoreName?: string;
  notes?: string;
  files: GeminiFilePart[];
  projectContext?: Record<string, unknown>;
}): Promise<{
  rfi: Record<string, unknown>;
  modelUsed: string;
  ragUsed: boolean;
  ragCitations: RagCitation[];
  ragFallbackReason?: string;
}> {
  const promptParts: string[] = [
    `You are a Principal NSW Town Planner & Environmental Consultant at Field To Forest Environmental Consulting responding to a Lismore City Council Request for Information (RFI) on a Development Application or Section 68 application.

STATUTORY LIBRARY (FILE SEARCH TOOL):
Use your File Search tool over the indexed Lismore & NSW statutory library (Lismore LEP 2012, Lismore DCP Part A & B, EP&A Act 1979, EP&A Regulation 2021, NSW SEPPs, PBP 2019, Blue Book Vol. 1, Lismore OSSM Strategy, Rous Water 2008, Silver Book 1998, CKPoM) to verify EVERY statutory clause referenced by Council and quote the exact applicable legal test or compliance pathway in each consultant response!

Extract EVERY numbered Council RFI item from the attached letter/PDF/notes and draft a concise, authoritative clause-by-clause consultant response grounded in the supplied project context (OSSM, SEE, VMP, SECP, KPoM & GIS overlays) and verified statutory clauses.
NEVER fabricate survey measurements or Council reference numbers. Australian spelling.

Return ONLY valid JSON:
{
  "council_da_ref": string | null,
  "rfi_date": string | null,
  "council_officer": string | null,
  "cover_summary": string,
  "items": [
    {
      "item_number": string,
      "council_topic": string,
      "statutory_clause": string,
      "council_request": string,
      "consultant_response": string,
      "supporting_attachment": string,
      "status": "ADDRESSED" | "CLIENT_INPUT_NEEDED" | "SPECIALIST_PENDING"
    }
  ]
}`,
  ];

  if (params.notes?.trim()) {
    promptParts.push(`\n--- COUNCIL RFI TEXT / NOTES ---\n${params.notes.trim()}`);
  }
  if (params.projectContext) {
    promptParts.push(`\n--- ACTIVE PROJECT CONTEXT ---\n${JSON.stringify(params.projectContext, null, 2)}`);
  }

  const { parsed, modelUsed, ragUsed, ragCitations, ragFallbackReason } = await callGeminiJsonWithRag({
    apiKey: params.apiKey,
    model: params.model || DEFAULT_GEMINI_MODEL,
    fileSearchStoreName: params.fileSearchStoreName,
    textPrompt: promptParts.join("\n"),
    files: params.files,
    temperature: 0.18,
  });

  return {
    rfi: {
      ...parsed,
      rag_grounded: ragUsed,
      rag_citations: ragCitations,
    },
    modelUsed,
    ragUsed,
    ragCitations,
    ragFallbackReason,
  };
}

const ASK_LEGISLATION_PROMPT = `You are a Senior NSW Environmental & Town Planning Statutory Research Assistant for "Field To Forest Environmental Consulting" (Lismore City Council & Northern Rivers NSW).

Use your File Search tool over the indexed Lismore & NSW statutory library (20 current PDFs covering Lismore LEP 2012, Lismore DCP, EP&A Act 1979 Part 4, EP&A Regulation 2021, NSW SEPPs, BC Reg 2017 Part 7.2, PBP 2019, Blue Book Vol. 1, Northern Rivers Erosion Guidelines, Lismore CKPoM, Lismore OSSM Strategy 2013, NSW Silver Book 1998, Rous Water Guidelines 2008, NSW Health Reed Beds, and NSW s.68 Guide) to answer the consultant's question accurately and verbatim where possible.

RULES:
1. Ground every numeric control, setback, clause number, subclause, exemption, or technical standard directly in the retrieved PDF passages.
2. If a matter depends on a site overlay or isn't specified in the indexed PDFs, explicitly state that — NEVER guess or hallucinate clause numbers.
3. Use crisp Australian English and practical DA / Section 68 consulting framing.

Return ONLY valid JSON matching this schema:
{
  "direct_answer": string,
  "key_clauses": [
    {
      "instrument": string,
      "clause": string,
      "requirement": string
    }
  ],
  "practical_advice": string
}`;

export async function askLegislationWithGeminiRag(params: {
  apiKey: string;
  model?: string;
  fileSearchStoreName?: string;
  question: string;
  categoryFilter?: string;
  projectSummary?: Record<string, unknown> | null;
}): Promise<{
  answer: Record<string, unknown>;
  modelUsed: string;
  ragUsed: boolean;
  ragCitations: RagCitation[];
  ragFallbackReason?: string;
}> {
  const promptLines = [ASK_LEGISLATION_PROMPT];
  if (params.projectSummary) {
    promptLines.push(
      `\n--- ACTIVE SITE / PROJECT CONTEXT (OPTIONAL) ---\n${JSON.stringify(params.projectSummary, null, 2)}`,
    );
  }
  promptLines.push(`\n--- CONSULTANT QUESTION ---\n${params.question.trim()}`);

  const validCats = new Set(["LEP", "DCP", "ACT", "REG", "SEPP", "GUIDELINE", "OSSM"]);
  const filterCat = (params.categoryFilter || "").trim().toUpperCase();
  const metadataFilter = validCats.has(filterCat) ? `category="${filterCat}"` : undefined;

  const { parsed, modelUsed, ragUsed, ragCitations, ragFallbackReason } = await callGeminiJsonWithRag({
    apiKey: params.apiKey,
    model: params.model || DEFAULT_GEMINI_MODEL,
    fileSearchStoreName: params.fileSearchStoreName,
    textPrompt: promptLines.join("\n"),
    temperature: 0.15,
    metadataFilter,
  });

  return {
    answer: parsed,
    modelUsed,
    ragUsed,
    ragCitations,
    ragFallbackReason,
  };
}

const PRE_DRAFT_REVIEW_PROMPT = `You are a Principal Lismore City Council Senior Assessing Officer & Peer Reviewer conducting a rapid pre-draft QA & compliance audit for "Field To Forest Environmental Consulting" BEFORE the final report narrative is drafted.

Use your File Search tool over the 20 indexed Lismore & NSW statutory PDFs (Lismore LEP 2012, Lismore DCP Part A & B, EP&A Act 1979, SEPPs, PBP 2019, Blue Book Vol. 1, Lismore CKPoM, Lismore OSSM Strategy 2013, Rous Water Guidelines 2008) to inspect ALL provided inputs:
- REPORT_KIND ("see" | "ossm" | "secp" | "vmp" | "kpom")
- REPORT_INPUT, MODEL_RESULT, AUDIT_RESULT
- SPATIAL_OVERLAYS (live NSW GIS)
- MAP_STUDIO_PINS_AND_CAD_DRAWINGS (every placed pin, RFS tank, turning circle, building size, drawn line/polygon, and pinned distance)
- SITE_COMPLIANCE_QUESTIONNAIRE (items marked Complies / Variation / N/A + notes)
- PREVIOUS_FOLLOWUP_ANSWERS (already answered clarifications — DO NOT re-ask these!)
- UPLOADED_CLIENT_DOCS_SUMMARY & CONSULTANT_CUSTOM_INSTRUCTIONS

YOUR TASK:
1. Detect genuine non-compliances, internal contradictions (e.g. cabin/dwelling pins vs RFS 70 m hose reach or a SINGLE continuous driveway > 200 m — NEVER add separate driveways together to trigger > 200 m passing bays! Always check parametric_site_summary.pbp_200m_passing_bay_triggered and driveways_individual; if multiple_separate_driveways is true and no explanation exists yet, ask briefly whether the second crossover is existing or new and why separate access is needed for DCP Ch. 7 / s.138 justification; vegetation screen conflicting with cleared RFS APZ; composting toilet in notes vs AWTS in form; unsealed/< 6 m rural road or restricted sight distance; neighbouring building within 250 m without confirming shed vs dwelling or Guest PoM; agricultural spray-drift buffers; dispersive soil/cattle dip/Rous Water NorBE; PKFT clearing), or high-RFI-risk missing details.
2. Ask ONLY concise, high-value follow-up questions (0 to 5 maximum) that genuinely need consultant confirmation before writing a persuasive, Council-proof final draft.
3. NEVER ask about facts already clearly answered in REPORT_INPUT, SITE_COMPLIANCE_QUESTIONNAIRE, MAP_STUDIO_PINS_AND_CAD_DRAWINGS, or PREVIOUS_FOLLOWUP_ANSWERS!
4. If the dataset is already complete, consistent, and all variations have sufficient merit justification, set readiness_status to "ready" and follow_up_questions to [].
5. For each follow-up question, provide 2 to 4 crisp, practical "quick_options" chips (in Australian planning/engineering language) so the consultant can answer in one click or type custom measurements.

Return ONLY valid JSON matching this exact schema:
{
  "readiness_status": "ready" | "clarifications_recommended" | "blocking_gaps",
  "overall_summary": string,
  "detected_non_compliances": [
    {
      "severity": "high" | "medium" | "info",
      "clause": string,
      "issue": string,
      "suggested_strategy": string
    }
  ],
  "follow_up_questions": [
    {
      "id": string,
      "clause": string,
      "question": string,
      "why_it_matters": string,
      "quick_options": [string]
    }
  ]
}`;

export async function reviewReportBeforeDraftWithGemini(params: {
  apiKey: string;
  model?: string;
  fileSearchStoreName?: string;
  reportKind: "ossm" | "see" | "secp" | "vmp" | "kpom";
  reportInput: Record<string, unknown>;
  spatial: Record<string, unknown> | null;
  modelResult?: Record<string, unknown> | null;
  auditResult?: Record<string, unknown> | null;
  mapContext?: Record<string, unknown> | null;
  questionnaire?: unknown[] | null;
  previousFollowups?: unknown[] | null;
  documentSummary?: string;
  customInstructions?: string;
}): Promise<{
  review: Record<string, unknown>;
  modelUsed: string;
  ragUsed: boolean;
  ragCitations: RagCitation[];
  ragFallbackReason?: string;
}> {
  const spatialSummary = params.spatial
    ? {
        lot_id_string: params.spatial.lot_id_string,
        parcel_area_ha: params.spatial.parcel_area_ha,
        locality_suburb: params.spatial.locality_suburb,
        land_zoning: params.spatial.land_zoning,
        min_lot_size: params.spatial.min_lot_size,
        height_of_building: params.spatial.height_of_building,
        heritage_items: params.spatial.heritage_items,
        flood_planning: params.spatial.flood_planning,
        acid_sulfate_soils: params.spatial.acid_sulfate_soils,
        drinking_water_catchment: params.spatial.drinking_water_catchment,
        riparian_land: params.spatial.riparian_land,
        terrestrial_biodiversity: params.spatial.terrestrial_biodiversity,
        in_lismore_ckpom_area: params.spatial.in_lismore_ckpom_area,
        bushfire_prone_land: params.spatial.bushfire_prone_land,
        nearest_watercourse_m: params.spatial.nearest_watercourse_m,
        pre_site_flags: params.spatial.pre_site_flags,
      }
    : null;

  const fullPrompt = `${PRE_DRAFT_REVIEW_PROMPT}\n\n--- REPORT PACKAGE FOR PRE-DRAFT PEER REVIEW ---\n${JSON.stringify(
    {
      REPORT_KIND: params.reportKind,
      REPORT_INPUT: params.reportInput,
      MODEL_RESULT: params.modelResult || null,
      AUDIT_RESULT: params.auditResult || null,
      SPATIAL_OVERLAYS: spatialSummary,
      MAP_STUDIO_PINS_AND_CAD_DRAWINGS: params.mapContext || null,
      SITE_COMPLIANCE_QUESTIONNAIRE: params.questionnaire || null,
      PREVIOUS_FOLLOWUP_ANSWERS: params.previousFollowups || null,
      UPLOADED_CLIENT_DOCS_SUMMARY: params.documentSummary || null,
      CONSULTANT_CUSTOM_INSTRUCTIONS: params.customInstructions || null,
    },
    null,
    2,
  )}`;

  const { parsed, modelUsed, ragUsed, ragCitations, ragFallbackReason } = await callGeminiJsonWithRag({
    apiKey: params.apiKey,
    model: params.model || DEFAULT_GEMINI_MODEL,
    fileSearchStoreName: params.fileSearchStoreName,
    textPrompt: fullPrompt,
    temperature: 0.15,
  });

  const questions = Array.isArray(parsed.follow_up_questions) ? parsed.follow_up_questions.slice(0, 5) : [];
  const issues = Array.isArray(parsed.detected_non_compliances) ? parsed.detected_non_compliances.slice(0, 8) : [];
  const rawStatus = String(parsed.readiness_status || (questions.length ? "clarifications_recommended" : "ready"));
  const readiness = ["ready", "clarifications_recommended", "blocking_gaps"].includes(rawStatus)
    ? rawStatus
    : questions.length
      ? "clarifications_recommended"
      : "ready";

  return {
    review: {
      readiness_status: readiness,
      overall_summary: String(parsed.overall_summary || "Pre-draft compliance review complete."),
      detected_non_compliances: issues,
      follow_up_questions: questions,
    },
    modelUsed,
    ragUsed,
    ragCitations,
    ragFallbackReason,
  };
}
