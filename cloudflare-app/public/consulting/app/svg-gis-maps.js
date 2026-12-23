/**
 * GDA2020/MGA56 GIS Site Maps, Aerial CAD Plans & Multi-View Custom Plan Sheet SVG Renderers.
 */
import { escHtml as esc } from "./dom-utils.js?v=46d1eb2f";
import {
  BUILDING_DEFAULT_DIMS,
  MAP_DRAWING_SPECS,
  PIN_FEATURE_SPECS,
  computePbpSwsVolumeL,
  itemMatchesReportFilter,
  renderPinGlyphInner,
} from "./diagram-specs.js?v=46d1eb2f";
import { resolveReedBedDims } from "./svg-ossm-details.js?v=46d1eb2f";


/** Web Mercator helpers for pixel-exact alignment between aerial tiles and GPS pins */
function lonToMercX(lon) {
  return (lon + 180) / 360;
}
function latToMercY(lat) {
  const rad = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}
function mercXToLon(x) {
  return x * 360 - 180;
}
function mercYToLat(y) {
  const n = Math.PI - 2 * Math.PI * y;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function extractValidPins(inp) {
  const out = [];
  for (const pin of inp?.field_pins || []) {
    const pLat = pin.latitude != null ? Number(pin.latitude) : (pin.northing_mga56 && Math.abs(pin.northing_mga56) <= 90 ? Number(pin.northing_mga56) : null);
    const pLon = pin.longitude != null ? Number(pin.longitude) : (pin.easting_mga56 && Math.abs(pin.easting_mga56) <= 180 ? Number(pin.easting_mga56) : null);
    if (pLat == null || pLon == null || !Number.isFinite(pLat) || !Number.isFinite(pLon)) continue;
    const spec = PIN_FEATURE_SPECS[pin.feature_type] || PIN_FEATURE_SPECS.custom;
    out.push({ pin, spec, lat: pLat, lon: pLon });
  }
  return out;
}

/**
 * Computes the exact Web Mercator viewport for Drawing 2 (Zoomed Exact-GPS Pin & Infrastructure Plan).
 * Shared by both renderGisPinDetailMapSvg and the browser aerial tile stitcher for 0 px alignment error.
 */
export function computePinMapViewport(inp, spatial, options = {}) {
  const mapX = options.mapX ?? 24;
  const mapY = options.mapY ?? 44;
  const mapW = options.mapW ?? 582;
  const mapH = options.mapH ?? 408;
  const allValidPins = extractValidPins(inp);
  if (!allValidPins.length) return null;
  const rf = options.reportFilter || null;
  const filteredValid = rf && rf !== "all"
    ? allValidPins.filter((item) => itemMatchesReportFilter(item.pin, rf))
    : allValidPins;
  const validPins = filteredValid.length ? filteredValid : allValidPins;

  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const p of validPins) {
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
  }

  const midLat = (minLat + maxLat) / 2;
  const midLon = (minLon + maxLon) / 2;
  const mPerDegLat = 111132;
  const mPerDegLon = 111320 * Math.cos((midLat * Math.PI) / 180);

  const rawSpanLonM = (maxLon - minLon) * mPerDegLon;
  const rawSpanLatM = (maxLat - minLat) * mPerDegLat;
  const baseSpanM = Math.max(rawSpanLonM, rawSpanLatM);
  // Generous tight framing: minimum 56 m across so single/clustered fixtures + footprints have clear context
  const padM = Math.max(18, baseSpanM * 0.34);
  let targetWM = Math.max(58, rawSpanLonM + padM * 2);
  let targetHM = Math.max(42, rawSpanLatM + padM * 2);

  // Match exact map frame aspect ratio (mapW / mapH) with zero letterboxing so aerial tiles fill edge-to-edge
  const aspect = mapW / mapH;
  if (targetWM / targetHM < aspect) {
    targetWM = targetHM * aspect;
  } else {
    targetHM = targetWM / aspect;
  }

  const halfLon = targetWM / 2 / mPerDegLon;
  const halfLat = targetHM / 2 / mPerDegLat;
  const viewMinLon = midLon - halfLon;
  const viewMaxLon = midLon + halfLon;
  const viewMinLat = midLat - halfLat;
  const viewMaxLat = midLat + halfLat;

  const mercMinX = lonToMercX(viewMinLon);
  const mercMaxX = lonToMercX(viewMaxLon);
  const mercMinY = latToMercY(viewMaxLat); // north = smaller mercY
  const mercMaxY = latToMercY(viewMinLat); // south = larger mercY
  const mercSpanX = Math.max(1e-12, mercMaxX - mercMinX);
  const mercSpanY = Math.max(1e-12, mercMaxY - mercMinY);

  // Choose ideal slippy tile zoom level (~1.4x retina resolution)
  const worldPxNeeded = (mapW * 1.35) / mercSpanX;
  const idealZoom = Math.max(14, Math.min(19, Math.round(Math.log2(worldPxNeeded / 256))));
  const scalePxPerM = mapW / targetWM;

  const proj = (lon, lat) => [
    mapX + ((lonToMercX(lon) - mercMinX) / mercSpanX) * mapW,
    mapY + ((latToMercY(lat) - mercMinY) / mercSpanY) * mapH,
  ];

  return {
    pins: validPins,
    midLat,
    midLon,
    viewMinLon: mercXToLon(mercMinX),
    viewMaxLon: mercXToLon(mercMaxX),
    viewMinLat: mercYToLat(mercMaxY),
    viewMaxLat: mercYToLat(mercMinY),
    mercMinX,
    mercMaxX,
    mercMinY,
    mercMaxY,
    targetWM,
    targetHM,
    scalePxPerM,
    zoom: idealZoom,
    mapX,
    mapY,
    mapW,
    mapH,
    proj,
  };
}

const WASTEWATER_FEATURE_TYPES = new Set([
  "septic_tank",
  "awts",
  "composting_toilet",
  "grease_arrestor",
  "reed_bed",
  "distribution_box",
  "pump_well",
  "eta_bed",
  "reserve_laa",
]);

/**
 * Computes a tight zoomed Web Mercator viewport (~45–90 m span, ~1:250–1:450 scale) centered on the
 * primary wastewater treatment & disposal cluster for Drawing 3 (OSSM-GIS-03 Wastewater Detail Plan).
 * When a rural property has multiple spatially separated systems, automatically frames the richest
 * wastewater cluster so every reed bed cell, parallel ETA trench, and catch drain renders legibly to scale.
 */
export function computeWastewaterDetailViewport(inp, spatial, options = {}) {
  const mapX = options.mapX ?? 24;
  const mapY = options.mapY ?? 44;
  const mapW = options.mapW ?? 582;
  const mapH = options.mapH ?? 408;
  const allPins = extractValidPins(inp);
  const wwPins = allPins.filter((p) => WASTEWATER_FEATURE_TYPES.has(p.pin.feature_type));
  if (!wwPins.length) return null;

  const refLat = wwPins[0].lat;
  const mPerDegLat = 111132;
  const mPerDegLon = 111320 * Math.cos((refLat * Math.PI) / 180);
  const distM = (a, b) => Math.hypot((a.lon - b.lon) * mPerDegLon, (a.lat - b.lat) * mPerDegLat);

  // BFS cluster wastewater components within 68 m of each other
  const visited = new Set();
  const clusters = [];
  for (let i = 0; i < wwPins.length; i++) {
    if (visited.has(i)) continue;
    const queue = [i];
    visited.add(i);
    const group = [];
    while (queue.length) {
      const idx = queue.shift();
      group.push(wwPins[idx]);
      for (let j = 0; j < wwPins.length; j++) {
        if (!visited.has(j) && distM(wwPins[idx], wwPins[j]) <= 68) {
          visited.add(j);
          queue.push(j);
        }
      }
    }
    clusters.push(group);
  }

  // Pick richest wastewater cluster (prioritize reed bed + ETA + count)
  const scoreCluster = (g) => {
    const types = new Set(g.map((x) => x.pin.feature_type));
    return (
      g.length * 10 +
      (types.has("reed_bed") ? 18 : 0) +
      (types.has("eta_bed") ? 12 : 0) +
      (types.has("septic_tank") || types.has("awts") ? 8 : 0)
    );
  };
  clusters.sort((a, b) => scoreCluster(b) - scoreCluster(a));
  const focusCluster = clusters[0];

  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const p of focusCluster) {
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
  }

  const midLat = (minLat + maxLat) / 2;
  const midLon = (minLon + maxLon) / 2;
  const rawSpanLonM = (maxLon - minLon) * mPerDegLon;
  const rawSpanLatM = (maxLat - minLat) * mPerDegLat;
  const padM = Math.max(20, Math.max(rawSpanLonM, rawSpanLatM) * 0.36);
  let targetWM = Math.max(54, rawSpanLonM + padM * 2);
  let targetHM = Math.max(38, rawSpanLatM + padM * 2);

  const aspect = mapW / mapH;
  if (targetWM / targetHM < aspect) targetWM = targetHM * aspect;
  else targetHM = targetWM / aspect;

  const halfLon = targetWM / 2 / mPerDegLon;
  const halfLat = targetHM / 2 / mPerDegLat;
  const viewMinLon = midLon - halfLon;
  const viewMaxLon = midLon + halfLon;
  const viewMinLat = midLat - halfLat;
  const viewMaxLat = midLat + halfLat;

  const mercMinX = lonToMercX(viewMinLon);
  const mercMaxX = lonToMercX(viewMaxLon);
  const mercMinY = latToMercY(viewMaxLat);
  const mercMaxY = latToMercY(viewMinLat);
  const mercSpanX = Math.max(1e-12, mercMaxX - mercMinX);
  const mercSpanY = Math.max(1e-12, mercMaxY - mercMinY);

  const worldPxNeeded = (mapW * 1.4) / mercSpanX;
  const idealZoom = Math.max(16, Math.min(19, Math.round(Math.log2(worldPxNeeded / 256))));
  const scalePxPerM = mapW / targetWM;

  const proj = (lon, lat) => [
    mapX + ((lonToMercX(lon) - mercMinX) / mercSpanX) * mapW,
    mapY + ((latToMercY(lat) - mercMinY) / mercSpanY) * mapH,
  ];

  // Include all pins falling within (or near) the zoomed wastewater window
  const visiblePins = allPins.filter(
    (p) =>
      p.lon >= viewMinLon - halfLon * 0.15 &&
      p.lon <= viewMaxLon + halfLon * 0.15 &&
      p.lat >= viewMinLat - halfLat * 0.15 &&
      p.lat <= viewMaxLat + halfLat * 0.15,
  );

  return {
    pins: visiblePins,
    focusCluster,
    clusterCount: clusters.length,
    midLat,
    midLon,
    viewMinLon: mercXToLon(mercMinX),
    viewMaxLon: mercXToLon(mercMaxX),
    viewMinLat: mercYToLat(mercMaxY),
    viewMaxLat: mercYToLat(mercMinY),
    mercMinX,
    mercMaxX,
    mercMinY,
    mercMaxY,
    targetWM,
    targetHM,
    scalePxPerM,
    zoom: idealZoom,
    mapX,
    mapY,
    mapW,
    mapH,
    proj,
  };
}

/**
 * Computes exact Web Mercator viewport from saved custom map bounds ({ south, west, north, east })
 * for Phase 2 Custom Plan Sheets so 2025 Esri aerial tiles align 0 px error.
 */
export function computeCustomBoundsViewport(inp, bounds, options = {}) {
  const mapX = options.mapX ?? 24;
  const mapY = options.mapY ?? 44;
  const mapW = options.mapW ?? 582;
  const mapH = options.mapH ?? 408;
  if (!bounds || !Number.isFinite(bounds.south) || !Number.isFinite(bounds.north)) return null;

  const midLat = (bounds.south + bounds.north) / 2;
  const midLon = (bounds.west + bounds.east) / 2;
  const mPerDegLat = 111132;
  const mPerDegLon = 111320 * Math.cos((midLat * Math.PI) / 180);
  let targetWM = Math.max(24, (bounds.east - bounds.west) * mPerDegLon);
  let targetHM = Math.max(18, (bounds.north - bounds.south) * mPerDegLat);
  const aspect = mapW / mapH;
  if (targetWM / targetHM < aspect) targetWM = targetHM * aspect;
  else targetHM = targetWM / aspect;

  const halfLon = targetWM / 2 / mPerDegLon;
  const halfLat = targetHM / 2 / mPerDegLat;
  const mercMinX = lonToMercX(midLon - halfLon);
  const mercMaxX = lonToMercX(midLon + halfLon);
  const mercMinY = latToMercY(midLat + halfLat);
  const mercMaxY = latToMercY(midLat - halfLat);
  const mercSpanX = Math.max(1e-12, mercMaxX - mercMinX);
  const mercSpanY = Math.max(1e-12, mercMaxY - mercMinY);
  const worldPxNeeded = (mapW * 1.35) / mercSpanX;
  const idealZoom = Math.max(14, Math.min(18, Math.round(Math.log2(worldPxNeeded / 256))));
  const scalePxPerM = mapW / targetWM;
  const proj = (lon, lat) => [
    mapX + ((lonToMercX(lon) - mercMinX) / mercSpanX) * mapW,
    mapY + ((latToMercY(lat) - mercMinY) / mercSpanY) * mapH,
  ];

  const allPins = extractValidPins(inp);
  const visiblePins = allPins.filter(
    (p) =>
      p.lon >= midLon - halfLon * 1.1 &&
      p.lon <= midLon + halfLon * 1.1 &&
      p.lat >= midLat - halfLat * 1.1 &&
      p.lat <= midLat + halfLat * 1.1,
  );
  return {
    pins: visiblePins,
    midLat,
    midLon,
    viewMinLon: mercXToLon(mercMinX),
    viewMaxLon: mercXToLon(mercMaxX),
    viewMinLat: mercYToLat(mercMaxY),
    viewMaxLat: mercYToLat(mercMinY),
    mercMinX,
    mercMaxX,
    mercMinY,
    mercMaxY,
    targetWM,
    targetHM,
    scalePxPerM,
    zoom: idealZoom,
    mapX,
    mapY,
    mapW,
    mapH,
    proj,
  };
}

/**
 * Computes exact Web Mercator viewport for Drawing 1 (Whole-Parcel Site Location Map) so SIX Maps aerial tiles align 0 px error.
 */
export function computeWholeLotViewport(spatial, options = {}) {
  const mapX = options.mapX ?? 56;
  const mapY = options.mapY ?? 44;
  const mapW = options.mapW ?? 738;
  const mapH = options.mapH ?? 408;
  const geom = spatial?.parcel_geojson?.geometry;
  if (!geom) return null;

  const rings =
    geom.type === "Polygon" ? geom.coordinates : geom.type === "MultiPolygon" ? geom.coordinates.flat() : [];
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  if (!Number.isFinite(minLon)) return null;

  const midLat = (minLat + maxLat) / 2;
  const midLon = (minLon + maxLon) / 2;
  const mPerDegLat = 111132;
  const mPerDegLon = 111320 * Math.cos((midLat * Math.PI) / 180);
  const rawW = Math.max(80, (maxLon - minLon) * mPerDegLon);
  const rawH = Math.max(80, (maxLat - minLat) * mPerDegLat);
  const pad = Math.max(rawW, rawH) * 0.35;
  let targetWM = rawW + pad * 2;
  let targetHM = rawH + pad * 2;
  const aspect = mapW / mapH;
  if (targetWM / targetHM < aspect) targetWM = targetHM * aspect;
  else targetHM = targetWM / aspect;

  const halfLon = targetWM / 2 / mPerDegLon;
  const halfLat = targetHM / 2 / mPerDegLat;
  const mercMinX = lonToMercX(midLon - halfLon);
  const mercMaxX = lonToMercX(midLon + halfLon);
  const mercMinY = latToMercY(midLat + halfLat);
  const mercMaxY = latToMercY(midLat - halfLat);
  const mercSpanX = Math.max(1e-12, mercMaxX - mercMinX);
  const mercSpanY = Math.max(1e-12, mercMaxY - mercMinY);
  const worldPxNeeded = (mapW * 1.3) / mercSpanX;
  const idealZoom = Math.max(13, Math.min(19, Math.round(Math.log2(worldPxNeeded / 256))));
  const scalePxPerM = mapW / targetWM;
  const proj = (lon, lat) => [
    mapX + ((lonToMercX(lon) - mercMinX) / mercSpanX) * mapW,
    mapY + ((latToMercY(lat) - mercMinY) / mercSpanY) * mapH,
  ];
  return {
    midLat, midLon,
    mercMinX, mercMaxX, mercMinY, mercMaxY,
    targetWM, targetHM, scalePxPerM, zoom: idealZoom,
    mapX, mapY, mapW, mapH, proj,
  };
}

