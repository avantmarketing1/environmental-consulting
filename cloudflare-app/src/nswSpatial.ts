/**
 * Edge-native NSW Spatial Services & NSW Planning Portal ArcGIS REST client.
 * Designed for Cloudflare Workers Free Plan (< 5 ms CPU; all network I/O runs concurrently).
 */

export interface MorandSoilUnitMatch {
  code: string;
  salis_code: string;
  name: string;
  variant: string | null;
  sheet: string | null;
  group: string | null;
  broad_type: string | null;
  p_sorption: number | null;
  unsuitable: boolean;
  limitations: string | null;
  in_lismore_model: boolean;
}

export interface SpatialPreCheckPayload {
  lot_id_string: string;
  lot_number: string | null;
  section_number: string | null;
  plan_label: string | null;
  fetched_live: boolean;
  crs_epsg: number;
  crs_name: string;
  parcel_area_m2: number | null;
  parcel_area_ha: number | null;
  centroid_lat: number | null;
  centroid_lon: number | null;
  centroid_easting_mga56: number | null;
  centroid_northing_mga56: number | null;
  parcel_geojson: GeoJsonFeature | null;
  neighbour_parcels_geojson: GeoJsonFeature[];
  watercourses_geojson: GeoJsonFeature[];
  contours_geojson: GeoJsonFeature[];
  roads_geojson?: GeoJsonFeature[];
  land_zoning: string[];
  min_lot_size: string[];
  height_of_building: string[];
  floor_space_ratio: string[];
  heritage_items: string[];
  lga_name: string | null;
  lga_slug: "lismore" | "byron" | "ballina" | "kyogle" | "nsw";
  lep_name: string;
  is_deferred_matter: boolean;
  locality_suburb: string | null;
  dcp_part_b_precinct: string | null;
  flood_planning: boolean;
  flood_details: string[];
  landslide_risk: boolean;
  acid_sulfate_soils: string[];
  coastal_management: string[];
  drinking_water_catchment: boolean;
  groundwater_vulnerability: boolean;
  riparian_land: boolean;
  wetlands: boolean;
  terrestrial_biodiversity: boolean;
  airport_noise_anef: string[];
  obstacle_limitation_surface: boolean;
  scenic_protection: boolean;
  koala_management_area: string[];
  in_lismore_ckpom_area: boolean;
  in_byron_coast_ckpom: boolean;
  in_ballina_kms_area: boolean;
  bushfire_prone_land: string[];
  nearest_watercourse_m: number | null;
  morand_soil_primary: MorandSoilUnitMatch | null;
  morand_soils_all: MorandSoilUnitMatch[];
  pre_site_flags: string[];
  warnings: string[];
  fetched_at: string;
  contours_version?: number;
}

export interface GeoJsonFeature {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: {
    type: string;
    coordinates: unknown;
  };
}

const CADASTRE_LOT_URL =
  "https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Land_Parcel_Property_Theme/FeatureServer/8/query";
const HYDRO_LINE_URL =
  "https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Water_Theme/MapServer/5/query";
const CONTOUR_URL =
  "https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Elevation_and_Depth_Theme/MapServer/2/query";
const ROAD_SEGMENT_URL =
  "https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Transport_Theme/MapServer/5/query";
const EPI_BASE =
  "https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Planning/EPI_Primary_Planning_Layers/MapServer";
const HAZARD_BASE =
  "https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Planning/Hazard/MapServer";
const PROTECTION_BASE =
  "https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Planning/Protection/MapServer";
const BUSHFIRE_LAYER =
  "https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Fire/BFPL/MapServer/0";
const KOALA_LAYER =
  "https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Planning/Koala_Management_Areas/MapServer/0";
const ADMIN_BASE =
  "https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Administrative_Boundaries_Theme/MapServer";
const SOIL_LANDSCAPES_LAYER =
  "https://mapprod1.environment.nsw.gov.au/arcgis/rest/services/Soil/SoilLandscapes_CentralAndEasternNSW/MapServer/0";
const COASTAL_RH_BASE =
  "https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Planning/SEPP_Resilience_and_Hazards_2021/MapServer";

const BYRON_COAST_CKPOM_SUBURBS = new Set([
  "BYRON BAY",
  "SUFFOLK PARK",
  "BROKEN HEAD",
  "EWINGSDALE",
  "TYAGARAH",
  "MYOCUM",
  "MULLUMBIMBY",
  "MULLUMBIMBY CREEK",
  "BRUNSWICK HEADS",
  "OCEAN SHORES",
  "NEW BRIGHTON",
  "SOUTH GOLDEN BEACH",
  "BILLINUDGEL",
  "YELGUN",
  "MIDDLE POCKET",
  "THE POCKET",
  "BANGALOW",
  "SKINNERS SHOOT",
  "TALOFA",
  "HAYTERS HILL",
  "MCLEODS SHOOT",
  "COOPERS SHOOT",
  "ST HELENA",
  "POSSUM CREEK",
  "COORABELL",
  "MONTECOLLUM",
]);

const BYRON_DCP_PRECINCTS: Record<string, string> = {
  "BYRON BAY": "Byron DCP 2014 Part E — Byron Bay Town Centre & Surrounds",
  BANGALOW: "Byron DCP 2014 Part E — Bangalow Heritage Village",
  MULLUMBIMBY: "Byron DCP 2014 Part E — Mullumbimby Town",
  "BRUNSWICK HEADS": "Byron DCP 2014 Part E — Brunswick Heads",
  "OCEAN SHORES": "Byron DCP 2014 Part E — Ocean Shores / New Brighton / South Golden Beach",
  "NEW BRIGHTON": "Byron DCP 2014 Part E — Ocean Shores / New Brighton / South Golden Beach",
  "SOUTH GOLDEN BEACH": "Byron DCP 2014 Part E — Ocean Shores / New Brighton / South Golden Beach",
  "SUFFOLK PARK": "Byron DCP 2014 Part E — Suffolk Park Coastal Precinct",
  FEDERAL: "Byron DCP 2014 Part E — Federal Village",
  BILLINUDGEL: "Byron DCP 2014 Part E — Billinudgel Village",
};

const KYOGLE_DCP_PRECINCTS: Record<string, string> = {
  KYOGLE: "Kyogle DCP 2014 — Kyogle Township Controls",
  BONALBO: "Kyogle DCP 2014 — Bonalbo Village Controls",
  WOODENBONG: "Kyogle DCP 2014 — Woodenbong Village Controls",
  TABULAM: "Kyogle DCP 2014 — Tabulam Village Controls",
  URBENVILLE: "Kyogle DCP 2014 — Urbenville Village Controls",
  WIANGAREE: "Kyogle DCP 2014 — Wiangaree Village Controls",
};

const BALLINA_KMS_SUBURBS = new Set([
  "WARDELL",
  "EAST WARDELL",
  "WEST BALLINA",
  "EAST BALLINA",
  "ALSTONVILLE",
  "WOLLONGBAR",
  "MEERSCHAUM VALE",
  "TUCKOMBIL",
  "ROUS",
  "ROUS MILL",
  "BAGOTVILLE",
  "PIMLICO",
  "EMPIRE VALE",
  "LENNOX HEAD",
  "SKENNARS HEAD",
  "TINTENBAR",
  "KNOCKROW",
  "NEWRYBAR",
  "URALBA",
  "COOLGARDIE",
  "CABBAGE TREE ISLAND",
  "PATCHS BEACH",
]);

