/**
 * Guided Northern Rivers / Lismore Compliance & Merit-Justification Questionnaires
 * Covers SEE (DA), OSSM (s68), SECP/SWMP (Blue Book), VMP (DCP Ch.14/11), and KPoM (CKPoM/SEPP Ch.4).
 * Answers persist in assessment.questionnaires[reportType] and feed directly into Gemini RAG drafting
 * so every non-compliance / variation gets a concrete, clause-cited performance-based merit argument.
 */

import { escHtml as escQ } from "./dom-utils.js?v=59645714";

export const REPORT_QUESTIONNAIRES = {
  see: {
    title: "SEE — Northern Rivers DA & Merit-Justification Questionnaire",
    subtitle: "Tick Complies, flag any DCP/LEP/RFS Variation for AI merit justification, or mark N/A. Saved with your job and fed directly to Gemini RAG.",
    sections: [
      {
        heading: "1. Neighbouring Uses, Setbacks & Buffers",
        items: [
          {
            id: "see_neighbour_250m",
            label: "Neighbouring Buildings & 250 m Farm-Stay / Tourism Setback",
            clause: "Codes SEPP (250 m CDC) vs Lismore LEP Cl. 5.24 & DCP Ch. 11 (DA Merit)",
            hint: "Codes SEPP 250 m applies to CDC only. Under a DA, Council assesses visual, acoustic & agricultural impacts on merit — confirm whether neighbouring buildings are dwellings or farm sheds.",
            chips: [
              "Neighbour structure is a farm shed/outbuilding (50 m DCP Ch. 11 buffer, not a dwelling)",
              "Existing forested gully & ridgeline screens all sightlines and buffers noise",
              "Cabin decks, glazing & outdoor areas oriented away from neighbouring boundary",
              "Guest Plan of Management enforces 10:00 pm–7:00 am quiet hours & no amplified music/events",
              "Visual vegetation buffer sits strictly outside the cleared RFS APZ",
            ],
          },
          {
            id: "see_ag_spray_drift",
            label: "Adjoining Agricultural Spray-Drift & Intensive Farming Buffers",
            clause: "Lismore DCP Part A Ch. 11 (150 m Horticulture / 80 m + 30 m Bio-Buffer / 300 m De-husking / 50 m Yards)",
            hint: "Verify adjoining rural land uses (grazing pasture vs macadamias, avocados, blueberries, cattle yards, or de-husking sheds).",
            chips: [
              "Adjoining properties are extensive grazing/pasture only (no horticulture or spraying)",
              "Minimum 150 m separation achieved to nearest horticultural rows",
              "Reduced 80 m setback supported by 30 m wide permeable biological buffer (DCP Ch. 11)",
              "Topographical ridge & prevailing winds shield cabins from adjoining farm activities",
            ],
          },
          {
            id: "see_road_setback",
            label: "Front Road & Side/Rear Boundary Setbacks",
            clause: "Lismore DCP Part A Ch. 1 (15 m Local Rural / 28 m Regional Road)",
            hint: "Flag any front or side boundary variation so the SEE argues rural streetscape compatibility and screening.",
            chips: [
              "All proposed structures exceed 15 m local / 28 m regional road setback",
              "Screened from public road by natural terrain and retained boundary trees",
              "Consistent with established rural setback pattern along the road",
              "Zero overshadowing or overlooking of adjoining properties",
            ],
          },
        ],
      },
      {
        heading: "2. Public Road Condition, Sight Distance & Crossover",
        items: [
          {
            id: "see_road_surface_width",
            label: "Public Road Surface & Width (Sealed / >= 6 m vs Unsealed Narrow Rural Road)",
            clause: "Northern Rivers Development & Design Manual Spec D1 / DCP Ch. 7",
            hint: "If fronting an unsealed or < 6 m gravel road, justify on low incremental traffic generation and safe rural operating speeds.",
            chips: [
              "Public road is unsealed gravel (< 6 m) — low incremental traffic (~4–8 veh/day) causes negligible impact",
              "Existing rural road already safely services established dwellings and farm vehicles",
              "No heavy articulated/commercial delivery trucks proposed (light passenger vehicles only)",
              "Internal driveway widened at crossover to allow simultaneous entry/exit off road reserve",
            ],
          },
          {
            id: "see_sight_distance",
            label: "Driveway Crossover Sight Distance (Austroads SISD / 300 m Rural Check)",
            clause: "Northern Rivers Design Manual / Roads Act 1993 s.138",
            hint: "Note actual left/right sight distances in metres if < 300 m and how vegetation clearing or low speed environment mitigates risk.",
            chips: [
              "Complies with Austroads Safe Intersection Sight Distance (SISD) in both directions",
              "Minor roadside vegetation trimming at crossover improves sightlines",
              "Local curved/unsealed alignment results in low 50–60 km/h actual vehicle speeds",
              "Existing legal crossover upgraded to Council rural standard with sealed/gravel apron & pipe culvert",
            ],
          },
          {
            id: "see_parking_manoeuvre",
            label: "On-Site Parking, Forward Entry/Exit & Manoeuvring",
            clause: "Lismore DCP Part A Ch. 7 — Off-Street Carparking",
            hint: "Confirm dedicated guest/resident bays and forward entry/exit onto the public road.",
            chips: [
              "Dedicated all-weather parking spaces provided for dwelling and each cabin",
              "All vehicles enter and exit the public road in a forward direction",
              "Internal turning area accommodates both guest vehicles and RFS Cat 1 tankers",
            ],
          },
        ],
      },
      {
        heading: "3. Bushfire (PBP 2019), Multi-Tank SWS & APZ Balance",
        items: [
          {
            id: "see_rfs_sws_70m",
            label: "RFS Dedicated SWS Tanks & 70 m Hose-Lay Reach (Multi-Tank / Shared Cabin Tank)",
            clause: "PBP 2019 Table 5.3d / Table 7.4a (p. 67) & Table 6.8c (p. 59) / AS 2419.1",
            hint: "Specify exact tank layout (e.g. 20 kL dwelling + 20 kL shared cabin tank) and confirm <= 70 m unobstructed hose reach to far wall of all buildings.",
            chips: [
              "Primary dwelling served by dedicated 20,000 L concrete/metal SWS tank (Table 5.3d > 1 ha)",
              "Cabins 1 & 2 served by shared 20,000 L concrete/metal SWS tank (10,000 L/building per Table 6.8c)",
              "<= 70 m unobstructed hose-lay from 4 m hardened Cat 1 hardstand to furthest corner of both cabins",
              "65 mm Storz outlet, metal ball valve, all-metal external pipes & clear RFS signage from access road",
            ],
          },
          {
            id: "see_rfs_access_200m",
            label: "RFS Property Access (> 200 m Dead-End, 4 m Width, 12 m Ø Turning & Passing Bays)",
            clause: "PBP 2019 Table 6.8b (Farm-Stay Variation) / Table 5.3b / Table 7.4a (p. 66)",
            hint: "Note if buildings are > 200 m from the public road (requires alternative exit or BPAD performance solution with passing bays).",
            chips: [
              "4 m wide all-weather 2WD access, 4 m vertical clearance, >= 23 t load capacity & 12 m Ø turning circle",
              "Farm-stay accommodation qualifies for Table 6.8b variation (Table 5.3b rural access standards)",
              "Access > 200 m from public road: passing bays (20 m × 2 m = 6 m wide) every 200 m addressed by BPAD consultant",
              "Short pinch-point constriction (3.5–4.0 m, < 30 m long) compliant with PBP Table 7.4a Note",
            ],
          },
          {
            id: "see_apz_vs_veg",
            label: "Bushfire APZ vs Visual Screen / Koala Habitat Conflict Check",
            clause: "PBP 2019 Appendix 4 & Lismore DCP Ch. 14",
            hint: "Ensure vegetation screens and VMP/Koala plantings stay outside the cleared APZ so BAL ratings don't jump to BAL-40/FZ.",
            chips: [
              "Managed Inner Protection Area (IPA) / APZ maintained clear around all dwellings & cabins",
              "All boundary visual screening & VMP/Koala plantings sit strictly outside the APZ",
              "Buildings sited in existing cleared paddock — zero native tree removal needed for APZ",
            ],
          },
        ],
      },
      {
        heading: "4. Amenity, Hazards, Contamination & Heritage",
        items: [
          {
            id: "see_noise_pom",
            label: "Noise, Lighting, Privacy & Guest Plan of Management",
            clause: "EP&A Act 1979 s.4.15(1)(b) & Lismore DCP Part A Ch. 1 / Ch. 4",
            hint: "Detail guest rules, lighting controls, and acoustic separation to prevent neighbour objections.",
            chips: [
              "Guest Plan of Management: 10:00 pm–7:00 am quiet hours, max 2 guests/cabin, no parties/weddings",
              "Downward-shielded warm exterior lighting prevents glare and nocturnal fauna disturbance",
              "Decks & habitable windows oriented away from neighbouring lots toward internal farm views",
            ],
          },
          {
            id: "see_flood_stormwater",
            label: "Flood Freeboard, Overland Flow & Stormwater Dispersion",
            clause: "Lismore LEP Cl. 5.21 & Cl. 6.3 / DCP Ch. 8 & Ch. 22",
            hint: "Confirm ridge/flood-free siting and roofwater tank overflow dispersion away from neighbours and OSSM beds.",
            chips: [
              "All habitable buildings sited well above 1% AEP flood level with flood-free access",
              "Roofwater captured in rainwater tanks with rock-armoured level-spreader overflow",
              "Clean stormwater diverted upslope of OSSM disposal beds and away from adjoining lots",
            ],
          },
          {
            id: "see_contam_heritage",
            label: "Legacy Cattle Tick Dips, Agricultural Contamination & Aboriginal Heritage",
            clause: "SEPP (Resilience & Hazards) 2021 Ch. 4 & Lismore LEP Cl. 5.10",
            hint: "Check 200 m cattle dip buffer, old banana/orchard history, and AHIMS check.",
            chips: [
              "Confirmed > 200 m from registered legacy NSW Cattle Tick Dip sites",
              "No historical intensive dipping/chemical mixing on proposed building footprints",
              "No mapped LEP heritage items; AHIMS search clear & unexpected finds protocol adopted",
            ],
          },
        ],
      },
    ],
  },

  ossm: {
    title: "OSSM (Section 68) — Lismore Strategy 2013 & Site Departure Questionnaire",
    subtitle: "Check setbacks, soil limitations, composting/greywater split, and any departures from Lismore OSSM Strategy (2013) so Gemini justifies them cleanly.",
    sections: [
      {
        heading: "1. Statutory Buffers & Setbacks (LCC Strategy Table 2)",
        items: [
          {
            id: "ossm_watercourse_buffer",
            label: "Watercourse & Gully Setbacks (100 m Perennial / 40 m Ephemeral)",
            clause: "Lismore OSSM Strategy 2013 Part B Table 2",
            hint: "Flag any departure < 40 m to dry gully or < 100 m to perennial creek so secondary treatment & vegetative filter mitigations are detailed.",
            chips: [
              "LAA achieves >= 100 m to perennial watercourse & >= 40 m to ephemeral gully",
              "Secondary treatment (Subsurface Reed Bed / AWTS) justifies site-specific buffer merit",
              "Upslope diversion swale & downslope double-row Lomandra filter strip installed",
            ],
          },
          {
            id: "ossm_boundary_dwelling",
            label: "Property Boundary (3–12 m), Dwelling, Bore & Tank Setbacks",
            clause: "Lismore OSSM Strategy 2013 Table 2 & AS/NZS 1547",
            hint: "Verify 6 m downgradient / 3 m upgradient boundary setback, 15 m water tank, and 250 m domestic bore.",
            chips: [
              "All boundary, dwelling, and rainwater tank setbacks fully met and GPS-verified",
              "Upslope cut-off drain prevents any downslope seepage toward property boundary",
              "No domestic groundwater bores within 250 m of LAA",
            ],
          },
        ],
      },
      {
        heading: "2. Slope, Soils, Contours & Reserve Area",
        items: [
          {
            id: "ossm_slope_landform",
            label: "Slope Gradient, Contour Alignment & Upslope Run-On",
            clause: "Lismore OSSM Strategy Appendix E Table 8",
            hint: "Note if slope exceeds 15% or beds require contour benching/diversion swales.",
            chips: [
              "Linear/divergent slope <= 15%; ETA beds aligned strictly parallel to NSW contours",
              "Upslope clean-water catch drain diverts all stormwater around beds & reed beds",
              "100% Reserve LAA mapped clear of driveways, buildings & earthworks",
            ],
          },
          {
            id: "ossm_soil_depth_wt",
            label: "Soil Depth, Water Table & Dispersive Clay (Emerson Class)",
            clause: "Lismore OSSM Strategy Appendix E Table 9 & Morand (1994)",
            hint: "Record any shallow bedrock, seasonal water table, mottling, or Emerson Class 3–4 sodic clay.",
            chips: [
              "Boreholes confirm >= 1.0 m soil depth with no mottling or groundwater table",
              "Gypsum amelioration (1 kg/m²) specified across base of ETA beds for dispersive clay",
              "Imported sandy loam / topsoil capping ensures vigorous evapotranspiration turf",
            ],
          },
        ],
      },
      {
        heading: "3. Treatment System, Composting Split & Catchment",
        items: [
          {
            id: "ossm_composting_greywater",
            label: "Composting Toilet Accreditation & Greywater-Only Split",
            clause: "AS/NZS 1546.2 & Lismore OSSM Strategy Table 10",
            hint: "Specify composting toilet model, zero blackwater entry, and humus burial setback if applicable.",
            chips: [
              "NSW Health accredited waterless composting toilet installed — zero blackwater enters tank/LAA",
              "Greywater-only 1,800 L+ primary septic tank sized strictly per LCC Table 10",
              "Finished compost humus burial site >= 40 m from gullies and >= 100 m from streams",
            ],
          },
          {
            id: "ossm_commercial_grease",
            label: "Agritourism Peak Surge, Commercial Kitchen & Grease Arrestor",
            clause: "AS/NZS 3500.2 & Lismore OSSM Strategy Part B",
            hint: "Confirm whether food preparation/cabin surges require grease trap or surge tank sizing.",
            chips: [
              "Dedicated grease arrestor (>= 1,000 L) installed upstream of primary septic",
              "Weekend tourist surge buffered via secondary reed bed hydraulic retention",
              "Domestic household & self-contained cabin greywater only — no commercial trade waste",
            ],
          },
          {
            id: "ossm_rous_water",
            label: "Rous Water Drinking Water Catchment (NorBE)",
            clause: "Rous Water OSSM Guidelines (2008) & Lismore LEP Cl. 6.4",
            hint: "Flag if inside Rocky Creek / Emigrant Creek / Wilsons River catchment.",
            chips: [
              "Site is outside the mapped Rous Water Drinking Water Catchment",
              "Inside catchment — secondary treatment + 50-yr P-sorption achieves NorBE",
            ],
          },
        ],
      },
    ],
  },

  secp: {
    title: "SECP / SWMP — NSW Blue Book Vol. 1 Site Compliance Questionnaire",
    subtitle: "Verify erosion, dispersive clay, sediment fence & washout controls before drafting SECP prose.",
    sections: [
      {
        heading: "Blue Book Vol. 1 & Lismore DCP Ch. 22 Controls",
        items: [
          {
            id: "secp_clean_diversion",
            label: "Upslope Clean-Water Diversion Swale / Bund (SD 5-5)",
            clause: "NSW Blue Book Vol. 1 SD 5-5",
            hint: "Confirm upslope runoff is routed cleanly around disturbed building/driveway pads.",
            chips: ["Upslope earth diversion bund installed before stripping topsoil", "Discharged to stable grassed area via rock check level spreader"],
          },
          {
            id: "secp_perimeter_silt",
            label: "Downslope Sediment Fences (SD 6-8) & Slope Spacing",
            clause: "NSW Blue Book Vol. 1 SD 6-8 & Lismore Spec D7",
            hint: "Confirm geotextile silt fence follows contours with upslope returns every 20 m.",
            chips: ["Geotextile silt fence trenched 150 mm deep along downslope contour", "De-silted whenever accumulated sediment reaches 30% height"],
          },
          {
            id: "secp_site_entry",
            label: "Stabilised Site Access Pad (SD 7-1) & Mud Control",
            clause: "NSW Blue Book Vol. 1 SD 7-1",
            hint: "Confirm coarse aggregate shaker pad at road crossover.",
            chips: ["15 m × 3 m coarse aggregate (50–75 mm) entry pad installed at crossover", "All construction vehicles restricted to formed gravel accessway"],
          },
          {
            id: "secp_dispersive_gypsum",
            label: "Dispersive Soil (Type D) Gypsum & Sediment Basin Check",
            clause: "NSW Blue Book Vol. 1 Ch. 6 & RUSLE",
            hint: "Note gypsum flocculation/amelioration or staging works < 2,500 m² to avoid sediment basin trigger.",
            chips: ["Works staged so exposed bare soil remains < 2,500 m² at any time", "Gypsum applied to exposed Type D dispersive subsoils prior to rain"],
          },
          {
            id: "secp_stockpile_washout",
            label: "Bunded Stockpiles (SD 4-1), Concrete Washout & 20-Day Stabilisation",
            clause: "NSW Blue Book Vol. 1 SD 4-1 & POEO Act s.120",
            hint: "Confirm washout bay location and progressive grassing/hydromulch hold point.",
            chips: ["Topsoil stockpiles sited > 5 m from drainage lines & bunded with silt fence", "Lined concrete washout bay on site; disturbed soil stabilised within 20 days"],
          },
        ],
      },
    ],
  },

  vmp: {
    title: "VMP — Northern Rivers Restoration & Bio-Buffer Questionnaire",
    subtitle: "Verify APZ boundaries, DCP Ch. 11 biological buffers, regional weeds & 5-year KPIs.",
    sections: [
      {
        heading: "DCP Ch. 14, Ch. 11 & PBP 2019 Interface",
        items: [
          {
            id: "vmp_apz_exclusion",
            label: "PBP 2019 Bushfire APZ Exclusion (Zero Infill Planting Inside APZ)",
            clause: "PBP 2019 Appendix 4 & DCP Ch. 14",
            hint: "Confirm restoration zones sit cleanly outside dwelling & cabin APZs.",
            chips: ["All VMP revegetation zones sit strictly outside the cleared RFS APZ", "APZ boundary pegged in field prior to tubestock installation"],
          },
          {
            id: "vmp_bio_buffer",
            label: "DCP Ch. 11 Agricultural Biological Buffer (30 m Width & Permeability)",
            clause: "Lismore DCP Part A Ch. 11",
            hint: "Confirm 30 m width, 4–5 m staggered tree/shrub spacing, and >= 50% wind permeability if mitigating spray drift.",
            chips: ["30 m wide multi-stratum buffer with 4–5 m staggered spacing (>= 50% permeable)", "Not triggered (adjoining land is grazing/native bushland only)"],
          },
          {
            id: "vmp_weed_control",
            label: "Priority Weeds (Camphor, Lantana, Privet, Cat's Claw) & Assisted Regen",
            clause: "Biosecurity Act 2015 (NSW) General Biosecurity Duty",
            hint: "Note dominant woody/vine weeds and staged cut-scrape-paint vs drill-and-fill method.",
            chips: ["Staged primary weed control (cut-scrape-paint / drill-and-fill Camphor & Privet)", "Selective hand weeding around regenerating Big Scrub native seedlings"],
          },
          {
            id: "vmp_monitoring",
            label: "Local-Provenance Tubestock, Stock Exclusion & 5-Year Photopoints",
            clause: "Lismore DCP Part A Ch. 14",
            hint: "Confirm stock fencing, 100 mm hardwood mulch rings, and annual compliance reporting.",
            chips: ["Local Northern Rivers provenance tubestock + 100 mm hardwood mulch rings", "Stock exclusion fencing installed & GPS photopoints monitored for 5 years"],
          },
        ],
      },
    ],
  },

  kpom: {
    title: "KPoM — Lismore CKPoM & SEPP Biodiversity Ch. 4 Questionnaire",
    subtitle: "Verify PKFT avoidance, AS 4970 TPZs, koala-safe fencing, dog rules & offset planting.",
    sections: [
      {
        heading: "Koala Habitat & Threat Abatement Controls",
        items: [
          {
            id: "kpom_pkft_avoidance",
            label: "PKFT Avoidance Hierarchy & Mature (>= 200 mm DBH) Tree Protection",
            clause: "Lismore CKPoM (2013) s.4.5 & SEPP Biodiversity Ch. 4",
            hint: "Confirm whether zero PKFTs are removed or detail why removal is unavoidable + offset ratio.",
            chips: ["Zero Preferred Koala Food Trees (PKFTs) removed — all works in cleared area", "Mature >= 200 mm DBH PKFTs fully retained and protected outside works footprint"],
          },
          {
            id: "kpom_tpz",
            label: "Tree Protection Zones (AS 4970-2009: 12 × DBH) & Spotter-Catcher",
            clause: "AS 4970-2009 & Lismore DCP Ch. 14",
            hint: "Confirm TPZ fencing during earthworks and pre-clearing fauna inspection.",
            chips: ["High-vis TPZ fencing erected at 12 × DBH prior to machinery mobilisation", "Licensed wildlife spotter-catcher engaged prior to any canopy pruning/clearing"],
          },
          {
            id: "kpom_fencing_dogs",
            label: "Koala-Safe Fencing (>= 300 mm Clearance) & Dog / Guest Pet Controls",
            clause: "Lismore CKPoM (2013) Threat Abatement",
            hint: "Confirm post-and-rail / elevated wire fencing and strict no-unrestrained-dogs policy for residents & guests.",
            chips: ["All new internal/boundary fencing >= 300 mm bottom clearance or climbable posts", "Strict no-pets policy for tourist cabins; resident dogs contained inside yard at night"],
          },
          {
            id: "kpom_traffic_offset",
            label: "Driveway Speed Calming (<= 20 km/h) & Offset Planting (Outside APZ)",
            clause: "Lismore CKPoM s.4.5 & PBP 2019",
            hint: "Confirm driveway signage, pool escape rope (if pool), and offset PKFT corridor outside RFS APZ.",
            chips: ["<= 20 km/h wildlife speed signage installed along internal rural driveway", "Compensatory local-provenance PKFT offsets planted outside RFS APZ with >= 85% survival KPI"],
          },
        ],
      },
    ],
  },
};

