/**
 * Parametric Site & Building Schedule Engine (Single Source of Truth)
 * Derives Front/Side/Rear setbacks (from Public Roads + Parcel Boundary),
 * DA-only GFA, Max Height, Storeys, Car Parking (Lismore DCP Ch. 7),
 * Est. Vehicle Movements/Day (TfNSW), Materials, Existing Structures,
 * RFS 70 m Hose-Reach & 40 m Waterfront checks, plus cross-report sync
 * payloads for SEE, OSSM, SECP/SWMP, VMP, and KPoM.
 */

import { wgs84ToMga56 } from "./lismore-engine.js?v=601dcd16";
import { BUILDING_DEFAULT_DIMS } from "./diagrams.js?v=601dcd16";

export const BUILDING_PIN_TYPES = new Set([
  "dwelling",
  "secondary_dwelling",
  "tourist_cabin",
  "farm_shed",
  "commercial_kitchen",
]);

export const CHANGE_OF_USE_LABELS = {
  "": "Change of Use (General)",
  shed_to_dwelling: "Change of Use — Existing Shed/Bldg → Dwelling",
  shed_to_food_processing: "Change of Use — Existing Shed/Bales → Food Processing / Farm-Gate",
  dwelling_to_cabin: "Change of Use — Existing Building → Farm-Stay / Tourist Cabin",
  commercial_change_of_use: "Commercial / Rural Change of Use",
  custom: "Custom Change of Use",
};

export const DA_STATUS_LABELS = {
  proposed: "Proposed (New)",
  change_of_use: "Change of Use",
  existing_retained: "Existing (Not in DA)",
};

function pointToSegDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function minDistPointsToSegments(points, segments) {
  let best = Infinity;
  for (const [px, py] of points) {
    for (const [ax, ay, bx, by] of segments) {
      const d = pointToSegDist(px, py, ax, ay, bx, by);
      if (d < best) best = d;
    }
  }
  return Number.isFinite(best) ? best : null;
}

function extractMgaLinesFromGeoJson(features) {
  const segs = [];
  for (const f of features || []) {
    const g = f?.geometry;
    if (!g) continue;
    const lines = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
    for (const line of lines) {
      const mga = (line || []).map(([lon, lat]) => wgs84ToMga56(Number(lon), Number(lat)));
      for (let i = 1; i < mga.length; i++) {
        segs.push([mga[i - 1][0], mga[i - 1][1], mga[i][0], mga[i][1]]);
      }
    }
  }
  return segs;
}

function extractParcelOuterRingMga(spatial) {
  const g = spatial?.parcel_geojson?.geometry;
  if (!g) return [];
  const ring = g.type === "Polygon" ? g.coordinates?.[0] : g.type === "MultiPolygon" ? g.coordinates?.[0]?.[0] : null;
  if (!Array.isArray(ring) || ring.length < 3) return [];
  const pts = ring.map(([lon, lat]) => wgs84ToMga56(Number(lon), Number(lat)));
  // Ensure closed
  const last = pts[pts.length - 1];
  if (Math.hypot(pts[0][0] - last[0], pts[0][1] - last[1]) > 0.1) pts.push([...pts[0]]);
  return pts;
}

/**
 * Classifies each parcel boundary segment as "front" (road frontage), "rear" (opposite road), or "side".
 * Uses drawn `public_road` polylines first, then live NSW `spatial.roads_geojson`, then driveway exit edge fallback.
 */