const BALLINA_DCP_PRECINCTS: Record<string, string> = {
  BALLINA: "Ballina DCP 2012 — Ballina Island & Urban Precinct",
  "WEST BALLINA": "Ballina DCP 2012 — West Ballina Precinct",
  "EAST BALLINA": "Ballina DCP 2012 — East Ballina Coastal Precinct",
  "LENNOX HEAD": "Ballina DCP 2012 — Lennox Head Coastal Village",
  "SKENNARS HEAD": "Ballina DCP 2012 — Skennars Head / Epiq Precinct",
  ALSTONVILLE: "Ballina DCP 2012 — Alstonville Village & Plateau",
  WOLLONGBAR: "Ballina DCP 2012 — Wollongbar Urban & Expansion Precinct",
  WARDELL: "Ballina DCP 2012 — Wardell Village",
  TINTENBAR: "Ballina DCP 2012 — Tintenbar Rural Village",
  NEWRYBAR: "Ballina DCP 2012 — Newrybar Village",
};

const LISMORE_MORAND_META: Record<
  string,
  { unit: string; group: string; broad_type: string; p_sorption: number | null; unsuitable: boolean; limitations: string }
> = {
  ba: { unit: "Bagotville", group: "Duplex Soils", broad_type: "Sandy Duplex", p_sorption: 8000, unsuitable: false, limitations: "Flood prone footslopes." },
  bg: { unit: "Bangalow", group: "Red Basaltic Soils", broad_type: "Red Basaltic", p_sorption: 10000, unsuitable: false, limitations: "Steep, shallow. May need skinny beds/trenches on slopes." },
  bh: { unit: "Broken Head", group: "Coastal Headland Soils", broad_type: "Steep Coastal Headland / Duplex", p_sorption: 6000, unsuitable: false, limitations: "Steep coastal slopes, shallow stony soils, wind exposure." },
  bi: { unit: "Billinudgel", group: "Alluvial Soils", broad_type: "Coastal Alluvial / Estuarine", p_sorption: 6000, unsuitable: false, limitations: "High watertables, acid sulfate risk, seasonal flooding." },
  bp: { unit: "Burns Point", group: "Unsuitable", broad_type: "Alluvial / Humic Gleys", p_sorption: null, unsuitable: true, limitations: "Unsuitable for effluent disposal (high watertables / estuarine swamp)." },
  br: { unit: "Black Rock", group: "Podzol Soils", broad_type: "Coastal Sand / Podzol", p_sorption: 1000, unsuitable: false, limitations: "Very high permeability, low nutrient/P retention, high coastal watertable." },
  ch: { unit: "Chinderah", group: "Alluvial Soils", broad_type: "Estuarine Alluvial", p_sorption: 6000, unsuitable: false, limitations: "Flooding, acid sulfate soils, high seasonal watertables." },
  cc: { unit: "Coffee Camp", group: "Duplex Soils", broad_type: "Sandy Duplex", p_sorption: 8000, unsuitable: false, limitations: "Shallow, steep. May need skinny beds/trenches on slopes." },
  ck: { unit: "Coraki", group: "Duplex Soils", broad_type: "Sandy Duplex", p_sorption: 8000, unsuitable: false, limitations: "Low CEC. Localised seasonal waterlogging." },
  cl: { unit: "Calico", group: "Duplex Soils", broad_type: "Clayey Duplex", p_sorption: 8000, unsuitable: false, limitations: "Steep, dispersive soils. Mass movement. May need skinny beds/trenches on slopes." },
  co: { unit: "Coolamon", group: "Red Basaltic Soils", broad_type: "Red Basaltic / Dark Basaltic", p_sorption: 10000, unsuitable: false, limitations: "Steep, shallow, stony soils, mass movement." },
  dp: { unit: "Disputed Plain", group: "Alluvial Soils", broad_type: "Alluvial (highly reactive)", p_sorption: 10000, unsuitable: false, limitations: "Waterlogged, impermeable soils, high watertables." },
  du: { unit: "Dungarubba", group: "Unsuitable", broad_type: "Includes some Humic Gley", p_sorption: null, unsuitable: true, limitations: "Flood hazard, waterlogging, permanently high watertables. Unsuitable for effluent disposal." },
  el: { unit: "Eltham", group: "Red Basaltic Soils", broad_type: "Red Basaltic", p_sorption: 10000, unsuitable: false, limitations: "Locally waterlogged, flood hazard, proximity to streams." },
  ep: { unit: "Empire Vale", group: "Alluvial Soils", broad_type: "Alluvial (highly reactive)", p_sorption: 10000, unsuitable: false, limitations: "Dispersive, waterlogged subsoils, high watertables." },
  ew: { unit: "Ewingsdale", group: "Red Basaltic Soils", broad_type: "Red Basaltic", p_sorption: 10000, unsuitable: false, limitations: "High permeability, but mass movement hazard near drainage lines, waterlogging on lower slopes." },
  fr: { unit: "Frederick", group: "Dark Basaltic Soils", broad_type: "Dark Basaltic", p_sorption: 12000, unsuitable: false, limitations: "Low to moderate permeability. May be shallow and rocky, seasonal waterlogging." },
  ge: { unit: "Georgica", group: "Dark Basaltic Soils", broad_type: "Dark Basaltic", p_sorption: 12000, unsuitable: false, limitations: "Low to moderate permeability. May be shallow and rocky, seasonal waterlogging." },
  le: { unit: "Leycester", group: "Alluvial Soils", broad_type: "Alluvial (highly reactive)", p_sorption: 10000, unsuitable: false, limitations: "Shrink-swell soils, localised waterlogging and high watertables." },
  ma: { unit: "Mackellar", group: "Dark Basaltic Soils", broad_type: "Dark Basaltic", p_sorption: 12000, unsuitable: false, limitations: "Very steep slopes, shallow soils." },
  mb: { unit: "Mount Burrel", group: "Red Basaltic Soils", broad_type: "Red Basaltic / Dark Basaltic", p_sorption: 10000, unsuitable: false, limitations: "Steep slopes, mass movement." },
  mc: { unit: "McKee", group: "Dark Basaltic Soils", broad_type: "Dark Basaltic", p_sorption: 12000, unsuitable: false, limitations: "Shallow soils, seasonal waterlogging." },
  mi: { unit: "Minyon", group: "Duplex Soils", broad_type: "Sandy / Clayey Duplex", p_sorption: 8000, unsuitable: false, limitations: "Steep slopes, rockiness, seasonal waterlogging and shallow soils." },
  mu: { unit: "Mullumbimby", group: "Alluvial Soils", broad_type: "Coastal Floodplain Alluvial", p_sorption: 8000, unsuitable: false, limitations: "Flood hazard, high watertables, localised poor drainage." },
  nc: { unit: "North Casino", group: "Alluvial Soils", broad_type: "Alluvial (highly reactive)", p_sorption: 10000, unsuitable: false, limitations: "Shrink-swell soils, localised waterlogging and high watertables." },
  ni: { unit: "Nightcap", group: "Duplex Soils", broad_type: "Varied: Red Basaltic / Clayey Duplex", p_sorption: 8000, unsuitable: false, limitations: "Steep slopes, mass movement, rockiness." },
  nr: { unit: "Nimbin Rocks", group: "Unsuitable", broad_type: "Nimbin Rhyolite", p_sorption: null, unsuitable: true, limitations: "Severe limitations for development on cliff-footslopes." },
  po: { unit: "Pottsville", group: "Podzol Soils", broad_type: "Coastal Sandplain / Humic Podzol", p_sorption: 1000, unsuitable: false, limitations: "High watertables, low P-sorption, rapid leaching to groundwater." },
  ro: { unit: "Rosebank", group: "Red Basaltic Soils", broad_type: "Red Basaltic", p_sorption: 10000, unsuitable: false, limitations: "Steep slopes, mass movement." },
  te: { unit: "Terania", group: "Alluvial Soils", broad_type: "Alluvial (varied)", p_sorption: 10000, unsuitable: false, limitations: "Close to watercourse, flooding, stream-bank erosion, slumping." },
  tu: { unit: "Tuckean", group: "Unsuitable", broad_type: "Humic Gley", p_sorption: null, unsuitable: true, limitations: "Unsuitable for effluent disposal." },
  ty: { unit: "Tyagarah", group: "Podzol Soils", broad_type: "Alluvial / Sandy Podzolic", p_sorption: 1000, unsuitable: false, limitations: "Waterlogging, high watertables, low CEC." },
  wa: { unit: "Wardell", group: "Podzol Soils", broad_type: "Coastal Sand / Podzol", p_sorption: 1000, unsuitable: false, limitations: "Very permeable sands, low P-sorption, seasonal high watertables." },
  wo: { unit: "Wollongbar", group: "Red Basaltic Soils", broad_type: "Red Basaltic", p_sorption: 10000, unsuitable: false, limitations: "High permeability." },
};