export function ensureQuestionnaireState(assessment) {
  if (!assessment) return {};
  if (!assessment.questionnaires || typeof assessment.questionnaires !== "object") {
    assessment.questionnaires = {};
  }
  return assessment.questionnaires;
}

export function getQuestionnaireStats(assessment, reportKey) {
  const def = REPORT_QUESTIONNAIRES[reportKey];
  if (!def) return { total: 0, answered: 0, complies: 0, variations: 0, na: 0 };
  const saved = assessment?.questionnaires?.[reportKey] || {};
  let total = 0, answered = 0, complies = 0, variations = 0, na = 0;
  for (const sec of def.sections) {
    for (const item of sec.items) {
      total++;
      const st = saved[item.id]?.status;
      if (st === "complies") { answered++; complies++; }
      else if (st === "variation") { answered++; variations++; }
      else if (st === "na") { answered++; na++; }
    }
  }
  return { total, answered, complies, variations, na };
}

/**
 * Formats a completed questionnaire into a structured array for Gemini RAG drafting.
 * Includes every answered item, its statutory clause, Complies/Variation/N/A status, selected mitigation chips, and free-text notes.
 */
export function buildQuestionnairePayloadForAi(assessment, reportKey) {
  const def = REPORT_QUESTIONNAIRES[reportKey];
  if (!def) return null;
  const saved = assessment?.questionnaires?.[reportKey] || {};
  const entries = [];
  for (const sec of def.sections) {
    for (const item of sec.items) {
      const ans = saved[item.id];
      if (!ans || (!ans.status && !ans.notes && !(ans.chips || []).length)) continue;
      entries.push({
        id: item.id,
        topic: item.label,
        clause: item.clause,
        status: ans.status || "unspecified",
        mitigations_selected: ans.chips || [],
        consultant_notes: (ans.notes || "").trim() || null,
      });
    }
  }
  return entries.length ? entries : null;
}