export function classifyParcelEdges(assessment, spatial) {
  const ring = extractParcelOuterRingMga(spatial);
  if (ring.length < 4) {
    return { edges: [], frontEdges: [], sideEdges: [], rearEdges: [], roadInfo: { hasRoad: false, roadName: null, roadClass: "local", surface: null } };
  }

  // Gather public road segments (drawn public_road + NSW roads_geojson)
  const drawnRoads = (assessment?.map_drawings || []).filter((d) => d?.subtype === "public_road" && Array.isArray(d.coords) && d.coords.length >= 2);
  const roadSegs = [];
  let roadName = null;
  let roadClass = "local";
  let roadSurface = null;

  for (const dr of drawnRoads) {
    if (!roadName && dr.label && dr.label !== "Public Road Frontage") roadName = dr.label;
    const mga = dr.coords.map(([lat, lon]) => wgs84ToMga56(Number(lon), Number(lat)));
    for (let i = 1; i < mga.length; i++) {
      roadSegs.push([mga[i - 1][0], mga[i - 1][1], mga[i][0], mga[i][1]]);
    }
  }

  const nswRoads = spatial?.roads_geojson || [];
  let closestNswRoad = null;
  let closestNswDist = Infinity;
  const ringMidX = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const ringMidY = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  for (const rf of nswRoads) {
    const segs = extractMgaLinesFromGeoJson([rf]);
    for (const s of segs) {
      roadSegs.push(s);
      const d = pointToSegDist(ringMidX, ringMidY, s[0], s[1], s[2], s[3]);
      if (d < closestNswDist) {
        closestNswDist = d;
        closestNswRoad = rf.properties || {};
      }
    }
  }
  if (closestNswRoad) {
    if (!roadName && closestNswRoad.road_name) roadName = String(closestNswRoad.road_name);
    if (closestNswRoad.road_class === "regional_rms") roadClass = "regional_rms";
    if (closestNswRoad.surface) roadSurface = String(closestNswRoad.surface);
  }

  // Fallback: driveway endpoints near boundary if no public road layer exists
  const drivewaySegs = [];
  if (!roadSegs.length) {
    for (const dr of (assessment?.map_drawings || []).filter((d) => d?.subtype === "driveway" && Array.isArray(d.coords) && d.coords.length >= 2)) {
      const mga = dr.coords.map(([lat, lon]) => wgs84ToMga56(Number(lon), Number(lat)));
      for (let i = 1; i < mga.length; i++) {
        drivewaySegs.push([mga[i - 1][0], mga[i - 1][1], mga[i][0], mga[i][1]]);
      }
    }
  }

  // Build candidate boundary edges
  const edges = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1.0) continue;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    // Outward-ish normal vector (unit) pointing away from parcel centroid
    let nx = -(by - ay) / len;
    let ny = (bx - ax) / len;
    if ((mx - ringMidX) * nx + (my - ringMidY) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const roadDist = roadSegs.length
      ? (minDistPointsToSegments([[mx, my]], roadSegs) ?? Infinity)
      : Infinity;
    const dwDist = drivewaySegs.length
      ? minDistPointsToSegments([[mx, my]], drivewaySegs) ?? Infinity
      : Infinity;
    edges.push({ seg: [ax, ay, bx, by], mx, my, len, nx, ny, roadDist, dwDist, role: "side" });
  }

  if (!edges.length) {
    return { edges: [], frontEdges: [], sideEdges: [], rearEdges: [], roadInfo: { hasRoad: roadSegs.length > 0, roadName, roadClass, surface: roadSurface } };
  }

  // Pick front edge(s): closest to public road (within minRoadDist + 18 m, capped at 55 m), or driveway exit edge
  let frontRefEdge = null;
  if (roadSegs.length) {
    const minRd = Math.min(...edges.map((e) => e.roadDist));
    if (minRd <= 65) {
      for (const e of edges) {
        if (e.roadDist <= Math.max(25, minRd + 18)) {
          e.role = "front";
          if (!frontRefEdge || e.len > frontRefEdge.len) frontRefEdge = e;
        }
      }
    }
  } else if (drivewaySegs.length) {
    const minDw = Math.min(...edges.map((e) => e.dwDist));
    if (minDw <= 20) {
      const hit = edges.find((e) => e.dwDist === minDw);
      if (hit) {
        hit.role = "front";
        frontRefEdge = hit;
      }
    }
  }

  // Pick rear edge(s): opposite normal (dot < -0.5) relative to frontRefEdge
  if (frontRefEdge) {
    for (const e of edges) {
      if (e.role === "front") continue;
      const dot = e.nx * frontRefEdge.nx + e.ny * frontRefEdge.ny;
      if (dot < -0.5) e.role = "rear";
    }
  }

  const frontEdges = edges.filter((e) => e.role === "front").map((e) => e.seg);
  const rearEdges = edges.filter((e) => e.role === "rear").map((e) => e.seg);
  const sideEdges = edges.filter((e) => e.role === "side").map((e) => e.seg);

  return {
    edges,
    frontEdges,
    sideEdges,
    rearEdges,
    roadInfo: { hasRoad: roadSegs.length > 0, roadName, roadClass, surface: roadSurface },
  };
}