const SE_LISMORE_CKPOM_SUBURBS = new Set([
  "GOONELLABAH",
  "TREGEAGLE",
  "TUCKI TUCKI",
  "WYRALLAH",
  "MONALTRIE",
  "GUNDURIMBA",
  "SOUTH GUNDURIMBA",
  "MAROM CREEK",
  "ROUS",
  "ROUS MILL",
  "LINDENDALE",
  "MCLEANS RIDGES",
  "CHILCOTTS GRASS",
  "EAST LISMORE",
  "LISMORE HEIGHTS",
  "TUCKURIMBA",
  "LOFTVILLE",
  "RUTHVEN",
  "WOLLONGBAR",
  "BOAT HARBOUR",
  "RICHMOND HILL",
  "GIRARDS HILL",
  "CANIABA",
]);

const DCP_PART_B_PRECINCTS: Record<string, string> = {
  NIMBIN: "Part B — Nimbin Village",
  DUNOON: "Part B — Dunoon Village",
  CLUNES: "Part B — Clunes Village",
  BEXHILL: "Part B — Bexhill Village",
  "THE CHANNON": "Part B — The Channon Village",
  MODANVILLE: "Part B — Modanville Village",
  GOONELLABAH: "Part B — Goonellabah / Urban Release Area",
  LISMORE: "Part B — Lismore CBD & Urban Centre",
  "NORTH LISMORE": "Part B — North Lismore Precinct",
  "SOUTH LISMORE": "Part B — South Lismore Precinct",
  "EAST LISMORE": "Part B — East Lismore Precinct",
};

const DEG2RAD = Math.PI / 180;

/** Approximate WGS84/GDA2020 (lon, lat) -> MGA Zone 56 (EPSG:7856) Easting/Northing (sub-metre accurate for Lismore). */
export function wgs84ToMga56(lon: number, lat: number): [number, number] {
  const a = 6378137.0;
  const f = 1 / 298.257222101;
  const k0 = 0.9996;
  const e2 = 2 * f - f * f;
  const ep2 = e2 / (1 - e2);
  const lon0 = 153.0 * DEG2RAD; // Zone 56 central meridian (153 E)

  const phi = lat * DEG2RAD;
  const lam = lon * DEG2RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const tanPhi = Math.tan(phi);

  const N = a / Math.sqrt(1 - e2 * sinPhi * sinPhi);
  const T = tanPhi * tanPhi;
  const C = ep2 * cosPhi * cosPhi;
  const A = cosPhi * (lam - lon0);

  const M =
    a *
    ((1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256) * phi -
      ((3 * e2) / 8 + (3 * e2 * e2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi) +
      ((15 * e2 * e2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));

  const easting =
    500000 +
    k0 *
      N *
      (A +
        ((1 - T + C) * A ** 3) / 6 +
        ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120);

  const northing =
    10000000 +
    k0 *
      (M +
        N *
          tanPhi *
          ((A * A) / 2 +
            ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 +
            ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720));

  return [Math.round(easting * 100) / 100, Math.round(northing * 100) / 100];
}

function ringAreaM2(ring: number[][]): number {
  if (ring.length < 3) return 0;
  let area = 0;
  const pts = ring.map(([lon, lat]) => wgs84ToMga56(lon, lat));
  for (let i = 0; i < pts.length - 1; i++) {
    area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  }
  return Math.abs(area) / 2;
}

function polygonAreaAndCentroid(geom: { type: string; coordinates: unknown }): {
  areaM2: number;
  lon: number;
  lat: number;
  bbox: [number, number, number, number];
} {
  const rings: number[][][] =
    geom.type === "Polygon"
      ? (geom.coordinates as number[][][])
      : geom.type === "MultiPolygon"
        ? (geom.coordinates as number[][][][]).flat()
        : [];

  let areaM2 = 0;
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  let sumLon = 0;
  let sumLat = 0;
  let count = 0;

  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const ring = rings[rIdx];
    const rArea = ringAreaM2(ring);
    areaM2 += rIdx === 0 || geom.type === "MultiPolygon" ? rArea : -rArea;
    for (const [lon, lat] of ring) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      sumLon += lon;
      sumLat += lat;
      count++;
    }
  }

  return {
    areaM2: Math.max(0, areaM2),
    lon: count > 0 ? sumLon / count : (minLon + maxLon) / 2,
    lat: count > 0 ? sumLat / count : (minLat + maxLat) / 2,
    bbox: [minLon, minLat, maxLon, maxLat],
  };
}

function pointInRing(x: number, y: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointToSegmentDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function minDistancePolygonToLineMga(parcelRings: [number, number][][], linePts: [number, number][]): number {
  let minD = Infinity;
  for (const [wx, wy] of linePts) {
    for (const ring of parcelRings) {
      if (pointInRing(wx, wy, ring)) return 0;
      for (let i = 0; i < ring.length - 1; i++) {
        const d = pointToSegmentDist(wx, wy, ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]);
        if (d < minD) minD = d;
      }
    }
  }
  // Also check parcel vertices against watercourse segments (handles long straight stream segments crossing corners)
  for (const ring of parcelRings) {
    for (const [px, py] of ring) {
      for (let i = 0; i < linePts.length - 1; i++) {
        const d = pointToSegmentDist(px, py, linePts[i][0], linePts[i][1], linePts[i + 1][0], linePts[i + 1][1]);
        if (d < minD) minD = d;
      }
    }
  }
  return minD;
}

function extractLineStrings(geom: { type: string; coordinates: unknown }): number[][][] {
  if (geom.type === "LineString") return [geom.coordinates as number[][]];
  if (geom.type === "MultiLineString") return geom.coordinates as number[][][];
  return [];
}

function extractOuterRings(geom: { type: string; coordinates: unknown }): number[][][] {
  if (geom.type === "Polygon") {
    const outer = (geom.coordinates as number[][][])[0];
    return outer ? [outer] : [];
  }
  if (geom.type === "MultiPolygon") {
    return (geom.coordinates as number[][][][]).map((p) => p[0]).filter(Boolean);
  }
  return [];
}

function buildEsriParcelPolygon(geom: { type: string; coordinates: unknown }, maxPtsPerRing = 48): string | null {
  const rings = extractOuterRings(geom)
    .slice(0, 6)
    .map((r) => simplifyLine(r, maxPtsPerRing));
  if (!rings.length) return null;
  return JSON.stringify({
    rings,
    spatialReference: { wkid: 4326 },
  });
}

