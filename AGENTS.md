# EnviroComply / Field to Forest Environmental Consulting — Agent Guide

Deterministic **Field-to-Lodgement** compliance automation platform for **Lismore City Council (NSW)** rural DA & Section 68 reports (`OSSM`, `SEE`, `SECP`, `VMP`, `KPoM`), GIS constraint maps, and AutoCAD `.dxf` layout plans.

## Repository Structure
This repo has **two tightly coupled parts**:
1. **Python Deterministic Engine (`src/enviro_comply/`, `tests/`)**
   - Exact replication of Lismore City Council's `OSmodel300614.xls` (7,670-day Alstonville daily water balance 1970–1991, 95th-percentile solver, Headley & Davidson reed bed kinetics, Nitrogen percolation curve, 50-year Phosphorus balance across all 27 Morand 1994 soil units, AS/NZS 1547 tank sizing, Multi-System OSSM cumulative lot load & s.68 Item 5/6).
   - Live NSW Spatial Services GIS pre-checks (`GDA2020 / MGA Zone 56`, `EPSG:7856`), clause-cited compliance auditor, GIS map renderer, AutoCAD `.dxf` generator, and `.docx` report builder.
2. **Cloudflare Worker Consultant Studio (`cloudflare-app/`)**
   - **Live URL:** `https://fieldtoforestfarm.com.au/consulting/app` (plus `/consulting/api/*`, `/consulting/py/*`, `/consulting/admin-login*`)
   - **Cloudflare Worker:** `fieldtoforest-consulting` (`cloudflare-app/wrangler.jsonc`, `workers_dev: false`)
   - **Stack:** Hono + TypeScript + Offline-capable PWA + Pyodide (runs the synced Python engine directly in-browser) + Parametric Unified Map + Gemini AI (`gemini-helium` default, D1-backed Settings page, Gemini File Search RAG store with 20 Lismore legislative documents).
   - **Cloudflare Bindings:**
     - `DB` — D1 database `fieldtoforest-consulting-db` (`9dc54e9c-b354-4916-baa3-9a4ebc8d6f8f`, migrations in `cloudflare-app/migrations/`)
     - `FILES` — R2 bucket `fieldtoforest-consulting-files`
     - `SITE_WORKER` — Service Binding to `fieldtoforest-site`
   - **Security:** Fail-closed admin auth protects `/consulting/app*`, `/consulting/api/*` (including `/consulting/api/settings`), and `/consulting/py/*`. Public SEO `/consulting` pages are served by `fieldtoforest-site`.

## Commands
### Cloudflare Consultant Studio (`cloudflare-app/`)
```bash
cd cloudflare-app
npm install
npm run sync-py           # REQUIRED after editing src/enviro_comply/ Python files!
npm run build             # sync-py && tsc --noEmit && npm test (5 test scripts)
npm run deploy            # build && wrangler deploy
npm run db:migrate:local
npm run db:migrate:remote
```

### Python Engine (repo root)
```bash
pytest -v
```

## Key Invariants & Guardrails
- **Always Sync Python Engine:** Whenever modifying Python modules in `src/enviro_comply/`, run `npm run sync-py` inside `cloudflare-app/` so the Pyodide bundle and JS/Python parity tests stay in sync.
- **Cross-Report Auto-Sync & Parametric Map:** Preserve live NSW public roads + drawable road geometry, Front/Side/Rear parcel setback classification, per-driveway PBP 200m checks (dual-access SEE justification), Multi-System OSSM per-system & combined `.docx` generation, and cross-report sync across `SEE` / `OSSM` / `SECP` / `VMP` / `KPoM`.
- **Admin Security:** Every new `/consulting/api/*` endpoint must be fail-closed behind the admin auth middleware. Never commit secrets (production secrets live in Cloudflare Workers).
- **Workflow:** Run `pytest -v` (when touching Python) and `npm run build` in `cloudflare-app/`, commit & push to `main`, then deploy with `npm run deploy` in `cloudflare-app/`.
