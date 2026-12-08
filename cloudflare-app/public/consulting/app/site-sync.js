/**
 * Parametric Site & Building Schedule Engine (Single Source of Truth)
 * Derives Front/Side/Rear setbacks (from Public Roads + Parcel Boundary),
 * DA-only GFA, Max Height, Storeys, Car Parking (Lismore DCP Ch. 7),
 * Est. Vehicle Movements/Day (TfNSW), Materials, Existing Structures,
 * RFS 70 m Hose-Reach & 40 m Waterfront checks, plus cross-report sync
 * payloads for SEE, OSSM, SECP/SWMP, VMP, and KPoM.
 */

import { wgs84ToMga56 } from "./lismore-engine.js?v=59645714";
import { BUILDING_DEFAULT_DIMS } from "./diagrams.js?v=59645714";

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

function pointToSegInfo(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) return { dist: Math.hypot(px - ax, py - ay), t: 0 };
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return { dist: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)), t };
}

function pointToSegDist(px, py, ax, ay, bx, by) {
  return pointToSegInfo(px, py, ax, ay, bx, by).dist;
}

function minDistPointsToSegments(points, segments) {
  if (!points.length || !segments.length) return null;
  let best = Infinity;
  for (const [px, py] of points) {
    for (const [ax, ay, bx, by] of segments) {
      const d = pointToSegDist(px, py, ax, ay, bx, by);
      if (d < best) best = d;
    }
  }
  return Number.isFinite(best) ? best : null;
}

function polygonSignedArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return area * 0.5;
}