async function fetchJson(url: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) {
    u.searchParams.set(k, v);
  }
  const resp = await fetch(u.toString(), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
    cf: { cacheTtl: 3600, cacheEverything: true } as RequestInitCfProperties,
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} from ${u.hostname}`);
  }
  return (await resp.json()) as Record<string, unknown>;
}

function roundCoord(p: number[]): number[] {
  return [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6];
}

/** Ramer-Douglas-Peucker polyline simplification (preserves true topographic bends & curves). */
function rdpSimplify(pts: number[][], eps: number): number[][] {
  if (pts.length <= 2) return pts.map(roundCoord);
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, pts.length - 1]];
  const epsSq = eps * eps;

  while (stack.length) {
    const [start, end] = stack.pop()!;
    const ax = pts[start][0], ay = pts[start][1];
    const bx = pts[end][0], by = pts[end][1];
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let maxDistSq = -1;
    let maxIdx = -1;

    for (let i = start + 1; i < end; i++) {
      const px = pts[i][0], py = pts[i][1];
      let dSq: number;
      if (lenSq <= 1e-18) {
        dSq = (px - ax) * (px - ax) + (py - ay) * (py - ay);
      } else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
        const cx = ax + t * dx;
        const cy = ay + t * dy;
        dSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
      }
      if (dSq > maxDistSq) {
        maxDistSq = dSq;
        maxIdx = i;
      }
    }

    if (maxDistSq > epsSq && maxIdx > start && maxIdx < end) {
      keep[maxIdx] = 1;
      stack.push([start, maxIdx], [maxIdx, end]);
    }
  }

  const out: number[][] = [];
  for (let i = 0; i < pts.length; i++) {
    if (keep[i]) out.push(roundCoord(pts[i]));
  }
  return out;
}

/** Exact Cohen-Sutherland segment clipper against WGS84 bounding envelope. */
function clipSegmentToBbox(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  xmin: number,
  ymin: number,
  xmax: number,
  ymax: number,
): [number, number, number, number] | null {
  const code = (x: number, y: number) =>
    (x < xmin ? 1 : x > xmax ? 2 : 0) | (y < ymin ? 4 : y > ymax ? 8 : 0);
  let c0 = code(x0, y0);
  let c1 = code(x1, y1);
  while (true) {
    if ((c0 | c1) === 0) return [x0, y0, x1, y1];
    if ((c0 & c1) !== 0) return null;
    const out = c0 !== 0 ? c0 : c1;
    let x = 0, y = 0;
    if (out & 8) {
      x = x0 + ((x1 - x0) * (ymax - y0)) / (y1 - y0 || 1e-12);
      y = ymax;
    } else if (out & 4) {
      x = x0 + ((x1 - x0) * (ymin - y0)) / (y1 - y0 || 1e-12);
      y = ymin;
    } else if (out & 2) {
      y = y0 + ((y1 - y0) * (xmax - x0)) / (x1 - x0 || 1e-12);
      x = xmax;
    } else {
      y = y0 + ((y1 - y0) * (xmin - x0)) / (x1 - x0 || 1e-12);
      x = xmin;
    }
    if (out === c0) {
      x0 = x; y0 = y; c0 = code(x0, y0);
    } else {
      x1 = x; y1 = y; c1 = code(x1, y1);
    }
  }
}

/** Clip a polyline to a bounding box, returning clean contiguous sub-polylines inside the box. */
function clipPolylineToBbox(
  pts: number[][],
  xmin: number,
  ymin: number,
  xmax: number,
  ymax: number,
): number[][][] {
  const out: number[][][] = [];
  let current: number[][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = clipSegmentToBbox(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], xmin, ymin, xmax, ymax);
    if (!seg) {
      if (current.length >= 2) out.push(current);
      current = [];
      continue;
    }
    const [ax, ay, bx, by] = seg;
    if (
      current.length > 0 &&
      Math.abs(current[current.length - 1][0] - ax) < 1e-7 &&
      Math.abs(current[current.length - 1][1] - ay) < 1e-7
    ) {
      current.push([bx, by]);
    } else {
      if (current.length >= 2) out.push(current);
      current = [[ax, ay], [bx, by]];
    }
  }
  if (current.length >= 2) out.push(current);
  return out;
}

/** Clip LineString/MultiLineString GeoJSON features to local bbox BEFORE simplifying so long NSW contours stay sub-metre accurate! */
function clipAndCompactLineFeatures(
  feats: GeoJsonFeature[],
  clipBox: [number, number, number, number],
  centerLon: number,
  centerLat: number,
  maxFeatures: number,
  epsDeg: number,
): GeoJsonFeature[] {
  const [xmin, ymin, xmax, ymax] = clipBox;
  const candidates: Array<{ distSq: number; feat: GeoJsonFeature }> = [];

  for (const f of feats) {
    const lines = extractLineStrings(f.geometry);
    const clippedSegments: number[][][] = [];
    for (const line of lines) {
      const subs = clipPolylineToBbox(line, xmin, ymin, xmax, ymax);
      for (const sub of subs) {
        const simp = rdpSimplify(sub, epsDeg);
        if (simp.length >= 2) clippedSegments.push(simp);
      }
    }
    if (!clippedSegments.length) continue;

    // Prioritize features closest to the subject parcel center if total exceeds maxFeatures
    let minD2 = Infinity;
    for (const seg of clippedSegments) {
      for (const [x, y] of seg) {
        const d2 = (x - centerLon) * (x - centerLon) + (y - centerLat) * (y - centerLat);
        if (d2 < minD2) minD2 = d2;
      }
    }
    candidates.push({
      distSq: minD2,
      feat: {
        type: "Feature",
        properties: f.properties ?? {},
        geometry:
          clippedSegments.length === 1
            ? { type: "LineString", coordinates: clippedSegments[0] }
            : { type: "MultiLineString", coordinates: clippedSegments },
      },
    });
  }

  candidates.sort((a, b) => a.distSq - b.distSq);
  return candidates.slice(0, maxFeatures).map((c) => c.feat);
}

function simplifyLine(pts: number[][], maxPts: number): number[][] {
  if (pts.length <= maxPts) {
    return pts.map(roundCoord);
  }
  // Adaptive Douglas-Peucker fallback if polygon ring exceeds maxPts
  let eps = 0.000005;
  let simplified = rdpSimplify(pts, eps);
  while (simplified.length > maxPts && eps < 0.01) {
    eps *= 1.8;
    simplified = rdpSimplify(pts, eps);
  }
  if (simplified.length <= maxPts) return simplified;
  const step = (pts.length - 1) / (maxPts - 1);
  const out: number[][] = [];
  for (let i = 0; i < maxPts; i++) {
    const p = pts[Math.min(pts.length - 1, Math.round(i * step))];
    out.push(roundCoord(p));
  }
  return out;
}

function simplifyCoords(coords: unknown, maxPts: number): unknown {
  if (!Array.isArray(coords) || coords.length === 0) return coords;
  if (typeof coords[0] === "number") {
    return coords.slice(0, 2).map((n) => (typeof n === "number" ? Math.round(n * 1e6) / 1e6 : n));
  }
  if (Array.isArray(coords[0]) && typeof coords[0][0] === "number") {
    return simplifyLine(coords as number[][], maxPts);
  }
  return coords.map((sub) => simplifyCoords(sub, maxPts));
}

function compactFeatures(feats: GeoJsonFeature[], maxCount: number, maxPts: number): GeoJsonFeature[] {
  return feats.slice(0, maxCount).map((f) => ({
    type: "Feature",
    properties: f.properties ?? {},
    geometry: {
      type: f.geometry.type,
      coordinates: simplifyCoords(f.geometry.coordinates, maxPts),
    },
  }));
}

async function queryGeoJson(url: string, params: Record<string, string>): Promise<GeoJsonFeature[]> {
  const data = await fetchJson(url, { outSR: "4326", f: "geojson", ...params });
  if (data.error) throw new Error(JSON.stringify(data.error));
  return (data.features as GeoJsonFeature[] | undefined) ?? [];
}

async function queryOverlayAttrsForParcel(
  layerUrl: string,
  esriPolygonJson: string | null,
  bbox: [number, number, number, number],
): Promise<Record<string, unknown>[]> {
  // Prefer exact whole-parcel polygon intersection via POST (catches edge/corner overlays on large rural lots)
  if (esriPolygonJson) {
    try {
      const form = new URLSearchParams({
        geometry: esriPolygonJson,
        geometryType: "esriGeometryPolygon",
        inSR: "4326",
        spatialRel: "esriSpatialRelIntersects",
        outFields: "*",
        returnGeometry: "false",
        f: "json",
      });
      const resp = await fetch(`${layerUrl}/query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(12_000),
        body: form.toString(),
      });
      if (resp.ok) {
        const data = (await resp.json()) as Record<string, unknown>;
        if (!data.error) {
          const feats = (data.features as Array<{ attributes?: Record<string, unknown> }> | undefined) ?? [];
          return feats.map((f) => f.attributes ?? {});
        }
      }
    } catch (_) {
      // Fall back to full parcel bounding envelope below
    }
  }

  const geom = JSON.stringify({
    xmin: bbox[0],
    ymin: bbox[1],
    xmax: bbox[2],
    ymax: bbox[3],
    spatialReference: { wkid: 4326 },
  });
  const data = await fetchJson(`${layerUrl}/query`, {
    geometry: geom,
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "*",
    returnGeometry: "false",
    f: "json",
  });
  if (data.error) return [];
  const feats = (data.features as Array<{ attributes?: Record<string, unknown> }> | undefined) ?? [];
  return feats.map((f) => f.attributes ?? {});
}