/**
 * Builds a concise, deterministic summary of ALL Map Studio pins, drawn CAD lines/polygons,
 * pinned distances, and multi-tank RFS SWS totals so Gemini sees every spatial detail on the map!
 */
export function buildMapContextForAi(assessment, siteMetrics = null) {
  if (!assessment) return null;
  const pins = (assessment.field_pins || []).map((p) => ({
    label: p.label,
    type: p.feature_type,
    da_status: p.da_status ?? null,
    change_of_use_type: p.change_of_use_type || null,
    change_of_use_custom: p.change_of_use_custom || null,
    bedrooms: p.bedrooms ?? null,
    storeys: p.storeys ?? null,
    building_height_m: p.building_height_m ?? null,
    materials_colours: p.materials_colours || null,
    length_m: p.length_m ?? null,
    width_m: p.width_m ?? null,
    rotation_deg: p.rotation_deg ?? 0,
    layers: p.layers || null,
    easting_mga56: p.easting_mga56 != null ? Math.round(Number(p.easting_mga56)) : null,
    northing_mga56: p.northing_mga56 != null ? Math.round(Number(p.northing_mga56)) : null,
  }));
  const drawings = (assessment.map_drawings || []).map((d) => ({
    kind: d.kind,
    subtype: d.subtype,
    label: d.label,
    width_m: d.width_m ?? null,
    length_m: d.length_m ?? null,
    area_m2: d.area_m2 ?? null,
    layers: d.layers || null,
  }));
  const rfsTanks = pins.filter((p) => p.type === "rfs_water_tank");
  const rfsTurning = pins.filter((p) => p.type === "rfs_turning_circle");
  const customSheets = (assessment.custom_plan_views || []).map((pv) => ({
    report_type: pv.report_type,
    drawing_code: pv.drawing_code,
    title: pv.title,
  }));
  if (!pins.length && !drawings.length && !customSheets.length) return null;
  const ctxObj = {
    placed_pins_count: pins.length,
    rfs_water_tank_pins: rfsTanks.map((t) => t.label),
    rfs_turning_circle_pins: rfsTurning.map((t) => t.label),
    pins,
    drawn_cad_features: drawings,
    saved_custom_plan_sheets: customSheets,
  };
  if (siteMetrics) {
    ctxObj.parametric_site_summary = {
      public_road_frontage: siteMetrics.road_info,
      total_da_gfa_m2: siteMetrics.total_da_gfa_m2,
      existing_excluded_gfa_m2: siteMetrics.existing_excluded_gfa_m2,
      max_height_m: siteMetrics.max_height_m,
      max_storeys: siteMetrics.max_storeys,
      min_front_setback_m: siteMetrics.min_front_setback_m,
      min_side_setback_m: siteMetrics.min_side_setback_m,
      min_rear_setback_m: siteMetrics.min_rear_setback_m,
      required_parking_spaces_dcp_ch7: siteMetrics.required_parking_spaces,
      est_vehicle_movements_per_day: siteMetrics.est_vehicle_movements_per_day,
      driveway_count: siteMetrics.driveway_count,
      multiple_separate_driveways: siteMetrics.has_multiple_driveways,
      driveways_individual: siteMetrics.driveways,
      max_single_driveway_length_m: siteMetrics.max_single_driveway_length_m,
      combined_all_driveways_length_m: siteMetrics.driveway_total_length_m,
      pbp_200m_passing_bay_triggered: siteMetrics.any_driveway_exceeds_200m,
      rfs_70m_all_buildings_covered: siteMetrics.rfs_70m_all_covered,
      rfs_70m_outside_buildings: siteMetrics.rfs_70m_failures,
      nearest_waterway_to_works_m: siteMetrics.nearest_waterway_to_works_m,
      works_within_40m_waterfront: siteMetrics.works_within_40m_waterfront,
      buildings_schedule: (siteMetrics.buildings || []).map((b) => ({
        label: b.label,
        da_status: b.da_status,
        change_of_use: b.change_of_use_custom || b.change_of_use_type || null,
        bedrooms: b.bedrooms,
        gfa_m2: b.gfa_m2,
        height_m: b.building_height_m,
        storeys: b.storeys,
        materials: b.materials_colours || null,
        front_setback_m: b.front_setback_m,
        side_setback_m: b.side_setback_m,
        rear_setback_m: b.rear_setback_m,
        rfs_hose_reach_m: b.rfs_hose_reach_m,
      })),
    };
  }
  return ctxObj;
}

