import type { Env } from "./types";

/** Downsample GeoJSON coordinate arrays so D1 bound parameters stay well under D1's size limit (< 80 KB). */
function thinCoords(coords: unknown, maxPts: number): unknown {
  if (!Array.isArray(coords) || coords.length === 0) return coords;
  if (typeof coords[0] === "number") {
    return coords.slice(0, 2).map((n) => (typeof n === "number" ? Math.round(n * 1e6) / 1e6 : n));
  }
  if (Array.isArray(coords[0]) && typeof coords[0][0] === "number") {
    const pts = coords as number[][];
    if (pts.length <= maxPts) {
      return pts.map((p) => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6]);
    }
    const step = (pts.length - 1) / (maxPts - 1);
    const out: number[][] = [];
    for (let i = 0; i < maxPts; i++) {
      const p = pts[Math.min(pts.length - 1, Math.round(i * step))];
      out.push([Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6]);
    }
    return out;
  }
  return coords.map((sub) => thinCoords(sub, maxPts));
}

function thinFeatures(feats: unknown, maxCount: number, maxPts: number): unknown[] {
  if (!Array.isArray(feats)) return [];
  return feats.slice(0, maxCount).map((f) => {
    const feat = f as Record<string, unknown>;
    const geom = feat?.geometry as Record<string, unknown> | undefined;
    return {
      type: "Feature",
      properties: feat?.properties ?? {},
      geometry: geom ? { type: geom.type, coordinates: thinCoords(geom.coordinates, maxPts) } : null,
    };
  });
}

export function compactSpatialForD1(spatial: unknown): string | null {
  if (!spatial || typeof spatial !== "object") return null;
  const s = { ...(spatial as Record<string, unknown>) };
  if (s.parcel_geojson && typeof s.parcel_geojson === "object") {
    s.parcel_geojson = thinFeatures([s.parcel_geojson], 1, 120)[0];
  }
  if (s.original_parcel_geojson && typeof s.original_parcel_geojson === "object") {
    s.original_parcel_geojson = thinFeatures([s.original_parcel_geojson], 1, 80)[0];
  }
  s.neighbour_parcels_geojson = thinFeatures(s.neighbour_parcels_geojson, 25, 36);
  s.watercourses_geojson = thinFeatures(s.watercourses_geojson, 45, 70);
  s.roads_geojson = thinFeatures(s.roads_geojson, 35, 60);
  s.contours_geojson = thinFeatures(s.contours_geojson, 150, 70);

  let json = JSON.stringify(s);
  if (json.length > 220_000) {
    s.contours_geojson = thinFeatures(s.contours_geojson, 90, 45);
    json = JSON.stringify(s);
  }
  if (json.length > 220_000) {
    s.contours_geojson = [];
    json = JSON.stringify(s);
  }
  if (json.length > 220_000) {
    s.neighbour_parcels_geojson = [];
    json = JSON.stringify(s);
  }
  if (json.length > 220_000) {
    s.watercourses_geojson = [];
    json = JSON.stringify(s);
  }
  return json;
}

export async function resolveGoogleMapsKey(env: Env): Promise<string> {
  const directKey = (env.GOOGLE_MAPS_API_KEY || "").trim();
  if (directKey) return directKey;
  if (env.SITE_WORKER) {
    try {
      const resp = await env.SITE_WORKER.fetch("https://fieldtoforestfarm.com.au/api/ecosystem/config");
      if (resp.ok) {
        const cfg = (await resp.json()) as { googleMapsApiKey?: string };
        return (cfg.googleMapsApiKey || "").trim();
      }
    } catch {
      // fall through
    }
  }
  return "";
}