function uniqueLabels(attrsList: Record<string, unknown>[], keys: string[]): string[] {
  const out: string[] = [];
  for (const a of attrsList) {
    const parts = keys
      .map((k) => a[k])
      .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
      .map((v) => String(v).trim());
    if (parts.length) {
      const label = parts.join(" — ");
      if (!out.includes(label)) out.push(label);
    }
  }
  return out;
}

function parseMorandSoilMatch(attrs: Record<string, unknown>): MorandSoilUnitMatch | null {
  const rawCode = String(attrs.CODE || attrs.SALIS_CODE || "").trim();
  const rawName = String(attrs.NAME || "").trim();
  if (!rawCode && !rawName) return null;

  let sheet: string | null = null;
  let code = "";
  let variant: string | null = null;

  const m = rawCode.match(/^(\d{4})([a-z]{2})([a-z0-9]*)$/i);
  if (m) {
    sheet = m[1];
    code = m[2].toLowerCase();
    variant = m[3] ? m[3].toLowerCase() : null;
  } else {
    const letters = rawCode.replace(/[^a-z]/gi, "").toLowerCase();
    code = letters.slice(0, 2);
    variant = letters.length > 2 ? letters.slice(2) : null;
  }

  const meta = code ? LISMORE_MORAND_META[code] : undefined;
  return {
    code: code || rawCode.toLowerCase(),
    salis_code: rawCode || code,
    name: rawName || meta?.unit || code.toUpperCase(),
    variant,
    sheet,
    group: meta?.group ?? null,
    broad_type: meta?.broad_type ?? null,
    p_sorption: meta ? meta.p_sorption : null,
    unsuitable: meta?.unsuitable ?? false,
    limitations: meta?.limitations ?? null,
    in_lismore_model: Boolean(meta),
  };
}