let activeReportKey = null;
let qHooks = null;

export function updateAllQuestionnaireBadges(assessment) {
  const map = [
    ["see", "qBadgeSee"],
    ["ossm", "qBadgeOssm"],
    ["secp", "qBadgeSecp"],
    ["vmp", "qBadgeVmp"],
    ["kpom", "qBadgeKpom"],
  ];
  for (const [key, badgeId] of map) {
    const el = document.getElementById(badgeId);
    if (!el) continue;
    const st = getQuestionnaireStats(assessment, key);
    if (st.answered === 0) {
      el.textContent = `0/${st.total} checked`;
      el.className = "badge badge-info";
    } else if (st.variations > 0) {
      el.textContent = `${st.answered}/${st.total} · ${st.variations} variation${st.variations === 1 ? "" : "s"}`;
      el.className = "badge badge-warn";
    } else {
      el.textContent = `${st.answered}/${st.total} compliant ✓`;
      el.className = "badge badge-pass";
    }
  }
}

function renderQuestionnaireModalBody() {
  const bodyEl = document.getElementById("qModalBody");
  const progressEl = document.getElementById("qModalProgress");
  if (!bodyEl || !activeReportKey || !qHooks) return;
  const assessment = qHooks.getAssessment();
  const def = REPORT_QUESTIONNAIRES[activeReportKey];
  if (!assessment || !def) return;
  const store = ensureQuestionnaireState(assessment);
  store[activeReportKey] = store[activeReportKey] || {};
  const saved = store[activeReportKey];

  const st = getQuestionnaireStats(assessment, activeReportKey);
  if (progressEl) {
    progressEl.innerHTML = `
      <span class="badge badge-info">${st.answered} / ${st.total} Answered</span>
      <span class="badge badge-pass">${st.complies} Complies</span>
      <span class="badge ${st.variations > 0 ? "badge-warn" : "badge-info"}">${st.variations} Merit Variation${st.variations === 1 ? "" : "s"}</span>
      <span class="badge badge-info">${st.na} N/A</span>
    `;
  }

  bodyEl.innerHTML = def.sections
    .map(
      (sec) => `
      <div style="margin-bottom:16px;">
        <h4 style="margin:0 0 8px; font-size:0.9rem; color:var(--heading); border-bottom:1px solid var(--border); padding-bottom:4px;">${escQ(sec.heading)}</h4>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${sec.items
            .map((item) => {
              const ans = saved[item.id] || { status: "", chips: [], notes: "" };
              const selChips = new Set(ans.chips || []);
              const isVar = ans.status === "variation";
              const isComp = ans.status === "complies";
              const isNa = ans.status === "na";
              const showDetail = isVar || isComp || Boolean(ans.notes) || selChips.size > 0;
              return `
                <div class="q-item-card" data-q-item="${item.id}" style="padding:10px 12px; border-radius:9px; border:1px solid ${isVar ? "#d97706" : isComp ? "#16a34a" : "var(--border)"}; background:var(--surface-alt);">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
                    <div style="flex:1; min-width:220px;">
                      <div style="font-weight:700; font-size:0.86rem; color:var(--heading);">${escQ(item.label)}</div>
                      <div style="font-size:0.73rem; color:var(--forest-700); font-weight:600; margin-top:1px;">${escQ(item.clause)}</div>
                      <div style="font-size:0.75rem; color:var(--muted); margin-top:2px;">${escQ(item.hint)}</div>
                    </div>
                    <div style="display:flex; gap:5px; flex-shrink:0;">
                      <button type="button" class="btn btn-sm ${isComp ? "btn-primary" : "btn-outline"}" data-q-status="complies" style="padding:3px 9px; font-size:0.74rem;">✓ Complies</button>
                      <button type="button" class="btn btn-sm ${isVar ? "btn-accent" : "btn-outline"}" data-q-status="variation" style="padding:3px 9px; font-size:0.74rem;">⚠ Variation / Merit</button>
                      <button type="button" class="btn btn-sm ${isNa ? "btn-primary" : "btn-outline"}" data-q-status="na" style="padding:3px 9px; font-size:0.74rem; ${isNa ? "background:#64748b;border-color:#64748b;" : ""}">— N/A</button>
                    </div>
                  </div>
                  ${showDetail && !isNa ? `
                    <div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border);">
                      <div style="font-size:0.72rem; font-weight:700; color:${isVar ? "#b45309" : "var(--muted)"}; margin-bottom:5px;">
                        ${isVar ? "Select applicable merit justifications & add exact site measurements:" : "Quick site confirmation chips & optional notes (passed to Gemini):"}
                      </div>
                      <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:7px;">
                        ${(item.chips || [])
                          .map((ch, cIdx) => {
                            const on = selChips.has(ch);
                            return `<button type="button" data-q-chip="${cIdx}" style="border:1px solid ${on ? "var(--forest-700)" : "var(--border)"}; background:${on ? "var(--forest-700)" : "var(--surface)"}; color:${on ? "#fff" : "var(--ink)"}; border-radius:999px; padding:3px 9px; font-size:0.72rem; font-weight:600; cursor:pointer; text-align:left;">${on ? "✓ " : "+ "}${escQ(ch)}</button>`;
                          })
                          .join("")}
                      </div>
                      <textarea data-q-notes rows="2" placeholder="${isVar ? "Enter exact distance, road width, sightline in metres, or custom merit reasoning..." : "Optional site-specific note (e.g. exact measured distance or feature detail)..."}" style="width:100%; padding:6px 8px; font-size:0.79rem; border-radius:6px; border:1px solid var(--border); background:var(--surface-input); color:var(--ink);">${escQ(ans.notes || "")}</textarea>
                    </div>
                  ` : ""}
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `,
    )
    .join("");

  // Wire buttons & notes inside modal
  bodyEl.querySelectorAll(".q-item-card").forEach((card) => {
    const itemId = card.dataset.qItem;
    const itemDef = def.sections.flatMap((s) => s.items).find((x) => x.id === itemId);
    const ensureAns = () => {
      saved[itemId] = saved[itemId] || { status: "", chips: [], notes: "" };
      return saved[itemId];
    };

    card.querySelectorAll("[data-q-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ans = ensureAns();
        ans.status = ans.status === btn.dataset.qStatus ? "" : btn.dataset.qStatus;
        qHooks.onChange?.();
        renderQuestionnaireModalBody();
      });
    });

    card.querySelectorAll("[data-q-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ans = ensureAns();
        const chipText = itemDef?.chips?.[Number(btn.dataset.qChip)];
        if (!chipText) return;
        ans.chips = Array.isArray(ans.chips) ? ans.chips : [];
        const idx = ans.chips.indexOf(chipText);
        if (idx >= 0) ans.chips.splice(idx, 1);
        else ans.chips.push(chipText);
        if (!ans.status) ans.status = "complies";
        qHooks.onChange?.();
        renderQuestionnaireModalBody();
      });
    });

    const ta = card.querySelector("[data-q-notes]");
    if (ta) {
      ta.addEventListener("input", () => {
        const ans = ensureAns();
        ans.notes = ta.value;
        qHooks.onChange?.();
      });
    }
  });
}