/** Resolve normalised rich metadata for any building pin (with smart defaults for legacy pins). */
export function resolveBuildingMeta(pin) {
  const ft = pin.feature_type;
  const dims = BUILDING_DEFAULT_DIMS[ft] || { lM: 10, wM: 7 };
  const lengthM = Number(pin.length_m || dims.lM);
  const widthM = Number(pin.width_m || dims.wM);
  const storeys = Math.max(1, Math.min(4, Number(pin.storeys || 1)));
  const rawLbl = String(pin.label || "");

  let daStatus = pin.da_status;
  if (!daStatus) {
    if (/change\s+of\s+use|\bcou\b/i.test(rawLbl)) daStatus = "change_of_use";
    else if (/\bexisting\b|\(ex\)/i.test(rawLbl)) daStatus = "existing_retained";
    else daStatus = "proposed";
  }

  const defaultBeds = ft === "dwelling" ? 3 : ft === "secondary_dwelling" ? 2 : ft === "tourist_cabin" ? 1 : 0;
  const bedrooms = pin.bedrooms != null && pin.bedrooms !== ""
    ? Math.max(0, Number(pin.bedrooms))
    : defaultBeds;

  const defaultHeight = ft === "dwelling" ? 5.5 : ft === "tourist_cabin" || ft === "secondary_dwelling" ? 4.2 : 4.5;
  const heightM = pin.building_height_m != null && pin.building_height_m !== ""
    ? Number(pin.building_height_m)
    : defaultHeight;

  const footprintM2 = Math.round(lengthM * widthM * 10) / 10;
  const gfaM2 = pin.gfa_override_m2 != null && pin.gfa_override_m2 !== "" && Number(pin.gfa_override_m2) > 0
    ? Number(pin.gfa_override_m2)
    : Math.round(footprintM2 * storeys * 10) / 10;

  let couType = pin.change_of_use_type || "";
  if (daStatus === "change_of_use" && !couType) {
    if (ft === "dwelling" || ft === "secondary_dwelling") couType = "shed_to_dwelling";
    else if (ft === "commercial_kitchen") couType = "shed_to_food_processing";
    else if (ft === "tourist_cabin") couType = "dwelling_to_cabin";
    else couType = "commercial_change_of_use";
  }

  return {
    feature_type: ft,
    label: rawLbl || ft,
    da_status: daStatus,
    in_da: daStatus !== "existing_retained",
    change_of_use_type: couType,
    change_of_use_custom: String(pin.change_of_use_custom || "").trim(),
    bedrooms,
    storeys,
    building_height_m: heightM,
    length_m: lengthM,
    width_m: widthM,
    footprint_m2: footprintM2,
    gfa_m2: gfaM2,
    materials_colours: String(pin.materials_colours || "").trim(),
  };
}

function getPinMga(pin) {
  if (pin?.latitude != null && pin?.longitude != null) {
    return wgs84ToMga56(Number(pin.longitude), Number(pin.latitude));
  }
  if (pin?.easting_mga56 != null && pin?.northing_mga56 != null) {
    return [Number(pin.easting_mga56), Number(pin.northing_mga56)];
  }
  return null;
}