function dedupeMorandSoils(list: Array<MorandSoilUnitMatch | null>): MorandSoilUnitMatch[] {
  const out: MorandSoilUnitMatch[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!item) continue;
    const k = `${item.salis_code.toLowerCase()}|${item.name.toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

async function queryLayerAttrsAtPoint(
  layerUrl: string,
  lon: number,
  lat: number,
): Promise<Record<string, unknown>[]> {
  const data = await fetchJson(`${layerUrl}/query`, {
    geometry: JSON.stringify({ x: lon, y: lat, spatialReference: { wkid: 4326 } }),
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "*",
    returnGeometry: "false",
    f: "json",
  });
  if (data.error) return [];
  const feats = (data.features as Array<{ attributes?: Record<string, unknown> }> | undefined) ?? [];
  return feats.map((f) => f.attributes ?? {});
}

export async function queryMorandSoilAtPoint(
  lat: number,
  lon: number,
): Promise<{ primary: MorandSoilUnitMatch | null; matches: MorandSoilUnitMatch[] }> {
  const attrs = await queryLayerAttrsAtPoint(SOIL_LANDSCAPES_LAYER, lon, lat);
  const matches = dedupeMorandSoils(attrs.map(parseMorandSoilMatch));
  return { primary: matches[0] ?? null, matches };
}

function createEmptyPrecheckPayload(
  lotClean: string,
  planClean: string,
  secClean: string,
): SpatialPreCheckPayload {
  const lotId = lotClean && planClean ? `${lotClean}/${secClean}/${planClean}` : "";
  return {
    lot_id_string: lotId,
    lot_number: lotClean || null,
    section_number: secClean || null,
    plan_label: planClean || null,
    fetched_live: false,
    crs_epsg: 7856,
    crs_name: "GDA2020 / MGA zone 56",
    parcel_area_m2: null,
    parcel_area_ha: null,
    centroid_lat: null,
    centroid_lon: null,
    centroid_easting_mga56: null,
    centroid_northing_mga56: null,
    parcel_geojson: null,
    neighbour_parcels_geojson: [],
    watercourses_geojson: [],
    contours_geojson: [],
    roads_geojson: [],
    land_zoning: [],
    min_lot_size: [],
    height_of_building: [],
    floor_space_ratio: [],
    heritage_items: [],
    lga_name: null,
    lga_slug: "nsw",
    lep_name: "NSW Local Environmental Plan",
    is_deferred_matter: false,
    locality_suburb: null,
    dcp_part_b_precinct: null,
    flood_planning: false,
    flood_details: [],
    landslide_risk: false,
    acid_sulfate_soils: [],
    coastal_management: [],
    drinking_water_catchment: false,
    groundwater_vulnerability: false,
    riparian_land: false,
    wetlands: false,
    terrestrial_biodiversity: false,
    airport_noise_anef: [],
    obstacle_limitation_surface: false,
    scenic_protection: false,
    koala_management_area: [],
    in_lismore_ckpom_area: false,
    in_byron_coast_ckpom: false,
    in_ballina_kms_area: false,
    bushfire_prone_land: [],
    nearest_watercourse_m: null,
    morand_soil_primary: null,
    morand_soils_all: [],
    pre_site_flags: [],
    warnings: [],
    fetched_at: new Date().toISOString(),
  };
}

export async function runNswSpatialPrecheck(
  lotNumber: string,
  planLabel: string,
  sectionNumber?: string | null,
): Promise<SpatialPreCheckPayload> {
  const lotClean = lotNumber.trim();
  const planClean = planLabel.replace(/\s+/g, "").toUpperCase();
  const secClean = sectionNumber?.trim() || "";
  const result = createEmptyPrecheckPayload(lotClean, planClean, secClean);

  // Validate inputs to prevent SQL injection into ArcGIS WHERE clause
  if (!/^[A-Z0-9]+$/i.test(lotClean) || !/^(DP|SP|CP)[0-9]+$/i.test(planClean)) {
    result.warnings.push("Invalid Lot or Plan format. Use e.g. Lot '12' and Plan 'DP123456'.");
    return result;
  }

  let where = `planlabel='${planClean}' AND lotnumber='${lotClean}'`;
  if (secClean && /^[A-Z0-9]+$/i.test(secClean)) {
    where += ` AND sectionnumber='${secClean}'`;
  }

  const lotFeats = await queryGeoJson(CADASTRE_LOT_URL, {
    where,
    outFields: "lotnumber,planlabel,lotidstring,sectionnumber,urbanity",
  });
  if (!lotFeats.length) {
    result.warnings.push(`Parcel '${result.lot_id_string}' was not found in NSW Spatial Services Cadastre.`);
    return result;
  }

  return completePrecheckFromParcel(lotFeats[0], lotClean, planClean, secClean, null, null);
}

export async function runNswSpatialPrecheckByPoint(
  lat: number,
  lon: number,
): Promise<SpatialPreCheckPayload> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -38 || lat > -27.5 || lon < 140 || lon > 154.5) {
    const empty = createEmptyPrecheckPayload("", "", "");
    empty.warnings.push("Coordinates appear to be outside New South Wales. Please adjust the map pin onto an NSW property.");
    return empty;
  }

  // 1. Exact point intersection on NSW Cadastre Lot layer
  let feats = await queryGeoJson(CADASTRE_LOT_URL, {
    geometry: JSON.stringify({ x: lon, y: lat, spatialReference: { wkid: 4326 } }),
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "lotnumber,planlabel,lotidstring,sectionnumber,urbanity",
  });

  const isRealLot = (f: GeoJsonFeature) => {
    const p = f.properties || {};
    return Boolean(String(p.lotnumber ?? "").trim() && String(p.planlabel ?? "").trim());
  };

  let match = feats.find(isRealLot) || null;

  // 2. Road-verge fallback: if geocoded street address landed slightly on the road reserve, search a ±18 m envelope
  if (!match) {
    const d = 0.00018;
    feats = await queryGeoJson(CADASTRE_LOT_URL, {
      geometry: JSON.stringify({
        xmin: lon - d,
        ymin: lat - d,
        xmax: lon + d,
        ymax: lat + d,
        spatialReference: { wkid: 4326 },
      }),
      geometryType: "esriGeometryEnvelope",
      inSR: "4326",
      spatialRel: "esriSpatialRelIntersects",
      outFields: "lotnumber,planlabel,lotidstring,sectionnumber,urbanity",
    });
    const realLots = feats.filter(isRealLot);
    if (realLots.length === 1) {
      match = realLots[0];
    } else if (realLots.length > 1) {
      // Choose lot whose centroid is closest to the requested point
      let best = realLots[0];
      let bestDist = Infinity;
      for (const f of realLots) {
        const c = polygonAreaAndCentroid(f.geometry);
        const dist = Math.hypot(c.lon - lon, c.lat - lat);
        if (dist < bestDist) {
          bestDist = dist;
          best = f;
        }
      }
      match = best;
    }
  }

  if (!match) {
    const empty = createEmptyPrecheckPayload("", "", "");
    empty.centroid_lat = Math.round(lat * 1e6) / 1e6;
    empty.centroid_lon = Math.round(lon * 1e6) / 1e6;
    // Still look up Morand soil at the point even if pin landed in road/water reserve
    const soil = await queryMorandSoilAtPoint(lat, lon).catch(() => ({ primary: null, matches: [] }));
    empty.morand_soil_primary = soil.primary;
    empty.morand_soils_all = soil.matches;
    empty.warnings.push(
      "No NSW Cadastre Lot/DP parcel found directly under that pin (it may have landed on a road reserve or crown waterway). Drag the pin onto the property boundary and try again.",
    );
    return empty;
  }

  const props = match.properties || {};
  const lotClean = String(props.lotnumber ?? "").trim().toUpperCase();
  const planClean = String(props.planlabel ?? "").trim().replace(/\s+/g, "").toUpperCase();
  const secClean = String(props.sectionnumber ?? "").trim().toUpperCase();
  return completePrecheckFromParcel(match, lotClean, planClean, secClean, lat, lon);
}

async function completePrecheckFromParcel(
  parcel: GeoJsonFeature,
  lotClean: string,
  planClean: string,
  secClean: string,
  pinLat: number | null,
  pinLon: number | null,
): Promise<SpatialPreCheckPayload> {
  const result = createEmptyPrecheckPayload(lotClean, planClean, secClean);
  const lotId = result.lot_id_string;
  const { areaM2, lon, lat, bbox } = polygonAreaAndCentroid(parcel.geometry);
  const [easting, northing] = wgs84ToMga56(lon, lat);

  result.fetched_live = true;
  result.parcel_area_m2 = Math.round(areaM2 * 10) / 10;
  result.parcel_area_ha = Math.round((areaM2 / 10000) * 1000) / 1000;
  result.centroid_lon = Math.round(lon * 1e6) / 1e6;
  result.centroid_lat = Math.round(lat * 1e6) / 1e6;
  result.centroid_easting_mga56 = easting;
  result.centroid_northing_mga56 = northing;
  result.parcel_geojson = parcel;

  const pad = 0.0028;
  const bboxGeom = JSON.stringify({
    xmin: bbox[0] - pad,
    ymin: bbox[1] - pad,
    xmax: bbox[2] + pad,
    ymax: bbox[3] + pad,
    spatialReference: { wkid: 4326 },
  });
  const spatialParams = {
    geometry: bboxGeom,
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
  };

  // Build compact whole-parcel Esri polygon for exact statutory overlay intersection across the entire lot
  const parcelEsriPoly = buildEsriParcelPolygon(parcel.geometry, 48);
  const soilQueryLon = pinLon ?? lon;
  const soilQueryLat = pinLat ?? lat;

  // Run all remaining 29 NSW Spatial, Planning Portal, Coastal SEPP & NSW SEED Soil queries concurrently (30 total << 50 Free cap)
  const [
    neighboursRes,
    waterRes,
    contoursRes,
    roadsRes,
    zoningRes,
    lotSizeRes,
    heritageRes,
    fsrRes,
    hobRes,
    floodRes,
    landslideRes,
    assRes,
    anefRes,
    dwcRes,
    gwvRes,
    olsRes,
    riparianRes,
    scenicRes,
    bioRes,
    wetlandsRes,
    bfRes,
    koalaRes,
    suburbRes,
    lgaRes,
    soilParcelRes,
    soilPointRes,
    coastWetlandRes,
    coastRainforestRes,
    coastEnvRes,
    coastUseRes,
  ] = await Promise.allSettled([
    queryGeoJson(CADASTRE_LOT_URL, { ...spatialParams, outFields: "lotnumber,planlabel,lotidstring" }),
    queryGeoJson(HYDRO_LINE_URL, { ...spatialParams, outFields: "hydroname,perenniality,classsubtype" }),
    queryGeoJson(CONTOUR_URL, { ...spatialParams, outFields: "elevation" }),
    queryGeoJson(ROAD_SEGMENT_URL, {
      ...spatialParams,
      where: "classsubtype IN (1, 2, 3) OR roadnamebase IS NOT NULL",
      outFields: "roadnamebase,roadnametype,functionhierarchy,surface,classsubtype",
    }),
    queryOverlayAttrsForParcel(`${EPI_BASE}/2`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${EPI_BASE}/4`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${EPI_BASE}/0`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${EPI_BASE}/1`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${EPI_BASE}/5`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${HAZARD_BASE}/1`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${HAZARD_BASE}/2`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${PROTECTION_BASE}/1`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${PROTECTION_BASE}/2`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${PROTECTION_BASE}/3`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${PROTECTION_BASE}/4`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${PROTECTION_BASE}/6`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${PROTECTION_BASE}/7`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${PROTECTION_BASE}/9`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${PROTECTION_BASE}/10`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${PROTECTION_BASE}/11`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(BUSHFIRE_LAYER, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(KOALA_LAYER, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${ADMIN_BASE}/2`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${ADMIN_BASE}/8`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(SOIL_LANDSCAPES_LAYER, parcelEsriPoly, bbox),
    queryLayerAttrsAtPoint(SOIL_LANDSCAPES_LAYER, soilQueryLon, soilQueryLat),
    queryOverlayAttrsForParcel(`${COASTAL_RH_BASE}/3`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${COASTAL_RH_BASE}/4`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${COASTAL_RH_BASE}/6`, parcelEsriPoly, bbox),
    queryOverlayAttrsForParcel(`${COASTAL_RH_BASE}/7`, parcelEsriPoly, bbox),
  ]);

  const clipBox: [number, number, number, number] = [
    bbox[0] - pad * 1.15,
    bbox[1] - pad * 1.15,
    bbox[2] + pad * 1.15,
    bbox[3] + pad * 1.15,
  ];

  if (neighboursRes.status === "fulfilled") {
    result.neighbour_parcels_geojson = compactFeatures(
      neighboursRes.value.filter((f) => f.properties?.lotidstring !== lotId),
      25,
      36,
    );
  }
  if (waterRes.status === "fulfilled") {
    // Clip long watercourses to local bbox BEFORE Douglas-Peucker (~1.0 m accuracy)
    result.watercourses_geojson = clipAndCompactLineFeatures(waterRes.value, clipBox, lon, lat, 55, 0.000009);
    // Exact MGA56 point-in-polygon + segment distance between parcel boundary and mapped watercourses
    const parcelMgaRings = extractOuterRings(parcel.geometry).map((ring) =>
      simplifyLine(ring, 80).map(([x, y]) => wgs84ToMga56(x, y)),
    );
    let minD = Infinity;
    for (const wf of result.watercourses_geojson) {
      for (const line of extractLineStrings(wf.geometry)) {
        const lineMga = line.map(([x, y]) => wgs84ToMga56(x, y));
        const d = minDistancePolygonToLineMga(parcelMgaRings, lineMga);
        if (d < minD) minD = d;
        if (minD === 0) break;
      }
      if (minD === 0) break;
    }
    if (Number.isFinite(minD)) {
      result.nearest_watercourse_m = Math.round(minD * 10) / 10;
    }
  }
  if (contoursRes.status === "fulfilled") {
    // Clip multi-kilometre NSW contour lines to local parcel bbox BEFORE ~1.2 m Douglas-Peucker simplification
    result.contours_geojson = clipAndCompactLineFeatures(contoursRes.value, clipBox, lon, lat, 160, 0.000012);
    result.contours_version = 2;
  }
  if (roadsRes.status === "fulfilled") {
    const publicRoads = roadsRes.value
      .filter((f) => {
        const p = f.properties || {};
        const sub = Number(p.classsubtype || 0);
        const nm = String(p.roadnamebase || "").trim();
        return Boolean(nm) || (sub >= 1 && sub <= 3);
      })
      .map((f) => {
        const p = f.properties || {};
        const base = String(p.roadnamebase || "").trim();
        const rtype = String(p.roadnametype || "").trim();
        const fullName = [base, rtype].filter(Boolean).join(" ").replace(/\b\w/g, (ch) => ch.toUpperCase()).replace(/\B\w+/g, (w) => w.toLowerCase());
        const fh = Number(p.functionhierarchy || 6);
        const surf = Number(p.surface || 0);
        return {
          ...f,
          properties: {
            road_name: fullName || "Public Road",
            function_hierarchy: fh,
            road_class: fh >= 1 && fh <= 4 ? "regional_rms" : "local",
            surface: surf === 1 ? "Sealed" : surf === 2 ? "Unsealed" : "Verify",
          },
        };
      });
    result.roads_geojson = clipAndCompactLineFeatures(publicRoads, clipBox, lon, lat, 40, 0.000012);
  }
  if (zoningRes.status === "fulfilled") {
    result.land_zoning = uniqueLabels(zoningRes.value, ["SYM_CODE", "LAY_CLASS"]);
    if (result.land_zoning.some((z) => /\bDM\b|DEFERRED\s+MATTER/i.test(z))) {
      result.is_deferred_matter = true;
    }
  }
  if (lotSizeRes.status === "fulfilled") {
    result.min_lot_size = uniqueLabels(lotSizeRes.value, ["LOT_SIZE", "UNITS"]);
  }
  if (heritageRes.status === "fulfilled" && heritageRes.value.length > 0) {
    result.heritage_items = uniqueLabels(heritageRes.value, ["H_ID", "LAY_CLASS", "SIGNIFICANCE"]);
  }
  if (fsrRes.status === "fulfilled" && fsrRes.value.length > 0) {
    result.floor_space_ratio = uniqueLabels(fsrRes.value, ["FSR", "SYM_CODE"]);
  }
  if (hobRes.status === "fulfilled" && hobRes.value.length > 0) {
    result.height_of_building = uniqueLabels(hobRes.value, ["MAX_B_H", "UNITS", "SYM_CODE"]);
  }
  if (floodRes.status === "fulfilled" && floodRes.value.length > 0) {
    result.flood_planning = true;
    result.flood_details = uniqueLabels(floodRes.value, ["LAY_CLASS", "EPI_NAME"]);
  }
  if (landslideRes.status === "fulfilled" && landslideRes.value.length > 0) {
    result.landslide_risk = true;
  }
  if (assRes.status === "fulfilled" && assRes.value.length > 0) {
    result.acid_sulfate_soils = uniqueLabels(assRes.value, ["LAY_CLASS", "SYM_CODE"]);
  }
  if (anefRes.status === "fulfilled" && anefRes.value.length > 0) {
    result.airport_noise_anef = uniqueLabels(anefRes.value, ["LAY_CLASS", "ANEF", "SYM_CODE"]);
  }
  if (dwcRes.status === "fulfilled" && dwcRes.value.length > 0) {
    result.drinking_water_catchment = true;
  }
  if (gwvRes.status === "fulfilled" && gwvRes.value.length > 0) {
    result.groundwater_vulnerability = true;
  }
  if (olsRes.status === "fulfilled" && olsRes.value.length > 0) {
    result.obstacle_limitation_surface = true;
  }
  if (riparianRes.status === "fulfilled" && riparianRes.value.length > 0) {
    result.riparian_land = true;
  }
  if (scenicRes.status === "fulfilled" && scenicRes.value.length > 0) {
    result.scenic_protection = true;
  }
  if (bioRes.status === "fulfilled" && bioRes.value.length > 0) {
    result.terrestrial_biodiversity = true;
  }
  if (wetlandsRes.status === "fulfilled" && wetlandsRes.value.length > 0) {
    result.wetlands = true;
  }
  if (bfRes.status === "fulfilled" && bfRes.value.length > 0) {
    const lbls = uniqueLabels(bfRes.value, ["CATEGORY", "Category", "LABEL", "d_Category"]);
    result.bushfire_prone_land = lbls.length ? lbls : ["Mapped Bushfire Prone Land"];
  }
  if (koalaRes.status === "fulfilled" && koalaRes.value.length > 0) {
    result.koala_management_area = uniqueLabels(koalaRes.value, ["KMA_NAME", "NAME", "LAY_CLASS"]);
  }
  if (suburbRes.status === "fulfilled" && suburbRes.value.length > 0) {
    const subLabels = uniqueLabels(suburbRes.value, ["suburbname", "SUBURBNAME", "name"]);
    if (subLabels.length > 0) {
      const subClean = subLabels[0].trim();
      result.locality_suburb = subClean
        .toLowerCase()
        .replace(/\b\w/g, (m) => m.toUpperCase());
      const subUpper = subClean.toUpperCase();
      if (SE_LISMORE_CKPOM_SUBURBS.has(subUpper)) {
        result.in_lismore_ckpom_area = true;
      }
      if (DCP_PART_B_PRECINCTS[subUpper]) {
        result.dcp_part_b_precinct = DCP_PART_B_PRECINCTS[subUpper];
      }
    }
  }
  if (lgaRes.status === "fulfilled" && lgaRes.value.length > 0) {
    const lgaLabels = uniqueLabels(lgaRes.value, ["councilname", "lganame", "COUNCILNAME", "LGANAME"]);
    if (lgaLabels.length > 0) {
      const primaryLga = lgaLabels[0].split("—")[0].trim();
      result.lga_name = primaryLga
        .toLowerCase()
        .replace(/\b\w/g, (m) => m.toUpperCase());
      const lgaUpper = lgaLabels[0].toUpperCase();
      if (lgaUpper.includes("LISMORE")) {
        result.lga_slug = "lismore";
        result.lep_name = "Lismore LEP 2012";
      } else if (lgaUpper.includes("BYRON")) {
        result.lga_slug = "byron";
        result.lep_name = result.is_deferred_matter ? "Byron LEP 1988 (Deferred Matter) & Byron LEP 2014" : "Byron LEP 2014";
      } else if (lgaUpper.includes("BALLINA")) {
        result.lga_slug = "ballina";
        result.lep_name = result.is_deferred_matter ? "Ballina LEP 1987 (Deferred Matter) & Ballina LEP 2012" : "Ballina LEP 2012";
      } else if (lgaUpper.includes("KYOGLE")) {
        result.lga_slug = "kyogle";
        result.lep_name = "Kyogle LEP 2012";
      }
    }
  }

  // Refine LGA-specific CKPoM & DCP precinct rules once LGA & Suburb are both known
  if (result.locality_suburb) {
    const subUpper = result.locality_suburb.toUpperCase();
    if (result.lga_slug === "byron") {
      result.in_lismore_ckpom_area = false;
      if (BYRON_COAST_CKPOM_SUBURBS.has(subUpper)) {
        result.in_byron_coast_ckpom = true;
      }
      result.dcp_part_b_precinct = BYRON_DCP_PRECINCTS[subUpper] ?? null;
    } else if (result.lga_slug === "ballina") {
      result.in_lismore_ckpom_area = false;
      if (BALLINA_KMS_SUBURBS.has(subUpper)) {
        result.in_ballina_kms_area = true;
      }
      result.dcp_part_b_precinct = BALLINA_DCP_PRECINCTS[subUpper] ?? null;
    } else if (result.lga_slug === "kyogle") {
      result.in_lismore_ckpom_area = false;
      result.dcp_part_b_precinct = KYOGLE_DCP_PRECINCTS[subUpper] ?? null;
    }
  }

  // SEPP (Resilience and Hazards) 2021 Chapter 2 — Coastal Management Areas
  const coastalTags: string[] = [];
  if (coastWetlandRes.status === "fulfilled" && coastWetlandRes.value.length > 0) coastalTags.push("Coastal Wetlands");
  if (coastRainforestRes.status === "fulfilled" && coastRainforestRes.value.length > 0) coastalTags.push("Littoral Rainforest");
  if (coastEnvRes.status === "fulfilled" && coastEnvRes.value.length > 0) coastalTags.push("Coastal Environment Area");
  if (coastUseRes.status === "fulfilled" && coastUseRes.value.length > 0) coastalTags.push("Coastal Use Area");
  result.coastal_management = coastalTags;

  // NSW SEED Portal / eSPADE Soil Landscapes (Morand 1994 Lismore-Ballina 1:100,000 Sheet)
  const pointSoils =
    soilPointRes.status === "fulfilled" ? dedupeMorandSoils(soilPointRes.value.map(parseMorandSoilMatch)) : [];
  const parcelSoils =
    soilParcelRes.status === "fulfilled" ? dedupeMorandSoils(soilParcelRes.value.map(parseMorandSoilMatch)) : [];
  const allSoils = dedupeMorandSoils([...pointSoils, ...parcelSoils]);
  result.morand_soil_primary = pointSoils[0] ?? parcelSoils[0] ?? null;
  result.morand_soils_all = allSoils;

  // Synthesize Council-Aware Pre-Site Brief Flags (Lismore, Byron & Kyogle Shires)
  const flags: string[] = [];
  if (result.is_deferred_matter && result.lga_slug === "byron") {
    flags.push(
      "DEFERRED MATTER (BYRON LEP 1988): Part or all of this property is zoned Deferred Matter under Byron LEP 2014 — Byron LEP 1988 rural/environmental controls still apply.",
    );
  } else if (result.is_deferred_matter && result.lga_slug === "ballina") {
    flags.push(
      "DEFERRED MATTER (BALLINA LEP 1987): Part or all of this property is zoned Deferred Matter under Ballina LEP 2012 — Ballina LEP 1987 environmental/rural controls still apply.",
    );
  }
  if (result.morand_soil_primary) {
    const m = result.morand_soil_primary;
    const extras = allSoils
      .filter((s) => s.salis_code !== m.salis_code)
      .map((s) => `${s.name} (${s.code})`);
    const extraNote = extras.length ? ` Also intersects: ${extras.join(", ")}.` : "";
    if (m.unsuitable) {
      flags.push(
        `SOIL SUITABILITY WARNING — ${m.name.toUpperCase()} (${m.code} / ${m.salis_code}): Mapped UNSUITABLE for standard septic disposal (${m.limitations || "severe site constraints"}).${extraNote}`,
      );
    } else if (m.code === "cl" || m.code === "ep") {
      flags.push(
        `DISPERSIVE SOIL LANDSCAPE — ${m.name} (${m.code} / ${m.salis_code}): ${m.broad_type || m.group || "Dispersive unit"} — Modified Emerson test & gypsum amelioration required.${extraNote}`,
      );
    } else {
      const grp = m.broad_type ? ` — ${m.broad_type}` : m.group ? ` — ${m.group}` : "";
      const pNote = m.p_sorption ? ` (P-sorption ${m.p_sorption.toLocaleString()} kg/ha)` : "";
      flags.push(`SOIL LANDSCAPE: ${m.name} (${m.code} / ${m.salis_code})${grp}${pNote}.${extraNote}`);
    }
  }
  if (result.drinking_water_catchment) {
    flags.push("DRINKING WATER CATCHMENT: Rous Water On-site Wastewater Management Guidelines (2008) apply.");
  }
  if (result.coastal_management.length > 0) {
    flags.push(
      `COASTAL MANAGEMENT SEPP (${result.coastal_management.join(", ")}): SEPP (Resilience and Hazards) 2021 Chapter 2 coastal impact controls apply.`,
    );
  }
  if (result.flood_planning) {
    flags.push("FLOOD PLANNING OVERLAY: Habitable floor levels & septic tanks must sit above flood planning levels.");
  }
  if (result.landslide_risk) {
    flags.push("LANDSLIDE RISK OVERLAY: Confirm slope stability & avoid concentrated subsurface infiltration.");
  }
  if (result.acid_sulfate_soils.length > 0) {
    flags.push(`ACID SULFATE SOILS (${result.acid_sulfate_soils.join(", ")}): Verify excavation depth triggers.`);
  }
  if (result.nearest_watercourse_m !== null && result.nearest_watercourse_m < 100) {
    flags.push(
      `WATERCOURSE / DRAINAGE LINE PROXIMITY (${result.nearest_watercourse_m === 0 ? "intersects parcel" : `${result.nearest_watercourse_m} m`}): Verify 40 m gully / 100 m watercourse wastewater buffer on site.`,
    );
  }
  if (result.riparian_land || result.wetlands) {
    flags.push("RIPARIAN / WETLANDS OVERLAY: Maintain statutory buffer and secondary treatment safeguards.");
  }
  if (result.bushfire_prone_land.length > 0) {
    flags.push(`BUSHFIRE PRONE LAND (${result.bushfire_prone_land.join(", ")}): Shield exposed poly pipework/tanks & apply PBP 2019.`);
  }
  if (result.heritage_items.length > 0) {
    flags.push(`HERITAGE OVERLAY (${result.heritage_items.join(", ")}): LEP Cl. 5.10 Statement of Heritage Impact triggered.`);
  }
  if (result.in_lismore_ckpom_area) {
    flags.push(`SOUTH-EAST LISMORE CKPoM (${result.locality_suburb}): Lismore Comprehensive Koala Plan of Management applies.`);
  }
  if (result.in_byron_coast_ckpom) {
    flags.push(`BYRON COAST KOALA PLAN (${result.locality_suburb}): Byron Coast Comprehensive Koala Plan of Management applies.`);
  }
  if (result.in_ballina_kms_area) {
    flags.push(`BALLINA KOALA MANAGEMENT STRATEGY (${result.locality_suburb}): Ballina Shire Koala Management Strategy & DCP habitat controls apply.`);
  }
  if (result.airport_noise_anef.length > 0 || result.obstacle_limitation_surface) {
    flags.push(`AIRPORT OVERLAY: Verify OLS height limit & AS 2021 ANEF acoustic attenuation.`);
  }
  if (result.dcp_part_b_precinct) {
    flags.push(`DCP LOCALITY CONTROLS: ${result.dcp_part_b_precinct} applies.`);
  }
  if (!flags.length) {
    flags.push("No major statutory hazard overlays intersected across parcel boundary; verify local gullies & domestic bores on site.");
  }
  result.pre_site_flags = flags;
  return result;
}