export function openQuestionnaireModal(reportKey) {
  const def = REPORT_QUESTIONNAIRES[reportKey];
  const modal = document.getElementById("questionnaireModal");
  if (!def || !modal) return;
  activeReportKey = reportKey;
  document.getElementById("qModalTitle").textContent = def.title;
  document.getElementById("qModalSubtitle").textContent = def.subtitle;
  renderQuestionnaireModalBody();
  modal.classList.add("open");
}

export function closeQuestionnaireModal() {
  const modal = document.getElementById("questionnaireModal");
  if (modal) modal.classList.remove("open");
  if (qHooks) updateAllQuestionnaireBadges(qHooks.getAssessment());
}

export function initQuestionnaires(hooks) {
  qHooks = hooks;

  document.getElementById("btnCloseQModal")?.addEventListener("click", closeQuestionnaireModal);
  document.getElementById("btnDoneQModal")?.addEventListener("click", () => {
    closeQuestionnaireModal();
    qHooks?.showToast?.("Saved compliance questionnaire — Gemini will read every checked item & variation when drafting.", "pass", 3200);
  });
  document.getElementById("btnMarkAllComplies")?.addEventListener("click", () => {
    if (!activeReportKey || !qHooks) return;
    const assessment = qHooks.getAssessment();
    const def = REPORT_QUESTIONNAIRES[activeReportKey];
    const store = ensureQuestionnaireState(assessment);
    store[activeReportKey] = store[activeReportKey] || {};
    for (const sec of def.sections) {
      for (const item of sec.items) {
        if (!store[activeReportKey][item.id]?.status) {
          store[activeReportKey][item.id] = { status: "complies", chips: [], notes: "" };
        }
      }
    }
    qHooks.onChange?.();
    renderQuestionnaireModalBody();
  });
  document.getElementById("questionnaireModal")?.addEventListener("click", (e) => {
    if (e.target.id === "questionnaireModal") closeQuestionnaireModal();
  });

  // Wire all 5 report launcher buttons
  document.querySelectorAll("[data-open-questionnaire]").forEach((btn) => {
    btn.addEventListener("click", () => openQuestionnaireModal(btn.dataset.openQuestionnaire));
  });
}
