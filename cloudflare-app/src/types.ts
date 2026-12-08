export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  FILES: R2Bucket;
  SITE_WORKER?: Fetcher;
  BRAND_NAME: string;
  SITE_URL: string;
  BASE_PATH: string;
  DEFAULT_LGA: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_FILE_SEARCH_STORE?: string;
  GEMINI_RAG_DOCS_COUNT?: string;
  GOOGLE_MAPS_API_KEY?: string;
  ARCGIS_API_KEY?: string;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  TRUST_CF_ACCESS?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
}

export type WorkerAppEnv = { Bindings: Env };