/** 6. Browser-Rendered GDA2020 / MGA Zone 56 Whole-Parcel Site Location & Constraints Map (Drawing 1 — Vector or Aerial Overlay) */
export function renderGisSiteMapSvg(inp, spatial, options = {}) {
  const drawingCode = options.drawingCode || "OSSM-GIS-01";
  const detailCode = options.detailDrawingCode || (drawingCode.startsWith("SEE") ? "SEE-GIS-02" : "OSSM-GIS-02");
  const submissionLabel = options.submissionLabel || "S68 SUBMISSION";
  const W = 820, H = 560;
  const mapX = 56, mapY = 44, mapW = 738, mapH = 408;

  if (!spatial || !spatial.parcel_geojson) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#f8fafc; border:1px solid #cbd5e1; font-family:Inter,sans-serif;">
      <text x="${W / 2}" y="${H / 2 - 10}" text-anchor="middle" font-size="14" font-weight="800" fill="#143628">
        SITE LOCATION MAP — Lot ${esc(inp.lot_number)} ${esc(inp.plan_label)} (${esc(inp.site_address)})
      </text>
      <text x="${W / 2}" y="${H / 2 + 16}" text-anchor="middle" font-size="11" fill="#52635c">
        Live NSW Spatial Services cadastre &amp; watercourse map pending spatial lookup (${esc(drawingCode)}).
      </text>
    </svg>`;
  }

  const isAerial = options.backdropMode === "aerial" && Boolean(options.aerialDataUrl);
  const wholeVp = computeWholeLotViewport(spatial, { mapX, mapY, mapW, mapH });

  const coordsOf = (geom) => {
    if (!geom) return [];
    if (geom.type === "Polygon") return geom.coordinates;
    if (geom.type === "MultiPolygon") return geom.coordinates.flat();
    if (geom.type === "LineString") return [geom.coordinates];
    if (geom.type === "MultiLineString") return geom.coordinates;
    return [];
  };

  const subjRings = coordsOf(spatial.parcel_geojson.geometry);
  const scale = wholeVp.scalePxPerM;
  const proj = wholeVp.proj;

  const polyPath = (rings) =>
    rings
      .map((ring) =>
        ring
          .map(([lo, la], idx) => {
            const [x, y] = proj(lo, la);
            return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(" ") + " Z",
      )
      .join(" ");

  const linePath = (lines) =>
    lines
      .map((line) =>
        line
          .map(([lo, la], idx) => {
            const [x, y] = proj(lo, la);
            return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(" "),
      )
      .join(" ");

  // Neighbouring parcels (with collision spacing so narrow adjacent lots don't pile up or clash with legend/contours)
  let nbSvg = "";
  const placedNbPts = [];
  for (const nf of spatial.neighbour_parcels_geojson || []) {
    const rings = coordsOf(nf.geometry);
    if (!rings.length) continue;
    nbSvg += `<path d="${polyPath(rings)}" fill="${isAerial ? "none" : "#ffffff"}" stroke="${isAerial ? "rgba(255,255,255,0.58)" : "#94a3b8"}" stroke-width="0.95" />`;
    const r0 = rings[0];
    let sx = 0, sy = 0, minPx = Infinity, maxPx = -Infinity, minPy = Infinity, maxPy = -Infinity;
    for (const [lo, la] of r0) {
      sx += lo;
      sy += la;
      const [px0, py0] = proj(lo, la);
      if (px0 < minPx) minPx = px0;
      if (px0 > maxPx) maxPx = px0;
      if (py0 < minPy) minPy = py0;
      if (py0 > maxPy) maxPy = py0;
    }
    const [lx, ly] = proj(sx / r0.length, sy / r0.length);
    const polyPxW = maxPx - minPx;
    const polyPxH = maxPy - minPy;
    const inLegendZone = lx > mapX + mapW - 235 && ly < mapY + 135;
    const inScaleZone = lx < mapX + 195 && ly > mapY + mapH - 52;
    const inNorthZone = lx > mapX + mapW - 68 && ly > mapY + mapH - 76;
    const collides = placedNbPts.some(([px, py]) => Math.abs(lx - px) < 62 && Math.abs(ly - py) < 16);
    if (
      polyPxW >= 34 &&
      polyPxH >= 14 &&
      lx > mapX + 36 &&
      lx < mapX + mapW - 36 &&
      ly > mapY + 18 &&
      ly < mapY + mapH - 18 &&
      !inLegendZone &&
      !inScaleZone &&
      !inNorthZone &&
      !collides
    ) {
      const p = nf.properties || {};
      if (p.lotnumber || p.planlabel) {
        placedNbPts.push([lx, ly]);
        nbSvg += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="7.6" font-weight="600" fill="${isAerial ? "#ffffff" : "#475569"}" ${isAerial ? 'stroke="rgba(15,23,42,0.82)" stroke-width="2.2" paint-order="stroke"' : ""}>Lot ${esc(p.lotnumber || "")} ${esc(p.planlabel || "")}</text>`;
      }
    }
  }

  // Contours (index contours every 50 m drawn bolder + subtle elevation labels avoiding neighbour lot labels)
  let contSvg = "";
  const placedElevPts = [];
  for (const cf of spatial.contours_geojson || []) {
    const lines = coordsOf(cf.geometry);
    if (!lines.length) continue;
    const elev = Number(cf.properties?.elevation);
    const isIndex = Number.isFinite(elev) && elev % 50 === 0;
    const cStroke = isAerial ? (isIndex ? "rgba(253,230,138,0.86)" : "rgba(253,230,138,0.52)") : (isIndex ? "#a68a64" : "#cbb89d");
    contSvg += `<path d="${linePath(lines)}" fill="none" stroke="${cStroke}" stroke-width="${isIndex ? "1.2" : "0.75"}" opacity="0.88" />`;
    if (Number.isFinite(elev) && lines[0]?.length >= 2) {
      const midPt = lines[0][Math.floor(lines[0].length / 2)];
      const [ex, ey] = proj(midPt[0], midPt[1]);
      if (
        ex > mapX + 34 &&
        ex < mapX + mapW - 224 &&
        ey > mapY + 24 &&
        ey < mapY + mapH - 42 &&
        placedElevPts.every(([px, py]) => Math.hypot(ex - px, ey - py) > 58) &&
        placedNbPts.every(([px, py]) => Math.abs(ex - px) > 46 || Math.abs(ey - py) > 16)
      ) {
        placedElevPts.push([ex, ey]);
        contSvg += `<text x="${ex.toFixed(1)}" y="${ey.toFixed(1)}" text-anchor="middle" font-size="6.8" font-weight="${isIndex ? "800" : "600"}" fill="${isAerial ? "#fef08a" : "#7c5d3b"}" stroke="${isAerial ? "rgba(15,23,42,0.82)" : "#ffffff"}" stroke-width="2.2" paint-order="stroke">${Math.round(elev)}m</text>`;
      }
    }
  }

  // Watercourses + 40 m gully & 100 m perennial watercourse buffer halos
  const buf40StrokePx = Math.max(4, Math.min(55, 80 * scale));
  const buf100StrokePx = Math.max(8, Math.min(110, 200 * scale));
  let wcBuf100Svg = "", wcBufSvg = "", wcLineSvg = "";
  for (const wf of spatial.watercourses_geojson || []) {
    const lines = coordsOf(wf.geometry);
    if (!lines.length) continue;
    const d = linePath(lines);
    wcBuf100Svg += `<path d="${d}" fill="none" stroke="#bfdbfe" stroke-width="${buf100StrokePx.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.22" />`;
    wcBufSvg += `<path d="${d}" fill="none" stroke="#60a5fa" stroke-width="${buf40StrokePx.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.34" />`;
    wcLineSvg += `<path d="${d}" fill="none" stroke="#1d4ed8" stroke-width="1.8" stroke-linecap="round" />`;
  }
  for (const rf of spatial.roads_geojson || []) {
    const lines = coordsOf(rf.geometry);
    if (!lines.length) continue;
    const d = linePath(lines);
    wcLineSvg += `<path d="${d}" fill="none" stroke="rgba(15,23,42,0.85)" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" />`;
    wcLineSvg += `<path d="${d}" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-dasharray="6,4" stroke-linecap="round" />`;
  }

  // Detail Area Extent Indicator Box (high-contrast white-over-dark dashed border so it pops on aerial trees)
  const pinVp = computePinMapViewport(inp, spatial);
  let detailExtentSvg = "";
  let detailBoxRect = null;
  const hasDetailExtent = Boolean(pinVp);
  if (pinVp) {
    const [dx1, dy1] = proj(pinVp.viewMinLon, pinVp.viewMaxLat);
    const [dx2, dy2] = proj(pinVp.viewMaxLon, pinVp.viewMinLat);
    const dCx = (dx1 + dx2) / 2;
    const dCy = (dy1 + dy2) / 2;
    const dW = Math.max(26, Math.abs(dx2 - dx1));
    const dH = Math.max(20, Math.abs(dy2 - dy1));
    const bx = Math.max(mapX + 10, Math.min(mapX + mapW - dW - 10, dCx - dW / 2));
    const by = Math.max(mapY + 26, Math.min(mapY + mapH - dH - 22, dCy - dH / 2));
    detailBoxRect = { bx, by, dW, dH };
    const tagText = `DETAIL AREA — SEE ${detailCode}`;
    const tagW = tagText.length * 4.9 + 12;
    const tagX = Math.max(mapX + 8, Math.min(mapX + mapW - tagW - 8, bx + dW / 2 - tagW / 2));
    const tagY = by - 19 >= mapY + 10 ? by - 19 : by + dH + 4;
    detailExtentSvg = isAerial
      ? `
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${dW.toFixed(1)}" height="${dH.toFixed(1)}" rx="3" fill="rgba(15,23,42,0.16)" stroke="#0f172a" stroke-width="3.2" />
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${dW.toFixed(1)}" height="${dH.toFixed(1)}" rx="3" fill="none" stroke="#ffffff" stroke-width="1.7" stroke-dasharray="5,3" />
        <rect x="${tagX.toFixed(1)}" y="${tagY.toFixed(1)}" width="${tagW.toFixed(1)}" height="15" rx="3" fill="#0f172a" stroke="#ffffff" stroke-width="0.7" />
        <text x="${(tagX + tagW / 2).toFixed(1)}" y="${(tagY + 10.5).toFixed(1)}" text-anchor="middle" font-size="7.4" font-weight="800" fill="#ffffff">${esc(tagText)}</text>
      `
      : `
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${dW.toFixed(1)}" height="${dH.toFixed(1)}" rx="3" fill="rgba(15,23,42,0.08)" stroke="#0f172a" stroke-width="1.8" stroke-dasharray="5,3" />
        <rect x="${tagX.toFixed(1)}" y="${tagY.toFixed(1)}" width="${tagW.toFixed(1)}" height="15" rx="3" fill="#0f172a" />
        <text x="${(tagX + tagW / 2).toFixed(1)}" y="${(tagY + 10.5).toFixed(1)}" text-anchor="middle" font-size="7.4" font-weight="800" fill="#ffffff">${esc(tagText)}</text>
      `;
  }

  const legendW = 208;
  const legendX = mapX + mapW - legendW - 10;
  const legendY = mapY + 10;
  const legendH = hasDetailExtent ? 114 : 98;

  // Subject parcel + clean Subject Lot badge positioned clear of the Detail Area box
  const subjD = polyPath(subjRings);
  const [cxRaw, cyRaw] = proj(spatial.centroid_lon || wholeVp.midLon, spatial.centroid_lat || wholeVp.midLat);
  let subjPillX = cxRaw;
  let subjPillY = cyRaw;
  let showSubjPill = true;
  if (detailBoxRect) {
    const overlapsDetail =
      Math.abs(subjPillX - (detailBoxRect.bx + detailBoxRect.dW / 2)) < detailBoxRect.dW / 2 + 68 &&
      Math.abs(subjPillY - (detailBoxRect.by + detailBoxRect.dH / 2)) < detailBoxRect.dH / 2 + 26;
    if (overlapsDetail) {
      // Shift cleanly to right of detail box if room inside subject lot / map, otherwise hide pill
      const altX = detailBoxRect.bx + detailBoxRect.dW + 76;
      if (altX < mapX + mapW - 90) subjPillX = altX;
      else showSubjPill = false;
    }
  }
  const subjStrokeCol = isAerial ? "#facc15" : "#991b1b";
  const subjFillCol = isAerial ? "rgba(250,204,21,0.12)" : "#fecaca";
  const subjPillBorder = isAerial ? "#ca8a04" : "#991b1b";
  const subjPillText = isAerial ? "#1e293b" : "#7f1d1d";

  // Nice metric scale bar
  const targetM = (mapW / scale) * 0.22;
  const barM = [20, 50, 100, 200, 250, 500, 1000].reduce((a, b) => (Math.abs(b - targetM) < Math.abs(a - targetM) ? b : a));
  const barPx = barM * scale;
  const zoningStr = (spatial.land_zoning || []).join(", ") || "Verify LEP";

  const gisTitleText = `SITE LOCATION & ENVIRONMENTAL CONSTRAINTS MAP — ${inp.site_address || ""} (Lot ${inp.lot_number || ""} ${inp.plan_label || ""})`;
  const gisTitleFontSize = gisTitleText.length > 94 ? 10.0 : gisTitleText.length > 78 ? 11.2 : 12.8;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; font-family:Inter,sans-serif;">
    <defs>
      <clipPath id="gisClip"><rect x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" /></clipPath>
    </defs>

    <text x="${W / 2}" y="26" text-anchor="middle" font-size="${gisTitleFontSize}" font-weight="800" fill="#0d241b">
      ${esc(gisTitleText)}
    </text>

    <rect x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" fill="${isAerial ? "#1a2420" : "#f8fafc"}" stroke="#1e293b" stroke-width="1.4" />
    <g clip-path="url(#gisClip)">
      ${isAerial ? `<image href="${esc(options.aerialDataUrl)}" x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" preserveAspectRatio="none" />` : ""}
      ${nbSvg}
      ${contSvg}
      <path d="${subjD}" fill="${subjFillCol}" fill-opacity="${isAerial ? "1" : "0.52"}" stroke="${subjStrokeCol}" stroke-width="${isAerial ? "2.8" : "2.4"}" />
      ${wcBuf100Svg}
      ${wcBufSvg}
      ${wcLineSvg}
      ${showSubjPill ? `<rect x="${(subjPillX - 64).toFixed(1)}" y="${(subjPillY - 20).toFixed(1)}" width="128" height="40" rx="6" fill="rgba(255,255,255,0.92)" stroke="${subjPillBorder}" stroke-width="1.4" />
      <text x="${subjPillX.toFixed(1)}" y="${(subjPillY - 6).toFixed(1)}" text-anchor="middle" font-size="8.6" font-weight="800" fill="${subjPillBorder}">SUBJECT LOT</text>
      <text x="${subjPillX.toFixed(1)}" y="${(subjPillY + 6).toFixed(1)}" text-anchor="middle" font-size="9.0" font-weight="700" fill="${subjPillText}">Lot ${esc(inp.lot_number)} ${esc(inp.plan_label)}</text>
      <text x="${subjPillX.toFixed(1)}" y="${(subjPillY + 16).toFixed(1)}" text-anchor="middle" font-size="8.0" fill="#475569">(${(spatial.parcel_area_ha || inp.block_size_m2 / 10000).toFixed(2)} ha)</text>` : ""}
      ${detailExtentSvg}
    </g>

    <!-- Legend box (swatches dynamically match exact Aerial vs Vector map symbology) -->
    <rect x="${legendX}" y="${legendY}" width="${legendW}" height="${legendH}" rx="6" fill="rgba(255,255,255,0.95)" stroke="#cbd5e1" stroke-width="1" />
    <rect x="${legendX + 10}" y="${legendY + 10}" width="16" height="10" fill="${isAerial ? "rgba(250,204,21,0.30)" : "#fecaca"}" stroke="${isAerial ? "#eab308" : "#991b1b"}" stroke-width="2.0" />
    <text x="${legendX + 32}" y="${legendY + 19}" font-size="8.4" font-weight="700" fill="#1e293b">Subject Lot (${esc(inp.lot_number)}/${esc(inp.plan_label)})</text>
    <rect x="${legendX + 10}" y="${legendY + 26}" width="16" height="10" fill="${isAerial ? "#475569" : "#ffffff"}" stroke="${isAerial ? "#ffffff" : "#94a3b8"}" stroke-width="1" />
    <text x="${legendX + 32}" y="${legendY + 35}" font-size="8.4" fill="#1e293b">Adjoining Cadastre</text>
    <line x1="${legendX + 10}" y1="${legendY + 47}" x2="${legendX + 26}" y2="${legendY + 47}" stroke="#1d4ed8" stroke-width="2" />
    <text x="${legendX + 32}" y="${legendY + 51}" font-size="8.4" fill="#1e293b">Mapped Watercourse</text>
    <rect x="${legendX + 10}" y="${legendY + 59}" width="16" height="10" fill="#60a5fa" opacity="0.45" stroke="#2563eb" stroke-dasharray="2,2" />
    <text x="${legendX + 32}" y="${legendY + 68}" font-size="8.4" fill="#1e293b">40 m Gully / 100 m Stream Halo</text>
    <line x1="${legendX + 10}" y1="${legendY + 81}" x2="${legendX + 26}" y2="${legendY + 81}" stroke="${isAerial ? "#eab308" : "#a68a64"}" stroke-width="1.5" />
    <text x="${legendX + 32}" y="${legendY + 84}" font-size="8.4" fill="#1e293b">NSW Elevation Contours</text>
    ${hasDetailExtent ? `<rect x="${legendX + 10}" y="${legendY + 94}" width="16" height="10" fill="${isAerial ? "#1e293b" : "rgba(15,23,42,0.08)"}" stroke="${isAerial ? "#ffffff" : "#0f172a"}" stroke-width="1.4" stroke-dasharray="3,2" />
    <text x="${legendX + 32}" y="${legendY + 103}" font-size="8.4" font-weight="700" fill="#0f172a">Detail Plan (${esc(detailCode)})</text>` : ""}

    <!-- Scale bar (with crisp semi-opaque pill backing for aerial legibility) -->
    <g transform="translate(${mapX + 16}, ${mapY + mapH - 32})">
      <rect x="-8" y="-9" width="${(barPx + 28).toFixed(1)}" height="30" rx="5" fill="rgba(255,255,255,0.92)" stroke="#cbd5e1" stroke-width="0.9" />
      <rect x="0" y="6" width="${(barPx / 2).toFixed(1)}" height="8" fill="#1e293b" stroke="#1e293b" />
      <rect x="${(barPx / 2).toFixed(1)}" y="6" width="${(barPx / 2).toFixed(1)}" height="8" fill="#ffffff" stroke="#1e293b" />
      <text x="0" y="3" font-size="8.4" font-weight="700" fill="#0f172a">0</text>
      <text x="${(barPx / 2).toFixed(1)}" y="3" text-anchor="middle" font-size="8.4" font-weight="700" fill="#0f172a">${barM / 2}</text>
      <text x="${barPx.toFixed(1)}" y="3" text-anchor="middle" font-size="8.4" font-weight="700" fill="#0f172a">${barM} m</text>
    </g>

    <!-- North arrow (with crisp semi-opaque pill backing for aerial legibility) -->
    <g transform="translate(${mapX + mapW - 32}, ${mapY + mapH - 54})">
      <rect x="-15" y="-17" width="30" height="58" rx="6" fill="rgba(255,255,255,0.92)" stroke="#cbd5e1" stroke-width="0.9" />
      <line x1="0" y1="34" x2="0" y2="8" stroke="#0f172a" stroke-width="2.4" />
      <polygon points="0,0 -6,12 6,12" fill="#0f172a" />
      <text x="0" y="-4" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">N</text>
    </g>

    <!-- Formal Title Block Footer -->
    <rect x="${mapX}" y="468" width="${mapW}" height="74" fill="#f7f5ef" stroke="#143628" stroke-width="1.3" />
    <line x1="${mapX + 275}" y1="468" x2="${mapX + 275}" y2="542" stroke="#143628" stroke-width="0.9" />
    <line x1="${mapX + 520}" y1="468" x2="${mapX + 520}" y2="542" stroke="#143628" stroke-width="0.9" />

    <text x="${mapX + 10}" y="485" font-size="8.5" font-weight="800" fill="#143628">PROJECT &amp; SITE DETAILS</text>
    <text x="${mapX + 10}" y="502" font-size="8.5" fill="#1e293b">Site: ${esc(inp.site_address)}</text>
    <text x="${mapX + 10}" y="517" font-size="8.5" fill="#1e293b">Lot/DP: Lot ${esc(inp.lot_number)} ${esc(inp.plan_label)}  |  LGA: ${esc(inp.lga)}</text>
    <text x="${mapX + 10}" y="532" font-size="8.2" fill="#334155">Applicant: ${esc(inp.applicant_name)}  |  Zone: ${esc(zoningStr)}</text>

    <text x="${mapX + 285}" y="485" font-size="8.5" font-weight="800" fill="#143628">SPATIAL METADATA &amp; DATUM</text>
    <text x="${mapX + 285}" y="502" font-size="8.3" fill="#1e293b">Datum: GDA2020 / MGA Zone 56 (EPSG:7856)</text>
    <text x="${mapX + 285}" y="517" font-size="8.0" fill="#334155">Centroid: E ${Math.round(spatial.centroid_easting_mga56 || 0)}, N ${Math.round(spatial.centroid_northing_mga56 || 0)} (${spatial.boundary_edited ? "Boundary adjusted to DP" : "Cadastre indicative"})</text>
    <text x="${mapX + 285}" y="532" font-size="7.1" fill="#475569">${isAerial ? `${esc(options.aerialAttribution || "Powered by Esri (Esri, Maxar)")} | Cadastre: NSW Spatial` : "Source: NSW Spatial Services (CC BY 4.0) &amp; Planning Portal"}</text>

    <text x="${mapX + 530}" y="485" font-size="8.5" font-weight="800" fill="#143628">PREPARED BY</text>
    <text x="${mapX + 530}" y="502" font-size="8.3" fill="#1e293b">${esc(inp.consultant?.name || "Field To Forest")}</text>
    <text x="${mapX + 530}" y="517" font-size="8.3" fill="#1e293b">Ref: ${esc(inp.project_ref)}  |  Date: ${esc(inp.site_eval?.assessment_date || "")}</text>
    <text x="${mapX + 530}" y="532" font-size="8.3" font-weight="800" fill="#991b1b">Drawing: ${esc(drawingCode)}  |  ${esc(submissionLabel)}</text>
  </svg>`;
}

/** Point-to-segment orthogonal distance in local meters (fixes polygon-vertex-only setback error). */
function closestPointOnSegments(lon, lat, coordLists, mPerDegLon, mPerDegLat) {
  let best = null;
  for (const pts of coordLists) {
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const ax = (x1 - lon) * mPerDegLon;
      const ay = (y1 - lat) * mPerDegLat;
      const bx = (x2 - lon) * mPerDegLon;
      const by = (y2 - lat) * mPerDegLat;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 1e-9 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      const cx = ax + t * dx;
      const cy = ay + t * dy;
      const dM = Math.hypot(cx, cy);
      if (!best || dM < best.dM) {
        best = {
          lon: x1 + t * (x2 - x1),
          lat: y1 + t * (y2 - y1),
          dM,
        };
      }
    }
  }
  return best;
}

/** Local-cluster sanitary pipework builder (prevents cross-property pipe chains when multiple systems exist). */
function buildLocalSanitaryPipes(pinNodes, mPerDegLon, mPerDegLat) {
  const distM = (a, b) => Math.hypot((a.lon - b.lon) * mPerDegLon, (a.lat - b.lat) * mPerDegLat);
  const nearestOf = (from, allowedTypes, maxDistM, excludeSet = null) => {
    let best = null;
    let bestD = Infinity;
    for (const cand of pinNodes) {
      if (cand === from) continue;
      if (excludeSet && excludeSet.has(cand)) continue;
      if (!allowedTypes.includes(cand.pin.feature_type)) continue;
      const d = distM(from, cand);
      if (d <= maxDistM && d < bestD) {
        best = cand;
        bestD = d;
      }
    }
    return best;
  };

  const edges = [];
  const edgeKeys = new Set();
  const addEdge = (a, b, kind = "effluent") => {
    if (!a || !b || a === b) return;
    const k = `${Math.round(a.px)},${Math.round(a.py)}->${Math.round(b.px)},${Math.round(b.py)}`;
    const kRev = `${Math.round(b.px)},${Math.round(b.py)}->${Math.round(a.px)},${Math.round(a.py)}`;
    if (edgeKeys.has(k) || edgeKeys.has(kRev)) return;
    edgeKeys.add(k);
    edges.push({ a, b, kind });
  };

  const sources = pinNodes.filter((n) =>
    ["dwelling", "secondary_dwelling", "tourist_cabin", "commercial_kitchen"].includes(n.pin.feature_type),
  );
  for (const src of sources) {
    const ga = nearestOf(src, ["grease_arrestor"], 25);
    if (ga) {
      addEdge(src, ga, "sewer");
      continue;
    }
    const tank = nearestOf(src, ["septic_tank", "awts"], 68);
    if (tank) addEdge(src, tank, "sewer");
  }

  for (const ga of pinNodes.filter((n) => n.pin.feature_type === "grease_arrestor")) {
    const tank = nearestOf(ga, ["septic_tank", "awts"], 40);
    if (tank) addEdge(ga, tank, "sewer");
  }

  const reedBeds = pinNodes.filter((n) => n.pin.feature_type === "reed_bed");
  const chainedReedBeds = new Set();
  for (const tank of pinNodes.filter((n) => ["septic_tank", "awts"].includes(n.pin.feature_type))) {
    const rb = nearestOf(tank, ["reed_bed"], 55);
    if (rb) {
      addEdge(tank, rb, "effluent");
      const rb2 = nearestOf(rb, ["reed_bed"], 18, new Set([rb]));
      if (rb2 && !chainedReedBeds.has(rb2)) {
        addEdge(rb, rb2, "effluent");
        chainedReedBeds.add(rb);
        const downstream = nearestOf(rb2, ["distribution_box", "pump_well"], 45) || nearestOf(rb2, ["eta_bed"], 60);
        if (downstream) addEdge(rb2, downstream, "effluent");
      } else {
        const downstream = nearestOf(rb, ["distribution_box", "pump_well"], 45) || nearestOf(rb, ["eta_bed"], 60);
        if (downstream) addEdge(rb, downstream, "effluent");
      }
    } else {
      const db = nearestOf(tank, ["distribution_box", "pump_well"], 50);
      if (db) {
        addEdge(tank, db, "effluent");
      } else {
        const laa = nearestOf(tank, ["eta_bed"], 65);
        if (laa) addEdge(tank, laa, "effluent");
      }
    }
  }

  for (const rb of reedBeds) {
    if (chainedReedBeds.has(rb)) continue;
    const hasOut = edges.some((e) => e.a === rb);
    if (!hasOut) {
      const downstream = nearestOf(rb, ["distribution_box", "pump_well"], 45) || nearestOf(rb, ["eta_bed"], 60);
      if (downstream) addEdge(rb, downstream, "effluent");
    }
  }

  for (const junc of pinNodes.filter((n) => ["distribution_box", "pump_well"].includes(n.pin.feature_type))) {
    const laa = nearestOf(junc, ["eta_bed"], 65);
    if (laa) addEdge(junc, laa, "effluent");
  }

  return edges;
}

/** Shared core CAD engineering plan renderer for both OSSM-GIS-02 (Site Layout) and OSSM-GIS-03 (Zoomed Wastewater Detail). */
function renderCadAerialPlanCore(inp, spatial, vp, options = {}) {
  const drawingCode = options.drawingCode || "OSSM-GIS-02";
  const submissionLabel = options.submissionLabel || "S68 SUBMISSION";
  const isZoomedDetail = Boolean(options.isZoomedDetail);
  const W = 820, H = 560;
  const mapX = 24, mapY = 44, mapW = 582, mapH = 408;
  const legX = 616, legY = 44, legW = 180, legH = 408;

  const isAerial = options.backdropMode === "aerial" && Boolean(options.aerialDataUrl);
  const { proj, scalePxPerM: scale, midLat } = vp;
  const mPerDegLat = 111132;
  const mPerDegLon = 111320 * Math.cos((midLat * Math.PI) / 180);
  const model = options.model || null;
  const clipId = isZoomedDetail ? "wwDetailClip" : "pinDetailClip";
  const hatchEtaId = isZoomedDetail ? "cadEtaHatchD" : "cadEtaHatch";
  const hatchResId = isZoomedDetail ? "cadResHatchD" : "cadResHatch";
  const hatchRbId = isZoomedDetail ? "cadRbHatchD" : "cadRbHatch";
  const hatchIrrigId = isZoomedDetail ? "cadIrrigHatchD" : "cadIrrigHatch";

  const coordsOf = (geom) => {
    if (!geom) return [];
    if (geom.type === "Polygon") return geom.coordinates;
    if (geom.type === "MultiPolygon") return geom.coordinates.flat();
    if (geom.type === "LineString") return [geom.coordinates];
    if (geom.type === "MultiLineString") return geom.coordinates;
    return [];
  };
  const polyPath = (rings) =>
    rings
      .map((ring) =>
        ring
          .map(([lo, la], idx) => {
            const [x, y] = proj(lo, la);
            return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(" ") + " Z",
      )
      .join(" ");
  const linePath = (lines) =>
    lines
      .map((line) =>
        line
          .map(([lo, la], idx) => {
            const [x, y] = proj(lo, la);
            return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(" "),
      )
      .join(" ");

  // Subtle vector grid in clean vector mode
  let gridSvg = "";
  if (!isAerial) {
    const gridStepM = vp.targetWM > 160 ? 50 : vp.targetWM > 75 ? 20 : 10;
    const stepPx = gridStepM * scale;
    if (stepPx >= 24) {
      for (let gx = mapX + stepPx; gx < mapX + mapW - 4; gx += stepPx) {
        gridSvg += `<line x1="${gx.toFixed(1)}" y1="${mapY}" x2="${gx.toFixed(1)}" y2="${mapY + mapH}" stroke="#e2e8f0" stroke-width="0.6" />`;
      }
      for (let gy = mapY + stepPx; gy < mapY + mapH - 4; gy += stepPx) {
        gridSvg += `<line x1="${mapX}" y1="${gy.toFixed(1)}" x2="${mapX + mapW}" y2="${gy.toFixed(1)}" stroke="#e2e8f0" stroke-width="0.6" />`;
      }
    }
  }

  // Adjoining parcels, contours, watercourses & subject parcel boundary
  let nbSvg = "", contSvg = "", wcBuf100Svg = "", wcBufSvg = "", wcLineSvg = "", subjSvg = "";
  const pinPixels = vp.pins.map((item) => proj(item.lon, item.lat));
  if (spatial) {
    for (const nf of spatial.neighbour_parcels_geojson || []) {
      const rings = coordsOf(nf.geometry);
      if (rings.length) {
        nbSvg += `<path d="${polyPath(rings)}" fill="${isAerial ? "none" : "#ffffff"}" stroke="${isAerial ? "rgba(255,255,255,0.52)" : "#cbd5e1"}" stroke-width="0.95" />`;
      }
    }
    const placedDetailElevs = [];
    for (const cf of spatial.contours_geojson || []) {
      const lines = coordsOf(cf.geometry);
      if (!lines.length) continue;
      const elev = Number(cf.properties?.elevation);
      const isIndex = Number.isFinite(elev) && elev % 50 === 0;
      const strokeCol = isAerial
        ? (isIndex ? "rgba(253,230,138,0.82)" : "rgba(253,230,138,0.44)")
        : (isIndex ? "#a68a64" : "#cbb89d");
      contSvg += `<path d="${linePath(lines)}" fill="none" stroke="${strokeCol}" stroke-width="${isIndex ? "1.3" : "0.8"}" />`;
      if (Number.isFinite(elev)) {
        for (const line of lines) {
          if (line.length < 2) continue;
          const midPt = line[Math.floor(line.length / 2)];
          const [ex, ey] = proj(midPt[0], midPt[1]);
          if (
            ex > mapX + 26 &&
            ex < mapX + mapW - 26 &&
            ey > mapY + 20 &&
            ey < mapY + mapH - 42 &&
            placedDetailElevs.every(([px, py]) => Math.hypot(ex - px, ey - py) > 64) &&
            pinPixels.every(([ppx, ppy]) => Math.hypot(ex - ppx, ey - ppy) > 30)
          ) {
            placedDetailElevs.push([ex, ey]);
            contSvg += `<text x="${ex.toFixed(1)}" y="${ey.toFixed(1)}" text-anchor="middle" font-size="7.1" font-weight="700" fill="${isAerial ? "#fef08a" : "#7c5d3b"}" stroke="${isAerial ? "rgba(15,23,42,0.82)" : "#ffffff"}" stroke-width="2.4" paint-order="stroke">${Math.round(elev)}m</text>`;
            break;
          }
        }
      }
    }
    if (spatial.parcel_geojson?.geometry) {
      const subjRings = coordsOf(spatial.parcel_geojson.geometry);
      if (subjRings.length) {
        subjSvg = `<path d="${polyPath(subjRings)}" fill="${isAerial ? "rgba(250,204,21,0.06)" : "rgba(254,202,202,0.18)"}" stroke="${isAerial ? "#facc15" : "#991b1b"}" stroke-width="2.3" stroke-dasharray="7,3" />`;
      }
    }
    const buf40Px = Math.max(4, Math.min(260, 80 * scale));
    const buf100Px = Math.max(8, Math.min(520, 200 * scale));
    for (const wf of spatial.watercourses_geojson || []) {
      const lines = coordsOf(wf.geometry);
      if (!lines.length) continue;
      const d = linePath(lines);
      wcBuf100Svg += `<path d="${d}" fill="none" stroke="#93c5fd" stroke-width="${buf100Px.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity="${isAerial ? "0.13" : "0.18"}" />`;
      wcBufSvg += `<path d="${d}" fill="none" stroke="#38bdf8" stroke-width="${buf40Px.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity="${isAerial ? "0.20" : "0.26"}" />`;
      wcLineSvg += `<path d="${d}" fill="none" stroke="${isAerial ? "#38bdf8" : "#1d4ed8"}" stroke-width="2.1" stroke-linecap="round" />`;
    }
    for (const rf of spatial.roads_geojson || []) {
      const lines = coordsOf(rf.geometry);
      if (!lines.length) continue;
      const d = linePath(lines);
      const roadPxW = Math.max(5.5, 6.5 * scale);
      wcLineSvg += `<path d="${d}" fill="none" stroke="rgba(15,23,42,0.88)" stroke-width="${(roadPxW + 1.8).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />`;
      wcLineSvg += `<path d="${d}" fill="none" stroke="rgba(148,163,184,0.72)" stroke-width="${roadPxW.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />`;
      wcLineSvg += `<path d="${d}" fill="none" stroke="#facc15" stroke-width="1.3" stroke-dasharray="7,4" />`;
    }
  }

  // Determine active report layer filter (e.g. "ossm", "see", "secp", "vmp", "kpom" or custom includeLayers array)
  const inferredReport = drawingCode.startsWith("OSSM")
    ? "ossm"
    : drawingCode.startsWith("SEE")
      ? "see"
      : drawingCode.startsWith("SECP")
        ? "secp"
        : drawingCode.startsWith("VMP")
          ? "vmp"
          : drawingCode.startsWith("KPOM")
            ? "kpom"
            : "all";
  const activeFilter = options.includeLayers || options.reportFilter || inferredReport;
  const showContours = options.showContours !== false;
  const showWatercourses = options.showWatercourses !== false;
  const showCadastre = options.showCadastre !== false;

  // Filter pins by report layer & build projected feature nodes
  const filteredPins = vp.pins.filter((item) => itemMatchesReportFilter(item.pin, activeFilter));
  const pinNodes = filteredPins.map((item) => {
    const [px, py] = proj(item.lon, item.lat);
    return { ...item, px, py };
  });

  // Smart cell division when user placed multiple reed_bed pins in one cluster
  const reedBedNodes = pinNodes.filter((n) => n.pin.feature_type === "reed_bed");
  const totalModelRb = Math.max(1, Number(model?.recommended_reed_bed_count || 1));
  const isEtaLaa = (inp?.land_application_type || "eta_beds") === "eta_beds";

  let customZonesSvg = "";
  let customLinesSvg = "";
  let customDimsSvg = "";
  let cadLineworkSvg = "";
  let pipeRunsSvg = "";
  let setbackLinesSvg = "";
  let cadAnnotationsSvg = "";
  const presentCategories = new Set();
  const presentDrawingSubtypes = new Set();
  const placedBoxes = [
    { x1: mapX + 4, y1: mapY + mapH - 46, x2: mapX + 185, y2: mapY + mapH },
  ];

  // 0. Render Custom Drawn CAD Polygons, Polylines & Permanent Dimension Lines (filtered by report layer!)
  const filteredDrawings = (inp?.map_drawings || []).filter((d) => itemMatchesReportFilter(d, activeFilter));
  for (const drw of filteredDrawings) {
    const pts = (drw.coords || []).filter((c) => Array.isArray(c) && c.length >= 2);
    if (pts.length < 2) continue;
    const dSpec = MAP_DRAWING_SPECS[drw.subtype] || MAP_DRAWING_SPECS.custom_zone;
    presentDrawingSubtypes.add(drw.subtype || drw.kind);
    const pxPts = pts.map(([la, lo]) => proj(Number(lo), Number(la)));

    if (drw.kind === "polygon" && pxPts.length >= 3) {
      const pathD = pxPts.map(([x, y], idx) => `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ") + " Z";
      const fillCol = drw.fill || dSpec.fill || "rgba(34,197,94,0.25)";
      const strokeCol = drw.color || dSpec.color || "#22c55e";
      customZonesSvg += `<path d="${pathD}" fill="${fillCol}" stroke="rgba(15,23,42,0.72)" stroke-width="3.2" />`;
      customZonesSvg += `<path d="${pathD}" fill="none" stroke="${strokeCol}" stroke-width="1.8" stroke-dasharray="${dSpec.dash || "6,3"}" />`;
      const [cx, cy] = Array.isArray(drw.label_pos) && drw.label_pos.length >= 2
        ? proj(Number(drw.label_pos[1]), Number(drw.label_pos[0]))
        : [pxPts.reduce((s, p) => s + p[0], 0) / pxPts.length, pxPts.reduce((s, p) => s + p[1], 0) / pxPts.length];
      if (cx > mapX + 12 && cx < mapX + mapW - 12 && cy > mapY + 12 && cy < mapY + mapH - 12) {
        const areaM2 = Number(drw.area_m2 || 0);
        const areaTxt = areaM2 >= 10000 ? `${(areaM2 / 10000).toFixed(2)} ha` : areaM2 > 0 ? `${Math.round(areaM2).toLocaleString("en-AU")} m²` : "";
        const lbl = `${String(drw.label || dSpec.label).toUpperCase()}${areaTxt ? ` (${areaTxt})` : ""}`;
        const tw = lbl.length * 4.3 + 10;
        customZonesSvg += `
          <rect x="${(cx - tw / 2).toFixed(1)}" y="${(cy - 7.5).toFixed(1)}" width="${tw.toFixed(1)}" height="14.5" rx="3" fill="rgba(15,23,42,0.88)" stroke="${strokeCol}" stroke-width="0.9" />
          <text x="${cx.toFixed(1)}" y="${(cy + 2.4).toFixed(1)}" text-anchor="middle" font-size="6.8" font-weight="800" fill="#ffffff">${esc(lbl)}</text>
        `;
        placedBoxes.push({ x1: cx - tw / 2, y1: cy - 7.5, x2: cx + tw / 2, y2: cy + 7.5 });
      }
    } else if (drw.kind === "polyline") {
      const pathD = pxPts.map(([x, y], idx) => `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
      const strokeCol = drw.color || dSpec.color || "#e2e8f0";
      if (drw.subtype === "public_road") {
        // Render to-scale public road carriageway ribbon + golden dashed centreline
        const roadPxW = Math.max(6.5, (Number(drw.width_m || dSpec.widthM || 7.0)) * scale);
        customLinesSvg += `<path d="${pathD}" fill="none" stroke="rgba(15,23,42,0.9)" stroke-width="${(roadPxW + 2.2).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />`;
        customLinesSvg += `<path d="${pathD}" fill="none" stroke="rgba(148,163,184,0.78)" stroke-width="${roadPxW.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />`;
        customLinesSvg += `<path d="${pathD}" fill="none" stroke="#facc15" stroke-width="1.4" stroke-dasharray="8,5" />`;
      } else if (drw.subtype === "driveway") {
        // Render to-scale 4.0 m PBP 2019 carriageway width ribbon + dashed centerline
        const roadPxW = Math.max(5.5, (Number(drw.width_m || dSpec.widthM || 4.0)) * scale);
        customLinesSvg += `<path d="${pathD}" fill="none" stroke="rgba(15,23,42,0.8)" stroke-width="${(roadPxW + 2).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />`;
        customLinesSvg += `<path d="${pathD}" fill="none" stroke="rgba(226,232,240,0.72)" stroke-width="${roadPxW.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />`;
        customLinesSvg += `<path d="${pathD}" fill="none" stroke="#475569" stroke-width="1.1" stroke-dasharray="6,4" />`;
      } else {
        customLinesSvg += `<path d="${pathD}" fill="none" stroke="rgba(15,23,42,0.75)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" />`;
        customLinesSvg += `<path d="${pathD}" fill="none" stroke="${strokeCol}" stroke-width="2.0" stroke-dasharray="${dSpec.dash || "5,3"}" stroke-linecap="round" stroke-linejoin="round" />`;
      }
      // Midpoint label with length in metres (or user-dragged custom label position)
      const midIdx = Math.floor(pxPts.length / 2);
      const [lx, ly] = Array.isArray(drw.label_pos) && drw.label_pos.length >= 2
        ? proj(Number(drw.label_pos[1]), Number(drw.label_pos[0]))
        : pxPts.length === 2
          ? [(pxPts[0][0] + pxPts[1][0]) / 2, (pxPts[0][1] + pxPts[1][1]) / 2]
          : pxPts[midIdx];
      if (lx > mapX + 14 && lx < mapX + mapW - 14 && ly > mapY + 14 && ly < mapY + mapH - 14) {
        const lenTxt = drw.length_m ? ` (${Math.round(Number(drw.length_m))} m)` : "";
        const lbl = `${String(drw.label || dSpec.label).toUpperCase()}${lenTxt}`;
        const tw = lbl.length * 4.2 + 10;
        customLinesSvg += `
          <rect x="${(lx - tw / 2).toFixed(1)}" y="${(ly - 13).toFixed(1)}" width="${tw.toFixed(1)}" height="13.5" rx="2.5" fill="rgba(15,23,42,0.88)" stroke="${strokeCol}" stroke-width="0.85" />
          <text x="${lx.toFixed(1)}" y="${(ly - 3.6).toFixed(1)}" text-anchor="middle" font-size="6.5" font-weight="800" fill="#ffffff">${esc(lbl)}</text>
        `;
        placedBoxes.push({ x1: lx - tw / 2, y1: ly - 13, x2: lx + tw / 2, y2: ly + 0.5 });
      }
    } else if (drw.kind === "dimension") {
      const [x1, y1] = pxPts[0];
      const [x2, y2] = pxPts[pxPts.length - 1];
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len >= 6) {
        const nx = (-dy / len) * 5;
        const ny = (dx / len) * 5;
        const [mx, my] = Array.isArray(drw.label_pos) && drw.label_pos.length >= 2
          ? proj(Number(drw.label_pos[1]), Number(drw.label_pos[0]))
          : [(x1 + x2) / 2, (y1 + y2) / 2];
        const col = drw.color || "#facc15";
        const distStr = drw.length_m ? `${Number(drw.length_m) < 20 ? Number(drw.length_m).toFixed(1) : Math.round(Number(drw.length_m))} m` : "";
        const rawLbl = String(drw.label || "").trim();
        const hasMetresAlready = /\d+(?:\.\d+)?\s*m\b/i.test(rawLbl);
        const lbl = !rawLbl || rawLbl === "Measured Distance" ? distStr : (hasMetresAlready ? rawLbl : `${distStr} ${rawLbl}`.trim());
        const tw = lbl.length * 4.5 + 10;
        customDimsSvg += `
          <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(15,23,42,0.8)" stroke-width="3.2" />
          <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="1.6" stroke-dasharray="4,2" />
          <line x1="${(x1 - nx).toFixed(1)}" y1="${(y1 - ny).toFixed(1)}" x2="${(x1 + nx).toFixed(1)}" y2="${(y1 + ny).toFixed(1)}" stroke="${col}" stroke-width="1.8" />
          <line x1="${(x2 - nx).toFixed(1)}" y1="${(y2 - ny).toFixed(1)}" x2="${(x2 + nx).toFixed(1)}" y2="${(y2 + ny).toFixed(1)}" stroke="${col}" stroke-width="1.8" />
          <rect x="${(mx - tw / 2).toFixed(1)}" y="${(my - 7.5).toFixed(1)}" width="${tw.toFixed(1)}" height="14.5" rx="3" fill="rgba(15,23,42,0.92)" stroke="${col}" stroke-width="0.95" />
          <text x="${mx.toFixed(1)}" y="${(my + 2.4).toFixed(1)}" text-anchor="middle" font-size="7.0" font-weight="800" fill="#ffffff">${esc(lbl)}</text>
        `;
        placedBoxes.push({ x1: mx - tw / 2, y1: my - 7.5, x2: mx + tw / 2, y2: my + 7.5 });
      }
    }
  }

  // 1. Render TO-SCALE CAD LINE DRAWINGS for every feature (ZERO circular cartoon pins!)
  for (const node of pinNodes) {
    const { pin, px, py } = node;
    const ft = pin.feature_type;
    const rot = Number(pin.rotation_deg || 0);
    presentCategories.add(ft);

    if (ft === "eta_bed" || ft === "reserve_laa") {
      const isRes = ft === "reserve_laa";
      const tr = model?.trench_layout || {};
      if (isEtaLaa) {
        const nBeds = Math.max(1, Number(tr.number_of_trenches || 2));
        const bLenM = Number(pin.length_m || tr.trench_length_m || 12);
        const bWidM = Number(tr.trench_width_m || 2.0);
        const bSepM = Number(tr.trench_separation_m || 2.0);
        const bedPxL = Math.max(14, bLenM * scale);
        const bedPxW = Math.max(4.5, bWidM * scale);
        const sepPx = Math.max(2.5, bSepM * scale);
        const envPxW = nBeds * bedPxW + (nBeds - 1) * sepPx;
        const borderCol = isRes ? (isAerial ? "#fde047" : "#b45309") : (isAerial ? "#fecaca" : "#b91c1c");
        const outerCol = isRes ? "#f59e0b" : "#ef4444";
        const hatchUrl = isRes ? `url(#${hatchResId})` : `url(#${hatchEtaId})`;
        const dashAttr = isRes ? ' stroke-dasharray="5,3"' : "";

        let inner = "";
        inner += `<rect x="${(px - bedPxL / 2 - 2.5).toFixed(1)}" y="${(py - envPxW / 2 - 2.5).toFixed(1)}" width="${(bedPxL + 5).toFixed(1)}" height="${(envPxW + 5).toFixed(1)}" fill="none" stroke="${outerCol}" stroke-width="0.9" stroke-dasharray="3,2" opacity="0.75" />`;
        for (let b = 0; b < nBeds; b++) {
          const by = py - envPxW / 2 + b * (bedPxW + sepPx);
          inner += `<rect x="${(px - bedPxL / 2).toFixed(1)}" y="${by.toFixed(1)}" width="${bedPxL.toFixed(1)}" height="${bedPxW.toFixed(1)}" fill="${hatchUrl}" stroke="${borderCol}" stroke-width="${isZoomedDetail ? "1.8" : "1.4"}"${dashAttr} />`;
          if (!isRes) {
            inner += `<line x1="${(px - bedPxL / 2 + 2).toFixed(1)}" y1="${(by + bedPxW / 2).toFixed(1)}" x2="${(px + bedPxL / 2 - 2).toFixed(1)}" y2="${(by + bedPxW / 2).toFixed(1)}" stroke="${isAerial ? "#fef08a" : "#991b1b"}" stroke-width="${isZoomedDetail ? "1.3" : "0.95"}" stroke-dasharray="3,2" />`;
          }
        }
        if (!isRes) {
          if (nBeds > 1) {
            const firstMidY = py - envPxW / 2 + bedPxW / 2;
            const lastMidY = py + envPxW / 2 - bedPxW / 2;
            const hdrX = px - bedPxL / 2 - 3.5;
            inner += `<line x1="${hdrX.toFixed(1)}" y1="${firstMidY.toFixed(1)}" x2="${hdrX.toFixed(1)}" y2="${lastMidY.toFixed(1)}" stroke="#fb923c" stroke-width="2.0" />`;
            for (let b = 0; b < nBeds; b++) {
              const byMid = py - envPxW / 2 + b * (bedPxW + sepPx) + bedPxW / 2;
              inner += `<line x1="${hdrX.toFixed(1)}" y1="${byMid.toFixed(1)}" x2="${(px - bedPxL / 2).toFixed(1)}" y2="${byMid.toFixed(1)}" stroke="#fb923c" stroke-width="1.5" />`;
            }
          }
          const swaleY = py - envPxW / 2 - Math.max(7, 2.2 * scale);
          const swaleX1 = px - bedPxL / 2 - Math.max(8, 2.5 * scale);
          const swaleX2 = px + bedPxL / 2 + Math.max(8, 2.5 * scale);
          inner += `<line x1="${swaleX1.toFixed(1)}" y1="${swaleY.toFixed(1)}" x2="${swaleX2.toFixed(1)}" y2="${swaleY.toFixed(1)}" stroke="rgba(15,23,42,0.75)" stroke-width="3.6" />`;
          inner += `<line x1="${swaleX1.toFixed(1)}" y1="${swaleY.toFixed(1)}" x2="${swaleX2.toFixed(1)}" y2="${swaleY.toFixed(1)}" stroke="#38bdf8" stroke-width="1.9" stroke-dasharray="6,3" />`;
          if (isZoomedDetail) {
            const dimY = py + envPxW / 2 + 12;
            inner += `
              <line x1="${(px - bedPxL / 2).toFixed(1)}" y1="${dimY.toFixed(1)}" x2="${(px + bedPxL / 2).toFixed(1)}" y2="${dimY.toFixed(1)}" stroke="${isAerial ? "#ffffff" : "#0f172a"}" stroke-width="1.2" />
              <line x1="${(px - bedPxL / 2).toFixed(1)}" y1="${(dimY - 4).toFixed(1)}" x2="${(px - bedPxL / 2).toFixed(1)}" y2="${(dimY + 4).toFixed(1)}" stroke="${isAerial ? "#ffffff" : "#0f172a"}" stroke-width="1.2" />
              <line x1="${(px + bedPxL / 2).toFixed(1)}" y1="${(dimY - 4).toFixed(1)}" x2="${(px + bedPxL / 2).toFixed(1)}" y2="${(dimY + 4).toFixed(1)}" stroke="${isAerial ? "#ffffff" : "#0f172a"}" stroke-width="1.2" />
              <text x="${px.toFixed(1)}" y="${(dimY + 10).toFixed(1)}" text-anchor="middle" font-size="7.1" font-weight="800" fill="${isAerial ? "#ffffff" : "#0f172a"}" stroke="${isAerial ? "rgba(15,23,42,0.9)" : "#ffffff"}" stroke-width="2.6" paint-order="stroke">${nBeds} × ${bLenM.toFixed(1)} m × ${bWidM.toFixed(1)} m ETA BEDS (${bSepM.toFixed(1)} m SEP.)</text>
              <text x="${px.toFixed(1)}" y="${(swaleY - 4).toFixed(1)}" text-anchor="middle" font-size="6.5" font-weight="800" fill="${isAerial ? "#7dd3fc" : "#0369a1"}" stroke="${isAerial ? "rgba(15,23,42,0.9)" : "#ffffff"}" stroke-width="2.4" paint-order="stroke">UPSLOPE CATCH DRAIN</text>
            `;
          }
        } else if (isZoomedDetail) {
          inner += `<text x="${px.toFixed(1)}" y="${(py + envPxW / 2 + 11).toFixed(1)}" text-anchor="middle" font-size="7.0" font-weight="800" fill="#fde047" stroke="rgba(15,23,42,0.9)" stroke-width="2.4" paint-order="stroke">100% RESERVE LAA (${nBeds} × ${bLenM.toFixed(1)} m × ${bWidM.toFixed(1)} m)</text>`;
        }
        cadLineworkSvg += `<g transform="rotate(${rot.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)})">${inner}</g>`;
        node.footRadiusPx = Math.max(bedPxL, envPxW) / 2;
      } else {
        const areaM2 = Number(model?.recommended_laa_m2 || 200);
        const lM = Number(pin.length_m || Math.sqrt(areaM2 * 1.8));
        const wM = Number(pin.width_m || areaM2 / Math.max(4, lM));
        const fw = Math.max(16, lM * scale);
        const fh = Math.max(10, wM * scale);
        const strokeCol = isRes ? "#fde047" : "#e879f9";
        const fillUrl = isRes ? `url(#${hatchResId})` : `url(#${hatchIrrigId})`;
        let inner = `<rect x="${(px - fw / 2).toFixed(1)}" y="${(py - fh / 2).toFixed(1)}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" fill="${fillUrl}" stroke="${strokeCol}" stroke-width="1.8" stroke-dasharray="${isRes ? "5,3" : "none"}" />`;
        if (!isRes) {
          const swaleY = py - fh / 2 - Math.max(6, 2.0 * scale);
          inner += `<line x1="${(px - fw / 2 - 6).toFixed(1)}" y1="${swaleY.toFixed(1)}" x2="${(px + fw / 2 + 6).toFixed(1)}" y2="${swaleY.toFixed(1)}" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="6,3" />`;
          if (isZoomedDetail) {
            inner += `<text x="${px.toFixed(1)}" y="${(py + fh / 2 + 11).toFixed(1)}" text-anchor="middle" font-size="7.4" font-weight="800" fill="#f5d0fe" stroke="rgba(15,23,42,0.9)" stroke-width="2.5" paint-order="stroke">IRRIGATION LAA: ${Math.round(areaM2)} m² (${lM.toFixed(1)} m × ${wM.toFixed(1)} m)</text>`;
          }
        }
        cadLineworkSvg += `<g transform="rotate(${rot.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)})">${inner}</g>`;
        node.footRadiusPx = Math.max(fw, fh) / 2;
      }
    } else if (ft === "reed_bed") {
      const d = resolveReedBedDims(model, inp);
      const localNeighbors = reedBedNodes.filter(
        (other) => other !== node && Math.hypot((other.lon - node.lon) * mPerDegLon, (other.lat - node.lat) * mPerDegLat) <= 25,
      ).length;
      const nCells = Math.max(1, Math.round(totalModelRb / (localNeighbors + 1)));
      const cLenM = Number(d.length_m || 3.0);
      const cWidM = Number(d.width_m || 2.4);
      const cL = Math.max(isZoomedDetail ? 12 : 7, cLenM * scale);
      const cW = Math.max(isZoomedDetail ? 9 : 5.5, cWidM * scale);
      const cGap = Math.max(2, 0.45 * scale);
      const totL = nCells * cL + (nCells - 1) * cGap;
      let cellsInner = "";
      for (let c = 0; c < nCells; c++) {
        const cxCell = px - totL / 2 + c * (cL + cGap);
        cellsInner += `<rect x="${cxCell.toFixed(1)}" y="${(py - cW / 2).toFixed(1)}" width="${cL.toFixed(1)}" height="${cW.toFixed(1)}" fill="url(#${hatchRbId})" stroke="${isAerial ? "#86efac" : "#14532d"}" stroke-width="${isZoomedDetail ? "1.8" : "1.4"}" />`;
        if (cL >= 10) {
          cellsInner += `<line x1="${(cxCell + cL * 0.18).toFixed(1)}" y1="${(py - cW / 2 + 1).toFixed(1)}" x2="${(cxCell + cL * 0.18).toFixed(1)}" y2="${(py + cW / 2 - 1).toFixed(1)}" stroke="${isAerial ? "#dcfce7" : "#166534"}" stroke-width="0.8" stroke-dasharray="2,1" />`;
          cellsInner += `<line x1="${(cxCell + cL * 0.82).toFixed(1)}" y1="${(py - cW / 2 + 1).toFixed(1)}" x2="${(cxCell + cL * 0.82).toFixed(1)}" y2="${(py + cW / 2 - 1).toFixed(1)}" stroke="${isAerial ? "#dcfce7" : "#166534"}" stroke-width="0.8" stroke-dasharray="2,1" />`;
        }
      }
      const ctrlSz = isZoomedDetail ? 5.5 : 3.5;
      cellsInner += `<rect x="${(px + totL / 2 + 1.5).toFixed(1)}" y="${(py - ctrlSz / 2).toFixed(1)}" width="${ctrlSz}" height="${ctrlSz}" fill="#fef08a" stroke="#0f172a" stroke-width="0.9" />`;
      node.detailSpecSuffix = ` (${nCells} × ${cLenM.toFixed(1)}×${cWidM.toFixed(1)}m)`;
      cadLineworkSvg += `<g transform="rotate(${rot.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)})">${cellsInner}</g>`;
      node.footRadiusPx = Math.max(totL, cW) / 2;
    } else if (ft === "septic_tank" || ft === "awts" || ft === "composting_toilet") {
      const rPx = Math.max(isZoomedDetail ? 8.5 : 6.2, 1.25 * scale);
      const code = ft === "awts" ? "AWTS" : ft === "composting_toilet" ? "CT" : "ST";
      const fillCol = ft === "awts" ? "rgba(14,165,233,0.72)" : ft === "composting_toilet" ? "rgba(101,163,13,0.75)" : "rgba(180,83,9,0.78)";
      cadLineworkSvg += `
        <g transform="translate(${px.toFixed(1)}, ${py.toFixed(1)})">
          <circle cx="0" cy="0" r="${(rPx + 1.2).toFixed(1)}" fill="rgba(15,23,42,0.72)" />
          <circle cx="0" cy="0" r="${rPx.toFixed(1)}" fill="${fillCol}" stroke="#ffffff" stroke-width="1.5" />
          <line x1="${(-rPx * 0.72).toFixed(1)}" y1="0" x2="${(rPx * 0.72).toFixed(1)}" y2="0" stroke="rgba(255,255,255,0.65)" stroke-width="0.9" />
          <text x="0" y="2.4" text-anchor="middle" font-size="${rPx >= 8 ? "6.2" : "5.2"}" font-weight="900" fill="#ffffff">${code}</text>
        </g>
      `;
      node.footRadiusPx = rPx + 2;
    } else if (ft === "grease_arrestor" || ft === "distribution_box" || ft === "pump_well") {
      const sz = Math.max(isZoomedDetail ? 9 : 6.5, 1.3 * scale);
      const code = ft === "grease_arrestor" ? "GA" : ft === "pump_well" ? "PW" : "DB";
      const col = ft === "grease_arrestor" ? "#d97706" : "#0284c7";
      cadLineworkSvg += `
        <g transform="translate(${px.toFixed(1)}, ${py.toFixed(1)})">
          <rect x="${(-sz / 2).toFixed(1)}" y="${(-sz / 2).toFixed(1)}" width="${sz.toFixed(1)}" height="${sz.toFixed(1)}" fill="${col}" fill-opacity="0.82" stroke="#ffffff" stroke-width="1.3" />
          <text x="0" y="2.2" text-anchor="middle" font-size="5.2" font-weight="900" fill="#ffffff">${code}</text>
        </g>
      `;
      node.footRadiusPx = sz / 2 + 2;
    } else if (ft === "water_tank") {
      const rPx = Math.max(isZoomedDetail ? 7.5 : 5.2, 1.7 * scale);
      cadLineworkSvg += `
        <g transform="translate(${px.toFixed(1)}, ${py.toFixed(1)})">
          <circle cx="0" cy="0" r="${rPx.toFixed(1)}" fill="rgba(2,132,199,0.55)" stroke="#bae6fd" stroke-width="1.4" />
          <circle cx="0" cy="0" r="${(rPx * 0.55).toFixed(1)}" fill="none" stroke="#e0f2fe" stroke-width="0.7" />
        </g>
      `;
      node.footRadiusPx = rPx + 2;
    } else if (ft === "borehole") {
      const r = 5.2;
      cadLineworkSvg += `
        <g transform="translate(${px.toFixed(1)}, ${py.toFixed(1)})">
          <circle cx="0" cy="0" r="${r}" fill="#ffffff" stroke="#0f172a" stroke-width="1.4" />
          <path d="M0,0 L0,${-r} A${r},${r} 0 0,1 ${r},0 Z" fill="#0f172a" />
          <path d="M0,0 L0,${r} A${r},${r} 0 0,1 ${-r},0 Z" fill="#0f172a" />
        </g>
      `;
      node.footRadiusPx = r + 2;
    } else if (ft === "bore" || ft === "dam") {
      const r = ft === "dam" ? Math.max(7, 4 * scale) : 5.5;
      cadLineworkSvg += `
        <g transform="translate(${px.toFixed(1)}, ${py.toFixed(1)})">
          <circle cx="0" cy="0" r="${r.toFixed(1)}" fill="rgba(14,165,233,0.35)" stroke="#7dd3fc" stroke-width="1.4" stroke-dasharray="${ft === "dam" ? "4,2" : "none"}" />
          <circle cx="0" cy="0" r="2.1" fill="#ffffff" />
        </g>
      `;
      node.footRadiusPx = r + 2;
    } else if (ft === "rfs_water_tank") {
      // Dedicated PBP 2019 Static Water Supply (SWS) Tank — red/white fire symbol + exact lot-size volume
      const rPx = Math.max(isZoomedDetail ? 8.5 : 6.5, 1.9 * scale);
      const swsL = computePbpSwsVolumeL(inp?.block_size_m2 || spatial?.parcel_area_m2 || 10000);
      const swsK = `${Math.round(swsL / 1000)}kL`;
      cadLineworkSvg += `
        <g transform="translate(${px.toFixed(1)}, ${py.toFixed(1)})">
          <circle cx="0" cy="0" r="${(rPx + 1.4).toFixed(1)}" fill="rgba(15,23,42,0.8)" />
          <circle cx="0" cy="0" r="${rPx.toFixed(1)}" fill="#dc2626" stroke="#ffffff" stroke-width="1.6" />
          <circle cx="0" cy="0" r="${(rPx * 0.65).toFixed(1)}" fill="#ffffff" />
          <text x="0" y="2.0" text-anchor="middle" font-size="${rPx >= 8 ? "5.2" : "4.4"}" font-weight="900" fill="#b91c1c">${swsK}</text>
        </g>
      `;
      node.footRadiusPx = rPx + 2;
      if (!/\b\d+\s*k?l\b/i.test(String(pin.label || ""))) {
        node.detailSpecSuffix = ` (${swsK} SWS)`;
      }
    } else if (ft === "rfs_turning_circle") {
      // Exact to-scale PBP 2019 Appendix 3 12m diameter RFS Category 1 tanker turning area
      const diamM = Number(pin.length_m || 12.0);
      const rPx = Math.max(9, (diamM / 2) * scale);
      cadLineworkSvg += `
        <g transform="translate(${px.toFixed(1)}, ${py.toFixed(1)})">
          <circle cx="0" cy="0" r="${rPx.toFixed(1)}" fill="rgba(220,38,38,0.18)" stroke="rgba(15,23,42,0.8)" stroke-width="3.2" />
          <circle cx="0" cy="0" r="${rPx.toFixed(1)}" fill="none" stroke="#fef08a" stroke-width="1.8" stroke-dasharray="5,3" />
          <circle cx="0" cy="0" r="${(rPx * 0.42).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1.0" stroke-dasharray="3,2" />
          <text x="0" y="2.6" text-anchor="middle" font-size="${rPx >= 18 ? "7.2" : "5.8"}" font-weight="900" fill="#fef08a" stroke="rgba(15,23,42,0.9)" stroke-width="2.2" paint-order="stroke">${Math.round(diamM)}m Ø RFS</text>
        </g>
      `;
      node.footRadiusPx = rPx + 2;
    } else if (ft === "custom_label") {
      // Free-text map annotation pill (rendered cleanly in annotations pass without leader dot)
      node.footRadiusPx = 4;
    } else if (["dwelling", "secondary_dwelling", "tourist_cabin", "farm_shed", "commercial_kitchen"].includes(ft)) {
      // Actual to-scale rotated architectural building footprint rectangle with roof ridge line & DA status styling!
      const defDims = BUILDING_DEFAULT_DIMS[ft] || { lM: 12, wM: 8 };
      const bLenM = Number(pin.length_m || defDims.lM);
      const bWidM = Number(pin.width_m || defDims.wM);
      const bwPx = Math.max(isZoomedDetail ? 12 : 7, bLenM * scale);
      const bhPx = Math.max(isZoomedDetail ? 8 : 5, bWidM * scale);
      const daStatus = pin.da_status || "proposed";
      const fillCol = daStatus === "change_of_use"
        ? (isAerial ? "rgba(245,158,11,0.34)" : "rgba(245,158,11,0.22)")
        : daStatus === "existing_retained"
          ? (isAerial ? "rgba(148,163,184,0.22)" : "rgba(148,163,184,0.18)")
          : (isAerial ? "rgba(34,197,94,0.28)" : "rgba(15,23,42,0.14)");
      const strokeCol = daStatus === "change_of_use"
        ? "#fbbf24"
        : daStatus === "existing_retained"
          ? "#cbd5e1"
          : (isAerial ? "#ffffff" : "#0f172a");
      const dashStr = daStatus === "change_of_use" ? ' stroke-dasharray="4,2"' : daStatus === "existing_retained" ? ' stroke-dasharray="2.5,2.5"' : "";
      cadLineworkSvg += `
        <g transform="translate(${px.toFixed(1)}, ${py.toFixed(1)}) rotate(${rot.toFixed(1)})">
          <rect x="${(-bwPx / 2).toFixed(1)}" y="${(-bhPx / 2).toFixed(1)}" width="${bwPx.toFixed(1)}" height="${bhPx.toFixed(1)}" fill="${fillCol}" stroke="rgba(15,23,42,0.85)" stroke-width="2.8" />
          <rect x="${(-bwPx / 2).toFixed(1)}" y="${(-bhPx / 2).toFixed(1)}" width="${bwPx.toFixed(1)}" height="${bhPx.toFixed(1)}" fill="none" stroke="${strokeCol}" stroke-width="1.6"${dashStr} />
          <line x1="${(-bwPx / 2 + 1.5).toFixed(1)}" y1="0" x2="${(bwPx / 2 - 1.5).toFixed(1)}" y2="0" stroke="${strokeCol}" stroke-opacity="0.72" stroke-width="0.9" stroke-dasharray="3,2" />
        </g>
      `;
      node.footRadiusPx = Math.max(bwPx, bhPx) / 2 + 2;
      const statusTag = daStatus === "change_of_use" ? " [CoU]" : daStatus === "existing_retained" ? " [EX]" : "";
      if (isZoomedDetail || pin.length_m || pin.width_m || statusTag) {
        node.detailSpecSuffix = `${statusTag} (${bLenM.toFixed(0)}×${bWidM.toFixed(0)}m)`;
      }
    } else {
      const r = Math.max(5.5, 3.0 * scale);
      cadLineworkSvg += `
        <g transform="translate(${px.toFixed(1)}, ${py.toFixed(1)})">
          <circle cx="0" cy="0" r="${r.toFixed(1)}" fill="rgba(168,85,247,0.16)" stroke="#e9d5ff" stroke-width="1.2" stroke-dasharray="3,2" />
          <line x1="-3" y1="0" x2="3" y2="0" stroke="#ffffff" stroke-width="1.1" />
          <line x1="0" y1="-3" x2="0" y2="3" stroke="#ffffff" stroke-width="1.1" />
        </g>
      `;
      node.footRadiusPx = r + 2;
    }
  }

  // 2. Smart Local Sanitary Pipe Runs with directional flow chevrons
  const pipeEdges = buildLocalSanitaryPipes(pinNodes, mPerDegLon, mPerDegLat);
  for (const edge of pipeEdges) {
    const { a, b, kind } = edge;
    const strokeCol = kind === "sewer" ? (isAerial ? "#fde047" : "#b45309") : (isAerial ? "#fb923c" : "#dc2626");
    pipeRunsSvg += `<line x1="${a.px.toFixed(1)}" y1="${a.py.toFixed(1)}" x2="${b.px.toFixed(1)}" y2="${b.py.toFixed(1)}" stroke="rgba(15,23,42,0.72)" stroke-width="3.6" />`;
    pipeRunsSvg += `<line x1="${a.px.toFixed(1)}" y1="${a.py.toFixed(1)}" x2="${b.px.toFixed(1)}" y2="${b.py.toFixed(1)}" stroke="${strokeCol}" stroke-width="1.9" stroke-dasharray="${kind === "sewer" ? "5,2.5" : "7,3"}" />`;
    const segLen = Math.hypot(b.px - a.px, b.py - a.py);
    if (segLen >= 18) {
      const mx = (a.px + b.px) / 2;
      const my = (a.py + b.py) / 2;
      const ang = (Math.atan2(b.py - a.py, b.px - a.px) * 180) / Math.PI;
      pipeRunsSvg += `<polygon points="4.5,0 -3.5,-3.3 -2,0 -3.5,3.3" fill="${strokeCol}" stroke="#0f172a" stroke-width="0.7" transform="translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${ang.toFixed(1)})" />`;
    }
  }

  // 3. True Point-to-Segment Perpendicular Setback Callouts (reserve footprint centers so labels push cleanly outside beds/cells)
  for (const n of pinNodes) {
    if (WASTEWATER_FEATURE_TYPES.has(n.pin.feature_type) && (n.footRadiusPx || 0) >= 8) {
      const rr = Math.min(34, (n.footRadiusPx || 10) * (isZoomedDetail ? 0.95 : 0.65));
      placedBoxes.push({ x1: n.px - rr, y1: n.py - rr, x2: n.px + rr, y2: n.py + rr });
      if (isZoomedDetail && (n.pin.feature_type === "eta_bed" || n.pin.feature_type === "reserve_laa")) {
        placedBoxes.push({ x1: n.px - 95, y1: n.py + rr - 6, x2: n.px + 95, y2: n.py + rr + 30 });
        placedBoxes.push({ x1: n.px - 65, y1: n.py - rr - 24, x2: n.px + 65, y2: n.py - rr + 4 });
      }
    }
  }

  const laaNodes = pinNodes.filter((n) => n.pin.feature_type === "eta_bed");
  if (laaNodes.length && spatial) {
    const drawSetbackDim = (origin, target, labelPrefix, strokeCol) => {
      if (!target || target.dM < 1.5 || target.dM > 600) return;
      const [tx, ty] = proj(target.lon, target.lat);
      if (tx < mapX - 20 || tx > mapX + mapW + 20 || ty < mapY - 20 || ty > mapY + mapH + 20) return;
      const dx = tx - origin.px;
      const dy = ty - origin.py;
      const len = Math.hypot(dx, dy);
      if (len < 12) return;
      const nx = (-dy / len) * 4.5;
      const ny = (dx / len) * 4.5;
      // Pick cleanest position along setback segment (50%, 68%, 35%) avoiding wastewater footprints
      const txt = `${Math.round(target.dM)} m ${labelPrefix}`;
      const tw = txt.length * 4.6 + 10;
      let mx = (origin.px + tx) / 2;
      let my = (origin.py + ty) / 2;
      for (const frac of [0.64, 0.5, 0.74, 0.36]) {
        const cx = origin.px + dx * frac;
        const cy = origin.py + dy * frac;
        const cand = { x1: cx - tw / 2, y1: cy - 7.5, x2: cx + tw / 2, y2: cy + 7.5 };
        const hits = placedBoxes.some((b) => !(cand.x2 + 2 < b.x1 || cand.x1 - 2 > b.x2 || cand.y2 + 2 < b.y1 || cand.y1 - 2 > b.y2));
        if (!hits && cand.x1 > mapX + 6 && cand.x2 < mapX + mapW - 6 && cand.y1 > mapY + 6 && cand.y2 < mapY + mapH - 6) {
          mx = cx;
          my = cy;
          break;
        }
      }
      placedBoxes.push({ x1: mx - tw / 2, y1: my - 7.5, x2: mx + tw / 2, y2: my + 7.5 });
      setbackLinesSvg += `
        <line x1="${origin.px.toFixed(1)}" y1="${origin.py.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="rgba(15,23,42,0.72)" stroke-width="3.0" />
        <line x1="${origin.px.toFixed(1)}" y1="${origin.py.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${strokeCol}" stroke-width="1.5" stroke-dasharray="4,2.5" />
        <line x1="${(tx - nx).toFixed(1)}" y1="${(ty - ny).toFixed(1)}" x2="${(tx + nx).toFixed(1)}" y2="${(ty + ny).toFixed(1)}" stroke="${strokeCol}" stroke-width="1.6" />
        <rect x="${(mx - tw / 2).toFixed(1)}" y="${(my - 7.5).toFixed(1)}" width="${tw.toFixed(1)}" height="14.5" rx="3" fill="rgba(15,23,42,0.9)" stroke="${strokeCol}" stroke-width="0.9" />
        <text x="${mx.toFixed(1)}" y="${(my + 2.4).toFixed(1)}" text-anchor="middle" font-size="7.1" font-weight="800" fill="#ffffff">${esc(txt)}</text>
      `;
    };

    if (spatial.parcel_geojson?.geometry) {
      const rings = coordsOf(spatial.parcel_geojson.geometry);
      let bestOrigin = null, bestTarget = null;
      for (const laa of laaNodes) {
        const hit = closestPointOnSegments(laa.lon, laa.lat, rings, mPerDegLon, mPerDegLat);
        if (hit && (!bestTarget || hit.dM < bestTarget.dM)) {
          bestOrigin = laa;
          bestTarget = hit;
        }
      }
      if (bestOrigin && bestTarget) drawSetbackDim(bestOrigin, bestTarget, "to Boundary", "#facc15");
    }

    const wcLines = (spatial.watercourses_geojson || []).flatMap((w) => coordsOf(w.geometry));
    if (wcLines.length) {
      let bestOrigin = null, bestTarget = null;
      for (const laa of laaNodes) {
        const hit = closestPointOnSegments(laa.lon, laa.lat, wcLines, mPerDegLon, mPerDegLat);
        if (hit && (!bestTarget || hit.dM < bestTarget.dM)) {
          bestOrigin = laa;
          bestTarget = hit;
        }
      }
      if (bestOrigin && bestTarget) drawSetbackDim(bestOrigin, bestTarget, "to Creek", "#38bdf8");
    }
  }

  // 4. Clean Collision-Avoided Engineering Callout Leaders
  const calloutTargets = [];
  const usedIdx = new Set();
  for (let i = 0; i < pinNodes.length; i++) {
    if (usedIdx.has(i)) continue;
    const n = pinNodes[i];
    if (n.px < mapX + 6 || n.px > mapX + mapW - 6 || n.py < mapY + 6 || n.py > mapY + mapH - 6) continue;
    const rawLbl = String(n.pin.label || n.spec.label || n.pin.feature_type).trim().toUpperCase();
    let count = 1;
    let sumX = n.px, sumY = n.py;
    for (let j = i + 1; j < pinNodes.length; j++) {
      if (usedIdx.has(j)) continue;
      const m = pinNodes[j];
      const mLbl = String(m.pin.label || m.spec.label || m.pin.feature_type).trim().toUpperCase();
      if (m.pin.feature_type === n.pin.feature_type && mLbl === rawLbl && Math.hypot(m.px - n.px, m.py - n.py) <= 22) {
        usedIdx.add(j);
        count += 1;
        sumX += m.px;
        sumY += m.py;
      }
    }
    // Custom free-text map labels render directly centered at their placed point with high-contrast pill
    if (n.pin.feature_type === "custom_label") {
      const txt = String(n.pin.label || "LABEL").trim();
      const tw = txt.length * 4.8 + 14;
      const pillBg = isAerial ? "rgba(15,23,42,0.94)" : "rgba(255,255,255,0.96)";
      const pillStroke = isAerial ? "#facc15" : "#0f172a";
      const pillTxt = isAerial ? "#ffffff" : "#0f172a";
      cadAnnotationsSvg += `
        <rect x="${(n.px - tw / 2).toFixed(1)}" y="${(n.py - 8.2).toFixed(1)}" width="${tw.toFixed(1)}" height="16" rx="3.5" fill="${pillBg}" stroke="${pillStroke}" stroke-width="1.25" />
        <text x="${n.px.toFixed(1)}" y="${(n.py + 2.6).toFixed(1)}" text-anchor="middle" font-size="7.6" font-weight="800" fill="${pillTxt}">${esc(txt)}</text>
      `;
      placedBoxes.push({ x1: n.px - tw / 2, y1: n.py - 8.2, x2: n.px + tw / 2, y2: n.py + 8.2 });
      continue;
    }
    const accent =
      n.pin.feature_type === "eta_bed" ? "#fca5a5"
      : n.pin.feature_type === "reserve_laa" ? "#fde047"
      : n.pin.feature_type === "reed_bed" ? "#86efac"
      : ["rfs_water_tank", "rfs_turning_circle"].includes(n.pin.feature_type) ? "#fca5a5"
      : ["septic_tank", "awts", "grease_arrestor"].includes(n.pin.feature_type) ? "#fdba74"
      : ["water_tank", "bore", "dam"].includes(n.pin.feature_type) ? "#7dd3fc"
      : "#e2e8f0";
    const baseLabel = count > 1 ? `${rawLbl} (×${count})` : rawLbl;
    const richLabel = (isZoomedDetail || n.pin.feature_type === "rfs_water_tank") && n.detailSpecSuffix ? `${baseLabel}${n.detailSpecSuffix}` : baseLabel;
    // Skip redundant pill on zoomed ETA bed if inline CAD dimension label is already drawn directly beneath it
    if (isZoomedDetail && (n.pin.feature_type === "eta_bed" || n.pin.feature_type === "reserve_laa")) continue;
    calloutTargets.push({
      px: sumX / count,
      py: sumY / count,
      r: n.footRadiusPx || 8,
      label: richLabel,
      accent,
      priority: WASTEWATER_FEATURE_TYPES.has(n.pin.feature_type) ? 0 : 1,
    });
  }
  calloutTargets.sort((a, b) => a.priority - b.priority);

  const symbolBoxes = pinNodes
    .filter((n) => n.pin.feature_type !== "custom_label")
    .map((n) => {
      const rr = Math.max(8, Math.min(26, n.footRadiusPx || 9));
      return { x1: n.px - rr, y1: n.py - rr, x2: n.px + rr, y2: n.py + rr };
    });

  const overlapArea = (a, b, padX = 3, padY = 2) => {
    const ox = Math.min(a.x2 + padX, b.x2) - Math.max(a.x1 - padX, b.x1);
    const oy = Math.min(a.y2 + padY, b.y2) - Math.max(a.y1 - padY, b.y1);
    return ox > 0 && oy > 0 ? ox * oy : 0;
  };
  const overlapsLabels = (box) => placedBoxes.some((b) => overlapArea(box, b, 3, 2) > 0);
  const overlapsSymbols = (box) => symbolBoxes.some((b) => overlapArea(box, b, 2, 2) > 0);

  const candAngles = [-135, -45, 135, 45, -157.5, -22.5, 157.5, 22.5, -112.5, -67.5, 112.5, 67.5, -90, 90, 180, 0];
  for (const t of calloutTargets) {
    const maxLen = isZoomedDetail ? 28 : 22;
    const labelText = t.label.length > maxLen ? `${t.label.slice(0, maxLen - 1)}…` : t.label;
    const bw = labelText.length * 4.3 + 10;
    const bh = 13.5;
    let chosen = null;
    let bestFallback = null;
    let bestPenalty = Infinity;

    // Pass 1: avoid BOTH existing labels AND pin footprints
    for (const distMult of [1.0, 1.35, 1.75, 2.25, 2.85]) {
      const dist = Math.max(18, t.r + 12) * distMult;
      for (const deg of candAngles) {
        const rad = (deg * Math.PI) / 180;
        const cx = t.px + Math.cos(rad) * dist;
        const cy = t.py + Math.sin(rad) * dist;
        const bx1 = cx - bw / 2;
        const by1 = cy - bh / 2;
        const box = { x1: bx1, y1: by1, x2: bx1 + bw, y2: by1 + bh, cx, cy };
        if (box.x1 < mapX + 5 || box.x2 > mapX + mapW - 5 || box.y1 < mapY + 5 || box.y2 > mapY + mapH - 5) continue;
        const hitLbl = overlapsLabels(box);
        const hitSym = overlapsSymbols(box);
        if (!hitLbl && !hitSym) {
          chosen = box;
          break;
        }
        // Track best fallback (strongly penalise label-on-label overlap, lightly penalise symbol overlap & distance)
        const lblPen = placedBoxes.reduce((s, b) => s + overlapArea(box, b, 3, 2), 0) * 12;
        const symPen = symbolBoxes.reduce((s, b) => s + overlapArea(box, b, 1, 1), 0) * 1.5;
        const totalPen = lblPen + symPen + dist * 0.25;
        if (totalPen < bestPenalty) {
          bestPenalty = totalPen;
          bestFallback = box;
        }
      }
      if (chosen) break;
    }
    // Pass 2: if still not found, try wider ring avoiding labels at least
    if (!chosen) {
      for (const distMult of [3.5, 4.3]) {
        const dist = Math.max(18, t.r + 12) * distMult;
        for (const deg of candAngles) {
          const rad = (deg * Math.PI) / 180;
          const cx = t.px + Math.cos(rad) * dist;
          const cy = t.py + Math.sin(rad) * dist;
          const bx1 = cx - bw / 2;
          const by1 = cy - bh / 2;
          const box = { x1: bx1, y1: by1, x2: bx1 + bw, y2: by1 + bh, cx, cy };
          if (box.x1 < mapX + 5 || box.x2 > mapX + mapW - 5 || box.y1 < mapY + 5 || box.y2 > mapY + mapH - 5) continue;
          if (!overlapsLabels(box)) {
            chosen = box;
            break;
          }
        }
        if (chosen) break;
      }
    }
    if (!chosen) {
      if (bestFallback) {
        chosen = bestFallback;
      } else {
        const cx = Math.max(mapX + bw / 2 + 5, Math.min(mapX + mapW - bw / 2 - 5, t.px));
        const cy = Math.max(mapY + bh / 2 + 5, Math.min(mapY + mapH - bh / 2 - 5, t.py - t.r - 12));
        chosen = { x1: cx - bw / 2, y1: cy - bh / 2, x2: cx + bw / 2, y2: cy + bh / 2, cx, cy };
      }
    }
    placedBoxes.push(chosen);
    cadAnnotationsSvg += `
      <line x1="${t.px.toFixed(1)}" y1="${t.py.toFixed(1)}" x2="${chosen.cx.toFixed(1)}" y2="${chosen.cy.toFixed(1)}" stroke="rgba(15,23,42,0.85)" stroke-width="2.2" />
      <line x1="${t.px.toFixed(1)}" y1="${t.py.toFixed(1)}" x2="${chosen.cx.toFixed(1)}" y2="${chosen.cy.toFixed(1)}" stroke="${t.accent}" stroke-width="1.0" />
      <circle cx="${t.px.toFixed(1)}" cy="${t.py.toFixed(1)}" r="2.0" fill="${t.accent}" stroke="#0f172a" stroke-width="0.7" />
      <rect x="${chosen.x1.toFixed(1)}" y="${chosen.y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2.5" fill="rgba(15,23,42,0.88)" stroke="${t.accent}" stroke-width="0.85" />
      <text x="${chosen.cx.toFixed(1)}" y="${(chosen.cy + 2.5).toFixed(1)}" text-anchor="middle" font-size="6.8" font-weight="800" fill="#ffffff">${esc(labelText)}</text>
    `;
  }

  // Metric Scale Bar & approximate representative scale
  const targetBarM = (mapW / scale) * 0.24;
  const barM = [5, 10, 20, 25, 50, 100, 200].reduce((a, b) => (Math.abs(b - targetBarM) < Math.abs(a - targetBarM) ? b : a));
  const barPx = barM * scale;
  const approxScaleDenom = Math.max(100, Math.round((vp.targetWM / 0.165) / 50) * 50);

  // Genuine CAD Symbol & Linework Legend
  const cadLegendItems = [];
  if (presentCategories.has("eta_bed")) {
    cadLegendItems.push({
      swatch: isEtaLaa
        ? `<rect x="0" y="-4.5" width="18" height="9" fill="url(#${hatchEtaId})" stroke="#dc2626" stroke-width="1.3" />`
        : `<rect x="0" y="-4.5" width="18" height="9" fill="url(#${hatchIrrigId})" stroke="#c026d3" stroke-width="1.3" />`,
      label: isEtaLaa ? "Primary ETA Disposal Beds" : "Effluent Irrigation LAA",
    });
  }
  if (presentCategories.has("reserve_laa")) {
    cadLegendItems.push({
      swatch: `<rect x="0" y="-4.5" width="18" height="9" fill="url(#${hatchResId})" stroke="#d97706" stroke-width="1.2" stroke-dasharray="3,2" />`,
      label: "100% Reserve LAA",
    });
  }
  if (presentCategories.has("reed_bed")) {
    cadLegendItems.push({
      swatch: `<rect x="0" y="-4.5" width="8" height="9" fill="url(#${hatchRbId})" stroke="#15803d" stroke-width="1.2" /><rect x="10" y="-4.5" width="8" height="9" fill="url(#${hatchRbId})" stroke="#15803d" stroke-width="1.2" />`,
      label: "Subsurface Reed Bed Cells",
    });
  }
  if (presentCategories.has("septic_tank") || presentCategories.has("awts")) {
    const code = presentCategories.has("awts") ? "AWTS" : "ST";
    cadLegendItems.push({
      swatch: `<circle cx="9" cy="0" r="5.2" fill="#b45309" stroke="#0f172a" stroke-width="1" /><text x="9" y="2" text-anchor="middle" font-size="4.6" font-weight="900" fill="#fff">${code}</text>`,
      label: presentCategories.has("awts") ? "AWTS / Primary Tank" : "Septic Tank (Two-Chamber)",
    });
  }
  if (pipeEdges.length > 0) {
    cadLegendItems.push({
      swatch: `<line x1="0" y1="0" x2="18" y2="0" stroke="#ea580c" stroke-width="2" stroke-dasharray="4,2" /><polygon points="12,0 7,-2.6 8,0 7,2.6" fill="#ea580c" />`,
      label: "100 mm uPVC Effluent Line",
    });
  }
  if (presentCategories.has("eta_bed")) {
    cadLegendItems.push({
      swatch: `<line x1="0" y1="0" x2="18" y2="0" stroke="#0284c7" stroke-width="2" stroke-dasharray="5,2" />`,
      label: "Upslope Catch Drain Swale",
    });
  }
  if (["dwelling", "secondary_dwelling", "tourist_cabin", "farm_shed", "commercial_kitchen"].some((t) => presentCategories.has(t))) {
    cadLegendItems.push({
      swatch: `<rect x="4" y="-4.5" width="10" height="9" fill="rgba(15,23,42,0.08)" stroke="#0f172a" stroke-width="1.2" stroke-dasharray="2.5,1.5" /><circle cx="9" cy="0" r="1.8" fill="#0f172a" />`,
      label: "Existing / Proposed Building",
    });
  }
  if (presentCategories.has("rfs_water_tank")) {
    const swsK = Math.round(computePbpSwsVolumeL(inp?.block_size_m2 || spatial?.parcel_area_m2 || 10000) / 1000);
    cadLegendItems.push({
      swatch: `<circle cx="9" cy="0" r="5" fill="#dc2626" stroke="#0f172a" stroke-width="1" /><circle cx="9" cy="0" r="2.6" fill="#fff" />`,
      label: `RFS ${swsK}kL Static Water (SWS)`,
    });
  }
  if (presentCategories.has("rfs_turning_circle")) {
    cadLegendItems.push({
      swatch: `<circle cx="9" cy="0" r="5.2" fill="rgba(220,38,38,0.2)" stroke="#b91c1c" stroke-width="1.3" stroke-dasharray="2.5,1.5" />`,
      label: "RFS 12 m Ø Turning Area",
    });
  }
  if (presentDrawingSubtypes.has("driveway")) {
    cadLegendItems.push({
      swatch: `<line x1="0" y1="0" x2="18" y2="0" stroke="#475569" stroke-width="4.5" /><line x1="0" y1="0" x2="18" y2="0" stroke="#e2e8f0" stroke-width="2.5" stroke-dasharray="4,2" />`,
      label: "Access Road / Driveway",
    });
  }
  if (presentDrawingSubtypes.has("silt_fence")) {
    cadLegendItems.push({
      swatch: `<line x1="0" y1="0" x2="18" y2="0" stroke="#f97316" stroke-width="2.2" stroke-dasharray="3,2" />`,
      label: "Silt Fence (SD 6-8)",
    });
  }
  if (["earthworks_zone", "vmp_zone", "koala_offset_zone", "bio_buffer_zone", "apz_zone", "custom_zone"].some((k) => presentDrawingSubtypes.has(k))) {
    cadLegendItems.push({
      swatch: `<rect x="0" y="-4.5" width="18" height="9" fill="rgba(34,197,94,0.28)" stroke="#15803d" stroke-width="1.2" stroke-dasharray="3,2" />`,
      label: "Drawn Site / Buffer Zone",
    });
  }
  if (presentCategories.has("water_tank")) {
    cadLegendItems.push({
      swatch: `<circle cx="9" cy="0" r="4.8" fill="rgba(2,132,199,0.35)" stroke="#0284c7" stroke-width="1.3" /><circle cx="9" cy="0" r="2.3" fill="none" stroke="#0284c7" stroke-width="0.7" />`,
      label: "Rainwater Tank",
    });
  }
  if (presentCategories.has("borehole")) {
    cadLegendItems.push({
      swatch: `<circle cx="9" cy="0" r="4.5" fill="#fff" stroke="#0f172a" stroke-width="1.1" /><path d="M9,0 L9,-4.5 A4.5,4.5 0 0,1 13.5,0 Z" fill="#0f172a" /><path d="M9,0 L9,4.5 A4.5,4.5 0 0,1 4.5,0 Z" fill="#0f172a" />`,
      label: "Soil Borehole (BH)",
    });
  }
  cadLegendItems.push(
    { swatch: `<line x1="0" y1="0" x2="18" y2="0" stroke="${isAerial ? "#eab308" : "#991b1b"}" stroke-width="2.2" stroke-dasharray="4,2" />`, label: "Subject Lot Boundary" },
    { swatch: `<line x1="0" y1="0" x2="18" y2="0" stroke="#0284c7" stroke-width="2" />`, label: "Watercourse & 40m/100m" },
    { swatch: `<line x1="0" y1="0" x2="18" y2="0" stroke="${isAerial ? "#eab308" : "#a68a64"}" stroke-width="1.3" />`, label: "NSW Elevation Contours" },
  );

  const rowStep = cadLegendItems.length > 10 ? 18 : 21;
  let legRowsSvg = "";
  let curY = legY + 34;
  for (const item of cadLegendItems) {
    legRowsSvg += `
      <g transform="translate(${legX + 10}, ${curY})">${item.swatch}</g>
      <text x="${legX + 34}" y="${(curY + 2.8).toFixed(1)}" font-size="7.6" font-weight="600" fill="#1e293b">${esc(item.label)}</text>
    `;
    curY += rowStep;
  }

  let specBoxSvg = "";
  const showOssmSpecBox =
    drawingCode.startsWith("OSSM") ||
    activeFilter === "ossm" ||
    (Array.isArray(activeFilter) && activeFilter.includes("ossm"));
  if (model && showOssmSpecBox && curY + 72 < legY + legH - 64) {
    const tr = model.trench_layout || {};
    const rbDims = resolveReedBedDims(model, inp);
    const sy = curY + 6;
    const flowLpd = Math.round(model.total_flow_ld || model.daily_flow_l || 0);
    const specLines = [
      `Design Flow: ${flowLpd.toLocaleString("en-AU")} L/day`,
      isEtaLaa
        ? `ETA: ${tr.number_of_trenches || 1} × ${Number(tr.trench_length_m || 0).toFixed(1)}m × ${Number(tr.trench_width_m || 2).toFixed(1)}m`
        : `LAA: ${Math.round(model.recommended_laa_m2 || 0)} m² Irrigation`,
      (model.recommended_reed_bed_count || 0) > 0
        ? `Reed Bed: ${model.recommended_reed_bed_count} × ${Number(rbDims.length_m || 3).toFixed(1)}×${Number(rbDims.width_m || 2).toFixed(1)}m`
        : `Septic: ${Math.round(model.septic_tank_min_l || 3000)} L min`,
      `Reserve Area: 100% Provision`,
    ];
    specBoxSvg = `
      <line x1="${legX + 10}" y1="${sy}" x2="${legX + legW - 10}" y2="${sy}" stroke="#cbd5e1" stroke-width="1" />
      <text x="${legX + 10}" y="${sy + 13}" font-size="7.6" font-weight="800" fill="#143628">DESIGN SPECIFICATION</text>
      ${specLines.map((ln, idx) => `<text x="${legX + 10}" y="${sy + 26 + idx * 12}" font-size="7.3" fill="#334155">${esc(ln)}</text>`).join("")}
    `;
  }

  const backdropLabel = isAerial
    ? `${options.aerialAttribution || "Powered by Esri (Esri, Maxar)"} | Cadastre: NSW Spatial`
    : "Vector GIS Backdrop (NSW Spatial Services, CC BY 4.0)";
  const zoningStr = (spatial?.land_zoning || []).join(", ") || "Verify LEP";

  const titlePrefix = options.customTitle
    ? options.customTitle.toUpperCase()
    : isZoomedDetail
      ? "WASTEWATER TREATMENT & DISPOSAL DETAIL PLAN"
      : drawingCode.startsWith("SECP")
        ? "EROSION & SEDIMENT CONTROL SITE PLAN"
        : drawingCode.startsWith("VMP")
          ? "VEGETATION MANAGEMENT & RESTORATION PLAN"
          : drawingCode.startsWith("KPOM")
            ? "KOALA HABITAT & OFFSET SITE PLAN"
            : drawingCode.startsWith("SEE")
              ? "PROPOSED DEVELOPMENT SITE PLAN"
              : "SITE INFRASTRUCTURE & WASTEWATER LAYOUT PLAN";
  const detailTitleText = `${titlePrefix} — ${inp.site_address || ""} (Lot ${inp.lot_number || ""} ${inp.plan_label || ""})`;
  const detailTitleFontSize = detailTitleText.length > 96 ? 9.6 : detailTitleText.length > 82 ? 10.6 : 12.2;
  const clusterNote =
    isZoomedDetail && vp.clusterCount > 1
      ? `Primary system detail (1 of ${vp.clusterCount} site clusters — see OSSM-GIS-02)`
      : isZoomedDetail
        ? `To-scale CAD treatment & LAA plan (Approx. 1:${approxScaleDenom} @ A4)`
        : `To-scale CAD footprints & local pipework (Approx. 1:${approxScaleDenom} @ A4)`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; font-family:Inter,sans-serif;">
    <defs>
      <clipPath id="${clipId}"><rect x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" /></clipPath>
      <pattern id="${hatchEtaId}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" fill="${isAerial ? "rgba(220,38,38,0.42)" : "rgba(220,38,38,0.16)"}" />
        <line x1="0" y1="0" x2="0" y2="6" stroke="${isAerial ? "rgba(254,202,202,0.85)" : "rgba(185,28,28,0.75)"}" stroke-width="1.3" />
      </pattern>
      <pattern id="${hatchResId}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
        <rect width="6" height="6" fill="${isAerial ? "rgba(245,158,11,0.28)" : "rgba(245,158,11,0.14)"}" />
        <line x1="0" y1="0" x2="0" y2="6" stroke="${isAerial ? "rgba(253,224,71,0.85)" : "rgba(180,83,9,0.75)"}" stroke-width="1.2" />
      </pattern>
      <pattern id="${hatchRbId}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="5" height="5" fill="${isAerial ? "rgba(22,163,74,0.52)" : "rgba(21,128,61,0.22)"}" />
        <line x1="0" y1="0" x2="0" y2="5" stroke="${isAerial ? "rgba(187,247,208,0.8)" : "rgba(20,83,45,0.65)"}" stroke-width="1.1" />
      </pattern>
      <pattern id="${hatchIrrigId}" width="5" height="5" patternUnits="userSpaceOnUse">
        <rect width="5" height="5" fill="${isAerial ? "rgba(192,38,211,0.34)" : "rgba(192,38,211,0.16)"}" />
        <line x1="0" y1="2.5" x2="5" y2="2.5" stroke="${isAerial ? "rgba(245,208,254,0.85)" : "rgba(162,28,175,0.75)"}" stroke-width="1.0" />
      </pattern>
    </defs>

    <text x="${W / 2}" y="26" text-anchor="middle" font-size="${detailTitleFontSize}" font-weight="800" fill="#0d241b">
      ${esc(detailTitleText)}
    </text>

    <!-- Map Canvas -->
    <rect x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" fill="${isAerial ? "#1a2420" : "#f8fafc"}" stroke="#1e293b" stroke-width="1.4" />
    <g clip-path="url(#${clipId})">
      ${isAerial ? `<image href="${esc(options.aerialDataUrl)}" x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" preserveAspectRatio="none" />` : ""}
      ${gridSvg}
      ${showCadastre ? nbSvg : ""}
      ${showContours ? contSvg : ""}
      ${showCadastre ? subjSvg : ""}
      ${showWatercourses ? wcBuf100Svg : ""}
      ${showWatercourses ? wcBufSvg : ""}
      ${showWatercourses ? wcLineSvg : ""}
      ${customZonesSvg}
      ${customLinesSvg}
      ${pipeRunsSvg}
      ${cadLineworkSvg}
      ${setbackLinesSvg}
      ${customDimsSvg}
      ${cadAnnotationsSvg}
    </g>

    <!-- Scale bar (bottom-left with pill backing for aerial contrast) -->
    <g transform="translate(${mapX + 12}, ${mapY + mapH - 34})">
      <rect x="-6" y="-8" width="${(barPx + 24).toFixed(1)}" height="30" rx="5" fill="rgba(255,255,255,0.94)" stroke="#cbd5e1" stroke-width="0.8" />
      <rect x="0" y="8" width="${(barPx / 2).toFixed(1)}" height="7" fill="#0f172a" stroke="#0f172a" />
      <rect x="${(barPx / 2).toFixed(1)}" y="8" width="${(barPx / 2).toFixed(1)}" height="7" fill="#ffffff" stroke="#0f172a" />
      <text x="0" y="4" font-size="8.2" font-weight="700" fill="#0f172a">0</text>
      <text x="${(barPx / 2).toFixed(1)}" y="4" text-anchor="middle" font-size="8.2" font-weight="700" fill="#0f172a">${barM / 2}</text>
      <text x="${barPx.toFixed(1)}" y="4" text-anchor="middle" font-size="8.2" font-weight="700" fill="#0f172a">${barM} m</text>
    </g>

    <!-- Dedicated Right-Hand CAD Symbol Legend Panel -->
    <rect x="${legX}" y="${legY}" width="${legW}" height="${legH}" rx="6" fill="#f8fafc" stroke="#1e293b" stroke-width="1.2" />
    <rect x="${legX}" y="${legY}" width="${legW}" height="22" rx="5" fill="#143628" />
    <text x="${legX + legW / 2}" y="${legY + 14.5}" text-anchor="middle" font-size="8.6" font-weight="800" fill="#ffffff">${isZoomedDetail ? `DETAIL LEGEND (~1:${approxScaleDenom})` : "CAD SYMBOL LEGEND"}</text>

    ${legRowsSvg}
    ${specBoxSvg}

    <!-- North Arrow inside Legend -->
    <g transform="translate(${legX + legW / 2}, ${legY + legH - 42})">
      <line x1="0" y1="26" x2="0" y2="6" stroke="#0f172a" stroke-width="2.2" />
      <polygon points="0,-2 -5,9 5,9" fill="#0f172a" />
      <text x="0" y="-6" text-anchor="middle" font-size="10" font-weight="800" fill="#0f172a">N</text>
      <text x="0" y="36" text-anchor="middle" font-size="7.0" fill="#475569">Span: ~${Math.round(vp.targetWM)} m × ${Math.round(vp.targetHM)} m</text>
    </g>

    <!-- Formal Title Block Footer -->
    <rect x="${mapX}" y="468" width="${W - 48}" height="74" fill="#f7f5ef" stroke="#143628" stroke-width="1.3" />
    <line x1="${mapX + 286}" y1="468" x2="${mapX + 286}" y2="542" stroke="#143628" stroke-width="0.9" />
    <line x1="${mapX + 544}" y1="468" x2="${mapX + 544}" y2="542" stroke="#143628" stroke-width="0.9" />

    <text x="${mapX + 10}" y="485" font-size="8.5" font-weight="800" fill="#143628">${isZoomedDetail ? "WASTEWATER DETAIL EXTENT" : "SITE PLAN EXTENT"}</text>
    <text x="${mapX + 10}" y="502" font-size="8.5" fill="#1e293b">Site: ${esc(inp.site_address)}</text>
    <text x="${mapX + 10}" y="517" font-size="8.5" fill="#1e293b">Lot/DP: Lot ${esc(inp.lot_number)} ${esc(inp.plan_label)}  |  Zone: ${esc(zoningStr)}</text>
    <text x="${mapX + 10}" y="532" font-size="7.8" fill="#334155">${esc(clusterNote)}</text>

    <text x="${mapX + 296}" y="485" font-size="8.5" font-weight="800" fill="#143628">PROJECTION &amp; BACKDROP</text>
    <text x="${mapX + 296}" y="502" font-size="8.2" fill="#1e293b">Datum: GDA2020 / MGA Zone 56 (EPSG:7856)</text>
    <text x="${mapX + 296}" y="517" font-size="7.9" fill="#334155">Window: ~${Math.round(vp.targetWM)} m × ${Math.round(vp.targetHM)} m (${spatial?.boundary_edited ? "Boundary adjusted to DP" : "Cadastre indicative"})</text>
    <text x="${mapX + 296}" y="532" font-size="7.0" fill="#475569">${esc(backdropLabel)}</text>

    <text x="${mapX + 554}" y="485" font-size="8.5" font-weight="800" fill="#143628">PREPARED BY</text>
    <text x="${mapX + 554}" y="502" font-size="8.3" fill="#1e293b">${esc(inp.consultant?.name || "Field To Forest")}</text>
    <text x="${mapX + 554}" y="517" font-size="8.3" fill="#1e293b">Ref: ${esc(inp.project_ref)}  |  Date: ${esc(inp.site_eval?.assessment_date || "")}</text>
    <text x="${mapX + 554}" y="532" font-size="8.3" font-weight="800" fill="#991b1b">Drawing: ${esc(drawingCode)}  |  ${esc(submissionLabel)}</text>
  </svg>`;
}

/** 6b. To-Scale CAD Site Infrastructure & Wastewater Layout Plan (Drawing OSSM-GIS-02 / SEE-GIS-02) */
export function renderGisPinDetailMapSvg(inp, spatial, options = {}) {
  const drawingCode = options.drawingCode || "OSSM-GIS-02";
  const inferredReport = drawingCode.startsWith("OSSM")
    ? "ossm"
    : drawingCode.startsWith("SEE")
      ? "see"
      : drawingCode.startsWith("SECP")
        ? "secp"
        : drawingCode.startsWith("VMP")
          ? "vmp"
          : drawingCode.startsWith("KPOM")
            ? "kpom"
            : "all";
  const W = 820, H = 560;
  const vp = computePinMapViewport(inp, spatial, { reportFilter: options.reportFilter || inferredReport });
  if (!vp) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#f8fafc; border:1px solid #cbd5e1; font-family:Inter,sans-serif;">
      <text x="${W / 2}" y="${H / 2 - 10}" text-anchor="middle" font-size="13.5" font-weight="800" fill="#143628">
        SITE INFRASTRUCTURE &amp; WASTEWATER LAYOUT PLAN (${esc(drawingCode)})
      </text>
      <text x="${W / 2}" y="${H / 2 + 16}" text-anchor="middle" font-size="10.5" fill="#52635c">
        Place one or more pins on the Interactive Map Studio to generate this to-scale CAD site plan.
      </text>
    </svg>`;
  }
  return renderCadAerialPlanCore(inp, spatial, vp, { ...options, isZoomedDetail: false });
}