export function buildInitialAssessmentFromEnquiry(params: {
  projectRef: string;
  applicantName: string;
  siteAddress: string;
  lotNum: string;
  planLbl: string;
  lga: string;
  blockSizeM2: number;
  bedrooms: number;
  serviceType: string;
  notes: string;
}) {
  const st = params.serviceType.toLowerCase();
  const deliverables = {
    ossm: st.includes("ossm") || st.includes("septic") || st.includes("bundle") || st === "all",
    see: st.includes("see") || st.includes("da") || st.includes("bundle") || st === "all",
    secp: st.includes("secp") || st.includes("escp") || st.includes("erosion") || st.includes("bundle") || st === "all",
    vmp: st.includes("vmp") || st.includes("veg") || st.includes("bundle") || st === "all",
    kpom: st.includes("kpom") || st.includes("koala") || st.includes("bundle") || st === "all",
    rfi: st.includes("rfi"),
  };
  if (!Object.values(deliverables).some(Boolean)) {
    deliverables.ossm = true;
    deliverables.see = true;
  }

  return {
    project_ref: params.projectRef,
    applicant_name: params.applicantName,
    site_address: params.siteAddress,
    lot_number: params.lotNum,
    plan_label: params.planLbl,
    lga: params.lga,
    deliverables,
    is_multiple_occupancy: false,
    block_size_m2: Math.round(params.blockSizeM2),
    development_description: "Combined Secondary On-Site Wastewater Treatment and Disposal System",
    bedrooms: params.bedrooms,
    water_supply: "roof_full_water_saving",
    wastewater_components: { toilet: true, bathroom: true, laundry: true, kitchen: true },
    treatment_system: "secondary_reed_bed",
    land_application_type: "eta_beds",
    buffer_feature: "gully",
    buffer_distance_m: 45,
    morand_code: "co",
    soil_texture_id: 9,
    reed_bed_wetted_depth_m: 0.7,
    root_zone_depth_mm: 300,
    gravel_depth_mm: 300,
    trench_width_m: 2.0,
    trench_separation_m: 2.0,
    site_eval: {
      assessment_date: new Date().toISOString().slice(0, 10),
      recent_weather: "Dry with intermittent showers",
      existing_system_notes: params.notes,
      existing_vegetation: "Mixed grass cover and scattered trees",
      slope_pct: 6.0,
      slope_range_text: "5-7%",
      landform: "linear_planar",
      landform_notes: "Linear planar slope across proposed LAA",
      aspect: "North-East",
      exposure: "high",
      boulders_rocks: "None encountered",
      boulders_limiting: false,
      flooding_potential: "None (above 1:20 and 1:100 year flood levels)",
      below_1_in_20_flood: false,
      below_1_in_100_flood: false,
      site_drainage: "Good; no surface dampness observed",
      surface_dampness: false,
      waterlogging_vegetation: "No sedges observed",
      waterlogging_present: false,
      surface_condition: "Grassed; no cracking or ponding",
      surface_cracking_or_bare: false,
      fill_notes: "None",
      contains_fill: false,
      erosion_notes: "No rills, slips, or cracks observed",
      erosion_present: false,
      depth_to_water_table_m: 3.0,
      run_on_diversion_proposed: "Construct upslope run-on diversion swale above LAA",
      run_off_control_proposed: "Plant double row of Lomandra hystrix (1.0 m offset) downslope of ETA bed",
      reserve_laa_available: true,
      dist_perennial_watercourse_m: 150,
      dist_gully_m: 45,
      dist_domestic_bore_m: 300,
      dist_property_boundary_m: 20,
      boundary_is_downgradient: true,
      dist_dwelling_m: 15,
      septic_to_dwelling_m: 4.5,
      dist_nearest_small_tree_m: 6,
    },
    boreholes: [
      {
        borehole_id: "BH1 (Upper LAA)",
        bolus_ribbon_mm: "40-50 mm",
        bolus_description: "Plastic clay loam / strongly structured light clay",
        depth_to_bedrock_m: 3.0,
        depth_to_water_table_m: 3.0,
        horizons: [
          { horizon: "A", depth_top_mm: 0, depth_bottom_mm: 150, classification: "Topsoil", texture_moist: "loamy", structure_moist: "moderate", colour: "Dark brown", coarse_fragments_pct: 5, ph: 6.0, dispersive_class: 2, is_disposal_level: false },
          { horizon: "B", depth_top_mm: 150, depth_bottom_mm: 1000, classification: "Clay loam / light clay", texture_moist: "subplastic", structure_moist: "strong", colour: "Red-brown", coarse_fragments_pct: 5, ph: 6.0, dispersive_class: 2, is_disposal_level: true },
        ],
      },
      {
        borehole_id: "BH2 (Lower LAA)",
        bolus_ribbon_mm: "40-50 mm",
        bolus_description: "Consistent profile across lower LAA",
        depth_to_bedrock_m: 3.0,
        depth_to_water_table_m: 3.0,
        horizons: [
          { horizon: "A", depth_top_mm: 0, depth_bottom_mm: 150, classification: "Topsoil", texture_moist: "loamy", structure_moist: "moderate", colour: "Dark brown", coarse_fragments_pct: 5, ph: 6.0, dispersive_class: 2, is_disposal_level: false },
          { horizon: "B", depth_top_mm: 150, depth_bottom_mm: 1000, classification: "Clay loam / light clay", texture_moist: "subplastic", structure_moist: "strong", colour: "Red-brown", coarse_fragments_pct: 5, ph: 6.0, dispersive_class: 2, is_disposal_level: true },
        ],
      },
    ],
    consultant: {
      name: "Field To Forest Environmental Consulting",
      qualification: "B.App.Sci. (Natural Resource Management)",
      licence_number: null,
      company: "Field To Forest",
      phone: "",
      email: "hello@fieldtoforestfarm.com.au",
      postal_address: "Lismore NSW 2480",
    },
  };
}
