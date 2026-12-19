import { DEFAULT_GEMINI_MODEL } from "./gemini";

export interface ModelPreset {
  id: string;
  label: string;
  note: string;
  recommended?: boolean;
}

export const RECOMMENDED_CONSULTING_MODELS: ModelPreset[] = [
  {
    id: "gemini-helium",
    label: "Gemini Helium",
    note: "Recommended default · Fast, efficient 1M-context model with File Search RAG & thinking levels",
    recommended: true,
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    note: "Previous generation default (fallback)",
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon",
    note: "Deep reasoning for complex planning assessments",
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon",
    note: "Balanced reasoning & speed",
  },
  {
    id: "gemini-4-argon",
    label: "Gemini 4 Argon",
    note: "Lightweight alternative",
  },
];

export interface ConsultingAppSettings {
  gemini_model: string;
  updated_at?: string | null;
}

let settingsTableReady = false;

async function ensureAppSettingsTable(db: D1Database): Promise<void> {
  if (settingsTableReady) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
    )
    .run();
  settingsTableReady = true;
}

export function sanitizeModelId(raw: unknown, fallback = DEFAULT_GEMINI_MODEL): string {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/^models\//i, "")
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .slice(0, 80);
  return cleaned || fallback;
}

export async function getConsultingAppSettings(
  db: D1Database | undefined,
  envDefaultModel?: string,
): Promise<ConsultingAppSettings> {
  const fallbackModel = sanitizeModelId(envDefaultModel, DEFAULT_GEMINI_MODEL);
  if (!db) return { gemini_model: fallbackModel, updated_at: null };
  try {
    await ensureAppSettingsTable(db);
    const row = await db
      .prepare("SELECT value_json, updated_at FROM app_settings WHERE key = 'ai' LIMIT 1")
      .first<{ value_json: string; updated_at: string }>();
    if (!row?.value_json) return { gemini_model: fallbackModel, updated_at: null };
    const parsed = JSON.parse(row.value_json) as { gemini_model?: string };
    return {
      gemini_model: sanitizeModelId(parsed.gemini_model, fallbackModel),
      updated_at: row.updated_at || null,
    };
  } catch {
    return { gemini_model: fallbackModel, updated_at: null };
  }
}

export async function saveConsultingAppSettings(
  db: D1Database,
  input: { gemini_model?: string },
  envDefaultModel?: string,
): Promise<ConsultingAppSettings> {
  const fallbackModel = sanitizeModelId(envDefaultModel, DEFAULT_GEMINI_MODEL);
  const cleanModel = sanitizeModelId(input.gemini_model, fallbackModel);
  const now = new Date().toISOString();
  await ensureAppSettingsTable(db);
  await db
    .prepare(
      `INSERT INTO app_settings (key, value_json, updated_at) VALUES ('ai', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    )
    .bind(JSON.stringify({ gemini_model: cleanModel }), now)
    .run();
  return { gemini_model: cleanModel, updated_at: now };
}