function getBuildingCornersMga(pin, meta) {
  const c = getPinMga(pin);
  if (!c) return [];
  const [cx, cy] = c;
  const hl = meta.length_m / 2;
  const hw = meta.width_m / 2;
  const rad = ((Number(pin.rotation_deg || 0)) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Note: rotation_deg is screen-clockwise (y down), so on MGA (y north/up) we invert sin on y
  return [
    [-hl, -hw],
    [hl, -hw],
    [hl, hw],
    [-hl, hw],
  ].map(([dx, dy]) => [cx + dx * cos - dy * sin, cy - (dx * sin + dy * cos)]);
}

/**
 * Computes the complete Parametric Site & Building Schedule from the Unified Map + Report Maps.
 * Read by SEE Step 1, Setup Step 2, OSSM, SECP, VMP, KPoM, and Gemini AI context.
 */
export function computeUnifiedSiteMetrics(assessment, spatial) {
  const pins = assessment?.field_pins || [];
  const drawings = assessment?.map_drawings || [];
  const { edges, frontEdges, sideEdges, rearEdges, roadInfo } = classifyParcelEdges(assessment, spatial);
  const allBoundarySegs = edges.map((e) => e.seg);
  const watercourseSegs = extractMgaLinesFromGeoJson(spatial?.watercourses_geojson || []);

  const rfsTankCoords = pins
    .filter((p) => p?.feature_type === "rfs_water_tank")
    .map((p) => getPinMga(p))
    .filter(Boolean);

  const buildings = [];
  pins.forEach((pin, pinIdx) => {
    if (!pin || !BUILDING_PIN_TYPES.has(pin.feature_type)) return;
    const meta = resolveBuildingMeta(pin);
    const corners = getBuildingCornersMga(pin, meta);
    const frontM = frontEdges.length && corners.length ? minDistPointsToSegments(corners, frontEdges) : null;
    const sideM = sideEdges.length && corners.length ? minDistPointsToSegments(corners, sideEdges) : null;
    const rearM = rearEdges.length && corners.length ? minDistPointsToSegments(corners, rearEdges) : null;
    const anyBoundM = allBoundarySegs.length && corners.length ? minDistPointsToSegments(corners, allBoundarySegs) : null;
    const waterM = watercourseSegs.length && corners.length ? minDistPointsToSegments(corners, watercourseSegs) : null;

    // Furthest corner distance to nearest RFS SWS water tank (for PBP 2019 70 m hose-reach compliance)
    let rfsFarCornerM = null;
    if (rfsTankCoords.length && corners.length) {
      let bestTankMaxCorner = Infinity;
      for (const [tx, ty] of rfsTankCoords) {
        const furthestCorner = Math.max(...corners.map(([x, y]) => Math.hypot(x - tx, y - ty)));
        if (furthestCorner < bestTankMaxCorner) bestTankMaxCorner = furthestCorner;
      }
      if (Number.isFinite(bestTankMaxCorner)) rfsFarCornerM = Math.round(bestTankMaxCorner * 10) / 10;
    }

    buildings.push({
      pinIdx,
      ...meta,
      front_setback_m: frontM != null ? Math.round(frontM * 10) / 10 : null,
      side_setback_m: sideM != null ? Math.round(sideM * 10) / 10 : (frontM == null && anyBoundM != null ? Math.round(anyBoundM * 10) / 10 : null),
      rear_setback_m: rearM != null ? Math.round(rearM * 10) / 10 : null,
      nearest_boundary_m: anyBoundM != null ? Math.round(anyBoundM * 10) / 10 : null,
      watercourse_dist_m: waterM != null ? Math.round(waterM * 10) / 10 : null,
      rfs_hose_reach_m: rfsFarCornerM,
      within_rfs_70m: rfsFarCornerM != null ? rfsFarCornerM <= 70.0 : null,
    });
  });

  const daBuildings = buildings.filter((b) => b.in_da);
  const existingOnly = buildings.filter((b) => !b.in_da);
  const proposedOnly = buildings.filter((b) => b.da_status === "proposed");

  const sumBy = (arr, fn) => Math.round(arr.reduce((s, x) => s + fn(x), 0) * 10) / 10;
  const minNonNull = (arr) => {
    const vals = arr.filter((v) => v != null && Number.isFinite(v));
    return vals.length ? Math.round(Math.min(...vals) * 10) / 10 : null;
  };

  const totalDaGfaM2 = sumBy(daBuildings, (b) => b.gfa_m2);
  const existingExcludedGfaM2 = sumBy(existingOnly, (b) => b.gfa_m2);
  const totalSiteGfaM2 = Math.round((totalDaGfaM2 + existingExcludedGfaM2) * 10) / 10;
  const maxHeightM = daBuildings.length ? Math.max(...daBuildings.map((b) => b.building_height_m)) : null;
  const maxStoreys = daBuildings.length ? Math.max(...daBuildings.map((b) => b.storeys)) : null;

  // Lismore DCP Part A Ch. 7 Car Parking & TfNSW Vehicle Movements/Day
  let reqParking = 0;
  let estVehPerDay = 0;
  let maxCabinGuests = 0;
  let totalDaBedrooms = 0;
  const inferredDevTypes = new Set();
  const inferredCustomTypes = [];
  const dwellingCount = daBuildings.filter((b) => b.feature_type === "dwelling" || b.feature_type === "secondary_dwelling").length;

  for (const b of daBuildings) {
    totalDaBedrooms += b.bedrooms;
    if (b.da_status === "change_of_use") {
      if (b.change_of_use_type === "shed_to_dwelling") inferredDevTypes.add("change_of_use_dwelling");
      else if (b.change_of_use_type === "shed_to_food_processing") inferredDevTypes.add("farm_gate_food_processing");
      else if (b.change_of_use_type === "dwelling_to_cabin") inferredDevTypes.add("agritourism_farm_stay");
      else inferredDevTypes.add("commercial_change_of_use");
      if (b.change_of_use_custom) inferredCustomTypes.push(b.change_of_use_custom);
    } else {
      if (b.feature_type === "dwelling") inferredDevTypes.add(dwellingCount >= 2 ? "detached_dual_occupancy_ru1" : "dwelling_house");
      else if (b.feature_type === "secondary_dwelling") inferredDevTypes.add("detached_dual_occupancy_ru1");
      else if (b.feature_type === "tourist_cabin") inferredDevTypes.add("agritourism_farm_stay");
      else if (b.feature_type === "commercial_kitchen") inferredDevTypes.add("farm_gate_food_processing");
      else if (b.feature_type === "farm_shed") inferredDevTypes.add("shed_outbuilding");
    }

    if (b.feature_type === "dwelling") {
      reqParking += 2;
      estVehPerDay += 7;
    } else if (b.feature_type === "secondary_dwelling") {
      reqParking += 1;
      estVehPerDay += 4;
    } else if (b.feature_type === "tourist_cabin") {
      reqParking += b.bedrooms >= 2 ? 2 : 1;
      estVehPerDay += 3;
      maxCabinGuests += Math.max(2, b.bedrooms * 2);
    } else if (b.feature_type === "commercial_kitchen") {
      reqParking += Math.max(2, Math.ceil(b.gfa_m2 / 40));
      estVehPerDay += 6;
    } else if (b.feature_type === "farm_shed") {
      reqParking += 0;
      estVehPerDay += 1;
    }
  }

  // Materials & Existing Structures summaries
  const matParts = daBuildings
    .filter((b) => b.materials_colours)
    .map((b) => `${b.label}: ${b.materials_colours}`);
  const materialsSummary = matParts.length ? matParts.join("; ") : null;

  const existingParts = buildings
    .filter((b) => b.da_status === "existing_retained" || b.da_status === "change_of_use")
    .map((b) => `${b.label} (${b.gfa_m2} m² — ${b.da_status === "change_of_use" ? "proposed change of use" : "existing retained, not part of DA"})`);
  const existingStructuresSummary = existingParts.length
    ? `Existing structures on lot: ${existingParts.join("; ")}.`
    : null;

  // Driveway, RFS Turning, 70 m Hose Reach, 40 m Waterfront
  const driveways = drawings.filter((d) => d?.subtype === "driveway");
  const drivewayLengthM = Math.round(driveways.reduce((s, d) => s + Number(d.length_m || 0), 0));
  const drivewayWidthM = driveways.length ? Number(driveways[0].width_m || 4.0) : 4.0;
  const hasRfsTurning = pins.some((p) => p?.feature_type === "rfs_turning_circle");
  const rfs70mAllCovered = daBuildings.length > 0 && rfsTankCoords.length > 0
    ? daBuildings.every((b) => b.within_rfs_70m === true)
    : null;
  const rfs70mFailures = daBuildings.filter((b) => b.within_rfs_70m === false);

  const minWaterToDaBldgs = minNonNull(daBuildings.map((b) => b.watercourse_dist_m));
  let minWaterToDriveway = null;
  if (watercourseSegs.length && driveways.length) {
    const dwPts = driveways.flatMap((d) => (d.coords || []).map(([lat, lon]) => wgs84ToMga56(Number(lon), Number(lat))));
    const wd = minDistPointsToSegments(dwPts, watercourseSegs);
    if (wd != null) minWaterToDriveway = Math.round(wd * 10) / 10;
  }
  const nearestWaterToWorksM = minNonNull([minWaterToDaBldgs, minWaterToDriveway]);
  const worksWithin40mWaterfront = nearestWaterToWorksM != null && nearestWaterToWorksM < 40.0;

  // SECP Disturbed Area: prefer drawn earthworks_zone polygons; else Proposed-only footprints + driveway * 1.35
  const earthZones = drawings.filter((d) => d?.subtype === "earthworks_zone");
  const drawnEarthM2 = Math.round(earthZones.reduce((s, d) => s + Number(d.area_m2 || 0), 0));
  const proposedFootprintM2 = sumBy(proposedOnly, (b) => b.footprint_m2);
  const estDisturbedRaw = proposedFootprintM2 * 1.45 + drivewayLengthM * drivewayWidthM;
  const estimatedDisturbedM2 = drawnEarthM2 > 0
    ? drawnEarthM2
    : estDisturbedRaw > 0
      ? Math.max(100, Math.round(estDisturbedRaw / 25) * 25)
      : null;

  const siltFenceLengthM = Math.round(drawings.filter((d) => d?.subtype === "silt_fence").reduce((s, d) => s + Number(d.length_m || 0), 0));
  const swaleLengthM = Math.round(drawings.filter((d) => d?.subtype === "diversion_swale").reduce((s, d) => s + Number(d.length_m || 0), 0));

  // VMP Zones & APZ Guardrail
  const vmpDrawings = drawings.filter((d) => d?.subtype === "vmp_zone" || d?.subtype === "bio_buffer_zone");
  const apzDrawings = drawings.filter((d) => d?.subtype === "apz_zone");
  const exclusionFenceM = Math.round(drawings.filter((d) => d?.subtype === "koala_fence").reduce((s, d) => s + Number(d.length_m || 0), 0));
  const vmpZonesPreview = vmpDrawings.map((d, i) => ({
    zone_id: `MZ${i + 1}`,
    zone_name: d.label || (d.subtype === "bio_buffer_zone" ? "DCP Ch. 11 Biological Buffer" : `VMP Zone ${i + 1}`),
    zone_type: d.subtype === "bio_buffer_zone" ? "bio_buffer_30m" : "big_scrub_regen",
    area_m2: Math.max(50, Math.round(Number(d.area_m2 || 400))),
    planting_spacing_m: 2.0,
    existing_weed_cover_pct: 30,
    primary_weeds: ["Camphor Laurel", "Lantana", "Privet"],
  }));

  // KPoM PKFT pins & Offset Zone
  const pkftPins = pins.filter((p) => p?.feature_type === "koala_food_tree");
  const kpomOffsetAreaM2 = Math.round(drawings.filter((d) => d?.subtype === "koala_offset_zone").reduce((s, d) => s + Number(d.area_m2 || 0), 0));
  const kpomTreesPreview = pkftPins.map((p, i) => ({
    tree_id: `T${i + 1}`,
    species: /eucalyptus|gum|tallowwood|mahogany|ironbark|stringybark/i.test(p.label || "")
      ? p.label
      : "Eucalyptus tereticornis (Forest Red Gum)",
    is_preferred_food_tree: true,
    dbh_mm: 350,
    height_m: 16,
    health: "Good",
    koala_evidence: "None",
    action: "Retain",
    easting_mga56: p.easting_mga56 ? Math.round(Number(p.easting_mga56)) : null,
    northing_mga56: p.northing_mga56 ? Math.round(Number(p.northing_mga56)) : null,
  }));

  // OSSM Multi-Use Hydraulic Sources Preview (from DA buildings + any existing occupied dwellings)
  const ossmSourcesPreview = [];
  let ossmGreaseReq = false;
  for (const b of buildings) {
    if (b.feature_type === "farm_shed" && !b.in_da) continue;
    if (b.feature_type === "farm_shed" && b.da_status !== "change_of_use") continue;
    if (b.feature_type === "dwelling") {
      ossmSourcesPreview.push({
        label: b.label,
        source_type: "dwelling",
        bedrooms_per_unit: Math.max(1, b.bedrooms || 2),
        units: 1,
        daily_flow_l_override: null,
        influent_bod_mgl: 250,
        requires_grease_trap: false,
      });
    } else if (b.feature_type === "secondary_dwelling") {
      ossmSourcesPreview.push({
        label: b.label,
        source_type: "secondary_dwelling",
        bedrooms_per_unit: Math.max(1, b.bedrooms || 1),
        units: 1,
        daily_flow_l_override: null,
        influent_bod_mgl: 250,
        requires_grease_trap: false,
      });
    } else if (b.feature_type === "tourist_cabin") {
      ossmSourcesPreview.push({
        label: b.label,
        source_type: "agritourism_cabin",
        bedrooms_per_unit: Math.max(1, b.bedrooms || 1),
        units: 1,
        daily_flow_l_override: null,
        influent_bod_mgl: 250,
        requires_grease_trap: false,
      });
    } else if (b.feature_type === "commercial_kitchen") {
      ossmGreaseReq = true;
      ossmSourcesPreview.push({
        label: b.label,
        source_type: "food_processing_commercial",
        bedrooms_per_unit: 0,
        units: 1,
        daily_flow_l_override: Math.max(300, Math.round(b.gfa_m2 * 6)),
        influent_bod_mgl: 600,
        requires_grease_trap: true,
      });
    }
  }

  return {
    buildings,
    da_buildings: daBuildings,
    existing_retained_buildings: existingOnly,
    road_info: roadInfo,
    total_da_gfa_m2: totalDaGfaM2,
    existing_excluded_gfa_m2: existingExcludedGfaM2,
    total_site_gfa_m2: totalSiteGfaM2,
    max_height_m: maxHeightM,
    max_storeys: maxStoreys,
    min_front_setback_m: minNonNull(daBuildings.map((b) => b.front_setback_m)),
    min_side_setback_m: minNonNull(daBuildings.map((b) => b.side_setback_m)),
    min_rear_setback_m: minNonNull(daBuildings.map((b) => b.rear_setback_m)),
    required_parking_spaces: reqParking,
    est_vehicle_movements_per_day: estVehPerDay,
    max_cabin_guests: maxCabinGuests,
    total_da_bedrooms: totalDaBedrooms,
    inferred_dev_types: Array.from(inferredDevTypes),
    inferred_custom_dev_types: inferredCustomTypes.join("; ") || null,
    materials_summary: materialsSummary,
    existing_structures_summary: existingStructuresSummary,
    driveway_length_m: drivewayLengthM,
    driveway_width_m: drivewayWidthM,
    has_rfs_turning_circle: hasRfsTurning,
    rfs_70m_all_covered: rfs70mAllCovered,
    rfs_70m_failures: rfs70mFailures.map((b) => `${b.label} (${b.rfs_hose_reach_m} m)`),
    nearest_waterway_to_works_m: nearestWaterToWorksM,
    works_within_40m_waterfront: worksWithin40mWaterfront,
    estimated_disturbed_m2: estimatedDisturbedM2,
    silt_fence_length_m: siltFenceLengthM,
    swale_length_m: swaleLengthM,
    vmp_zones_preview: vmpZonesPreview,
    has_apz_zone: apzDrawings.length > 0,
    exclusion_fence_m: exclusionFenceM,
    kpom_trees_preview: kpomTreesPreview,
    kpom_offset_area_m2: kpomOffsetAreaM2,
    ossm_sources_preview: ossmSourcesPreview,
    ossm_grease_required: ossmGreaseReq,
  };
}