function pointInRing(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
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

function extractParcelOuterRingsMga(spatial) {
  const g = spatial?.parcel_geojson?.geometry;
  if (!g) return [];
  const rawRings =
    g.type === "Polygon"
      ? [g.coordinates?.[0]]
      : g.type === "MultiPolygon"
        ? (g.coordinates || []).map((poly) => poly?.[0])
        : [];
  const out = [];
  for (const ring of rawRings) {
    if (!Array.isArray(ring) || ring.length < 3) continue;
    const pts = ring.map(([lon, lat]) => wgs84ToMga56(Number(lon), Number(lat)));
    const last = pts[pts.length - 1];
    if (Math.hypot(pts[0][0] - last[0], pts[0][1] - last[1]) > 0.1) pts.push([...pts[0]]);
    if (pts.length >= 4) out.push(pts);
  }
  return out;
}

function selectActiveParcelRingMga(assessment, spatial) {
  const rings = extractParcelOuterRingsMga(spatial);
  if (!rings.length) return [];
  if (rings.length === 1) return rings[0];

  // For MultiPolygon lots (e.g. rural lots split by a public road), pick the polygon containing building pins
  const bldgPts = (assessment?.field_pins || [])
    .filter((p) => p && BUILDING_PIN_TYPES.has(p.feature_type))
    .map((p) => {
      if (p.latitude != null && p.longitude != null) return wgs84ToMga56(Number(p.longitude), Number(p.latitude));
      if (p.easting_mga56 != null && p.northing_mga56 != null) return [Number(p.easting_mga56), Number(p.northing_mga56)];
      return null;
    })
    .filter(Boolean);

  if (bldgPts.length) {
    let bestRing = null;
    let bestCount = 0;
    for (const r of rings) {
      const count = bldgPts.filter(([px, py]) => pointInRing(px, py, r)).length;
      if (count > bestCount) {
        bestCount = count;
        bestRing = r;
      }
    }
    if (bestRing) return bestRing;

    let closestRing = rings[0];
    let closestDist = Infinity;
    for (const r of rings) {
      const segs = [];
      for (let i = 0; i < r.length - 1; i++) segs.push([r[i][0], r[i][1], r[i + 1][0], r[i + 1][1]]);
      const d = minDistPointsToSegments(bldgPts, segs) ?? Infinity;
      if (d < closestDist) {
        closestDist = d;
        closestRing = r;
      }
    }
    return closestRing;
  }

  let largest = rings[0];
  let maxArea = Math.abs(polygonSignedArea(rings[0]));
  for (let i = 1; i < rings.length; i++) {
    const a = Math.abs(polygonSignedArea(rings[i]));
    if (a > maxArea) {
      maxArea = a;
      largest = rings[i];
    }
  }
  return largest;
}

/**
 * Classifies each parcel boundary segment as "front" (road frontage), "rear" (opposite road), or "side".
 * Priority:
 *  1) User-drawn `public_road` polylines (exclusive — never polluted by side/rear NSW GIS tracks)
 *  2) Closest live NSW `spatial.roads_geojson` road feature
 *  3) Drawn `driveway` exit edge fallback
 * Uses interior edge sampling + road-vertex projection + parallelism check so:
 *  - Short drawn roads accurately detect long 300–600 m rural front boundaries
 *  - Perpendicular side boundaries touching a road corner are NEVER misclassified as front
 *  - Non-convex / MultiPolygon lots get exact outward normals via polygon signed area
 */
export function classifyParcelEdges(assessment, spatial) {
  const ring = selectActiveParcelRingMga(assessment, spatial);
  const drawnRoads = (assessment?.map_drawings || []).filter(
    (d) => d?.subtype === "public_road" && Array.isArray(d.coords) && d.coords.length >= 2,
  );
  const drawnRoadSegs = [];
  let roadName = null;
  let roadClass = "local";
  let roadSurface = null;

  for (const dr of drawnRoads) {
    if (!roadName && dr.label && !/^Public Road Frontage/i.test(dr.label)) roadName = dr.label;
    const mga = dr.coords.map(([lat, lon]) => wgs84ToMga56(Number(lon), Number(lat)));
    for (let i = 1; i < mga.length; i++) {
      drawnRoadSegs.push([mga[i - 1][0], mga[i - 1][1], mga[i][0], mga[i][1]]);
    }
  }

  if (ring.length < 4) {
    return {
      edges: [],
      frontEdges: [],
      sideEdges: [],
      rearEdges: [],
      activeRoadSegs: drawnRoadSegs,
      roadInfo: { hasRoad: drawnRoadSegs.length > 0, roadSource: drawnRoadSegs.length ? "drawn" : null, roadName, roadClass, surface: roadSurface },
    };
  }

  // Build parcel boundary edges with mathematically exact outward normals via shoelace orientation
  const signedArea = polygonSignedArea(ring);
  const isCcw = signedArea >= 0;
  const edges = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1.0) continue;
    const ux = dx / len;
    const uy = dy / len;
    const nx = isCcw ? uy : -uy;
    const ny = isCcw ? -ux : ux;
    edges.push({
      seg: [ax, ay, bx, by],
      ax,
      ay,
      bx,
      by,
      mx: (ax + bx) / 2,
      my: (ay + by) / 2,
      len,
      ux,
      uy,
      nx,
      ny,
      roadDist: Infinity,
      roadAlign: 0,
      dwDist: Infinity,
      role: "side",
    });
  }

  if (!edges.length) {
    return {
      edges: [],
      frontEdges: [],
      sideEdges: [],
      rearEdges: [],
      activeRoadSegs: drawnRoadSegs,
      roadInfo: { hasRoad: drawnRoadSegs.length > 0, roadSource: drawnRoadSegs.length ? "drawn" : null, roadName, roadClass, surface: roadSurface },
    };
  }

  const allBoundarySegs = edges.map((e) => e.seg);

  const nswRoads = spatial?.roads_geojson || [];
  let closestNswFeatureSegs = [];
  let closestNswProps = null;
  let closestNswEdgeDist = Infinity;

  for (const rf of nswRoads) {
    const segs = extractMgaLinesFromGeoJson([rf]);
    if (!segs.length) continue;
    const samplePts = [];
    for (const [x1, y1, x2, y2] of segs) {
      samplePts.push([x1, y1], [(x1 + x2) / 2, (y1 + y2) / 2], [x2, y2]);
    }
    const d = minDistPointsToSegments(samplePts, allBoundarySegs) ?? Infinity;
    if (d < closestNswEdgeDist) {
      closestNswEdgeDist = d;
      closestNswFeatureSegs = segs;
      closestNswProps = rf.properties || {};
    }
  }

  if (closestNswProps && closestNswEdgeDist <= 80) {
    if (!roadName && closestNswProps.road_name) roadName = String(closestNswProps.road_name);
    if (closestNswProps.road_class === "regional_rms") roadClass = "regional_rms";
    if (closestNswProps.surface) roadSurface = String(closestNswProps.surface);
  }

  const activeRoadSegs = drawnRoadSegs.length
    ? drawnRoadSegs
    : closestNswEdgeDist <= 85
      ? closestNswFeatureSegs
      : [];

  const drivewaySegs = [];
  if (!activeRoadSegs.length) {
    for (const dr of (assessment?.map_drawings || []).filter(
      (d) => d?.subtype === "driveway" && Array.isArray(d.coords) && d.coords.length >= 2,
    )) {
      const mga = dr.coords.map(([lat, lon]) => wgs84ToMga56(Number(lon), Number(lat)));
      for (let i = 1; i < mga.length; i++) {
        drivewaySegs.push([mga[i - 1][0], mga[i - 1][1], mga[i][0], mga[i][1]]);
      }
    }
  }

  const roadSamplePts = [];
  for (const [rx1, ry1, rx2, ry2] of activeRoadSegs) {
    const rLen = Math.hypot(rx2 - rx1, ry2 - ry1);
    if (rLen < 0.2) continue;
    const rux = (rx2 - rx1) / rLen;
    const ruy = (ry2 - ry1) / rLen;
    roadSamplePts.push(
      { x: rx1, y: ry1, rux, ruy },
      { x: (rx1 + rx2) / 2, y: (ry1 + ry2) / 2, rux, ruy },
      { x: rx2, y: ry2, rux, ruy },
    );
  }

  const SAMPLE_TS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  for (const e of edges) {
    if (activeRoadSegs.length) {
      let bestDist = Infinity;
      let bestAlign = 0;

      for (const t of SAMPLE_TS) {
        const px = e.ax + (e.bx - e.ax) * t;
        const py = e.ay + (e.by - e.ay) * t;
        for (const [rx1, ry1, rx2, ry2] of activeRoadSegs) {
          const rLen = Math.hypot(rx2 - rx1, ry2 - ry1);
          if (rLen < 0.2) continue;
          const d = pointToSegDist(px, py, rx1, ry1, rx2, ry2);
          const align = Math.abs(e.ux * ((rx2 - rx1) / rLen) + e.uy * ((ry2 - ry1) / rLen));
          if (d < bestDist - 0.5 || (Math.abs(d - bestDist) <= 0.5 && align > bestAlign)) {
            bestDist = d;
            bestAlign = align;
          }
        }
      }

      for (const rp of roadSamplePts) {
        const info = pointToSegInfo(rp.x, rp.y, e.ax, e.ay, e.bx, e.by);
        if (info.t >= 0.05 && info.t <= 0.95) {
          const align = Math.abs(e.ux * rp.rux + e.uy * rp.ruy);
          if (info.dist < bestDist - 0.5 || (Math.abs(info.dist - bestDist) <= 0.5 && align > bestAlign)) {
            bestDist = info.dist;
            bestAlign = align;
          }
        }
      }

      e.roadDist = bestDist;
      e.roadAlign = bestAlign;
    }

    if (drivewaySegs.length) {
      let bestDw = Infinity;
      for (const t of SAMPLE_TS) {
        const px = e.ax + (e.bx - e.ax) * t;
        const py = e.ay + (e.by - e.ay) * t;
        const d = minDistPointsToSegments([[px, py]], drivewaySegs) ?? Infinity;
        if (d < bestDw) bestDw = d;
      }
      e.dwDist = bestDw;
    }
  }

  let frontRefEdge = null;
  if (activeRoadSegs.length) {
    const aligned = edges.filter((e) => e.roadAlign >= 0.48 && e.roadDist <= 95);
    if (aligned.length) {
      const minRd = Math.min(...aligned.map((e) => e.roadDist));
      const primary = aligned
        .filter((e) => e.roadDist <= minRd + 8)
        .sort((a, b) => b.len - a.len)[0];
      frontRefEdge = primary;
      for (const e of aligned) {
        const sameHemisphere = e.nx * primary.nx + e.ny * primary.ny >= 0.25;
        if (sameHemisphere && e.roadDist <= Math.max(25, minRd + 18)) {
          e.role = "front";
          if (e.len > frontRefEdge.len) frontRefEdge = e;
        }
      }
    } else {
      const minRd = Math.min(...edges.map((e) => e.roadDist));
      if (minRd <= 65) {
        const hit = edges.find((e) => e.roadDist === minRd);
        if (hit) {
          hit.role = "front";
          frontRefEdge = hit;
        }
      }
    }
  } else if (drivewaySegs.length) {
    const minDw = Math.min(...edges.map((e) => e.dwDist));
    if (minDw <= 25) {
      const hit = edges.find((e) => e.dwDist === minDw);
      if (hit) {
        hit.role = "front";
        frontRefEdge = hit;
      }
    }
  }

  const frontList = edges.filter((e) => e.role === "front");
  if (frontList.length) {
    let fnx = 0;
    let fny = 0;
    for (const fe of frontList) {
      fnx += fe.nx * fe.len;
      fny += fe.ny * fe.len;
    }
    const fMag = Math.hypot(fnx, fny) || 1;
    fnx /= fMag;
    fny /= fMag;

    let rearCount = 0;
    for (const e of edges) {
      if (e.role === "front") continue;
      const dot = e.nx * fnx + e.ny * fny;
      if (dot <= -0.45) {
        e.role = "rear";
        rearCount++;
      }
    }

    if (rearCount === 0) {
      const nonFront = edges
        .filter((e) => e.role !== "front")
        .map((e) => ({ e, dot: e.nx * fnx + e.ny * fny }))
        .filter((x) => x.dot <= -0.15)
        .sort((a, b) => a.dot - b.dot);
      if (nonFront.length) {
        const bestDot = nonFront[0].dot;
        for (const x of nonFront) {
          if (x.dot <= bestDot + 0.18) x.e.role = "rear";
        }
      }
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
    activeRoadSegs,
    roadInfo: {
      hasRoad: activeRoadSegs.length > 0,
      roadSource: drawnRoadSegs.length ? "drawn" : activeRoadSegs.length ? "nsw" : null,
      roadName,
      roadClass,
      surface: roadSurface,
      frontCount: frontEdges.length,
      sideCount: sideEdges.length,
      rearCount: rearEdges.length,
    },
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
  const { edges, frontEdges, sideEdges, rearEdges, activeRoadSegs, roadInfo } = classifyParcelEdges(assessment, spatial);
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
    const frontM = frontEdges.length && corners.length
      ? minDistPointsToSegments(corners, frontEdges)
      : activeRoadSegs?.length && corners.length
        ? minDistPointsToSegments(corners, activeRoadSegs)
        : null;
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
  // NOTE: Keep individual driveways separate — RFS PBP 2019 >200 m passing-bay trigger applies ONLY to a single continuous access >200 m!
  const driveways = drawings.filter((d) => d?.subtype === "driveway");
  const drivewayItems = driveways.map((d, idx) => {
    const lenM = Math.round(Number(d.length_m || 0) * 10) / 10;
    const widM = Number(d.width_m || 4.0);
    return {
      label: d.label || `Driveway ${idx + 1}`,
      length_m: lenM,
      width_m: widM,
      exceeds_200m: lenM > 200,
    };
  });
  const drivewayCount = drivewayItems.length;
  const drivewayTotalLengthM = Math.round(drivewayItems.reduce((s, d) => s + d.length_m, 0));
  const maxSingleDrivewayLengthM = drivewayItems.length ? Math.round(Math.max(...drivewayItems.map((d) => d.length_m))) : 0;
  const anyDrivewayExceeds200m = drivewayItems.some((d) => d.exceeds_200m);
  const drivewayLengthM = drivewayTotalLengthM; // combined length used only for disturbed-area estimate
  const drivewayWidthM = drivewayItems.length ? drivewayItems[0].width_m : 4.0;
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
    driveway_length_m: drivewayTotalLengthM,
    driveway_total_length_m: drivewayTotalLengthM,
    driveway_count: drivewayCount,
    driveways: drivewayItems,
    max_single_driveway_length_m: maxSingleDrivewayLengthM,
    any_driveway_exceeds_200m: anyDrivewayExceeds200m,
    has_multiple_driveways: drivewayCount > 1,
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
