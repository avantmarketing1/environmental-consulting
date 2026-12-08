import { Hono } from "hono";
import { checkRateLimit } from "../auth";
import { resolveGoogleMapsKey } from "../helpers";
import {
  queryMorandSoilAtPoint,
  runNswSpatialPrecheck,
  runNswSpatialPrecheckByPoint,
} from "../nswSpatial";
import type { WorkerAppEnv } from "../types";

const ARCGIS_IMAGERY_SERVICES: Record<string, string> = {
  world_imagery: "World_Imagery",
  world_boundaries: "Reference/World_Boundaries_and_Places",
  world_topo: "World_Topo_Map",
};

export const spatialRoutes = new Hono<WorkerAppEnv>();

// Live NSW Spatial Services, NSW Planning Portal & NSW SEED Soil Landscapes GIS Pre-Check
spatialRoutes.get("/consulting/api/spatial/precheck", async (c) => {
  const clientIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "local";
  const rl = checkRateLimit(`gis:${clientIp}`, 40, 60 * 1000);
  if (!rl.allowed) {
    return c.json({ error: "Rate limit exceeded. Please wait a moment before running another lookup." }, 429, {
      "Retry-After": String(rl.retryAfterSec),
    });
  }

  const latRaw = c.req.query("lat")?.trim();
  const lonRaw = (c.req.query("lon") ?? c.req.query("lng"))?.trim();
  const lot = c.req.query("lot")?.trim();
  const plan = c.req.query("plan")?.trim();
  const section = c.req.query("section")?.trim() || null;
  const fresh = c.req.query("fresh") === "1";

  try {
    if (latRaw && lonRaw) {
      const lat = Number(latRaw);
      const lon = Number(lonRaw);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return c.json({ error: "Invalid 'lat' or 'lon' coordinates." }, 400);
      }
      const result = await runNswSpatialPrecheckByPoint(lat, lon);
      return c.json(result, 200, {
        "Cache-Control": fresh ? "no-store" : "public, max-age=120",
      });
    }

    if (!lot || !plan) {
      return c.json(
        { error: "Provide either 'lat' & 'lon' coordinates OR 'lot' & 'plan' (e.g. ?lot=12&plan=DP123456)." },
        400,
      );
    }

    const result = await runNswSpatialPrecheck(lot, plan, section);
    return c.json(result, 200, {
      "Cache-Control": fresh ? "no-store" : "public, max-age=120",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: "Spatial pre-check failed", detail: message }, 502);
  }
});

// Lightweight point query for NSW SEED Morand Soil Landscape
spatialRoutes.get("/consulting/api/spatial/soil-at-point", async (c) => {
  const clientIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "local";
  const rl = checkRateLimit(`soil:${clientIp}`, 60, 60 * 1000);
  if (!rl.allowed) {
    return c.json({ error: "Rate limit exceeded. Please wait before running another soil lookup." }, 429, {
      "Retry-After": String(rl.retryAfterSec),
    });
  }
  const lat = Number(c.req.query("lat"));
  const lon = Number(c.req.query("lon") ?? c.req.query("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return c.json({ error: "Query parameters 'lat' and 'lon' are required." }, 400);
  }
  try {
    const soil = await queryMorandSoilAtPoint(lat, lon);
    return c.json({ ok: true, ...soil });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: "NSW SEED soil lookup failed", detail: message }, 502);
  }
});

// Public browser Maps/Places config for the Consulting Studio
spatialRoutes.get("/consulting/api/spatial/config", async (c) => {
  const key = await resolveGoogleMapsKey(c.env);
  return c.json({ googleMapsApiKey: key }, 200, { "Cache-Control": "public, max-age=300" });
});

// Authenticated server-side ArcGIS Location Platform tile proxy
spatialRoutes.get("/consulting/api/spatial/imagery/:layer/:z/:y/:x", async (c) => {
  const layer = (c.req.param("layer") || "").trim();
  const servicePath = ARCGIS_IMAGERY_SERVICES[layer];
  if (!servicePath) {
    return c.json({ error: "Unknown imagery layer" }, 400);
  }
  const z = Number(c.req.param("z"));
  const y = Number(c.req.param("y"));
  const x = Number(c.req.param("x"));
  if (!Number.isInteger(z) || !Number.isInteger(y) || !Number.isInteger(x) || z < 0 || z > 20 || x < 0 || y < 0) {
    return c.json({ error: "Invalid tile coordinates" }, 400);
  }
  const key = (c.env.ARCGIS_API_KEY || "").trim();
  if (!key) {
    return c.json({ error: "ARCGIS_API_KEY secret not configured" }, 503);
  }

  const tileUrl = `https://ibasemaps-api.arcgis.com/arcgis/rest/services/${servicePath}/MapServer/tile/${z}/${y}/${x}?token=${encodeURIComponent(key)}`;
  try {
    const resp = await fetch(tileUrl, {
      signal: AbortSignal.timeout(12_000),
      cf: { cacheEverything: true, cacheTtl: 86400 },
    } as RequestInit);
    if (!resp.ok) {
      return c.json(
        { error: `ArcGIS tile HTTP ${resp.status}` },
        (resp.status >= 400 && resp.status < 600 ? resp.status : 502) as 400 | 401 | 403 | 404 | 502,
      );
    }
    const ct = resp.headers.get("content-type") || "image/jpeg";
    if (!ct.startsWith("image/")) {
      return c.json({ error: "ArcGIS returned non-image response" }, 502);
    }
    const bytes = await resp.arrayBuffer();
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": ct,
        "Cache-Control": "private, max-age=86400",
        "X-Imagery-Provider": "esri-arcgis-location-platform",
      },
    });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "ArcGIS tile fetch failed" }, 502);
  }
});