/** 6c. Zoomed To-Scale Wastewater Treatment & Disposal Detail Plan (Drawing OSSM-GIS-03, ~1:250–1:450 over Aerial) */
export function renderWastewaterDetailPlanSvg(inp, spatial, options = {}) {
  const drawingCode = options.drawingCode || "OSSM-GIS-03";
  const W = 820, H = 560;
  const vp = computeWastewaterDetailViewport(inp, spatial);
  if (!vp) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#f8fafc; border:1px solid #cbd5e1; font-family:Inter,sans-serif;">
      <text x="${W / 2}" y="${H / 2 - 10}" text-anchor="middle" font-size="13.5" font-weight="800" fill="#143628">
        WASTEWATER TREATMENT &amp; DISPOSAL DETAIL PLAN (${esc(drawingCode)})
      </text>
      <text x="${W / 2}" y="${H / 2 + 16}" text-anchor="middle" font-size="10.5" fill="#52635c">
        Place a Septic Tank, Reed Bed, or ETA Bed pin on the GIS map to generate this zoomed 1:250–1:450 CAD detail plan.
      </text>
    </svg>`;
  }
  return renderCadAerialPlanCore(inp, spatial, vp, { ...options, drawingCode, isZoomedDetail: true });
}

/** 6d. Phase 2 Saved Custom Plan Sheet Renderer (renders any user-captured map viewport, layer selection & title) */
export function renderCustomPlanViewSvg(inp, spatial, planView, options = {}) {
  const drawingCode = planView?.drawing_code || options.drawingCode || "CUSTOM-GIS-01";
  const W = 820, H = 560;
  const vp = computeCustomBoundsViewport(inp, planView?.bounds);
  if (!vp) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#f8fafc; border:1px solid #cbd5e1; font-family:Inter,sans-serif;">
      <text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="13" font-weight="700" fill="#475569">
        Custom plan sheet bounds not set (${esc(drawingCode)}).
      </text>
    </svg>`;
  }
  const isTightZoom = vp.targetWM <= 130;
  return renderCadAerialPlanCore(inp, spatial, vp, {
    ...options,
    drawingCode,
    submissionLabel: planView?.report_type === "ossm" ? "S68 SUBMISSION" : "DA SUBMISSION",
    customTitle: planView?.title || "CUSTOM SITE PLAN",
    includeLayers: planView?.include_layers?.length ? planView.include_layers : undefined,
    reportFilter: planView?.report_type || "all",
    showContours: planView?.show_contours !== false,
    showWatercourses: planView?.show_watercourses !== false,
    showCadastre: planView?.show_cadastre !== false,
    isZoomedDetail: isTightZoom,
  });
}
