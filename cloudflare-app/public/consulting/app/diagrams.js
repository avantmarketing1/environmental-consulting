/**
 * Programmatic Engineering Cross-Sections & GDA2020/MGA56 GIS Site Map SVG Renderers
 * for Lismore City Council Section 68 OSSM Reports (Field To Forest Environmental Consulting).
 * Every label & dimension is dynamically driven from the single-source-of-truth model JSON.
 */

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Shared Architectural / Engineering Pin Feature Registry & Custom SVG Symbol Renderers.
 * Used identically by both the interactive Leaflet Map Studio AND the exported GIS Site Location Map (OSSM-GIS-01 / SEE-GIS-01).
 */
export const PIN_FEATURE_SPECS = {
  dwelling: { label: "Primary Dwelling", shortLabel: "DWELLING", color: "#0f172a", bg: "#e2e8f0" },
  secondary_dwelling: { label: "Secondary Dwelling", shortLabel: "2ND DWELLING", color: "#334155", bg: "#e2e8f0" },
  tourist_cabin: { label: "Tourist / Eco Cabin", shortLabel: "CABIN", color: "#047857", bg: "#d1fae5" },
  farm_shed: { label: "Farm Shed / Barn", shortLabel: "FARM SHED", color: "#78350f", bg: "#fef3c7" },
  commercial_kitchen: { label: "Commercial / Food Shed", shortLabel: "FOOD SHED", color: "#be123c", bg: "#ffe4e6" },
  septic_tank: { label: "Septic Tank", shortLabel: "SEPTIC TANK", color: "#9a3412", bg: "#ffedd5" },
  awts: { label: "AWTS Unit", shortLabel: "AWTS", color: "#c2410c", bg: "#ffedd5" },
  composting_toilet: { label: "Composting Toilet", shortLabel: "COMPOST TOILET", color: "#4d7c0f", bg: "#ecfccb" },
  distribution_box: { label: "Distribution Box", shortLabel: "DIST. BOX", color: "#475569", bg: "#e2e8f0" },
  grease_arrestor: { label: "Grease Arrestor", shortLabel: "GREASE TRAP", color: "#b45309", bg: "#fef3c7" },
  reed_bed: { label: "Reed Bed", shortLabel: "REED BED", color: "#15803d", bg: "#dcfce7" },
  pump_well: { label: "Pump Well", shortLabel: "PUMP WELL", color: "#0369a1", bg: "#e0f2fe" },
  eta_bed: { label: "ETA Bed / LAA", shortLabel: "ETA BED / LAA", color: "#1d4ed8", bg: "#dbeafe" },
  reserve_laa: { label: "Reserve LAA", shortLabel: "RESERVE LAA", color: "#0f766e", bg: "#ccfbf1" },
  borehole: { label: "Soil Borehole", shortLabel: "BH", color: "#a16207", bg: "#fef9c3" },
  water_tank: { label: "Rainwater Tank / Bore", shortLabel: "WATER TANK", color: "#0284c7", bg: "#e0f2fe" },
  rfs_water_tank: { label: "RFS Static Water Tank (SWS)", shortLabel: "RFS SWS TANK", color: "#dc2626", bg: "#fee2e2" },
  rfs_turning_circle: { label: "RFS 12m Turning Area", shortLabel: "RFS 12m TURN", color: "#b91c1c", bg: "#fee2e2" },
  swale: { label: "Diversion Swale", shortLabel: "SWALE", color: "#0e7490", bg: "#cffafe" },
  tree: { label: "Significant Tree", shortLabel: "TREE", color: "#166534", bg: "#dcfce7" },
  koala_food_tree: { label: "Koala Food Tree (PKFT)", shortLabel: "PKFT", color: "#ca8a04", bg: "#fef9c3" },
  vmp_zone: { label: "VMP Restoration Zone", shortLabel: "VMP ZONE", color: "#15803d", bg: "#dcfce7" },
  bio_buffer: { label: "Ch. 11 Bio-Buffer (30m)", shortLabel: "BIO-BUFFER", color: "#14532d", bg: "#d1fae5" },
  photopoint: { label: "VMP Photopoint", shortLabel: "PHOTO PT", color: "#0f766e", bg: "#ccfbf1" },
  sediment_fence: { label: "Silt Fence (SD 6-8)", shortLabel: "SILT FENCE", color: "#ea580c", bg: "#ffedd5" },
  diversion_bank: { label: "Clean-Water Diversion", shortLabel: "DIVERSION", color: "#0891b2", bg: "#cffafe" },
  stabilised_entry: { label: "Stabilised Access (SD 7-1)", shortLabel: "SITE ENTRY", color: "#78350f", bg: "#fef3c7" },
  stockpile: { label: "Bunded Stockpile (SD 4-1)", shortLabel: "STOCKPILE", color: "#d97706", bg: "#fef3c7" },
  sediment_basin: { label: "Sediment Basin (SD 6-4)", shortLabel: "SED BASIN", color: "#1e40af", bg: "#dbeafe" },
  concrete_washout: { label: "Concrete Washout Bay", shortLabel: "WASHOUT", color: "#475569", bg: "#f1f5f9" },
  custom_label: { label: "Map Text Label", shortLabel: "LABEL", color: "#0f172a", bg: "#f8fafc" },
  custom: { label: "Site Feature", shortLabel: "FEATURE", color: "#7c3aed", bg: "#ede9fe" },
};

/** Default physical footprints (m) for scaled CAD buildings & RFS infrastructure */
export const BUILDING_DEFAULT_DIMS = {
  dwelling: { lM: 16.0, wM: 10.0 },
  secondary_dwelling: { lM: 10.0, wM: 7.0 },
  tourist_cabin: { lM: 8.0, wM: 5.0 },
  farm_shed: { lM: 12.0, wM: 8.0 },
  commercial_kitchen: { lM: 10.0, wM: 7.0 },
  rfs_turning_circle: { lM: 12.0, wM: 12.0 },
  rfs_water_tank: { lM: 3.8, wM: 3.8 },
};

/** CAD Polyline, Polygon & Dimension Drawing Subtype Specifications */
export const MAP_DRAWING_SPECS = {
  // Polylines
  public_road: { kind: "polyline", label: "Public Road Frontage (7m)", color: "#fbbf24", casing: "#1e293b", widthM: 7.0, dash: "10,6", layers: ["common"] },
  driveway: { kind: "polyline", label: "Access Road / Driveway (4m)", color: "#e2e8f0", casing: "#334155", widthM: 4.0, dash: "8,4", layers: ["common"] },
  silt_fence: { kind: "polyline", label: "Silt Fence (SD 6-8)", color: "#f97316", casing: "#0f172a", widthM: 0, dash: "4,2", layers: ["secp"] },
  diversion_swale: { kind: "polyline", label: "Clean-Water Diversion Swale", color: "#38bdf8", casing: "#0f172a", widthM: 0, dash: "7,3", layers: ["ossm", "secp", "see"] },
  stormwater_pipe: { kind: "polyline", label: "Stormwater Dispersion Line", color: "#60a5fa", casing: "#0f172a", widthM: 0, dash: "6,3", layers: ["see", "secp"] },
  effluent_pipe: { kind: "polyline", label: "Effluent Pipe Alignment", color: "#fb923c", casing: "#0f172a", widthM: 0, dash: "6,3", layers: ["ossm"] },
  koala_fence: { kind: "polyline", label: "Koala-Safe / Exclusion Fence", color: "#c084fc", casing: "#0f172a", widthM: 0, dash: "5,3", layers: ["kpom", "vmp"] },
  // Polygons
  earthworks_zone: { kind: "polygon", label: "Disturbed Earthworks Area", color: "#f97316", fill: "rgba(249,115,22,0.28)", dash: "5,3", layers: ["secp", "see"] },
  vmp_zone: { kind: "polygon", label: "VMP Restoration Zone", color: "#22c55e", fill: "rgba(34,197,94,0.26)", dash: "6,3", layers: ["vmp"] },
  koala_offset_zone: { kind: "polygon", label: "Koala Offset Planting Zone", color: "#14b8a6", fill: "rgba(20,184,166,0.28)", dash: "6,3", layers: ["kpom", "vmp"] },
  bio_buffer_zone: { kind: "polygon", label: "Ch. 11 Bio-Buffer (30 m)", color: "#84cc16", fill: "rgba(132,204,22,0.25)", dash: "6,3", layers: ["see", "vmp"] },
  apz_zone: { kind: "polygon", label: "Bushfire APZ Envelope", color: "#ef4444", fill: "rgba(239,68,68,0.16)", dash: "7,4", layers: ["see"] },
  custom_zone: { kind: "polygon", label: "Custom Site Zone", color: "#a855f7", fill: "rgba(168,85,247,0.22)", dash: "5,3", layers: ["common"] },
  // Permanent Dimension Line
  dimension: { kind: "dimension", label: "Measured Distance", color: "#facc15", casing: "#0f172a", dash: "4,2", layers: ["common"] },
};

/** Default report layers assigned automatically by pin feature type (user can override per item) */
export const DEFAULT_PIN_LAYERS = {
  dwelling: ["common"],
  secondary_dwelling: ["common"],
  tourist_cabin: ["common"],
  farm_shed: ["common"],
  commercial_kitchen: ["common"],
  water_tank: ["common"],
  custom_label: ["common"],
  custom: ["common"],
  tree: ["common"],
  rfs_water_tank: ["see"],
  rfs_turning_circle: ["see"],
  septic_tank: ["ossm"],
  awts: ["ossm"],
  composting_toilet: ["ossm"],
  distribution_box: ["ossm"],
  grease_arrestor: ["ossm"],
  reed_bed: ["ossm"],
  pump_well: ["ossm"],
  eta_bed: ["ossm"],
  reserve_laa: ["ossm"],
  borehole: ["ossm"],
  swale: ["ossm", "secp", "see"],
  koala_food_tree: ["kpom", "vmp", "see"],
  vmp_zone: ["vmp"],
  bio_buffer: ["vmp", "see"],
  photopoint: ["vmp", "kpom"],
  sediment_fence: ["secp"],
  diversion_bank: ["secp"],
  stabilised_entry: ["secp", "see"],
  stockpile: ["secp"],
  sediment_basin: ["secp"],
  concrete_washout: ["secp"],
};

export function getEffectiveLayersForItem(item) {
  if (Array.isArray(item?.layers) && item.layers.length > 0) return item.layers;
  if (item?.feature_type) return DEFAULT_PIN_LAYERS[item.feature_type] || ["common"];
  if (item?.subtype && MAP_DRAWING_SPECS[item.subtype]) return MAP_DRAWING_SPECS[item.subtype].layers;
  return ["common"];
}

export function itemMatchesReportFilter(item, reportFilter) {
  if (!reportFilter || reportFilter === "all") return true;
  const eff = getEffectiveLayersForItem(item);
  if (Array.isArray(reportFilter)) {
    return eff.some((l) => reportFilter.includes(l));
  }
  return eff.includes("common") || eff.includes(reportFilter);
}

/** Exact NSW RFS PBP 2019 Table 5.3d / Table 7.4a / Table 6.8c SWS tank volume (L) */
export function computePbpSwsVolumeL(blockSizeM2) {
  const m2 = Number(blockSizeM2 || 10000);
  if (m2 < 1000) return 5000;
  if (m2 <= 10000) return 10000;
  return 20000;
}

/**
 * Renders the interior SVG markup for a custom architectural/engineering pin symbol centered at (0,0) in a 28x28 coordinate space.
 */
export function renderPinGlyphInner(featureType) {
  const spec = PIN_FEATURE_SPECS[featureType] || PIN_FEATURE_SPECS.custom;
  const col = spec.color;
  switch (featureType) {
    case "dwelling":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <polygon points="0,-7.5 -7.2,-1.2 7.2,-1.2" fill="#ffffff" />
        <rect x="-5.4" y="-1.4" width="10.8" height="7.4" rx="0.6" fill="#ffffff" />
        <rect x="-1.6" y="1.4" width="3.2" height="4.6" fill="${col}" />
        <rect x="-4.4" y="0.3" width="2" height="2" fill="${col}" />
        <rect x="2.4" y="0.3" width="2" height="2" fill="${col}" />
      `;
    case "secondary_dwelling":
      // Compact granny-flat / studio cottage with skillion/gable roof + side porch
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <polygon points="-1.2,-6.8 -7.4,-1.4 5.0,-1.4" fill="#ffffff" />
        <rect x="-5.8" y="-1.6" width="9.2" height="7.2" rx="0.6" fill="#ffffff" />
        <rect x="3.2" y="0.6" width="3.8" height="5.0" fill="#cbd5e1" />
        <line x1="3.0" y1="0.6" x2="7.5" y2="0.6" stroke="#ffffff" stroke-width="1.3" />
        <rect x="-2.6" y="1.6" width="2.6" height="4.0" fill="${col}" />
        <rect x="-4.8" y="0.2" width="1.7" height="1.7" fill="${col}" />
      `;
    case "tourist_cabin":
      // Distinct A-frame eco-cabin with pitched triangular roof & glazed front
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <polygon points="0,-8.0 -7.6,5.8 7.6,5.8" fill="#ffffff" />
        <polygon points="0,-3.2 -3.2,5.8 3.2,5.8" fill="${col}" />
        <line x1="-8.2" y1="5.8" x2="8.2" y2="5.8" stroke="#a7f3d0" stroke-width="1.5" stroke-linecap="round" />
        <circle cx="0" cy="-4.6" r="1.2" fill="#fde68a" />
      `;
    case "farm_shed":
      // Wide rural barn / machinery shed with pitched gable roof & wide roller-door
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <polygon points="0,-7.0 -8.2,-2.2 -8.2,5.8 8.2,5.8 8.2,-2.2" fill="#ffffff" />
        <rect x="-4.8" y="-0.6" width="9.6" height="6.4" rx="0.5" fill="${col}" />
        <line x1="-4.2" y1="1.2" x2="4.2" y2="1.2" stroke="#fde68a" stroke-width="0.9" />
        <line x1="-4.2" y1="3.0" x2="4.2" y2="3.0" stroke="#fde68a" stroke-width="0.9" />
        <line x1="-4.2" y1="4.8" x2="4.2" y2="4.8" stroke="#fde68a" stroke-width="0.9" />
      `;
    case "commercial_kitchen":
      // Farm-gate / commercial food processing building with striped awning & roof vent
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="2.6" y="-7.4" width="2.4" height="3.6" fill="#fecdd3" />
        <rect x="-7.4" y="-4.2" width="14.8" height="3.2" rx="0.8" fill="#fde68a" />
        <rect x="-6.4" y="-1.0" width="12.8" height="6.8" rx="0.6" fill="#ffffff" />
        <rect x="-4.4" y="0.8" width="4.4" height="3.2" fill="${col}" />
        <rect x="1.6" y="0.8" width="2.8" height="5.0" fill="${col}" />
      `;
    case "septic_tank":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="-7.5" y="-3.8" width="15" height="9.2" rx="3" fill="#ffffff" />
        <line x1="1.5" y1="-3.8" x2="1.5" y2="3.2" stroke="${col}" stroke-width="1.6" />
        <rect x="-5" y="-6.8" width="3.4" height="3.2" rx="0.6" fill="#fed7aa" />
        <rect x="2.2" y="-6.8" width="3.4" height="3.2" rx="0.6" fill="#fed7aa" />
        <line x1="-6" y1="1.8" x2="6" y2="1.8" stroke="#60a5fa" stroke-width="1.3" />
      `;
    case "awts":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="-7.6" y="-4.6" width="15.2" height="9.6" rx="2.2" fill="#ffffff" />
        <line x1="-2.5" y1="-4.6" x2="-2.5" y2="5" stroke="${col}" stroke-width="1.2" />
        <line x1="2.5" y1="-4.6" x2="2.5" y2="5" stroke="${col}" stroke-width="1.2" />
        <circle cx="0" cy="1.8" r="1.2" fill="#38bdf8" />
        <circle cx="-0.8" cy="-0.8" r="1.0" fill="#38bdf8" />
        <circle cx="0.9" cy="-2.2" r="0.9" fill="#38bdf8" />
        <circle cx="5.2" cy="-1.2" r="1.4" fill="#22c55e" />
      `;
    case "composting_toilet":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="-6.6" y="-1.5" width="13.2" height="7.2" rx="1.6" fill="#ffffff" />
        <rect x="-3.4" y="-6.4" width="6.8" height="4.8" rx="1.4" fill="#dcfce7" />
        <line x1="5.2" y1="-1.5" x2="5.2" y2="-7.8" stroke="#ffffff" stroke-width="1.8" />
        <path d="M -3.5 2.4 Q 0 -0.2 3.5 2.4" fill="none" stroke="${col}" stroke-width="1.5" />
      `;
    case "distribution_box":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="-5.8" y="-5.8" width="11.6" height="11.6" rx="1.4" fill="#ffffff" />
        <line x1="-8.5" y1="0" x2="-1" y2="0" stroke="${col}" stroke-width="1.8" />
        <line x1="0" y1="0" x2="8.5" y2="-4.2" stroke="${col}" stroke-width="1.6" />
        <line x1="0" y1="0" x2="8.5" y2="0" stroke="${col}" stroke-width="1.6" />
        <line x1="0" y1="0" x2="8.5" y2="4.2" stroke="${col}" stroke-width="1.6" />
      `;
    case "grease_arrestor":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="-7.2" y="-5" width="14.4" height="10.4" rx="1.6" fill="#ffffff" />
        <rect x="-6.2" y="-3.8" width="8" height="3.2" fill="#f59e0b" />
        <line x1="2.4" y1="-5" x2="2.4" y2="3" stroke="${col}" stroke-width="1.6" />
        <path d="M -3 1.4 Q -1.2 3.8 0.6 1.4" fill="none" stroke="${col}" stroke-width="1.4" />
      `;
    case "reed_bed":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="-7.4" y="0.8" width="14.8" height="5.4" rx="1.5" fill="#ffffff" />
        <line x1="-4" y1="1" x2="-4.6" y2="-6.2" stroke="#bbf7d0" stroke-width="1.7" stroke-linecap="round" />
        <line x1="0" y1="1" x2="0" y2="-7.6" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" />
        <line x1="4" y1="1" x2="4.6" y2="-6.2" stroke="#bbf7d0" stroke-width="1.7" stroke-linecap="round" />
        <ellipse cx="-4.6" cy="-6.4" rx="1.2" ry="2.2" fill="#fde68a" />
        <ellipse cx="0" cy="-7.4" rx="1.2" ry="2.4" fill="#fde68a" />
        <ellipse cx="4.6" cy="-6.4" rx="1.2" ry="2.2" fill="#fde68a" />
      `;
    case "pump_well":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <circle cx="0" cy="0" r="6.8" fill="none" stroke="#ffffff" stroke-width="1.8" />
        <path d="M 0,4.5 L 0,-4.2 M -3.6,-1 L 0,-4.6 L 3.6,-1" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      `;
    case "eta_bed":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="-7.2" y="-5.6" width="14.4" height="11.2" rx="1.5" fill="#ffffff" />
        <line x1="-5.2" y1="-2.8" x2="5.2" y2="-2.8" stroke="${col}" stroke-width="1.7" stroke-dasharray="2.4,1.2" />
        <line x1="-5.2" y1="0" x2="5.2" y2="0" stroke="${col}" stroke-width="1.7" stroke-dasharray="2.4,1.2" />
        <line x1="-5.2" y1="2.8" x2="5.2" y2="2.8" stroke="${col}" stroke-width="1.7" stroke-dasharray="2.4,1.2" />
      `;
    case "reserve_laa":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="-7" y="-5.4" width="14" height="10.8" rx="1.5" fill="none" stroke="#ffffff" stroke-width="1.7" stroke-dasharray="2.6,1.6" />
        <line x1="-4.8" y1="3.4" x2="4.8" y2="-3.4" stroke="#99f6e4" stroke-width="1.4" />
        <line x1="-4.8" y1="-3.4" x2="4.8" y2="3.4" stroke="#99f6e4" stroke-width="1.4" />
      `;
    case "borehole":
      // Standard AS 1726 geotechnical borehole target (alternating filled/open quadrants + crosshairs)
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <circle cx="0" cy="0" r="6.6" fill="#ffffff" stroke="#0f172a" stroke-width="1.2" />
        <path d="M 0,0 L 0,-6.6 A 6.6,6.6 0 0,1 6.6,0 Z" fill="#0f172a" />
        <path d="M 0,0 L 0,6.6 A 6.6,6.6 0 0,1 -6.6,0 Z" fill="#0f172a" />
        <line x1="-9.2" y1="0" x2="9.2" y2="0" stroke="#ffffff" stroke-width="1.1" />
        <line x1="0" y1="-9.2" x2="0" y2="9.2" stroke="#ffffff" stroke-width="1.1" />
      `;
    case "water_tank":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <path d="M 0,-7.4 C 3.8,-2.2 5.4,0.8 5.4,3.2 A 5.4,5.4 0 0,1 -5.4,3.2 C -5.4,0.8 -3.8,-2.2 0,-7.4 Z" fill="#ffffff" />
      `;
    case "swale":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <path d="M -7,-2 Q 0,4.5 7,-2" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" />
        <path d="M -5.5,2.5 Q 0,7.5 5.5,2.5" fill="none" stroke="#a5f3fc" stroke-width="1.7" stroke-linecap="round" />
      `;
    case "tree":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <circle cx="0" cy="-2.2" r="5.2" fill="#bbf7d0" stroke="#ffffff" stroke-width="1.2" />
        <rect x="-1.4" y="2.2" width="2.8" height="5.2" fill="#fde68a" />
      `;
    case "rfs_water_tank":
      return `
        <circle cx="0" cy="0" r="12.5" fill="#dc2626" stroke="#ffffff" stroke-width="2" />
        <circle cx="0" cy="0" r="8.2" fill="#ffffff" />
        <text x="0" y="2.8" text-anchor="middle" font-size="6.8" font-weight="900" fill="#b91c1c">SWS</text>
      `;
    case "rfs_turning_circle":
      return `
        <circle cx="0" cy="0" r="12.5" fill="#991b1b" stroke="#ffffff" stroke-width="2" />
        <circle cx="0" cy="0" r="7.2" fill="none" stroke="#fef08a" stroke-width="1.8" stroke-dasharray="3,2" />
        <polygon points="6.2,-3.5 9.2,0.5 4.2,1.2" fill="#fef08a" />
        <text x="0" y="2.4" text-anchor="middle" font-size="5.6" font-weight="900" fill="#ffffff">12m</text>
      `;
    case "custom_label":
      return `
        <circle cx="0" cy="0" r="12.5" fill="#0f172a" stroke="#ffffff" stroke-width="2" />
        <text x="0" y="3.5" text-anchor="middle" font-size="10.5" font-weight="900" fill="#facc15">T</text>
      `;
    case "koala_food_tree":
      return `
        <circle cx="0" cy="0" r="12.5" fill="#166534" stroke="#facc15" stroke-width="2.4" />
        <circle cx="-3.6" cy="-2.5" r="3.4" fill="#fef08a" />
        <circle cx="3.6" cy="-2.5" r="3.4" fill="#fef08a" />
        <circle cx="0" cy="-4.6" r="3.8" fill="#dcfce7" />
        <rect x="-1.5" y="1.4" width="3" height="6.2" fill="#fde68a" />
      `;
    case "vmp_zone":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <path d="M -6,4 C -6,-4 0,-7 6,-6 C 5,1 1,6 -6,4 Z" fill="#bbf7d0" stroke="#ffffff" stroke-width="1.1" />
        <line x1="-5.5" y1="4.5" x2="3.5" y2="-3.5" stroke="${col}" stroke-width="1.5" stroke-linecap="round" />
      `;
    case "bio_buffer":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <circle cx="-4.2" cy="-1.5" r="3.3" fill="#86efac" />
        <circle cx="0" cy="-3.5" r="3.8" fill="#bbf7d0" />
        <circle cx="4.2" cy="-1.5" r="3.3" fill="#86efac" />
        <line x1="-7" y1="5.2" x2="7" y2="5.2" stroke="#fde68a" stroke-width="1.8" stroke-dasharray="2.5,1.5" />
      `;
    case "photopoint":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="-6.8" y="-3.8" width="13.6" height="9" rx="1.8" fill="#ffffff" />
        <rect x="-3" y="-6.2" width="6" height="2.6" rx="0.8" fill="#99f6e4" />
        <circle cx="0" cy="0.8" r="2.8" fill="${col}" />
      `;
    case "sediment_fence":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <line x1="-7" y1="-4.5" x2="-7" y2="5.5" stroke="#ffffff" stroke-width="1.8" />
        <line x1="0" y1="-4.5" x2="0" y2="5.5" stroke="#ffffff" stroke-width="1.8" />
        <line x1="7" y1="-4.5" x2="7" y2="5.5" stroke="#ffffff" stroke-width="1.8" />
        <line x1="-7" y1="-2" x2="7" y2="-2" stroke="#fed7aa" stroke-width="2.2" />
        <line x1="-7" y1="2.2" x2="7" y2="2.2" stroke="#fed7aa" stroke-width="2.2" />
      `;
    case "diversion_bank":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <path d="M -7,3 L 5,-3 M 1,-5 L 6.2,-3.2 L 3.8,1.5" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      `;
    case "stabilised_entry":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <polygon points="-4,-6.5 4,-6.5 7,6 -7,6" fill="#fde68a" stroke="#ffffff" stroke-width="1" />
        <line x1="0" y1="-4.5" x2="0" y2="4.5" stroke="${col}" stroke-width="1.6" stroke-dasharray="2,2" />
      `;
    case "stockpile":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <polygon points="0,-6.2 -7.5,5.2 7.5,5.2" fill="#fef3c7" stroke="#ffffff" stroke-width="1.2" />
      `;
    case "sediment_basin":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <polygon points="-7.5,-3 7.5,-3 5,5 -5,5" fill="#93c5fd" stroke="#ffffff" stroke-width="1.4" />
        <line x1="-5" y1="0.5" x2="5" y2="0.5" stroke="#ffffff" stroke-width="1.3" stroke-dasharray="2,1.5" />
      `;
    case "concrete_washout":
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <rect x="-6.5" y="-4.5" width="13" height="9" rx="1.4" fill="#e2e8f0" stroke="#ffffff" stroke-width="1.3" />
        <line x1="-4" y1="0" x2="4" y2="0" stroke="${col}" stroke-width="1.8" />
      `;
    default:
      return `
        <circle cx="0" cy="0" r="12.5" fill="${col}" stroke="#ffffff" stroke-width="2" />
        <polygon points="0,-6.6 6.6,0 0,6.6 -6.6,0" fill="#ffffff" />
        <circle cx="0" cy="0" r="2.1" fill="${col}" />
      `;
  }
}

/** Standalone scaled SVG string for Leaflet DivIcons, Pin Palette buttons & Pin Manager cards */
export function renderPinMarkerSvg(featureType, sizePx = 28) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="${sizePx}" height="${sizePx}">${renderPinGlyphInner(featureType)}</svg>`;
}

/** Helper to resolve tank construction metadata */
function resolveTankSpec(inp, model) {
  const id = String(inp?.tank_construction || "grahams_concrete");
  const map = {
    grahams_concrete: { short: "Graham's Concrete", full: "Graham's Precast Concrete", isConcrete: true, wallDesc: "Monolithic Reinforced Precast Concrete (AS/NZS 1546.1)" },
    duraplas_poly: { short: "Duraplas Poly", full: "Duraplas Heavy-Duty Polyethylene", isConcrete: false, wallDesc: "Ribbed UV-Stabilised LLDPE Polyethylene (AS/NZS 1546.1)" },
    everhard_concrete: { short: "Everhard Concrete", full: "Everhard / Taylex Precast Concrete", isConcrete: true, wallDesc: "Reinforced Precast Concrete Tank (AS/NZS 1546.1)" },
    everhard_poly: { short: "Everhard Poly", full: "Everhard / Graf Polyethylene", isConcrete: false, wallDesc: "Rotomoulded Heavy-Duty Polyethylene (AS/NZS 1546.1)" },
  };
  return map[id] || {
    short: model?.tank_construction_label ? String(model.tank_construction_label).split(" ")[0] : "Precast Concrete",
    full: model?.tank_construction_label || "NSW Health Accredited Tank",
    isConcrete: !id.includes("poly"),
    wallDesc: "NSW Health Accredited Tank (AS/NZS 1546.1)",
  };
}

/** Helper to resolve AWTS brand/material metadata */
function resolveAwtsSpec(inp, model) {
  const id = String(inp?.awts_model || "taylex_abs");
  const map = {
    taylex_abs: { label: "Taylex ABS Concrete AWTS", short: "Taylex ABS", material: "Precast Concrete", isConcrete: true, chambers: "Primary · Aeration · Clarifier · Disinfection" },
    ozzikleen_rp10: { label: "Ozzi Kleen RP10A Poly AWTS", short: "Ozzi Kleen RP10A", material: "Polyethylene", isConcrete: false, chambers: "Cyclic Aerobic Reactor · Decant · Chlorination" },
    fuji_clean_ce1500: { label: "Fuji Clean CE1500EX FRP AWTS", short: "Fuji Clean CE1500EX", material: "Fibreglass (FRP)", isConcrete: false, chambers: "Sedimentation · Anaerobic · Aerobic · Chlorine" },
    super_treat_se8: { label: "Super-Treat SE8 Concrete AWTS", short: "Super-Treat SE8", material: "Precast Concrete", isConcrete: true, chambers: "Primary · Aeration · Clarifier · Disinfection" },
    econocycle_enc10: { label: "Econocycle ENC10 Concrete AWTS", short: "Econocycle ENC10", material: "Precast Concrete", isConcrete: true, chambers: "Primary · Bio-Media Aeration · Clarifier · Pump" },
  };
  return map[id] || {
    label: model?.awts_model_label || "NSW Health Accredited AWTS",
    short: "Accredited AWTS",
    material: "Precast Concrete",
    isConcrete: true,
    chambers: "Primary · Aeration · Clarifier · Disinfection",
  };
}

/** 1. Cover-page Treatment Train Graphic */
export function renderTreatmentTrainSvg(inp, model) {
  const isComposting = inp.treatment_system === "composting_toilet_greywater";
  const hasRb = inp.treatment_system === "secondary_reed_bed" || isComposting;
  const isAwts = inp.treatment_system === "secondary_awts";
  const isGenericSec = inp.treatment_system === "secondary_generic";
  const isIrrig = inp.land_application_type !== "eta_beds";
  const isSpray = inp.land_application_type === "surface_spray_irrigation";
  const tr = model.trench_layout;
  const tankSpec = resolveTankSpec(inp, model);
  const awtsSpec = resolveAwtsSpec(inp, model);
  const rbDims = resolveReedBedDims(model, inp);

  const hasMulti = Array.isArray(model.source_breakdown) && model.source_breakdown.length > 0;
  const steps = [
    {
      title: isComposting ? "GREYWATER SOURCE" : hasMulti ? "MULTI-USE SOURCES" : "SOURCE",
      sub: hasMulti ? `${model.source_breakdown.length} Sources (${model.design_persons} EP)` : `${inp.bedrooms} BR Dwelling (${model.design_persons} EP)`,
      detail: isComposting ? `${model.total_flow_ld} L/d (Blackwater Split)` : `${model.total_flow_ld} L/d · BOD ${model.weighted_influent_bod_mgl || 250}`,
      fill: "#f1f5f9",
      stroke: "#334155",
    },
  ];
  if (isComposting) {
    steps.push({
      title: "COMPOSTING TOILET",
      sub: inp.composting_toilet_model ? String(inp.composting_toilet_model).slice(0, 22) : "Waterless Dry System",
      detail: "100% Blackwater Diverted",
      fill: "#ecfccb",
      stroke: "#4d7c0f",
    });
  }
  if ((model.grease_arrestor_min_l || 0) > 0) {
    steps.push({
      title: "GREASE ARRESTOR",
      sub: `${model.grease_arrestor_min_l} L Trap`,
      detail: "AS/NZS 3500.2 FOG Capture",
      fill: "#fef3c7",
      stroke: "#b45309",
    });
  }
  if (isAwts) {
    steps.push({
      title: "SECONDARY AWTS",
      sub: awtsSpec.short,
      detail: `${awtsSpec.material} · Disinfection`,
      fill: "#fed7aa",
      stroke: "#9a3412",
    });
  } else {
    steps.push({
      title: isComposting ? "GREYWATER SEPTIC" : "PRIMARY SEPTIC",
      sub: `${model.septic_tank_min_l} L ${tankSpec.short}`,
      detail: `Baffle + Filter (${model.septic_retention_days} d)`,
      fill: "#fed7aa",
      stroke: "#9a3412",
    });
  }
  if ((model.surge_tank_min_l || 0) > 0) {
    steps.push({
      title: "BALANCE TANK",
      sub: `${model.surge_tank_min_l} L Surge`,
      detail: "Timer-Dosed Equalisation",
      fill: "#ede9fe",
      stroke: "#6d28d9",
    });
  }
  if (hasRb) {
    const rbMatShort = String(rbDims.material || "").toLowerCase().includes("concrete") ? "Concrete Cell" : "Rigid Poly Tub";
    steps.push({
      title: isComposting ? "GREYWATER REED BED" : "SUBSURFACE WETLAND",
      sub: `${model.recommended_reed_bed_count}× ${rbMatShort} (${model.recommended_reed_bed_provided_m2} m²)`,
      detail: `HRT ${model.reed_bed_hrt_days} d · ${model.n_removal_pct}% N Rem.`,
      fill: "#bbf7d0",
      stroke: "#166534",
    });
  } else if (isGenericSec) {
    steps.push({
      title: "SECONDARY BIO-FILTER",
      sub: "NSW Health Accredited",
      detail: `BOD ≤ 20 mg/L · ${model.n_removal_pct}% N Rem.`,
      fill: "#bbf7d0",
      stroke: "#166534",
    });
  }
  if (isIrrig) {
    steps.push({
      title: "PUMP WELL",
      sub: isAwts ? "Integral / 1,800 L" : "1,800 L + Alarm",
      detail: "Disc Filter + Index Valve",
      fill: "#e0f2fe",
      stroke: "#0369a1",
    });
  }
  const etaStyleTag = inp.eta_design_style === "lcc_design_2_arch" ? "Design 2 Arch" : inp.eta_design_style === "skinny_trench" ? "Skinny Trench" : "Design 1 Bed";
  steps.push({
    title: isSpray ? "SPRAY IRRIGATION" : isIrrig ? "SUB-SURFACE DRIP" : "ETA DISPOSAL FIELD",
    sub: isIrrig
      ? `${tr.trench_length_m} m × ${tr.trench_width_m} m (${model.required_laa_m2} m²)`
      : `${tr.number_of_trenches}× ${etaStyleTag} (${tr.trench_length_m}×${tr.trench_width_m} m)`,
    detail: `+ 100% Reserve (${model.reserve_laa_m2} m²)`,
    fill: "#dbeafe",
    stroke: "#1e40af",
  });

  const boxW = steps.length >= 6 ? 148 : 165;
  const gap = steps.length >= 6 ? 20 : 28;
  const W = steps.length * boxW + (steps.length - 1) * gap + 32;
  const H = 108;

  let body = "";
  steps.forEach((st, i) => {
    const x = 16 + i * (boxW + gap);
    body += `
      <rect x="${x}" y="18" width="${boxW}" height="74" rx="10" fill="${st.fill}" stroke="${st.stroke}" stroke-width="2" />
      <text x="${x + boxW / 2}" y="38" text-anchor="middle" font-size="${steps.length >= 6 ? 9.5 : 10.5}" font-weight="800" fill="${st.stroke}">${esc(st.title)}</text>
      <text x="${x + boxW / 2}" y="57" text-anchor="middle" font-size="${steps.length >= 6 ? 9.1 : 10}" font-weight="600" fill="#0f172a">${esc(st.sub)}</text>
      <text x="${x + boxW / 2}" y="74" text-anchor="middle" font-size="${steps.length >= 6 ? 8.6 : 9.5}" fill="#475569">${esc(st.detail)}</text>
    `;
    if (i < steps.length - 1) {
      const ax1 = x + boxW + 3;
      const ax2 = x + boxW + gap - 4;
      body += `<line x1="${ax1}" y1="55" x2="${ax2}" y2="55" stroke="#143628" stroke-width="2.2" marker-end="url(#ttArr)" />`;
    }
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; font-family:Inter,sans-serif;">
    <defs>
      <marker id="ttArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#143628" />
      </marker>
    </defs>
    ${body}
  </svg>`;
}

/** 2. Cross-Section of Conventional Baffled Septic Tank (AS/NZS 1546.1 — Concrete or Ribbed Poly; All-Wastewater or Greywater-Only) */
export function renderSepticCrossSectionSvg(model, inp = null) {
  const W = 740, H = 398;
  const tankSpec = resolveTankSpec(inp, model);
  const isGreyOnly = inp?.treatment_system === "composting_toilet_greywater";
  const shellFill = tankSpec.isConcrete ? "#cbd5e1" : "#1e293b";
  const shellStroke = tankSpec.isConcrete ? "#334155" : "#0f172a";
  const wallThick = tankSpec.isConcrete ? 8 : 4;
  // External poly ribs when Polyethylene is selected
  const polyRibsSvg = !tankSpec.isConcrete
    ? [125, 165, 205, 245, 285].map((ry) => `<rect x="81" y="${ry}" width="5" height="14" rx="2" fill="#0f172a" /><rect x="424" y="${ry}" width="5" height="14" rx="2" fill="#0f172a" />`).join("")
    : `<rect x="82" y="92" width="346" height="226" fill="none" stroke="#475569" stroke-width="7" />`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <defs>
      <marker id="flowArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#1d4ed8" />
      </marker>
    </defs>
    <text x="${W / 2}" y="23" text-anchor="middle" font-size="13" font-weight="800" fill="#0d241b">
      CROSS-SECTION — ${model.septic_tank_min_l} L ${isGreyOnly ? "GREYWATER " : ""}SEPTIC TANK (${esc(tankSpec.short.toUpperCase())})
    </text>
    <text x="${W / 2}" y="40" text-anchor="middle" font-size="9.8" fill="#52635c">
      ${esc(tankSpec.wallDesc)} · Retention: ${model.septic_retention_days} days @ ${model.total_flow_ld} L/d
    </text>

    <!-- Ground line -->
    <line x1="28" y1="84" x2="480" y2="84" stroke="#15803d" stroke-width="2" stroke-dasharray="8,4" />
    <text x="30" y="67" font-size="8.2" font-weight="700" fill="#15803d">FINISHED</text>
    <text x="30" y="77" font-size="8.2" font-weight="700" fill="#15803d">GROUND LEVEL</text>

    <!-- Crusher dust bedding -->
    <rect x="76" y="320" width="358" height="18" fill="#d6d3d1" stroke="#57534e" stroke-width="1.2" />
    <text x="255" y="333" text-anchor="middle" font-size="8.8" font-weight="700" fill="#292524">100 mm LEVEL COMPACTED CRUSHER-DUST BEDDING PAD</text>

    <!-- Tank outer shell (Concrete monolithic vs Ribbed Poly) -->
    ${polyRibsSvg}
    <rect x="86" y="96" width="338" height="220" fill="#eff6ff" stroke="${shellStroke}" stroke-width="${wallThick > 5 ? 2.4 : 3.2}" />

    <!-- Inspection openings & pump-out access lid -->
    <rect x="116" y="84" width="34" height="12" fill="${shellFill}" stroke="#1e293b" stroke-width="1.6" />
    <rect x="230" y="84" width="52" height="12" fill="${shellFill}" stroke="#1e293b" stroke-width="1.6" />
    <rect x="356" y="84" width="34" height="12" fill="${shellFill}" stroke="#1e293b" stroke-width="1.6" />
    <text x="133" y="76" text-anchor="middle" font-size="10" font-weight="800" fill="#0f172a">1</text>
    <text x="256" y="76" text-anchor="middle" font-size="10" font-weight="800" fill="#0f172a">3</text>
    <text x="373" y="76" text-anchor="middle" font-size="10" font-weight="800" fill="#0f172a">2</text>

    <!-- Liquid zone -->
    <rect x="88" y="156" width="334" height="158" fill="#bfdbfe" />
    <!-- Scum layer (chamber 1) -->
    <rect x="88" y="148" width="214" height="24" fill="#fde68a" stroke="#b45309" stroke-width="1" />
    <text x="195" y="164" text-anchor="middle" font-size="9.5" font-weight="700" fill="#78350f">7. ${isGreyOnly ? "GREYWATER SCUM / LINT" : "SCUM LAYER"}</text>

    <!-- Sludge layer -->
    <path d="M 88 265 Q 155 245 210 278 T 302 288 L 302 314 L 88 314 Z" fill="#a8a29e" stroke="#57534e" stroke-width="1" />
    <path d="M 310 294 Q 365 288 422 298 L 422 314 L 310 314 Z" fill="#a8a29e" stroke="#57534e" stroke-width="1" />
    <text x="180" y="300" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1c1917">8. ACCUMULATED SLUDGE</text>

    <!-- Internal baffle wall -->
    <rect x="302" y="114" width="8" height="154" fill="#475569" />
    <text x="292" y="218" text-anchor="end" font-size="9.5" font-weight="800" fill="#0f172a">6</text>

    <!-- Inlet pipe & square junction -->
    <rect x="44" y="122" width="82" height="12" fill="#94a3b8" stroke="#1e293b" stroke-width="1.3" />
    <rect x="118" y="122" width="12" height="72" fill="#94a3b8" stroke="#1e293b" stroke-width="1.3" />
    <line x1="28" y1="128" x2="62" y2="128" stroke="#1d4ed8" stroke-width="2" marker-end="url(#flowArr)" />
    <text x="136" y="140" font-size="9.5" font-weight="800" fill="#0f172a">4</text>

    <!-- Outlet pipe, square junction & effluent filter -->
    <rect x="372" y="138" width="98" height="12" fill="#94a3b8" stroke="#1e293b" stroke-width="1.3" />
    <rect x="366" y="138" width="16" height="86" fill="#fef08a" stroke="#1e293b" stroke-width="1.4" />
    <line x1="366" y1="152" x2="382" y2="164" stroke="#1e293b" stroke-width="1" />
    <line x1="366" y1="168" x2="382" y2="180" stroke="#1e293b" stroke-width="1" />
    <line x1="366" y1="184" x2="382" y2="196" stroke="#1e293b" stroke-width="1" />
    <line x1="366" y1="200" x2="382" y2="212" stroke="#1e293b" stroke-width="1" />
    <line x1="436" y1="144" x2="478" y2="144" stroke="#1d4ed8" stroke-width="2" marker-end="url(#flowArr)" />
    <text x="358" y="148" text-anchor="end" font-size="9.5" font-weight="800" fill="#0f172a">5</text>
    <text x="392" y="190" font-size="9.5" font-weight="800" fill="#0f172a">9</text>

    <!-- Flow path arrows -->
    <path d="M 124 202 Q 160 226 218 228" fill="none" stroke="#1d4ed8" stroke-width="1.8" marker-end="url(#flowArr)" />
    <path d="M 272 276 Q 318 282 346 254" fill="none" stroke="#1d4ed8" stroke-width="1.8" marker-end="url(#flowArr)" />

    <!-- Legend panel -->
    <rect x="498" y="76" width="224" height="262" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
    <text x="512" y="96" font-size="10.2" font-weight="800" fill="#0d241b">CONSTRUCTION &amp; KEY</text>
    <text x="512" y="112" font-size="8.4" font-weight="700" fill="#14532d">${esc(tankSpec.full)}</text>
    <text x="512" y="131" font-size="9.2" fill="#1e293b">1 &amp; 2. Inspection Openings</text>
    <text x="512" y="149" font-size="9.2" fill="#1e293b">3. Pump-Out Access Hatch</text>
    <text x="512" y="167" font-size="9.2" fill="#1e293b">4 &amp; 5. Inlet / Outlet Squares</text>
    <text x="512" y="185" font-size="9.2" fill="#1e293b">6. Internal Baffle Wall</text>
    <text x="512" y="203" font-size="9.2" fill="#1e293b">7. Floating Scum Layer</text>
    <text x="512" y="221" font-size="9.2" fill="#1e293b">8. Settled Sludge Zone</text>
    <text x="512" y="239" font-size="9.2" font-weight="700" fill="#9a3412">9. Outlet Effluent Filter</text>
    <text x="524" y="253" font-size="8.4" fill="#475569">(Biotube / Zabel / Taylex)</text>
    <line x1="510" y1="266" x2="708" y2="266" stroke="#cbd5e1" />
    <text x="512" y="282" font-size="8.4" fill="#334155">• Setback &gt; 3.0 m from buildings</text>
    <text x="512" y="297" font-size="8.4" fill="#334155">• ${tankSpec.isConcrete ? "Heavy monolithic anti-flotation base" : "Fill w/ water while backfilling"}</text>
    <text x="512" y="312" font-size="8.4" fill="#334155">• Desludge every 3–5 years</text>
    <text x="512" y="327" font-size="8.4" fill="#334155">• Clean filter every 6 months</text>

    <text x="${W / 2}" y="376" text-anchor="middle" font-size="9.3" fill="#52635c">
      NOT TO SCALE — All plumbing &amp; tank installation to AS/NZS 3500, AS/NZS 1546.1 &amp; NSW Health Accreditation
    </text>
  </svg>`;
}

/** 2b. Cross-Section of NSW Health Accredited Aerated Wastewater Treatment System (AWTS — AS/NZS 1546.3) */
export function renderAwtsCrossSectionSvg(inp, model) {
  const W = 760, H = 420;
  const awts = resolveAwtsSpec(inp, model);
  const isIrrig = inp?.land_application_type !== "eta_beds";
  const shellStroke = awts.isConcrete ? "#334155" : "#0f172a";
  const shellBorder = awts.isConcrete
    ? `<rect x="52" y="106" width="656" height="206" fill="none" stroke="#64748b" stroke-width="7" />`
    : [130, 175, 220, 265].map((ry) => `<rect x="51" y="${ry}" width="5" height="16" rx="2" fill="#0f172a" /><rect x="704" y="${ry}" width="5" height="16" rx="2" fill="#0f172a" />`).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <defs>
      <marker id="awtsArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#1d4ed8" />
      </marker>
    </defs>
    <text x="${W / 2}" y="24" text-anchor="middle" font-size="13.2" font-weight="800" fill="#0d241b">
      CROSS-SECTION — ${esc(awts.label.toUpperCase())} (AS/NZS 1546.3)
    </text>
    <text x="${W / 2}" y="40" text-anchor="middle" font-size="9.8" fill="#52635c">
      NSW Health Accredited Secondary Treatment · ${esc(awts.material)} Tank · Design Flow ${model.total_flow_ld} L/d (${model.design_persons} EP) · BOD ≤ 20 mg/L · TSS ≤ 30 mg/L
    </text>

    <!-- Finished ground level -->
    <line x1="22" y1="98" x2="738" y2="98" stroke="#15803d" stroke-width="2" stroke-dasharray="8,4" />
    <text x="26" y="90" font-size="8.2" font-weight="700" fill="#15803d">FINISHED GROUND LEVEL (ABOVE 1:100 FLOOD)</text>

    <!-- External Blower & High-Level Audio/Visual Alarm Pedestal -->
    <rect x="278" y="54" width="112" height="44" rx="5" fill="#fef3c7" stroke="#b45309" stroke-width="1.6" />
    <text x="334" y="71" text-anchor="middle" font-size="8.2" font-weight="800" fill="#92400e">AIR BLOWER + ALARM</text>
    <text x="334" y="84" text-anchor="middle" font-size="7.4" fill="#78350f">240V Weatherproof Box</text>
    <line x1="322" y1="98" x2="322" y2="278" stroke="#b45309" stroke-width="2.2" />

    <!-- Access risers -->
    <rect x="112" y="92" width="52" height="18" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.4" />
    <rect x="466" y="92" width="52" height="18" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.4" />
    <rect x="614" y="92" width="52" height="18" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.4" />

    <!-- Outer Shell -->
    ${shellBorder}
    <rect x="56" y="110" width="648" height="198" fill="#eff6ff" stroke="${shellStroke}" stroke-width="2.6" />

    <!-- Liquid body across 4 chambers -->
    <rect x="58" y="156" width="644" height="150" fill="#dbeafe" />

    <!-- Chamber 1: Primary Anaerobic Settling (58..224) -->
    <rect x="58" y="148" width="166" height="18" fill="#fde68a" stroke="#b45309" stroke-width="0.9" />
    <path d="M 58 268 Q 130 252 224 276 L 224 306 L 58 306 Z" fill="#a8a29e" />
    <text x="141" y="135" text-anchor="middle" font-size="8.6" font-weight="800" fill="#9a3412">1. PRIMARY SETTLING</text>
    <text x="141" y="216" text-anchor="middle" font-size="8.2" font-weight="700" fill="#1e293b">Anaerobic Digestion</text>
    <text x="141" y="294" text-anchor="middle" font-size="8.0" font-weight="700" fill="#1c1917">Sludge Sump</text>

    <!-- Divider 1-2 -->
    <rect x="224" y="112" width="7" height="162" fill="#475569" />

    <!-- Chamber 2: Aeration & Bio-Media (231..430) -->
    <rect x="246" y="176" width="168" height="76" rx="4" fill="#bbf7d0" fill-opacity="0.55" stroke="#166534" stroke-width="1.2" stroke-dasharray="4,3" />
    <text x="330" y="135" text-anchor="middle" font-size="8.6" font-weight="800" fill="#166534">2. AERATION CHAMBER</text>
    <text x="330" y="210" text-anchor="middle" font-size="8.3" font-weight="700" fill="#14532d">Submerged Fixed-Film</text>
    <text x="330" y="223" text-anchor="middle" font-size="8.0" fill="#14532d">Aerobic Bio-Media</text>
    <!-- Air diffuser bar + rising bubbles -->
    <rect x="256" y="278" width="148" height="8" rx="3" fill="#b45309" />
    ${[272, 296, 320, 344, 368, 392].map((bx) => `<circle cx="${bx}" cy="264" r="3" fill="#ffffff" stroke="#0284c7" stroke-width="1" /><circle cx="${bx + 4}" cy="242" r="2.4" fill="#ffffff" stroke="#0284c7" stroke-width="0.9" /><circle cx="${bx - 3}" cy="166" r="2.6" fill="#ffffff" stroke="#0284c7" stroke-width="0.9" />`).join("")}

    <!-- Divider 2-3 -->
    <rect x="430" y="112" width="7" height="148" fill="#475569" />

    <!-- Chamber 3: Clarifier Hopper (437..572) -->
    <polygon points="437,258 504,306 572,258 572,306 437,306" fill="#cbd5e1" stroke="#475569" stroke-width="1.1" />
    <text x="504" y="135" text-anchor="middle" font-size="8.6" font-weight="800" fill="#0369a1">3. CLARIFIER</text>
    <text x="504" y="212" text-anchor="middle" font-size="8.0" font-weight="700" fill="#0c4a6e">Sedimentation</text>
    <text x="504" y="225" text-anchor="middle" font-size="7.6" fill="#0c4a6e">Sludge Return Lift</text>
    <!-- Sludge return pipe -->
    <path d="M 504 294 L 504 170 L 188 170" fill="none" stroke="#64748b" stroke-width="1.6" stroke-dasharray="4,2" marker-end="url(#awtsArr)" />

    <!-- Divider 3-4 -->
    <rect x="572" y="112" width="7" height="194" fill="#475569" />

    <!-- Chamber 4: Chlorination + Pump Chamber (579..702) -->
    <text x="640" y="135" text-anchor="middle" font-size="8.4" font-weight="800" fill="#1e40af">4. DISINFECTION</text>
    <rect x="588" y="152" width="22" height="58" rx="3" fill="#fef08a" stroke="#ca8a04" stroke-width="1.4" />
    <text x="599" y="185" text-anchor="middle" font-size="7.2" font-weight="800" fill="#854d0e" transform="rotate(-90 599 185)">CHLORINE</text>
    <!-- Submersible pump -->
    <rect x="634" y="252" width="38" height="44" rx="4" fill="#0284c7" stroke="#0c4a6e" stroke-width="1.6" />
    <text x="653" y="278" text-anchor="middle" font-size="7.6" font-weight="800" fill="#ffffff">PUMP</text>
    <!-- Discharge riser out right -->
    <path d="M 653 252 L 653 142 L 736 142" fill="none" stroke="#7e22ce" stroke-width="3.2" marker-end="url(#awtsArr)" />
    <text x="736" y="133" text-anchor="end" font-size="8.0" font-weight="800" fill="#6b21a8">${isIrrig ? "TO IRRIGATION" : "TO ETA LAA"}</text>

    <!-- Inlet pipe left -->
    <rect x="22" y="132" width="56" height="10" fill="#94a3b8" stroke="#1e293b" stroke-width="1.1" />
    <line x1="16" y1="137" x2="54" y2="137" stroke="#1d4ed8" stroke-width="2" marker-end="url(#awtsArr)" />
    <text x="24" y="126" font-size="8.0" font-weight="800" fill="#1e293b">100 mm INLET</text>

    <!-- Bedding pad -->
    <rect x="48" y="312" width="664" height="16" fill="#d6d3d1" stroke="#57534e" stroke-width="1.1" />
    <text x="${W / 2}" y="323" text-anchor="middle" font-size="8.2" font-weight="700" fill="#292524">
      100 mm COMPACTED LEVEL CRUSHER-DUST BEDDING · ${awts.isConcrete ? "MONOLITHIC CONCRETE ANTI-FLOTATION BASE" : "ANCHOR / WATER-BALLAST PER MANUFACTURER SPEC"}
    </text>

    <!-- Mandatory Compliance Footer -->
    <rect x="48" y="340" width="664" height="58" rx="6" fill="#f7f5ef" stroke="#143628" stroke-width="1.1" />
    <text x="60" y="357" font-size="8.8" font-weight="800" fill="#0d241b">
      MANDATORY AWTS CONTROLS (AS/NZS 1546.3 &amp; NSW HEALTH ACCREDITATION):
    </text>
    <text x="60" y="372" font-size="8.4" fill="#334155">
      • Continuous 240V dedicated power supply + audible/visual high-level &amp; blower failure alarm · Install above 1:100 flood level
    </text>
    <text x="60" y="387" font-size="8.4" fill="#334155">
      • Quarterly servicing (every 3 months) by Council-accredited technician mandatory · Free residual chlorine 0.5–2.0 mg/L for irrigation
    </text>
  </svg>`;
}

/** 2c. Cross-Section of Waterless Composting Toilet & Greywater Split System (AS/NZS 1546.2) */
export function renderCompostingCrossSectionSvg(inp, model) {
  const W = 760, H = 415;
  const compModel = inp?.composting_toilet_model || "Clivus Multrum / Nature Loo (NSW Health Accredited)";
  const burialM = inp?.composting_humus_burial_setback_m != null ? `${inp.composting_humus_burial_setback_m} m` : "≥ 40 m gully / 100 m creek";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <defs>
      <marker id="compArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#166534" />
      </marker>
    </defs>
    <text x="${W / 2}" y="24" text-anchor="middle" font-size="13.2" font-weight="800" fill="#0d241b">
      CROSS-SECTION — WATERLESS COMPOSTING TOILET &amp; GREYWATER SPLIT (AS/NZS 1546.2)
    </text>
    <text x="${W / 2}" y="40" text-anchor="middle" font-size="9.8" fill="#52635c">
      ${esc(compModel)} · 100% Blackwater Diverted (Saves ~32% Water &amp; ~70% Nitrogen) · Greywater Flow: ${model.total_flow_ld} L/d
    </text>

    <!-- Dwelling bathroom floor & wall (Left half) -->
    <rect x="44" y="64" width="376" height="106" fill="#f8fafc" stroke="#475569" stroke-width="1.6" />
    <text x="58" y="82" font-size="8.6" font-weight="800" fill="#334155">BATHROOM FLOOR LEVEL</text>

    <!-- Dry Toilet Pedestal -->
    <path d="M 148 168 L 154 116 L 198 116 L 204 168 Z" fill="#ffffff" stroke="#0f172a" stroke-width="2" />
    <rect x="148" y="110" width="56" height="8" rx="3" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.4" />
    <text x="176" y="102" text-anchor="middle" font-size="8.2" font-weight="800" fill="#0f172a">WATERLESS PEDESTAL</text>

    <!-- Floor slab -->
    <rect x="38" y="168" width="390" height="14" fill="#94a3b8" stroke="#334155" stroke-width="1.4" />

    <!-- Chute dropping into sub-floor composting chamber -->
    <rect x="160" y="182" width="32" height="40" fill="#e2e8f0" stroke="#334155" stroke-width="1.6" />

    <!-- Sub-floor ground / plinth -->
    <line x1="28" y1="322" x2="438" y2="322" stroke="#15803d" stroke-width="2" />
    <text x="34" y="336" font-size="8.0" font-weight="700" fill="#15803d">SUB-FLOOR SLAB / GROUND LEVEL</text>

    <!-- Composting Chamber Tank -->
    <rect x="92" y="218" width="248" height="104" rx="8" fill="#fefce8" stroke="#365314" stroke-width="2.6" />
    <!-- Aerobic compost pile -->
    <path d="M 104 318 L 122 252 Q 176 226 232 256 L 318 292 L 318 318 Z" fill="#854d0e" opacity="0.82" />
    <path d="M 244 278 L 326 296 L 326 318 L 244 318 Z" fill="#451a03" opacity="0.9" />
    <text x="178" y="276" text-anchor="middle" font-size="8.4" font-weight="800" fill="#ffffff">AEROBIC COMPOST</text>
    <text x="178" y="289" text-anchor="middle" font-size="7.6" fill="#fef08a">(+ Carbon Bulking Agent)</text>
    <text x="285" y="310" text-anchor="middle" font-size="7.6" font-weight="800" fill="#fef08a">HUMUS</text>

    <!-- Humus Access Door -->
    <rect x="334" y="274" width="12" height="38" fill="#a16207" stroke="#451a03" stroke-width="1.4" />
    <text x="352" y="290" font-size="8.0" font-weight="700" fill="#78350f">Humus Removal</text>
    <text x="352" y="301" font-size="7.6" fill="#78350f">Access Hatch</text>

    <!-- Vent Stack + Fan / Whirlybird -->
    <rect x="280" y="64" width="16" height="156" fill="#cbd5e1" stroke="#334155" stroke-width="1.5" />
    <circle cx="288" cy="58" r="11" fill="#ecfccb" stroke="#365314" stroke-width="1.6" />
    <text x="305" y="60" font-size="8.0" font-weight="800" fill="#365314">150 mm Vent Stack</text>
    <text x="305" y="71" font-size="7.5" fill="#475569">+ 12V Fan / Whirlybird</text>
    <line x1="288" y1="204" x2="288" y2="112" stroke="#166534" stroke-width="1.8" stroke-dasharray="4,3" marker-end="url(#compArr)" />

    <!-- Excess liquid / leachate drain -->
    <line x1="92" y1="308" x2="46" y2="308" stroke="#0369a1" stroke-width="2.4" />
    <text x="46" y="300" font-size="7.6" font-weight="700" fill="#0369a1">Leachate Drain</text>
    <text x="46" y="319" font-size="7.2" fill="#475569">(To small trench)</text>

    <!-- Right Info Panel: Greywater Split & Statutory Compliance -->
    <rect x="448" y="64" width="286" height="270" rx="8" fill="#f7f5ef" stroke="#143628" stroke-width="1.3" />
    <rect x="448" y="64" width="286" height="26" rx="7" fill="#143628" />
    <text x="591" y="81" text-anchor="middle" font-size="9.2" font-weight="800" fill="#ffffff">GREYWATER SPLIT &amp; COMPLIANCE</text>

    <text x="462" y="109" font-size="8.8" font-weight="800" fill="#143628">1. Separate Greywater Plumbing (AS/NZS 3500.2)</text>
    <text x="462" y="124" font-size="8.2" fill="#334155">• Shower, bath, laundry &amp; kitchen routed to</text>
    <text x="462" y="137" font-size="8.2" fill="#334155">  ${model.septic_tank_min_l} L Greywater Septic Tank + Outlet Filter</text>
    <text x="462" y="150" font-size="8.2" fill="#334155">• Secondary Greywater Reed Bed (${model.recommended_reed_bed_provided_m2 || model.reed_bed_required_m2} m²)</text>
    <text x="462" y="163" font-size="8.2" fill="#334155">• Reduced LAA footprint: ${model.required_laa_m2} m² (+100% Reserve)</text>

    <line x1="460" y1="176" x2="722" y2="176" stroke="#cbd5e1" />
    <text x="462" y="194" font-size="8.8" font-weight="800" fill="#365314">2. Compost Humus End-Product Burial</text>
    <text x="462" y="209" font-size="8.2" fill="#334155">• Minimum 6–12 months maturation in chamber</text>
    <text x="462" y="222" font-size="8.2" fill="#334155">• Bury ≥ 100 mm deep in dedicated rural zone</text>
    <text x="462" y="235" font-size="8.2" fill="#334155">• Setback: ${esc(burialM)} (clear of veg gardens)</text>

    <line x1="460" y1="248" x2="722" y2="248" stroke="#cbd5e1" />
    <text x="462" y="266" font-size="8.8" font-weight="800" fill="#9a3412">3. NSW Health Accreditation</text>
    <text x="462" y="281" font-size="8.2" fill="#334155">• Ref: ${esc(inp?.composting_accreditation_ref || "Attach NSW Health Certificate")}</text>
    <text x="462" y="294" font-size="8.2" fill="#334155">• Continuous vent draft prevents odour/flies</text>
    <text x="462" y="307" font-size="8.2" fill="#334155">• Add carbon bulking agent (shavings/coir)</text>
    <text x="462" y="320" font-size="8.2" fill="#334155">  regularly per manufacturer manual</text>

    <text x="${W / 2}" y="394" text-anchor="middle" font-size="9.2" fill="#52635c">
      NOT TO SCALE — Install in accordance with AS/NZS 1546.2, NSW Health Waterless Composting Toilet Guidelines &amp; Council s68 Conditions
    </text>
  </svg>`;
}

/** Helper to resolve physical reed bed cell/tub dimensions & material (metres) */
function resolveReedBedDims(model, inp) {
  if (model?.recommended_reed_bed_dims && model.recommended_reed_bed_dims.length_m > 0) {
    return model.recommended_reed_bed_dims;
  }
  const constId = String(inp?.reed_bed_construction || "");
  const name = String(model?.recommended_reed_bed_model || "").toLowerCase();
  if (constId === "grahams_concrete_cell" || name.includes("graham")) {
    return { id: "grahams_concrete_cell", manufacturer: "Graham's Precast Concrete", material: "Precast Concrete", length_m: 3.0, width_m: 2.4, depth_m: 0.80, wetted_depth_m: 0.60, area_m2: 7.2 };
  }
  if (constId === "concrete_custom" || name.includes("site-cast") || name.includes("blockwork")) {
    return { id: "concrete_custom", manufacturer: "Site-Cast / Blockwork", material: "Reinforced Concrete", length_m: 3.0, width_m: 2.0, depth_m: 0.80, wetted_depth_m: 0.60, area_m2: 6.0 };
  }
  if (name.includes("extra deep")) {
    return { id: "duraplas_extra_deep", manufacturer: "Duraplas", material: "Polyethylene", length_m: 3.1, width_m: 2.0, depth_m: 0.94, wetted_depth_m: 0.75, area_m2: 6.2 };
  }
  if (name.includes("standard")) {
    return { id: "duraplas_standard", manufacturer: "Duraplas", material: "Polyethylene", length_m: 3.1, width_m: 2.0, depth_m: 0.64, wetted_depth_m: 0.50, area_m2: 6.2 };
  }
  // Default: Duraplas Deep Reed Bed Tub
  const wd = Number(inp?.reed_bed_wetted_depth_m || 0.70);
  return { id: "duraplas_deep", manufacturer: "Duraplas", material: "Polyethylene", length_m: 3.0, width_m: 1.9, depth_m: 0.87, wetted_depth_m: wd, area_m2: 5.7 };
}

/** 3. True-to-Scale Plan & Elevation Cross-Section of Rigid Reed Bed Tub(s) (LCC Reed Bed Guide & Strategy Appendix A s4.0) */
export function renderReedBedCrossSectionSvg(inp, model) {
  const W = 760;
  const nTrays = Math.max(1, model.recommended_reed_bed_count || 1);
  const dims = resolveReedBedDims(model, inp);
  const tubL = Number(dims.length_m || 3.0);
  const tubW = Number(dims.width_m || 1.9);
  const tubD = Number(dims.depth_m || 0.87);
  const wettedD = Math.max(0.35, Math.min(tubD - 0.08, Number(inp.reed_bed_wetted_depth_m || dims.wetted_depth_m || 0.70)));
  const tubArea = Number(dims.area_m2 || (tubL * tubW));
  const plantsPerTray = Math.max(12, Math.round(tubArea * 4.5));

  // --- SECTION A: TRUE 1:1 SCALE LONGITUDINAL ELEVATION (1 RIGID TUB) ---
  const elevScale = 132; // px per metre (exact same X and Y scale!)
  const elevW = Math.round(tubL * elevScale); // e.g. 3.0m -> 396px
  const elevH = Math.round(tubD * elevScale); // e.g. 0.87m -> 115px
  const ex = Math.round((W - elevW) / 2); // centered cleanly (~182px left & right margins)
  const ey = 96;
  const wettedH = Math.round(wettedD * elevScale);
  const waterY = ey + elevH - wettedH;
  const rimFreeboardPx = Math.round(0.10 * elevScale); // 100mm rim proud of ground
  const gndY = ey + rimFreeboardPx;
  const ballastInW = Math.round(0.40 * elevScale); // 400mm inlet coarse rock zone
  const ballastOutW = Math.round(0.45 * elevScale); // 450mm outlet coarse rock zone
  const baseH = Math.max(12, Math.round(0.10 * elevScale)); // 100mm compacted crusher dust
  const elevDimY = ey + elevH + baseH + 18;

  // --- SECTION B: TRUE 1:1 SCALE PLAN VIEW (ALL nTrays CONNECTED IN SERIES) ---
  const planHeaderY = elevDimY + 34;
  const gapM = 0.5; // 500mm inter-tub link pipe clearance
  const totalSeriesM = nTrays * tubL + (nTrays - 1) * gapM;
  const maxPlanW = 520;
  const maxPlanH = 166;
  const planScale = Math.min(maxPlanW / totalSeriesM, maxPlanH / tubW); // exact uniform px/m!
  const drawTubW = tubL * planScale;
  const drawTubH = tubW * planScale;
  const drawGap = gapM * planScale;
  const arrW = totalSeriesM * planScale;
  const startX = (W - arrW) / 2;
  const py = planHeaderY + 28;

  // Build scaled plan view tubs in series
  const ballastInPlan = 0.40 * planScale;
  const ballastOutPlan = 0.45 * planScale;
  const plantCols = drawTubW >= 210 ? 4 : drawTubW >= 130 ? 3 : 2;
  const plantRows = drawTubH >= 115 ? 3 : 2;
  const plantR = Math.max(3.5, Math.min(8.5, planScale * 0.095));
  const outBoxR = Math.max(6, Math.min(13, planScale * 0.14));

  let planTubsSvg = "";
  for (let t = 0; t < nTrays; t++) {
    const tx = startX + t * (drawTubW + drawGap);
    const midY = py + drawTubH / 2;
    const spX = tx + Math.max(6, ballastInPlan * 0.45);
    const spW = Math.max(5, Math.min(10, planScale * 0.10));
    const inLineX = tx + ballastInPlan;
    const outLineX = tx + drawTubW - ballastOutPlan;
    const outCx = tx + drawTubW - ballastOutPlan * 0.48;

    // Tub label cleanly above top edge (no collision with adjacent tubs)
    const tubTitle = nTrays <= 2
      ? `TUB ${t + 1}: ${tubL.toFixed(1)} m × ${tubW.toFixed(1)} m (${tubArea.toFixed(1)} m²)`
      : `TUB ${t + 1} (${tubL.toFixed(1)}×${tubW.toFixed(1)} m)`;

    // Macrophyte grid evenly spaced inside central 20mm aggregate zone
    const zoneLeft = inLineX + plantR + 6;
    const zoneRight = outLineX - plantR - 6;
    const zoneTop = py + plantR + 10;
    const zoneBot = py + drawTubH - plantR - 10;
    let plantsSvg = "";
    if (zoneRight > zoneLeft && zoneBot > zoneTop) {
      for (let c = 0; c < plantCols; c++) {
        const px = plantCols === 1 ? (zoneLeft + zoneRight) / 2 : zoneLeft + (c * (zoneRight - zoneLeft)) / (plantCols - 1);
        for (let r = 0; r < plantRows; r++) {
          const cy = plantRows === 1 ? (zoneTop + zoneBot) / 2 : zoneTop + (r * (zoneBot - zoneTop)) / (plantRows - 1);
          plantsSvg += `<circle cx="${px.toFixed(1)}" cy="${cy.toFixed(1)}" r="${plantR.toFixed(1)}" fill="#4ade80" stroke="#166534" stroke-width="1.2" />`;
        }
      }
    }

    planTubsSvg += `
      <text x="${(tx + drawTubW / 2).toFixed(1)}" y="${(py - 8).toFixed(1)}" text-anchor="middle" font-size="${nTrays > 3 ? 8.2 : 9}" font-weight="700" fill="#143628">${tubTitle}</text>
      <rect x="${tx.toFixed(1)}" y="${py.toFixed(1)}" width="${drawTubW.toFixed(1)}" height="${drawTubH.toFixed(1)}" fill="#f0fdf4" stroke="#1e293b" stroke-width="2.6" />
      <!-- Inlet & Outlet coarse rock zones -->
      <rect x="${(tx + 1.5).toFixed(1)}" y="${(py + 1.5).toFixed(1)}" width="${Math.max(2, ballastInPlan - 1.5).toFixed(1)}" height="${(drawTubH - 3).toFixed(1)}" fill="#e7e5e4" opacity="0.7" />
      <rect x="${outLineX.toFixed(1)}" y="${(py + 1.5).toFixed(1)}" width="${Math.max(2, ballastOutPlan - 1.5).toFixed(1)}" height="${(drawTubH - 3).toFixed(1)}" fill="#e7e5e4" opacity="0.7" />
      <line x1="${inLineX.toFixed(1)}" y1="${(py + 2).toFixed(1)}" x2="${inLineX.toFixed(1)}" y2="${(py + drawTubH - 2).toFixed(1)}" stroke="#b45309" stroke-width="1.3" stroke-dasharray="4,3" />
      <line x1="${outLineX.toFixed(1)}" y1="${(py + 2).toFixed(1)}" x2="${outLineX.toFixed(1)}" y2="${(py + drawTubH - 2).toFixed(1)}" stroke="#b45309" stroke-width="1.3" stroke-dasharray="4,3" />
      <!-- 100mm slotted spreader manifold -->
      <rect x="${(spX - spW / 2).toFixed(1)}" y="${(py + 10).toFixed(1)}" width="${spW.toFixed(1)}" height="${(drawTubH - 20).toFixed(1)}" fill="#94a3b8" stroke="#1e293b" stroke-width="1.1" />
      <!-- Macrophytes -->
      ${plantsSvg}
      <!-- 150mm PVC outlet control box -->
      <circle cx="${outCx.toFixed(1)}" cy="${midY.toFixed(1)}" r="${outBoxR.toFixed(1)}" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.8" />
    `;

    // Series connecting pipe between tubs
    if (t < nTrays - 1) {
      const nextSpX = tx + drawTubW + drawGap + Math.max(6, ballastInPlan * 0.45) - spW / 2;
      planTubsSvg += `
        <rect x="${(outCx + outBoxR - 1).toFixed(1)}" y="${(midY - 4).toFixed(1)}" width="${(nextSpX - (outCx + outBoxR - 1)).toFixed(1)}" height="8" fill="#94a3b8" stroke="#1e293b" stroke-width="1" />
        <line x1="${(tx + drawTubW + 2).toFixed(1)}" y1="${midY.toFixed(1)}" x2="${(tx + drawTubW + drawGap - 3).toFixed(1)}" y2="${midY.toFixed(1)}" stroke="#14532d" stroke-width="1.8" marker-end="url(#rbArr)" />
      `;
    }
  }

  const planMidY = py + drawTubH / 2;
  const firstSpX = startX + Math.max(6, ballastInPlan * 0.45) - Math.max(5, Math.min(10, planScale * 0.10)) / 2;
  const lastOutRight = startX + arrW - ballastOutPlan * 0.48 + outBoxR - 1;
  const planDimY = py + drawTubH + 20;
  const legendY = planDimY + 24;
  const detailBoxY = legendY + 42;
  const detailBoxH = 112;
  const footerY = detailBoxY + detailBoxH + 10;
  const H = footerY + 46;

  const isConcreteCell = String(dims.material || "").toLowerCase().includes("concrete");
  const cellNoun = isConcreteCell ? "PRECAST CONCRETE CELL" : "RIGID POLY TUB";
  const shellWallSvg = isConcreteCell
    ? `<rect x="${ex - 4}" y="${ey - 2}" width="${elevW + 8}" height="${elevH + 6}" fill="none" stroke="#475569" stroke-width="5" />`
    : "";

  // Graphic scale bar (1.0 m exact at planScale)
  const scaleBarM = planScale < 45 ? 2.0 : 1.0;
  const scaleBarPx = Math.round(scaleBarM * planScale);
  const scaleBarX = W - 36 - scaleBarPx;
  const scaleBarY = legendY + 12;

  const overallDimText = nTrays === 1
    ? `${tubL.toFixed(1)} m (${Math.round(tubL * 1000)} mm) LENGTH`
    : `${nTrays}× CELLS IN SERIES — ${totalSeriesM.toFixed(1)} m OVERALL (50 mm CASCADE STEP BETWEEN CELLS)`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <defs>
      <marker id="rbArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#14532d" />
      </marker>
      <marker id="dimTick" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M 0 2 L 10 5 L 0 8 z" fill="#475569" />
      </marker>
    </defs>

    <!-- Title Block -->
    <text x="${W / 2}" y="24" text-anchor="middle" font-size="13.2" font-weight="800" fill="#0d241b">
      SUBSURFACE FLOW WETLAND DETAIL — ${nTrays}× ${cellNoun}${nTrays > 1 ? "S" : ""}
    </text>
    <text x="${W / 2}" y="40" text-anchor="middle" font-size="9.8" fill="#52635c">
      ${esc(model.recommended_reed_bed_model)} (${tubL.toFixed(1)} m × ${tubW.toFixed(1)} m × ${tubD.toFixed(2)} m D) · Provided ${model.recommended_reed_bed_provided_m2} m² · Wetted ${wettedD.toFixed(2)} m · HRT ${model.reed_bed_hrt_days} d
    </text>

    <!-- ================================================================ -->
    <!-- A. LONGITUDINAL ELEVATION SECTION (TRUE 1:1 SCALE)               -->
    <!-- ================================================================ -->
    <text x="36" y="64" font-size="10.5" font-weight="800" fill="#143628">
      A. LONGITUDINAL ELEVATION SECTION (TRUE SCALE: 1 CELL = ${tubL.toFixed(1)} m L × ${tubD.toFixed(2)} m D · BASE FALL &lt; 0.1%)
    </text>

    <!-- Surrounding ground level (100 mm below rim) -->
    <line x1="36" y1="${gndY}" x2="${ex}" y2="${gndY}" stroke="#4d7c0f" stroke-width="1.8" />
    <line x1="${ex + elevW}" y1="${gndY}" x2="${W - 36}" y2="${gndY}" stroke="#4d7c0f" stroke-width="1.8" />
    <text x="${ex - 8}" y="${ey + 6}" text-anchor="end" font-size="8.2" font-weight="700" fill="#9a3412">Rim ≥ 100 mm proud</text>

    <!-- Outer Shell (Concrete precast wall vs Rigid Poly tub) -->
    ${shellWallSvg}
    <rect x="${ex}" y="${ey}" width="${elevW}" height="${elevH}" fill="#e5e7eb" stroke="#1e293b" stroke-width="2.6" />
    <!-- Wetted aggregate zone -->
    <rect x="${ex + 2}" y="${waterY}" width="${elevW - 4}" height="${wettedH - 1}" fill="#cbd5e1" />
    <!-- Inlet & outlet coarse rock zones (40-60 mm cobble) -->
    <rect x="${ex + 2}" y="${ey + 2}" width="${ballastInW}" height="${elevH - 4}" fill="#d6d3d1" stroke="#b45309" stroke-width="1.2" stroke-dasharray="4,3" />
    <rect x="${ex + elevW - ballastOutW - 2}" y="${ey + 2}" width="${ballastOutW}" height="${elevH - 4}" fill="#d6d3d1" stroke="#b45309" stroke-width="1.2" stroke-dasharray="4,3" />
    <!-- Effluent water surface line -->
    <line x1="${ex + 2}" y1="${waterY}" x2="${ex + elevW - 2}" y2="${waterY}" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="6,3" />
    <!-- 100mm PVC Capped Sampling / Pump-Out Standpipe -->
    <rect x="${ex + ballastInW + 14}" y="${ey - 12}" width="10" height="${elevH + 8}" fill="#ffffff" stroke="#334155" stroke-width="1.2" />
    <text x="${ex + ballastInW + 19}" y="${ey - 16}" text-anchor="middle" font-size="7.4" font-weight="700" fill="#334155">100 mm Sampling / Pump-Out PVC</text>

    <!-- Interior Elevation Labels (clearly separated vertically) -->
    <text x="${ex + elevW / 2 - 4}" y="${waterY - 4}" text-anchor="middle" font-size="8.0" font-weight="700" fill="#1d4ed8">
      WATER LEVEL (${Math.round(wettedD * 1000)} mm WETTED · 50–100 mm BELOW GRAVEL)
    </text>
    <text x="${ex + elevW / 2 - 4}" y="${waterY + Math.round(wettedH * 0.48)}" text-anchor="middle" font-size="9.2" font-weight="700" fill="#1e293b">
      WASHED 10–20 mm BLUE METAL AGGREGATE (POROSITY 0.40)
    </text>
    <text x="${ex + elevW / 2 - 4}" y="${waterY + Math.round(wettedH * 0.78)}" text-anchor="middle" font-size="8.2" fill="#475569">
      40–60 mm washed coarse cobble around inlet &amp; outlet zones
    </text>

    <!-- Inlet pipe (100mm PVC) -->
    <rect x="${ex - 68}" y="${waterY + 4}" width="${68 + Math.round(ballastInW * 0.55)}" height="9" fill="#94a3b8" stroke="#1e293b" stroke-width="1.1" />
    <line x1="${ex - 96}" y1="${waterY + 8.5}" x2="${ex - 42}" y2="${waterY + 8.5}" stroke="#14532d" stroke-width="1.8" marker-end="url(#rbArr)" />
    <text x="${ex - 10}" y="${waterY + 26}" text-anchor="end" font-size="8.5" font-weight="700" fill="#14532d">100 mm INLET</text>

    <!-- Outlet collection & Reln 410 level control box -->
    <rect x="${ex + elevW - Math.round(ballastOutW * 0.72)}" y="${ey - 6}" width="32" height="${elevH + 4}" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.6" />
    <rect x="${ex + elevW - Math.round(ballastOutW * 0.72) + 12}" y="${waterY}" width="8" height="${ey + elevH - waterY - 8}" fill="#64748b" />
    <rect x="${ex + elevW - Math.round(ballastOutW * 0.72) + 12}" y="${ey + elevH - 16}" width="${Math.round(ballastOutW * 0.72) + 64}" height="9" fill="#94a3b8" stroke="#1e293b" stroke-width="1.1" />
    <line x1="${ex + elevW + 14}" y1="${ey + elevH - 11.5}" x2="${ex + elevW + 84}" y2="${ey + elevH - 11.5}" stroke="#14532d" stroke-width="1.8" marker-end="url(#rbArr)" />
    <text x="${ex + elevW + 12}" y="${ey + elevH - 22}" text-anchor="start" font-size="8.2" font-weight="700" fill="#14532d">TO DIST. BOX / LAA</text>
    <text x="${ex + elevW + 12}" y="${ey - 10}" text-anchor="end" font-size="8.2" font-weight="700" fill="#1d4ed8">LEVEL CONTROL BOX (SEE DETAIL A-A)</text>

    <!-- Left Depth Dimension Line (Elevation) -->
    <line x1="${ex - 116}" y1="${ey}" x2="${ex - 116}" y2="${ey + elevH}" stroke="#475569" stroke-width="1.1" marker-start="url(#dimTick)" marker-end="url(#dimTick)" />
    <line x1="${ex - 122}" y1="${ey}" x2="${ex - 110}" y2="${ey}" stroke="#475569" stroke-width="1" />
    <line x1="${ex - 122}" y1="${ey + elevH}" x2="${ex - 110}" y2="${ey + elevH}" stroke="#475569" stroke-width="1" />
    <rect x="${ex - 146}" y="${ey + elevH / 2 - 9}" width="60" height="18" rx="3" fill="#ffffff" />
    <text x="${ex - 116}" y="${ey + elevH / 2 + 3}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#334155">${tubD.toFixed(2)} m D</text>

    <!-- Crusher dust base -->
    <rect x="${ex - 12}" y="${ey + elevH}" width="${elevW + 24}" height="${baseH}" fill="#d6d3d1" stroke="#57534e" stroke-width="1" />
    <text x="${ex + elevW / 2}" y="${ey + elevH + baseH - 3}" text-anchor="middle" font-size="8" font-weight="700" fill="#292524">
      75–100 mm LEVEL COMPACTED CRUSHER-DUST BASE (${esc(dims.material || "Rigid Impermeable")})
    </text>

    <!-- Elevation Length Dimension Line -->
    <line x1="${ex}" y1="${elevDimY}" x2="${ex + elevW}" y2="${elevDimY}" stroke="#475569" stroke-width="1.1" marker-start="url(#dimTick)" marker-end="url(#dimTick)" />
    <line x1="${ex}" y1="${elevDimY - 5}" x2="${ex}" y2="${elevDimY + 5}" stroke="#475569" stroke-width="1" />
    <line x1="${ex + elevW}" y1="${elevDimY - 5}" x2="${ex + elevW}" y2="${elevDimY + 5}" stroke="#475569" stroke-width="1" />
    <rect x="${ex + elevW / 2 - 72}" y="${elevDimY - 8}" width="144" height="16" rx="3" fill="#ffffff" />
    <text x="${ex + elevW / 2}" y="${elevDimY + 3.5}" text-anchor="middle" font-size="8.8" font-weight="700" fill="#334155">
      ${tubL.toFixed(1)} m (${Math.round(tubL * 1000)} mm) CELL LENGTH
    </text>

    <!-- ================================================================ -->
    <!-- B. TRUE-TO-SCALE PLAN VIEW (ALL CELLS IN SERIES)                 -->
    <!-- ================================================================ -->
    <text x="36" y="${planHeaderY}" font-size="10.5" font-weight="800" fill="#143628">
      B. PLAN VIEW — TRUE TO SCALE (${nTrays}× ${tubL.toFixed(1)} m × ${tubW.toFixed(1)} m ${cellNoun}${nTrays > 1 ? "S IN SERIES" : ""} · TOTAL ${model.recommended_reed_bed_provided_m2} m²)
    </text>

    <!-- Inlet pipe entering Cell 1 -->
    <rect x="${(startX - 54).toFixed(1)}" y="${(planMidY - 4.5).toFixed(1)}" width="${(firstSpX - (startX - 54)).toFixed(1)}" height="9" fill="#94a3b8" stroke="#1e293b" stroke-width="1.1" />
    <line x1="${(startX - 78).toFixed(1)}" y1="${planMidY.toFixed(1)}" x2="${(startX - 36).toFixed(1)}" y2="${planMidY.toFixed(1)}" stroke="#14532d" stroke-width="1.8" marker-end="url(#rbArr)" />
    <text x="${(startX - 10).toFixed(1)}" y="${(planMidY + 18).toFixed(1)}" text-anchor="end" font-size="8.4" font-weight="700" fill="#14532d">100 mm INLET</text>

    <!-- Outlet pipe leaving Last Cell -->
    <rect x="${lastOutRight.toFixed(1)}" y="${(planMidY - 4.5).toFixed(1)}" width="${(startX + arrW + 54 - lastOutRight).toFixed(1)}" height="9" fill="#94a3b8" stroke="#1e293b" stroke-width="1.1" />
    <line x1="${(startX + arrW + 24).toFixed(1)}" y1="${planMidY.toFixed(1)}" x2="${(startX + arrW + 76).toFixed(1)}" y2="${planMidY.toFixed(1)}" stroke="#14532d" stroke-width="1.8" marker-end="url(#rbArr)" />
    <text x="${(startX + arrW + 10).toFixed(1)}" y="${(planMidY + 18).toFixed(1)}" text-anchor="start" font-size="8.2" font-weight="700" fill="#14532d">TO DIST. BOX / LAA</text>

    <!-- All Scaled Cells + Series Links -->
    ${planTubsSvg}

    <!-- Vertical Width Dimension Arrow -->
    <line x1="${(startX - 24).toFixed(1)}" y1="${py.toFixed(1)}" x2="${(startX - 24).toFixed(1)}" y2="${(py + drawTubH).toFixed(1)}" stroke="#475569" stroke-width="1.1" marker-start="url(#dimTick)" marker-end="url(#dimTick)" />
    <line x1="${(startX - 30).toFixed(1)}" y1="${py.toFixed(1)}" x2="${(startX - 18).toFixed(1)}" y2="${py.toFixed(1)}" stroke="#475569" stroke-width="1" />
    <line x1="${(startX - 30).toFixed(1)}" y1="${(py + drawTubH).toFixed(1)}" x2="${(startX - 18).toFixed(1)}" y2="${(py + drawTubH).toFixed(1)}" stroke="#475569" stroke-width="1" />
    <rect x="${(startX - 52).toFixed(1)}" y="${(py + drawTubH * 0.22 - 8).toFixed(1)}" width="56" height="16" rx="3" fill="#ffffff" />
    <text x="${(startX - 24).toFixed(1)}" y="${(py + drawTubH * 0.22 + 3.5).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#334155">${tubW.toFixed(1)} m W</text>

    <!-- Horizontal Overall Length Dimension Arrow -->
    <line x1="${startX.toFixed(1)}" y1="${planDimY.toFixed(1)}" x2="${(startX + arrW).toFixed(1)}" y2="${planDimY.toFixed(1)}" stroke="#475569" stroke-width="1.1" marker-start="url(#dimTick)" marker-end="url(#dimTick)" />
    <line x1="${startX.toFixed(1)}" y1="${(planDimY - 5).toFixed(1)}" x2="${startX.toFixed(1)}" y2="${(planDimY + 5).toFixed(1)}" stroke="#475569" stroke-width="1" />
    <line x1="${(startX + arrW).toFixed(1)}" y1="${(planDimY - 5).toFixed(1)}" x2="${(startX + arrW).toFixed(1)}" y2="${(planDimY + 5).toFixed(1)}" stroke="#475569" stroke-width="1" />
    <rect x="${(W / 2 - (nTrays === 1 ? 82 : 186)).toFixed(1)}" y="${(planDimY - 8).toFixed(1)}" width="${nTrays === 1 ? 164 : 372}" height="16" rx="3" fill="#ffffff" />
    <text x="${W / 2}" y="${(planDimY + 3.5).toFixed(1)}" text-anchor="middle" font-size="8.6" font-weight="700" fill="#334155">
      ${overallDimText}
    </text>

    <!-- Plan Component Legend + Metric Scale Bar -->
    <rect x="36" y="${legendY - 6}" width="12" height="10" fill="#94a3b8" stroke="#1e293b" stroke-width="1" />
    <text x="54" y="${legendY + 2}" font-size="8.4" font-weight="700" fill="#334155">100 mm Slotted Inlet Spreader (40–60 mm cobble)</text>

    <circle cx="356" cy="${legendY - 1}" r="5.5" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.6" />
    <text x="368" y="${legendY + 2}" font-size="8.4" font-weight="700" fill="#1d4ed8">Water Level Control Pit / Standpipe</text>

    <circle cx="42" cy="${legendY + 19}" r="5.5" fill="#4ade80" stroke="#166534" stroke-width="1.2" />
    <text x="54" y="${legendY + 22}" font-size="8.4" font-weight="700" fill="#166534">
      Native Macrophytes (4–5/m² ≈ ${plantsPerTray}/cell · ${plantsPerTray * nTrays} total: Phragmites, Baumea, Lomandra, Schoenoplectus)
    </text>

    <!-- True Graphic Scale Bar (Plan View) -->
    <rect x="${scaleBarX}" y="${scaleBarY}" width="${scaleBarPx}" height="6" fill="#0d241b" />
    <rect x="${scaleBarX + Math.round(scaleBarPx / 2)}" y="${scaleBarY}" width="${scaleBarPx - Math.round(scaleBarPx / 2)}" height="6" fill="#ffffff" stroke="#0d241b" stroke-width="1" />
    <text x="${scaleBarX + scaleBarPx / 2}" y="${scaleBarY - 3}" text-anchor="middle" font-size="7.8" font-weight="700" fill="#0d241b">PLAN SCALE: ${scaleBarM.toFixed(0)} m</text>

    <!-- ================================================================ -->
    <!-- C. DETAIL A-A: WATER LEVEL CONTROL BOX (RELN 410 / ADJUSTABLE)   -->
    <!-- ================================================================ -->
    <rect x="36" y="${detailBoxY}" width="${W - 72}" height="${detailBoxH}" rx="6" fill="#f8fafc" stroke="#1e293b" stroke-width="1.1" />
    <text x="48" y="${detailBoxY + 16}" font-size="9.0" font-weight="800" fill="#0d241b">
      C. DETAIL A-A — OUTLET WATER LEVEL CONTROL BOX (RELN 410 PIT 460×460×625H OR 150 mm PVC STANDPIPE)
    </text>
    <!-- Mini schematic on left side of inset -->
    <rect x="52" y="${detailBoxY + 34}" width="110" height="62" fill="#e2e8f0" stroke="#334155" stroke-width="1.6" />
    <rect x="48" y="${detailBoxY + 28}" width="118" height="7" fill="#64748b" stroke="#0f172a" stroke-width="1" />
    <line x1="54" y1="${detailBoxY + 52}" x2="160" y2="${detailBoxY + 52}" stroke="#1d4ed8" stroke-width="1.6" stroke-dasharray="4,2" />
    <!-- Adjustable standpipe elbow inside pit -->
    <path d="M 38 ${detailBoxY + 84} L 104 ${detailBoxY + 84} L 104 ${detailBoxY + 52}" fill="none" stroke="#0369a1" stroke-width="5" />
    <path d="M 104 ${detailBoxY + 84} L 182 ${detailBoxY + 84}" fill="none" stroke="#14532d" stroke-width="4" />
    <text x="107" y="${detailBoxY + 46}" text-anchor="middle" font-size="7.2" font-weight="700" fill="#1d4ed8">Swivel / Risers (-200 mm)</text>
    <text x="107" y="${detailBoxY + 106}" text-anchor="middle" font-size="7.2" font-weight="700" fill="#334155">Checker-Plate Lid Above Gravel</text>
    <!-- Numbered installation notes on right side of inset -->
    <text x="200" y="${detailBoxY + 36}" font-size="8.2" font-weight="700" fill="#143628">Water Level Control Box Installation Notes:</text>
    <text x="200" y="${detailBoxY + 51}" font-size="8.0" fill="#334155">1. Ensure all pipe wall penetrations &amp; rubber grommets are 100% watertight.</text>
    <text x="200" y="${detailBoxY + 65}" font-size="8.0" fill="#334155">2. Fit interchangeable standpipe / swivel elbow allowing 200 mm summer water-level drawdown.</text>
    <text x="200" y="${detailBoxY + 79}" font-size="8.0" fill="#334155">3. Bed pit on stable compacted crusher dust; top lid must sit proud of wetland gravel surface.</text>
    <text x="200" y="${detailBoxY + 93}" font-size="8.0" fill="#334155">4. Maintain standing water level 50–100 mm below gravel top so effluent is never contactable.</text>

    <!-- Key Spec Footer -->
    <rect x="36" y="${footerY}" width="${W - 72}" height="38" rx="6" fill="#f7f5ef" stroke="#143628" stroke-width="1" />
    <text x="48" y="${footerY + 15}" font-size="8.6" font-weight="700" fill="#0d241b">
      MANDATORY CONTROLS: Rigid impermeable ${isConcreteCell ? "precast concrete cells" : "polyethylene tubs"} only (flexible liners prohibited) · Rim ≥ 100 mm proud of ground
    </text>
    <text x="48" y="${footerY + 29}" font-size="8.4" fill="#334155">
      Position cells with &lt; 0.1% internal fall and 50 mm step-down between series cells · Wash all aggregate prior to placement · Plant 4–8 macrophytes/cell.
    </text>
  </svg>`;
}

/** 4. Dynamically Dimensioned Cross-Section of ETA Bed (LCC Design 1 OR LCC Design 2 with 250 mm Trench Arch) */
export function renderEtaCrossSectionSvg(inp, model, audit) {
  const W = 740, H = 410;
  const rootMm = Math.round(Number(inp.root_zone_depth_mm || 150));
  const gravMm = Math.round(Number(inp.gravel_depth_mm || 300));
  const totalMm = rootMm + gravMm;
  const tr = model.trench_layout;
  const designStyle = inp.eta_design_style || "lcc_design_2_arch";
  const isArch = designStyle === "lcc_design_2_arch" || designStyle === "skinny_trench";
  const designTitle =
    designStyle === "skinny_trench"
      ? "SKINNY ETA TRENCH (SLOPING SITE 10–15%)"
      : isArch
        ? "EVAPOTRANSPIRATION / ABSORPTION (ETA) BED (LCC DESIGN 2 — 250 mm TRENCH ARCH)"
        : "EVAPOTRANSPIRATION / ABSORPTION (ETA) BED (LCC DESIGN 1)";
  const gypNote = audit?.requires_gypsum
    ? `APPLY GYPSUM @ ${audit.gypsum_rate_kg_m2.toFixed(1)} kg/m² TO RIPPED BASE`
    : "RIP / SCARIFY BASE LEVEL PRIOR TO BACKFILLING";

  const shoulderMinMm = Math.max(150, Math.round((tr.trench_width_m * 1000 - 460) / 2));
  const pipeAndArchSvg = isArch
    ? `
      <!-- 50 mm Base Gravel Layer beneath Arch -->
      <rect x="180" y="276" width="380" height="18" fill="#94a3b8" stroke="#334155" stroke-width="1.2" />
      <text x="242" y="288" text-anchor="middle" font-size="7.6" font-weight="700" fill="#ffffff">50 mm Base Gravel</text>
      <!-- 250 mm Plastic Trench Arch (LCC Design 2) -->
      <path d="M 326 276 L 326 236 A 44 40 0 0 1 414 236 L 414 276 Z" fill="#ffffff" stroke="#0f172a" stroke-width="2.6" />
      <path d="M 318 276 L 332 276 M 408 276 L 422 276" stroke="#0f172a" stroke-width="3" />
      <!-- 100 mm Slotted PVC Pipe centrally inside arch -->
      <circle cx="370" cy="256" r="13" fill="#eff6ff" stroke="#dc2626" stroke-width="2.4" />
      <circle cx="370" cy="256" r="5" fill="none" stroke="#dc2626" stroke-width="1.2" stroke-dasharray="2,2" />
      <!-- Arch Callout Leader -->
      <line x1="414" y1="234" x2="574" y2="234" stroke="#0f172a" stroke-width="1.2" />
      <text x="580" y="229" font-size="8.6" font-weight="800" fill="#0f172a">250 mm Trench Arch</text>
      <text x="580" y="241" font-size="7.8" fill="#475569">on 50 mm gravel base</text>
      <text x="252" y="242" text-anchor="middle" font-size="8.6" font-weight="700" fill="#1e293b">20 mm Gravel</text>
      <text x="252" y="255" text-anchor="middle" font-size="8.0" fill="#334155">(${shoulderMinMm} mm shoulder)</text>
      <text x="486" y="254" text-anchor="middle" font-size="8.2" font-weight="700" fill="#1e293b">20 mm Gravel</text>
    `
    : `
      <text x="352" y="264" text-anchor="middle" font-size="9.6" font-weight="700" fill="#1e293b">
        CLEAN WASHED 20–50 mm BLUE METAL / GRAVEL (${gravMm} mm DEEP)
      </text>
      <!-- 100mm slotted PVC pipe (NO geotextile sock!) -->
      <circle cx="370" cy="218" r="14" fill="#ffffff" stroke="#dc2626" stroke-width="2.5" />
      <circle cx="370" cy="218" r="6" fill="none" stroke="#dc2626" stroke-width="1.2" stroke-dasharray="2,2" />
    `;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <text x="${W / 2}" y="24" text-anchor="middle" font-size="12.6" font-weight="800" fill="#0d241b">
      CROSS-SECTION — ${designTitle}
    </text>
    <text x="${W / 2}" y="41" text-anchor="middle" font-size="9.8" fill="#52635c">
      ${tr.number_of_trenches}× Bed(s): ${tr.trench_length_m} m Long × ${tr.trench_width_m} m Wide × ${totalMm} mm Deep · ${esc(model.soil_texture_name)} (DLR ${model.max_deep_drainage_mmd} mm/d)
    </text>

    <!-- Original ground level -->
    <line x1="26" y1="154" x2="714" y2="154" stroke="#64748b" stroke-width="1.3" stroke-dasharray="7,4" />
    <text x="698" y="147" text-anchor="end" font-size="8.8" fill="#475569">ORIGINAL CONTOUR</text>

    <!-- Crowned perennial grass topsoil mound -->
    <path d="M 180 154 Q 370 116 560 154 L 560 200 L 180 200 Z" fill="#d9a973" stroke="#92400e" stroke-width="1.5" />
    <path d="M 178 154 Q 370 114 562 154" fill="none" stroke="#15803d" stroke-width="4.5" />
    <text x="352" y="168" text-anchor="middle" font-size="9.2" font-weight="700" fill="#451a03">FRIABLE TOPSOIL (${rootMm} mm) + MOWED PERENNIAL GRASS</text>

    <!-- Geotextile matting separator -->
    <path d="M 180 200 L 560 200" fill="none" stroke="#0f172a" stroke-width="3.2" />

    <!-- Clean gravel bed -->
    <rect x="180" y="202" width="380" height="92" fill="#cbd5e1" stroke="#1e293b" stroke-width="2.2" />
    ${pipeAndArchSvg}

    <!-- Inspection shaft -->
    <rect x="524" y="142" width="14" height="152" fill="#fef08a" stroke="#854d0e" stroke-width="1.5" />

    <!-- Callout leaders -->
    <line x1="370" y1="${isArch ? 243 : 204}" x2="370" y2="96" stroke="#dc2626" stroke-width="1.2" />
    <text x="370" y="78" text-anchor="middle" font-size="9.4" font-weight="800" fill="#dc2626">100 mm SLOTTED PVC PIPE (CENTRALLY FED${isArch ? " INSIDE ARCH" : ""})</text>
    <text x="370" y="91" text-anchor="middle" font-size="8.6" font-weight="700" fill="#991b1b">NO GEOTEXTILE SOCK ON PIPE (LCC Strategy App. B s3.0)</text>

    <line x1="531" y1="142" x2="572" y2="112" stroke="#854d0e" stroke-width="1.2" />
    <text x="577" y="114" font-size="8.8" font-weight="700" fill="#854d0e">100 mm Inspection Shaft</text>

    <line x1="255" y1="200" x2="215" y2="114" stroke="#0f172a" stroke-width="1.2" />
    <text x="210" y="112" text-anchor="end" font-size="8.8" font-weight="700" fill="#0f172a">Geotextile Fabric Mat</text>

    <!-- Dimension bars -->
    <line x1="158" y1="154" x2="158" y2="200" stroke="#0f172a" stroke-width="1.3" />
    <text x="150" y="180" text-anchor="end" font-size="9.2" font-weight="700" fill="#0f172a">${rootMm} mm</text>
    <line x1="158" y1="202" x2="158" y2="294" stroke="#0f172a" stroke-width="1.3" />
    <text x="150" y="252" text-anchor="end" font-size="9.2" font-weight="700" fill="#0f172a">${gravMm} mm</text>

    <line x1="28" y1="236" x2="174" y2="236" stroke="#1e40af" stroke-width="1.8" />
    <text x="100" y="229" text-anchor="middle" font-size="8.8" font-weight="800" fill="#1e40af">≥ ${tr.trench_separation_m.toFixed(1)} m between beds</text>

    <line x1="180" y1="316" x2="560" y2="316" stroke="#0f172a" stroke-width="1.6" />
    <line x1="180" y1="308" x2="180" y2="324" stroke="#0f172a" stroke-width="1.6" />
    <line x1="560" y1="308" x2="560" y2="324" stroke="#0f172a" stroke-width="1.6" />
    <text x="370" y="332" text-anchor="middle" font-size="10.2" font-weight="800" fill="#0f172a">BED WIDTH = ${tr.trench_width_m.toFixed(1)} m (MAX LENGTH 20.0 m · MAX SLOPE 15%)</text>

    <!-- Base treatment callout -->
    <rect x="44" y="346" width="652" height="46" rx="6" fill="#fef3c7" stroke="#b45309" stroke-width="1.2" />
    <text x="370" y="364" text-anchor="middle" font-size="9.2" font-weight="800" fill="#92400e">
      BASE PREPARATION: ${gypNote} · INSTALL UPSLOPE CATCH DRAIN / DIVERSION SWALE
    </text>
    <text x="370" y="380" text-anchor="middle" font-size="8.4" fill="#78350f">
      Establish grass cover immediately · Exclude vehicles &amp; livestock permanently · Construct dead-level on natural contour
    </text>
  </svg>`;
}

/** 5. Cross-Section of Sub-Surface Drip Irrigation (LCC Strategy Appendix B s4.0) */
export function renderSdiCrossSectionSvg(inp, model) {
  const W = 740, H = 360;
  const tr = model.trench_layout;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <text x="${W / 2}" y="24" text-anchor="middle" font-size="13.5" font-weight="800" fill="#0d241b">
      CROSS-SECTION — SUB-SURFACE DRIP IRRIGATION (SDI) LATERAL INSTALLATION
    </text>
    <text x="${W / 2}" y="41" text-anchor="middle" font-size="10" fill="#52635c">
      Contiguous Zone: ${tr.trench_length_m} m × ${tr.trench_width_m} m = ${model.required_laa_m2} m² · DIR ${model.max_deep_drainage_mmd} mm/d · Requires Certified Irrigation Design Plan (CIDP)
    </text>

    <!-- Soil profile layers -->
    <rect x="54" y="106" width="632" height="82" fill="#d9a973" stroke="#92400e" stroke-width="1.4" />
    <rect x="54" y="188" width="632" height="84" fill="#cbd5e1" stroke="#475569" stroke-width="1.4" />
    <line x1="54" y1="106" x2="686" y2="106" stroke="#15803d" stroke-width="5" />
    <text x="370" y="96" text-anchor="middle" font-size="10" font-weight="800" fill="#15803d">MOWED PERENNIAL GRASS COVER (ROOT ZONE EVAPOTRANSPIRATION)</text>

    <!-- Pressure compensating dripper laterals at 150 mm depth, 1.0 m spacing -->
    ${[160, 300, 440, 580].map((x) => `
      <ellipse cx="${x}" cy="154" rx="34" ry="20" fill="#bae6fd" opacity="0.65" />
      <circle cx="${x}" cy="154" r="8" fill="#0284c7" stroke="#0c4a6e" stroke-width="2" />
    `).join("")}

    <line x1="300" y1="146" x2="300" y2="106" stroke="#0c4a6e" stroke-width="1.3" stroke-dasharray="3,2" />
    <text x="308" y="130" font-size="9" font-weight="800" fill="#0c4a6e">100–150 mm Burial Depth</text>

    <line x1="300" y1="210" x2="440" y2="210" stroke="#0f172a" stroke-width="1.6" />
    <text x="370" y="226" text-anchor="middle" font-size="9.5" font-weight="800" fill="#0f172a">LATERAL SPACING: 0.6–1.0 m (ROOT-RETARDANT PRESSURE-COMPENSATING DRIP LINE)</text>
    <text x="370" y="252" text-anchor="middle" font-size="9.5" fill="#334155">SUBSOIL HORIZON (${esc(model.soil_texture_name)}) — TOPSOIL ROOT ZONE = 300 mm</text>

    <rect x="54" y="290" width="632" height="50" rx="6" fill="#ecfeff" stroke="#0e7490" stroke-width="1.2" />
    <text x="68" y="310" font-size="9" font-weight="800" fill="#155e75">
      LCC MANDATORY IRRIGATION CONTROLS (Appendix B s4.0, C &amp; D): Tertiary disinfected effluent required · 1,800 L Pump Well + Alarm
    </text>
    <text x="68" y="328" font-size="8.8" fill="#155e75">
      Above-ground 130 µm disc filter + liquid-filled pressure gauges · Scour flush velocity ≥ 0.8 m/s · Quarterly servicing &amp; Council report within 7 days.
    </text>
  </svg>`;
}

/** 5b. Cross-Section of Surface Spray Irrigation (AS/NZS 1547 & LCC Strategy Appendix B s4.0) */
export function renderSprayCrossSectionSvg(inp, model) {
  const W = 740, H = 385;
  const tr = model.trench_layout;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <text x="${W / 2}" y="24" text-anchor="middle" font-size="13.2" font-weight="800" fill="#0d241b">
      CROSS-SECTION — SURFACE SPRAY IRRIGATION (DISINFECTED EFFLUENT)
    </text>
    <text x="${W / 2}" y="40" text-anchor="middle" font-size="9.8" fill="#52635c">
      Contiguous Zone: ${tr.trench_length_m} m × ${tr.trench_width_m} m = ${model.required_laa_m2} m² · DIR ${model.max_deep_drainage_mmd} mm/d · Requires Tertiary Disinfection &amp; CIDP
    </text>

    <!-- Plume height limit line (< 1.5 m) -->
    <line x1="54" y1="88" x2="686" y2="88" stroke="#dc2626" stroke-width="1.3" stroke-dasharray="5,3" />
    <text x="684" y="81" text-anchor="end" font-size="8.4" font-weight="800" fill="#dc2626">MAX SPRAY PLUME HEIGHT &lt; 1.5 m (COARSE DROPLETS · NO MISTING)</text>

    <!-- Soil profile layers -->
    <rect x="54" y="196" width="632" height="58" fill="#d9a973" stroke="#92400e" stroke-width="1.4" />
    <rect x="54" y="254" width="632" height="50" fill="#cbd5e1" stroke="#475569" stroke-width="1.4" />
    <line x1="54" y1="196" x2="686" y2="196" stroke="#15803d" stroke-width="5" />

    <!-- Buried purple reclaimed-water supply line -->
    <line x1="54" y1="226" x2="686" y2="226" stroke="#7e22ce" stroke-width="4" />
    <text x="370" y="244" text-anchor="middle" font-size="8.4" font-weight="800" fill="#6b21a8">BURIED PURPLE RECLAIMED-WATER SUPPLY LINE (AS/NZS 3500 · 150 mm COVER)</text>

    <!-- Low-throw wobbler / impact sprinklers with coarse-droplet spray arcs -->
    ${[175, 370, 565].map((sx) => `
      <line x1="${sx}" y1="226" x2="${sx}" y2="152" stroke="#7e22ce" stroke-width="3.2" />
      <rect x="${sx - 6}" y="144" width="12" height="10" rx="2" fill="#4c1d95" />
      <path d="M ${sx} 144 Q ${sx - 52} 102 ${sx - 96} 194" fill="none" stroke="#0284c7" stroke-width="2" stroke-dasharray="4,3" />
      <path d="M ${sx} 144 Q ${sx + 52} 102 ${sx + 96} 194" fill="none" stroke="#0284c7" stroke-width="2" stroke-dasharray="4,3" />
      <path d="M ${sx} 144 Q ${sx - 34} 118 ${sx - 64} 194" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="3,3" />
      <path d="M ${sx} 144 Q ${sx + 34} 118 ${sx + 64} 194" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="3,3" />
    `).join("")}

    <!-- Mandatory Reclaimed Water Warning Sign -->
    <rect x="74" y="138" width="54" height="32" rx="3" fill="#7e22ce" stroke="#ffffff" stroke-width="1.4" />
    <text x="101" y="151" text-anchor="middle" font-size="6.4" font-weight="800" fill="#ffffff">RECYCLED</text>
    <text x="101" y="160" text-anchor="middle" font-size="6.4" font-weight="800" fill="#ffffff">WATER</text>
    <text x="101" y="167" text-anchor="middle" font-size="5.6" fill="#fef08a">DO NOT DRINK</text>
    <line x1="101" y1="170" x2="101" y2="196" stroke="#334155" stroke-width="2.5" />

    <text x="370" y="284" text-anchor="middle" font-size="9.0" fill="#334155">SUBSOIL HORIZON (${esc(model.soil_texture_name)}) · DEDICATED GRASSED / LANDSCAPED ZONE + 100% RESERVE</text>

    <rect x="54" y="316" width="632" height="54" rx="6" fill="#f3e8ff" stroke="#7e22ce" stroke-width="1.2" />
    <text x="68" y="335" font-size="8.8" font-weight="800" fill="#581c87">
      MANDATORY SURFACE SPRAY CONTROLS (AS/NZS 1547 &amp; LCC APPENDIX B s4.0, C &amp; D):
    </text>
    <text x="68" y="350" font-size="8.4" fill="#581c87">
      • Tertiary disinfected AWTS effluent only (free Cl₂ 0.5–2.0 mg/L; E. coli &lt; 10 cfu/100 mL) · Low-throw coarse-droplet sprinklers (&lt; 1.5 m plume)
    </text>
    <text x="68" y="364" font-size="8.4" fill="#581c87">
      • Maintain ≥ 15 m spray drift buffer from dwellings, pools, patios &amp; boundaries · Erect 2× Reclaimed Water signs · Submit Certified Irrigation Plan (CIDP)
    </text>
  </svg>`;
}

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

/** 8. LAA Sizing Drivers & Alstonville 1970-1991 Monthly Water Balance Chart (SVG) */
export function renderSizingAndWaterBalanceSvg(inp, model) {
  const W = 760, H = 310;
  const drivers = [
    { key: "Hydraulic", label: "Hydraulic (7,670-d)", val: Number(model.hydraulic_area_m2 || 0) },
    { key: "Nitrogen", label: "Nitrogen Balance", val: Number(model.nitrogen_area_m2 || 0) },
    { key: "Phosphorus", label: "Phosphorus (50-yr)", val: Number(model.phosphorus_area_m2 || 0) },
    { key: "Minimum Area Cap", label: "Minimum Area Cap", val: Number(model.area_cap_m2 || 0) },
  ];
  const maxVal = Math.max(10, ...drivers.map((d) => d.val));
  const barAreaX = 132, barMaxW = 160;
  let barsSvg = "";
  drivers.forEach((d, idx) => {
    const y = 78 + idx * 44;
    const isLim = d.key === model.limiting_factor;
    const bw = Math.max(3, (d.val / maxVal) * barMaxW);
    barsSvg += `
      <text x="${barAreaX - 8}" y="${y + 16}" text-anchor="end" font-size="9.2" font-weight="${isLim ? 800 : 600}" fill="${isLim ? "#0d241b" : "#334155"}">${esc(d.label)}</text>
      <rect x="${barAreaX}" y="${y}" width="${bw.toFixed(1)}" height="24" rx="4" fill="${isLim ? "#143628" : "#94a3b8"}" />
      <text x="${(barAreaX + bw + 6).toFixed(1)}" y="${y + 16}" font-size="9.2" font-weight="${isLim ? 800 : 600}" fill="${isLim ? "#143628" : "#475569"}">${d.val.toFixed(1)} m²${isLim ? " ★" : ""}</text>
    `;
  });

  // Right panel: Alstonville 1970-1991 monthly rainfall vs ET
  const months = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
  const rain = [194, 232, 239, 178, 152, 134, 88, 72, 64, 108, 136, 165];
  const et = [146, 121, 114, 89, 68, 56, 61, 79, 101, 123, 134, 151];
  const chartX = 416, chartY = 100, chartW = 312, chartH = 140;
  const maxMm = 260;
  const stepX = chartW / months.length;

  let climateBars = "";
  let etPts = "";
  months.forEach((m, i) => {
    const bx = chartX + i * stepX + 4;
    const bw = stepX - 8;
    const rh = (rain[i] / maxMm) * chartH;
    const ry = chartY + chartH - rh;
    const ex = chartX + i * stepX + stepX / 2;
    const ey = chartY + chartH - (et[i] / maxMm) * chartH;
    climateBars += `
      <rect x="${bx.toFixed(1)}" y="${ry.toFixed(1)}" width="${bw.toFixed(1)}" height="${rh.toFixed(1)}" fill="#93c5fd" stroke="#1d4ed8" stroke-width="0.8" />
      <text x="${ex.toFixed(1)}" y="${chartY + chartH + 14}" text-anchor="middle" font-size="8.4" fill="#475569">${m}</text>
    `;
    etPts += `${i === 0 ? "M" : "L"}${ex.toFixed(1)},${ey.toFixed(1)} `;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <text x="${W / 2}" y="24" text-anchor="middle" font-size="13" font-weight="800" fill="#0d241b">
      OSMODEL300614 LAA SIZING DRIVERS &amp; ALSTONVILLE WATER BALANCE SUMMARY
    </text>
    <text x="${W / 2}" y="40" text-anchor="middle" font-size="9.5" fill="#52635c">
      Governing Factor: ${esc(model.limiting_factor)} (${model.required_laa_m2} m² LAA) · Flow: ${model.total_flow_ld} L/d · Actual Rate: ${model.daily_loading_rate_actual_mmd} mm/d vs Max ${model.max_deep_drainage_mmd} mm/d
    </text>

    <!-- Left panel -->
    <rect x="16" y="54" width="356" height="212" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1" />
    <text x="28" y="71" font-size="9.6" font-weight="800" fill="#143628">1. AREA DETERMINATION (m²)</text>
    ${barsSvg}
    <text x="28" y="254" font-size="8.3" fill="#475569">★ Limiting factor governs LAA sizing (+ 100% Reserve = ${model.reserve_laa_m2} m²)</text>

    <!-- Right panel -->
    <rect x="386" y="54" width="358" height="212" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1" />
    <text x="398" y="70" font-size="9.6" font-weight="800" fill="#143628">2. ALSTONVILLE RAINFALL vs. ET (1970–1991)</text>
    <rect x="398" y="78" width="10" height="8" fill="#93c5fd" stroke="#1d4ed8" stroke-width="0.8" />
    <text x="412" y="85" font-size="8" fill="#334155">Mean Rain (mm)</text>
    <line x1="504" y1="82" x2="518" y2="82" stroke="#b45309" stroke-width="2.2" />
    <text x="522" y="85" font-size="8" fill="#334155">Crop ET (mm)</text>
    <line x1="${chartX}" y1="${chartY + chartH}" x2="${chartX + chartW}" y2="${chartY + chartH}" stroke="#475569" stroke-width="1.2" />
    <line x1="${chartX}" y1="${chartY}" x2="${chartX}" y2="${chartY + chartH}" stroke="#475569" stroke-width="1.2" />
    <text x="${chartX - 4}" y="${chartY + 6}" text-anchor="end" font-size="7.6" fill="#64748b">260</text>
    <text x="${chartX - 4}" y="${chartY + chartH / 2 + 3}" text-anchor="end" font-size="7.6" fill="#64748b">130</text>
    <text x="${chartX - 4}" y="${chartY + chartH}" text-anchor="end" font-size="7.6" fill="#64748b">0</text>
    ${climateBars}
    <path d="${etPts.trim()}" fill="none" stroke="#b45309" stroke-width="2.2" />

    <!-- Exceedance verification footer -->
    <rect x="16" y="274" width="${W - 32}" height="26" rx="6" fill="#f0fdf4" stroke="#166534" stroke-width="1" />
    <text x="${W / 2}" y="291" text-anchor="middle" font-size="9" font-weight="800" fill="#14532d">
      7,670-DAY BALANCE VERIFIED: 95th-Percentile Exceedance = ${Number(model.p95_exceedance_mm || 0).toFixed(2)} mm  |  Exceedance Days: ${model.exceedance_days_count} / 7,670 (${model.exceedance_pct_of_days}%)  |  Bucket Sat/AWC: ${model.bucket_cap_sat_mm}/${model.bucket_cap_awc_mm} mm
    </text>
  </svg>`;
}

/** 9. Stratigraphic Soil Borehole Profile Graphic (BH1, BH2, ...) */
export function renderBoreholeProfileSvg(inp, model, audit) {
  const bhs = Array.isArray(inp.boreholes) ? inp.boreholes : [];
  const W = 740, H = 310;
  const maxDepth = Math.max(
    1000,
    ...bhs.flatMap((b) => (b.horizons || []).map((h) => Number(h.depth_bottom_mm || 0))),
  );
  const topY = 74, colH = 182;
  const depthToY = (mm) => topY + (mm / maxDepth) * colH;

  const horizonFill = (h) => {
    const c = String(h.colour || "").toLowerCase();
    if (c.includes("dark") || String(h.horizon || "").toUpperCase().startsWith("A")) return "#8b6b4a";
    if (c.includes("red")) return "#b86b4b";
    if (c.includes("grey") || c.includes("gray")) return "#94a3b8";
    if (c.includes("yellow") || c.includes("ochre")) return "#d4a359";
    return "#b08968";
  };

  let rulerSvg = `<line x1="66" y1="${topY}" x2="66" y2="${topY + colH}" stroke="#334155" stroke-width="1.5" />`;
  for (let d = 0; d <= maxDepth; d += 200) {
    const y = depthToY(d);
    rulerSvg += `
      <line x1="60" y1="${y.toFixed(1)}" x2="66" y2="${y.toFixed(1)}" stroke="#334155" stroke-width="1.2" />
      <text x="56" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8.2" fill="#475569">${d}</text>
    `;
  }

  const colAreaW = W - 104;
  const slotW = colAreaW / Math.max(1, bhs.length);
  const barW = Math.min(84, slotW * 0.36);

  let colsSvg = "";
  bhs.forEach((bh, idx) => {
    const bx = 92 + idx * slotW;
    const bhMax = Math.max(0, ...(bh.horizons || []).map((h) => Number(h.depth_bottom_mm || 0)));
    colsSvg += `<text x="${(bx + barW / 2).toFixed(1)}" y="${topY - 10}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#0d241b">${esc(bh.borehole_id)} (${bhMax} mm)</text>`;
    for (const h of bh.horizons || []) {
      const y1 = depthToY(Number(h.depth_top_mm || 0));
      const y2 = depthToY(Number(h.depth_bottom_mm || 0));
      const hh = Math.max(14, y2 - y1);
      const midY = y1 + hh / 2;
      const isDisp = Boolean(h.is_disposal_level);
      const dispCls = h.dispersive_class != null ? Number(h.dispersive_class) : null;
      const fill = horizonFill(h);
      colsSvg += `
        <rect x="${bx.toFixed(1)}" y="${y1.toFixed(1)}" width="${barW.toFixed(1)}" height="${hh.toFixed(1)}" fill="${fill}" stroke="${isDisp ? "#b45309" : "#1e293b"}" stroke-width="${isDisp ? 2.4 : 1.1}" />
        <text x="${(bx + barW / 2).toFixed(1)}" y="${(midY + 3.5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#ffffff">${esc(h.horizon)}${isDisp ? "*" : ""}</text>
        <text x="${(bx + barW + 8).toFixed(1)}" y="${(midY - 2).toFixed(1)}" font-size="8.4" font-weight="${isDisp ? 800 : 600}" fill="#0f172a">${esc(h.classification || "")} (${h.depth_top_mm}–${h.depth_bottom_mm})</text>
        <text x="${(bx + barW + 8).toFixed(1)}" y="${(midY + 10).toFixed(1)}" font-size="8.0" font-weight="${dispCls >= 3 ? 800 : 500}" fill="${dispCls >= 3 ? "#991b1b" : "#475569"}">pH ${h.ph != null ? Number(h.ph).toFixed(1) : "—"} · Emerson ${dispCls != null ? "Class " + dispCls : "—"}</text>
      `;
    }
  });

  const gypBanner = audit?.requires_gypsum
    ? `DISPERSIVE SUBSOIL (EMERSON CLASS 3/4): APPLY AGRICULTURAL GYPSUM @ ${Number(audit.gypsum_rate_kg_m2 || 1.0).toFixed(1)} kg/m²`
    : "NON-DISPERSIVE PROFILE (EMERSON CLASS 1–2) · DISPOSAL HORIZON (*) CONFIRMED";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <text x="${W / 2}" y="24" text-anchor="middle" font-size="13" font-weight="800" fill="#0d241b">
      STRATIGRAPHIC SOIL BOREHOLE PROFILES — ${esc(model.morand_unit_name)} (${esc(model.morand_code)}) · SOIL CATEGORY ${model.soil_category}
    </text>
    <text x="${W / 2}" y="40" text-anchor="middle" font-size="9.4" fill="#52635c">
      ${esc(model.soil_texture_name)} (Ksat ${esc(model.soil_ksat_md)} m/d) · Water Table / Bedrock: ≥ ${Number(inp.site_eval?.depth_to_water_table_m ?? 3.0).toFixed(1)} m · * Denotes Disposal Horizon
    </text>
    <text x="56" y="${topY - 10}" text-anchor="end" font-size="8.2" font-weight="700" fill="#334155">mm</text>
    ${rulerSvg}
    ${colsSvg}
    <rect x="24" y="272" width="${W - 48}" height="26" rx="6" fill="${audit?.requires_gypsum ? "#fef3c7" : "#f0fdf4"}" stroke="${audit?.requires_gypsum ? "#b45309" : "#166534"}" stroke-width="1.1" />
    <text x="${W / 2}" y="289" text-anchor="middle" font-size="8.9" font-weight="800" fill="${audit?.requires_gypsum ? "#92400e" : "#14532d"}">
      ${esc(gypBanner)}
    </text>
  </svg>`;
}

/** 7. Commercial Grease Arrestor Cross-Section (AS/NZS 3500.2 & NSW Liquid Trade Waste) */
export function renderGreaseArrestorCrossSectionSvg(model) {
  const W = 740, H = 370;
  const capL = model.grease_arrestor_min_l || 1000;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <defs>
      <marker id="grArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#b45309" />
      </marker>
    </defs>
    <text x="${W / 2}" y="24" text-anchor="middle" font-size="13" font-weight="800" fill="#0d241b">
      CROSS-SECTION — ${capL} L COMMERCIAL GREASE ARRESTOR (AS/NZS 3500.2)
    </text>
    <text x="${W / 2}" y="41" text-anchor="middle" font-size="9.8" fill="#52635c">
      Upstream of Primary Septic Tank for Commercial Kitchen / Food Processing · Pump-Out Every 3–6 Months
    </text>

    <!-- Ground line -->
    <line x1="26" y1="80" x2="488" y2="80" stroke="#15803d" stroke-width="2" stroke-dasharray="8,4" />
    <text x="34" y="72" font-size="8.8" font-weight="700" fill="#15803d">FINISHED SURFACE (GAS-TIGHT TRAFFICABLE LID)</text>

    <!-- Crusher dust base -->
    <rect x="80" y="302" width="350" height="18" fill="#d6d3d1" stroke="#57534e" stroke-width="1.2" />
    <text x="255" y="315" text-anchor="middle" font-size="8.8" font-weight="700" fill="#292524">100 mm LEVEL COMPACTED BEDDING PAD</text>

    <!-- Tank shell + airtight lid -->
    <rect x="86" y="88" width="338" height="214" fill="#eff6ff" stroke="#1e293b" stroke-width="3" />
    <rect x="82" y="80" width="346" height="10" fill="#64748b" stroke="#1e293b" stroke-width="1.4" />

    <!-- Aqueous layer + trapped FOG grease crust + settled food solids -->
    <rect x="88" y="146" width="334" height="154" fill="#bae6fd" />
    <rect x="88" y="128" width="248" height="36" fill="#f59e0b" stroke="#92400e" stroke-width="1.2" />
    <text x="212" y="150" text-anchor="middle" font-size="9.5" font-weight="800" fill="#451a03">TRAPPED FOG (FATS, OILS &amp; GREASE)</text>
    <rect x="88" y="266" width="334" height="34" fill="#a8a29e" stroke="#57534e" stroke-width="1" />
    <text x="212" y="287" text-anchor="middle" font-size="9.2" font-weight="700" fill="#1c1917">SETTLED FOOD SOLIDS SUMP</text>
    <text x="212" y="218" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0c4a6e">CLARIFIED MIDDLE WATER ZONE</text>

    <!-- Internal baffle wall -->
    <rect x="336" y="102" width="8" height="158" fill="#334155" />

    <!-- Inlet pipe from commercial kitchen -->
    <rect x="40" y="114" width="86" height="12" fill="#94a3b8" stroke="#1e293b" stroke-width="1.2" />
    <rect x="114" y="114" width="12" height="72" fill="#94a3b8" stroke="#1e293b" stroke-width="1.2" />
    <line x1="26" y1="120" x2="64" y2="120" stroke="#b45309" stroke-width="2" marker-end="url(#grArr)" />
    <text x="34" y="108" font-size="8.6" font-weight="700" fill="#9a3412">KITCHEN WASTE</text>

    <!-- Submerged outlet tee to septic tank -->
    <rect x="372" y="132" width="102" height="12" fill="#38bdf8" stroke="#0369a1" stroke-width="1.2" />
    <rect x="372" y="132" width="12" height="114" fill="#38bdf8" stroke="#0369a1" stroke-width="1.2" />
    <line x1="432" y1="138" x2="480" y2="138" stroke="#b45309" stroke-width="2" marker-end="url(#grArr)" />
    <text x="424" y="124" font-size="8.6" font-weight="700" fill="#0369a1">TO SEPTIC TANK</text>

    <!-- Spec Legend -->
    <rect x="500" y="80" width="220" height="240" rx="8" fill="#fffbeb" stroke="#d97706" stroke-width="1.2" />
    <text x="514" y="102" font-size="10" font-weight="800" fill="#92400e">MANDATORY FOG CONTROLS</text>
    <text x="514" y="124" font-size="8.8" fill="#1e293b">• Capacity: ${capL} L (min. 1,000 L)</text>
    <text x="514" y="144" font-size="8.8" fill="#1e293b">• Kitchen/food sinks ONLY (no toilets)</text>
    <text x="514" y="164" font-size="8.8" fill="#1e293b">• Fit ≤ 3 mm sink basket strainers</text>
    <text x="514" y="184" font-size="8.8" fill="#1e293b">• Vent to atmosphere per AS/NZS 3500</text>
    <text x="514" y="204" font-size="8.8" fill="#1e293b">• Direct vacuum-tanker access</text>
    <text x="514" y="224" font-size="8.8" font-weight="700" fill="#9a3412">• Pump out every 3–6 months</text>
    <text x="514" y="242" font-size="8.4" fill="#475569">  (NSW EPA licensed liquid waste)</text>
    <text x="514" y="264" font-size="8.4" fill="#475569">• NO enzyme/emulsifier degreasers</text>
    <text x="514" y="282" font-size="8.4" fill="#475569">• Keep pump-out dockets for Council</text>

    <text x="${W / 2}" y="352" text-anchor="middle" font-size="9.2" fill="#52635c">
      NOT TO SCALE — Install &amp; vent strictly in accordance with AS/NZS 3500.2 &amp; NSW Liquid Trade Waste Guidelines
    </text>
  </svg>`;
}

// ============================================================================
// SPECIALIST REPORT DIAGRAMS (SECP / VMP / KPoM) — EMBEDDED IN UI & .DOCX
// ============================================================================

/** 8. SECP — NSW Blue Book Vol. 1 Standard Construction Details (Drawing SECP-DET-01) */
export function renderSecpBlueBookDetailsSvg(secpState, secpCalc) {
  const W = 740, H = 430;
  const spacing = secpCalc?.fenceSpacing ?? 30;
  const basinVol = secpCalc?.basinTotal ?? 0;
  const needsBasin = Boolean(secpCalc?.needsBasin);
  const soilType = esc(secpCalc?.soilType || "Type F (Fine)");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <rect x="0" y="0" width="${W}" height="52" fill="#0d241b" />
    <text x="16" y="22" font-size="12.5" font-weight="800" fill="#ffffff">NSW BLUE BOOK VOL. 1 — STANDARD EROSION &amp; SEDIMENT CONTROL DETAILS (SECP-DET-01)</text>
    <text x="16" y="39" font-size="9.4" fill="#b7d7c8">Lismore DCP Part A Ch. 22 · Northern Rivers Spec D7 · Soil: ${soilType} · Max Silt Fence Spacing: ${spacing} m</text>

    <!-- Panel A: SD 6-8 Geotextile Sediment Fence -->
    <rect x="14" y="64" width="350" height="168" rx="7" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
    <text x="24" y="83" font-size="10.2" font-weight="800" fill="#9a3412">A. GEOTEXTILE SEDIMENT FENCE (BLUE BOOK SD 6-8)</text>
    <line x1="26" y1="168" x2="348" y2="168" stroke="#65a30d" stroke-width="2" />
    <rect x="26" y="168" width="322" height="44" fill="#e7e5e4" />
    <!-- Trench + staked fabric -->
    <rect x="172" y="168" width="22" height="24" fill="#78350f" />
    <rect x="180" y="102" width="6" height="86" fill="#475569" />
    <rect x="176" y="112" width="4" height="58" fill="#ea580c" />
    <polygon points="82,168 176,168 176,142" fill="#fb923c" fill-opacity="0.45" />
    <text x="128" y="160" text-anchor="middle" font-size="8.2" font-weight="700" fill="#9a3412">TRAPPED SILT</text>
    <text x="34" y="122" font-size="8.2" fill="#0369a1" font-weight="700">RUNOFF FLOW →</text>
    <text x="200" y="114" font-size="8.2" fill="#1e293b">• Hardwood/star pickets ≤ 2.0 m c/c</text>
    <text x="200" y="128" font-size="8.2" fill="#1e293b">• Woven UV geotextile ≥ 600 mm high</text>
    <text x="200" y="142" font-size="8.2" fill="#1e293b">• Buried 150 mm × 150 mm toe trench</text>
    <text x="200" y="156" font-size="8.2" fill="#1e293b">• Max slope spacing: ${spacing} m</text>
    <text x="200" y="186" font-size="8" font-weight="700" fill="#9a3412">De-silt at 30% fence height</text>

    <!-- Panel B: SD 7-1 Stabilised Site Access -->
    <rect x="376" y="64" width="350" height="168" rx="7" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
    <text x="386" y="83" font-size="10.2" font-weight="800" fill="#78350f">B. STABILISED SITE ACCESS PAD (BLUE BOOK SD 7-1)</text>
    <rect x="394" y="164" width="314" height="22" fill="#d6d3d1" stroke="#57534e" stroke-width="1" />
    <rect x="434" y="140" width="234" height="24" fill="#b45309" fill-opacity="0.28" stroke="#78350f" stroke-width="1.4" />
    <line x1="434" y1="164" x2="668" y2="164" stroke="#0284c7" stroke-width="2.5" stroke-dasharray="5,3" />
    <text x="551" y="155" text-anchor="middle" font-size="8.8" font-weight="800" fill="#78350f">50–75 mm WASHED AGGREGATE (MIN. 200 mm THICK)</text>
    <text x="551" y="178" text-anchor="middle" font-size="8" font-weight="700" fill="#0369a1">NEEDLE-PUNCHED GEOTEXTILE UNDERLAY (15 m × 3 m PAD)</text>
    <text x="396" y="106" font-size="8.2" fill="#1e293b">• Single controlled vehicle entry/exit point onto road</text>
    <text x="396" y="120" font-size="8.2" fill="#1e293b">• Rumble / diversion hump directs muddy runoff to silt trap</text>
    <text x="396" y="206" font-size="8" font-weight="700" fill="#9a3412">Top up aggregate immediately if voids clog with clay</text>

    <!-- Panel C: SD 5-5 Upslope Clean-Water Diversion -->
    <rect x="14" y="242" width="350" height="156" rx="7" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" />
    <text x="24" y="261" font-size="10.2" font-weight="800" fill="#0e7490">C. CLEAN-WATER DIVERSION SWALE (BLUE BOOK SD 5-5)</text>
    <path d="M 32,334 L 104,334 L 146,356 L 194,356 L 234,316 L 274,316 L 310,338 L 348,338" fill="none" stroke="#15803d" stroke-width="2.4" />
    <polygon points="148,355 192,355 204,344 138,344" fill="#38bdf8" fill-opacity="0.45" />
    <text x="170" y="340" text-anchor="middle" font-size="8" font-weight="800" fill="#0369a1">CLEAN FLOW</text>
    <text x="254" y="309" text-anchor="middle" font-size="8" font-weight="800" fill="#78350f">COMPACTED BUND</text>
    <text x="28" y="282" font-size="8.2" fill="#1e293b">• Intercepts upslope clean runoff BEFORE disturbed area</text>
    <text x="28" y="296" font-size="8.2" fill="#1e293b">• Parabolic swale (1–2% grade) to vegetated level spreader</text>
    <text x="28" y="382" font-size="8" font-weight="700" fill="#0e7490">Line with jute mesh / turf if grade exceeds 3%</text>

    <!-- Panel D: SD 6-4 Sediment Basin OR SD 4-1 Stockpile Bund -->
    <rect x="376" y="242" width="350" height="156" rx="7" fill="${needsBasin ? "#eff6ff" : "#fffbeb"}" stroke="${needsBasin ? "#2563eb" : "#d97706"}" stroke-width="1.4" />
    <text x="386" y="261" font-size="10.2" font-weight="800" fill="${needsBasin ? "#1e40af" : "#92400e"}">
      ${needsBasin ? `D. SEDIMENT BASIN — ${basinVol} m³ TOTAL (SD 6-4)` : "D. STOCKPILE &amp; WASHOUT BUNDING (SD 4-1)"}
    </text>
    ${needsBasin ? `
      <polygon points="402,304 440,362 630,362 668,304" fill="#93c5fd" stroke="#1e40af" stroke-width="1.8" />
      <polygon points="424,338 440,362 630,362 646,338" fill="#a8a29e" />
      <text x="535" y="326" text-anchor="middle" font-size="8.6" font-weight="800" fill="#1e3a8a">SETTLING ZONE (GYPSUM FLOC &lt;50 mg/L TSS)</text>
      <text x="535" y="354" text-anchor="middle" font-size="8.2" font-weight="800" fill="#1c1917">SEDIMENT STORAGE ZONE (DE-SILT AT 30%)</text>
      <text x="390" y="284" font-size="8.2" fill="#1e293b">• Required by SWMP (&ge;2,500 m² &amp; &gt;150 m³/yr); rock spillway</text>
      <text x="390" y="382" font-size="8" font-weight="700" fill="#1e40af">Pump clear supernatant within 5 days of rainfall event</text>
    ` : `
      <polygon points="440,356 510,294 580,356" fill="#d6d3d1" stroke="#78350f" stroke-width="1.6" />
      <rect x="606" y="314" width="84" height="42" fill="#cbd5e1" stroke="#475569" stroke-width="1.4" />
      <text x="510" y="344" text-anchor="middle" font-size="8.4" font-weight="800" fill="#451a03">MAX 2.0 m</text>
      <text x="648" y="338" text-anchor="middle" font-size="8" font-weight="800" fill="#1e293b">WASHOUT BAY</text>
      <text x="390" y="282" font-size="8.2" fill="#1e293b">• Keep stockpiles &ge;10 m from gullies; wrap with silt fence</text>
      <text x="390" y="382" font-size="8" font-weight="700" fill="#92400e">Hydromulch/cover stockpiles idle &gt;14 days · Zero alkaline runoff</text>
    `}

    <text x="${W / 2}" y="418" text-anchor="middle" font-size="8.8" fill="#52635c">
      NOT TO SCALE — Construct &amp; maintain strictly per NSW Blue Book Vol. 1 (Landcom 2004) &amp; POEO Act 1997 s.120
    </text>
  </svg>`;
}

/** 9. SECP — Deterministic RUSLE Soil Loss & Hazard Chart (Drawing SECP-CHART-01) */
export function renderSecpRusleChartSvg(secpState, secpCalc) {
  const W = 740, H = 310;
  const r = secpCalc || { R: 5200, K: 0.022, LS: 1.0, soilLossTHa: 150, soilLossM3: 15, hazard: "Low", needsBasin: false, areaM2: 600 };
  const maxBar = Math.max(200, r.soilLossM3 * 1.25);
  const barW = Math.min(420, Math.round((r.soilLossM3 / maxBar) * 420));
  const threshX = 160 + Math.round((150 / maxBar) * 420);
  const hazardCol = r.hazard === "Very High" || r.hazard === "High" ? "#dc2626" : r.hazard === "Moderate" ? "#d97706" : "#16a34a";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <rect x="0" y="0" width="${W}" height="46" fill="#13261d" />
    <text x="16" y="21" font-size="12" font-weight="800" fill="#ffffff">RUSLE SOIL LOSS ANALYSIS &amp; SEDIMENT BASIN TRIGGER (SECP-CHART-01)</text>
    <text x="16" y="36" font-size="9.2" fill="#b7d7c8">A = R × K × LS × P × C  |  Disturbed Area: ${Number(r.areaM2).toLocaleString()} m²  |  Tier: ${r.areaM2 >= 2500 ? "SWMP (≥ 2,500 m²)" : "ESCP (< 2,500 m²)"}</text>

    <!-- Factor Tiles -->
    ${[
      ["R (Rainfall)", String(r.R)],
      ["K (Soil)", String(r.K)],
      ["LS (Slope)", String(r.LS)],
      ["P × C", "1.30 × 1.00"],
      ["Rate (t/ha/yr)", String(r.soilLossTHa)],
    ].map(([lbl, val], i) => `
      <rect x="${18 + i * 142}" y="60" width="132" height="54" rx="7" fill="#f8fafc" stroke="#cbd5e1" />
      <text x="${84 + i * 142}" y="79" text-anchor="middle" font-size="8.6" font-weight="700" fill="#64748b">${lbl}</text>
      <text x="${84 + i * 142}" y="101" text-anchor="middle" font-size="13.5" font-weight="800" fill="#0d241b">${val}</text>
    `).join("")}

    <!-- Horizontal Volume Bar vs 150 m3/yr Trigger -->
    <text x="18" y="148" font-size="10.2" font-weight="800" fill="#0d241b">ANNUAL DISTURBED SOIL LOSS vs BLUE BOOK BASIN TRIGGER (150 m³/yr)</text>
    <rect x="160" y="164" width="420" height="34" rx="5" fill="#f1f5f9" stroke="#cbd5e1" />
    <rect x="160" y="164" width="${Math.max(12, barW)}" height="34" rx="5" fill="${hazardCol}" />
    <text x="18" y="185" font-size="9.5" font-weight="700" fill="#1e293b">Predicted Soil Loss</text>
    <text x="${168 + Math.max(12, barW)}" y="185" font-size="10" font-weight="800" fill="#0f172a">${r.soilLossM3} m³/yr (${esc(r.hazard)})</text>

    <!-- 150 m3/yr Threshold Line -->
    <line x1="${threshX}" y1="154" x2="${threshX}" y2="210" stroke="#b91c1c" stroke-width="2" stroke-dasharray="4,3" />
    <text x="${threshX}" y="224" text-anchor="middle" font-size="8.6" font-weight="800" fill="#b91c1c">150 m³/yr Basin Trigger</text>

    <!-- Outcome Banner -->
    <rect x="18" y="242" width="704" height="48" rx="7" fill="${r.needsBasin ? "#fee2e2" : "#dcfce7"}" stroke="${r.needsBasin ? "#dc2626" : "#16a34a"}" />
    <text x="32" y="263" font-size="10" font-weight="800" fill="${r.needsBasin ? "#991b1b" : "#166534"}">
      ${r.needsBasin
        ? `SEDIMENT BASIN REQUIRED: Construct ${r.basinTotal} m³ temporary basin (SD 6-4) + gypsum flocculation.`
        : "STANDARD BLUE BOOK CONTROLS SUFFICIENT: Perimeter silt fencing (SD 6-8), stabilised entry (SD 7-1) & clean-water diversion (SD 5-5)."}
    </text>
    <text x="32" y="279" font-size="8.8" fill="#334155">
      Reference: Managing Urban Stormwater: Soils and Construction Vol. 1 (Landcom 2004) &amp; Lismore DCP Part A Ch. 22 / Spec D7
    </text>
  </svg>`;
}

/** 10. VMP — Planting Stratum & Ch. 11 Biological Buffer Cross-Section (Drawing VMP-DET-01) */
export function renderVmpStratumCrossSectionSvg(vmpState, vmpTotals) {
  const W = 740, H = 370;
  const z0 = (vmpState?.zones || [])[0] || { planting_spacing_m: 2.0, zone_type: "riparian_50m_buffer" };
  const spacing = z0.planting_spacing_m || 2.0;
  const apzOn = Boolean(vmpState?.bushfire_apz_present);
  const apzM = Number(vmpState?.apz_distance_m || 20);
  const totalStems = vmpTotals?.totalStems ?? 150;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <rect x="0" y="0" width="${W}" height="48" fill="#13261d" />
    <text x="16" y="21" font-size="12" font-weight="800" fill="#ffffff">VMP REVEGETATION STRATUM &amp; BIO-BUFFER PROFILE (VMP-DET-01)</text>
    <text x="16" y="37" font-size="9.2" fill="#b7d7c8">Lismore DCP Part A Ch. 14 &amp; Ch. 11 · Spacing: ${spacing} m staggered · Total: ${totalStems.toLocaleString()} local-provenance stems</text>

    <!-- Sky & Ground -->
    <rect x="16" y="58" width="708" height="222" fill="#f0fdf4" stroke="#bbf7d0" />
    <rect x="16" y="246" width="708" height="34" fill="#d6d3d1" />
    <line x1="16" y1="246" x2="724" y2="246" stroke="#15803d" stroke-width="2.4" />

    <!-- Canopy Tree (30%) -->
    <rect x="120" y="140" width="12" height="106" fill="#78350f" />
    <circle cx="126" cy="118" r="46" fill="#15803d" fill-opacity="0.82" />
    <text x="126" y="122" text-anchor="middle" font-size="9.2" font-weight="800" fill="#ffffff">CANOPY (30%)</text>
    <text x="126" y="266" text-anchor="middle" font-size="8.2" font-weight="700" fill="#451a03">100 mm MULCH RING</text>

    <!-- Mid-Storey Tree (40%) -->
    <rect x="268" y="176" width="9" height="70" fill="#78350f" />
    <circle cx="272" cy="166" r="32" fill="#22c55e" fill-opacity="0.85" />
    <text x="272" y="170" text-anchor="middle" font-size="8.8" font-weight="800" fill="#ffffff">MID (40%)</text>

    <!-- Understorey / Mat-rush (30%) -->
    <path d="M 366,246 Q 376,204 386,246 M 374,246 Q 388,196 400,246 M 384,246 Q 398,208 412,246" fill="none" stroke="#166534" stroke-width="3" />
    <text x="390" y="192" text-anchor="middle" font-size="8.6" font-weight="800" fill="#166534">UNDERSTOREY (30%)</text>

    <!-- Spacing Arrow -->
    <line x1="126" y1="230" x2="272" y2="230" stroke="#0f172a" stroke-width="1.4" />
    <text x="199" y="224" text-anchor="middle" font-size="8.6" font-weight="800" fill="#0f172a">${spacing} m STAGGERED CENTRES</text>

    <!-- APZ Exclusion Box on Right -->
    <rect x="486" y="72" width="224" height="174" fill="${apzOn ? "#fef3c7" : "#ecfeff"}" stroke="${apzOn ? "#d97706" : "#0891b2"}" stroke-width="1.6" stroke-dasharray="6,4" />
    <text x="598" y="96" text-anchor="middle" font-size="9.6" font-weight="800" fill="${apzOn ? "#92400e" : "#0e7490"}">
      ${apzOn ? `RFS PBP 2019 APZ EXCLUSION (${apzM} m)` : "MAINTENANCE &amp; ACCESS BUFFER"}
    </text>
    <text x="598" y="118" text-anchor="middle" font-size="8.4" fill="#334155">${apzOn ? "NO rainforest infill inside APZ" : "5 m clear mown track around dwelling"}</text>
    <text x="598" y="136" text-anchor="middle" font-size="8.4" fill="#334155">Mown perennial grass (&lt;100 mm)</text>
    <text x="598" y="154" text-anchor="middle" font-size="8.4" fill="#334155">Woody weeds removed cleanly</text>

    <!-- Planting Detail Footer Box -->
    <rect x="16" y="290" width="708" height="66" rx="7" fill="#f8fafc" stroke="#cbd5e1" />
    <text x="28" y="309" font-size="9.4" font-weight="800" fill="#0d241b">MANDATORY PLANTING &amp; WEED SPECIFICATIONS (LISMORE DCP CH. 14 &amp; CH. 11):</text>
    <text x="28" y="326" font-size="8.4" fill="#334155">• Tubestock: Local-provenance Northern Rivers native species · 100 mm hardwood mulch ring (0.8 m dia) + tree guard + water crystals.</text>
    <text x="28" y="342" font-size="8.4" fill="#334155">• Weed Control: Staged Bradley-method regeneration · Frog-safe aquatic glyphosate within 40 m of creeks · Biosecurity Act 2015 compliant.</text>
  </svg>`;
}

/** 11. VMP — 5-Year Restoration KPI Trajectory Chart (Drawing VMP-CHART-01) */
export function renderVmpKpiTimelineSvg(vmpState) {
  const W = 740, H = 290;
  const years = Number(vmpState?.maintenance_years || 5);
  const initWeed = Number((vmpState?.zones || [])[0]?.existing_weed_cover_pct ?? 35);
  const ptsWeed = [initWeed, Math.min(initWeed, 15), 10, 5, 5, 4];
  const ptsSurv = [100, 92, 85, 82, 80, 80];
  const xAt = (yr) => 84 + Math.round((yr / 5) * 580);
  const yAt = (pct) => 228 - Math.round((pct / 100) * 145);

  const weedPoly = ptsWeed.map((p, i) => `${xAt(i)},${yAt(p)}`).join(" ");
  const survPoly = ptsSurv.map((p, i) => `${xAt(i)},${yAt(p)}`).join(" ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <rect x="0" y="0" width="${W}" height="44" fill="#13261d" />
    <text x="16" y="20" font-size="11.8" font-weight="800" fill="#ffffff">${years}-YEAR ECOLOGICAL RESTORATION &amp; COUNCIL KPI TARGETS (VMP-CHART-01)</text>
    <text x="16" y="35" font-size="9" fill="#b7d7c8">Target: Native Tubestock Survival ≥ 80–85% · Exotic Weed Cover &lt; 5% by Year 3 (Annual Photopoint Sign-Off)</text>

    <!-- Grid -->
    ${[0, 25, 50, 75, 100].map((v) => `
      <line x1="84" y1="${yAt(v)}" x2="674" y2="${yAt(v)}" stroke="#e2e8f0" stroke-width="1" />
      <text x="74" y="${yAt(v) + 4}" text-anchor="end" font-size="8.4" fill="#64748b">${v}%</text>
    `).join("")}
    ${[0, 1, 2, 3, 4, 5].map((yr) => `
      <text x="${xAt(yr)}" y="248" text-anchor="middle" font-size="8.8" font-weight="700" fill="#334155">Year ${yr}</text>
    `).join("")}

    <!-- Lines -->
    <polyline points="${survPoly}" fill="none" stroke="#15803d" stroke-width="3" />
    <polyline points="${weedPoly}" fill="none" stroke="#dc2626" stroke-width="3" stroke-dasharray="6,3" />
    ${ptsSurv.map((p, i) => `<circle cx="${xAt(i)}" cy="${yAt(p)}" r="4.5" fill="#15803d" />`).join("")}
    ${ptsWeed.map((p, i) => `<circle cx="${xAt(i)}" cy="${yAt(p)}" r="4.5" fill="#dc2626" />`).join("")}

    <!-- Legend -->
    <rect x="430" y="56" width="240" height="44" rx="6" fill="#f8fafc" stroke="#cbd5e1" />
    <line x1="442" y1="71" x2="468" y2="71" stroke="#15803d" stroke-width="3" />
    <text x="476" y="75" font-size="8.6" font-weight="700" fill="#166534">Native Survival KPI (≥80%)</text>
    <line x1="442" y1="89" x2="468" y2="89" stroke="#dc2626" stroke-width="3" stroke-dasharray="5,3" />
    <text x="476" y="93" font-size="8.6" font-weight="700" fill="#991b1b">Exotic Weed Cover (&lt;5% Yr 3+)</text>

    <text x="${W / 2}" y="274" text-anchor="middle" font-size="8.6" fill="#52635c">
      Fixed GPS photopoint monitoring submitted annually to Lismore City Council per DCP Part A Chapter 14
    </text>
  </svg>`;
}

/** 12. KPoM — Koala-Safe Site Design Details (Drawing KPOM-DET-01) */
export function renderKpomMitigationDetailsSvg(kpomState) {
  const W = 740, H = 360;
  const hasPool = Boolean(kpomState?.swimming_pool_proposed);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <rect x="0" y="0" width="${W}" height="48" fill="#13261d" />
    <text x="16" y="21" font-size="12" font-weight="800" fill="#ffffff">KOALA-SAFE SITE DESIGN &amp; FENCING DETAILS (KPOM-DET-01)</text>
    <text x="16" y="37" font-size="9.2" fill="#b7d7c8">Lismore Comprehensive Koala Plan of Management (CKPoM 2013) &amp; SEPP (Biodiversity &amp; Conservation) 2021 Ch. 4</text>

    <!-- Panel A: Koala-Friendly Fencing -->
    <rect x="14" y="60" width="350" height="260" rx="7" fill="#f8fafc" stroke="#cbd5e1" />
    <text x="26" y="80" font-size="10" font-weight="800" fill="#166534">A. KOALA-FRIENDLY RURAL / BOUNDARY FENCE</text>
    <line x1="26" y1="240" x2="352" y2="240" stroke="#65a30d" stroke-width="2.4" />
    <rect x="66" y="114" width="14" height="126" fill="#78350f" />
    <rect x="292" y="114" width="14" height="126" fill="#78350f" />
    <line x1="80" y1="130" x2="292" y2="130" stroke="#334155" stroke-width="2" />
    <line x1="80" y1="158" x2="292" y2="158" stroke="#334155" stroke-width="2" />
    <line x1="80" y1="186" x2="292" y2="186" stroke="#334155" stroke-width="2.4" />
    <!-- 300mm gap highlight -->
    <rect x="82" y="188" width="208" height="50" fill="#dcfce7" fill-opacity="0.7" />
    <text x="186" y="218" text-anchor="middle" font-size="10" font-weight="800" fill="#166534">≥ 300 mm CLEAR KOALA PASSAGE GAP</text>
    <text x="186" y="106" text-anchor="middle" font-size="8.4" font-weight="700" fill="#78350f">CLIMBABLE TIMBER POSTS · PLAIN WIRE ONLY</text>
    <text x="26" y="264" font-size="8.3" fill="#1e293b">• NO barbed wire on bottom strands (prevents entanglement).</text>
    <text x="26" y="280" font-size="8.3" fill="#1e293b">• Solid fences require angled timber climbing bridges every 30 m.</text>
    <text x="26" y="296" font-size="8.3" font-weight="700" fill="#991b1b">• Domestic dogs excluded from koala corridors &amp; housed at night.</text>

    <!-- Panel B: Driveway & Spotter-Catcher / Pool -->
    <rect x="376" y="60" width="350" height="260" rx="7" fill="#f8fafc" stroke="#cbd5e1" />
    <text x="388" y="80" font-size="10" font-weight="800" fill="#92400e">B. TRAFFIC CALMING, SPOTTER-CATCHER &amp; POOL SAFETY</text>

    <!-- 20 km/h sign -->
    <rect x="406" y="102" width="110" height="106" rx="8" fill="#facc15" stroke="#0f172a" stroke-width="2.2" />
    <circle cx="461" cy="138" r="24" fill="#ffffff" stroke="#dc2626" stroke-width="4" />
    <text x="461" y="145" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a">20</text>
    <text x="461" y="182" text-anchor="middle" font-size="9" font-weight="800" fill="#0f172a">KOALA ZONE</text>
    <text x="461" y="196" text-anchor="middle" font-size="7.8" font-weight="700" fill="#0f172a">DRIVE SLOWLY</text>

    <!-- Pool Escape / Protocol Box -->
    <rect x="534" y="102" width="176" height="106" rx="8" fill="${hasPool ? "#eff6ff" : "#f0fdf4"}" stroke="${hasPool ? "#2563eb" : "#16a34a"}" stroke-width="1.4" />
    <text x="622" y="124" text-anchor="middle" font-size="9" font-weight="800" fill="${hasPool ? "#1e40af" : "#166534"}">${hasPool ? "POOL ESCAPE ROPE" : "PRE-CLEARING PROTOCOL"}</text>
    <text x="544" y="144" font-size="8.2" fill="#1e293b">${hasPool ? "• ≥ 50 mm natural fibre rope" : "• Licensed spotter-catcher"}</text>
    <text x="544" y="160" font-size="8.2" fill="#1e293b">${hasPool ? "• Anchored to poolside deck" : "• Inspect canopy pre-felling"}</text>
    <text x="544" y="176" font-size="8.2" fill="#1e293b">${hasPool ? "• Floating ramp alternative" : "• 50 m halt if koala present"}</text>
    <text x="544" y="192" font-size="8.2" fill="#1e293b">${hasPool ? "• Inspected monthly" : "• Zero night-time clearing"}</text>

    <text x="388" y="236" font-size="8.4" font-weight="700" fill="#0d241b">MANDATORY SITE CONDITIONS:</text>
    <text x="388" y="254" font-size="8.3" fill="#1e293b">1. Install 20 km/h koala signage at internal driveway entry.</text>
    <text x="388" y="270" font-size="8.3" fill="#1e293b">2. Protect retained PKFT Tree Protection Zones (TPZ = 12 × DBH).</text>
    <text x="388" y="286" font-size="8.3" fill="#1e293b">3. Report any injured koala immediately to Friends of the Koala (02 6622 1233).</text>

    <text x="${W / 2}" y="342" text-anchor="middle" font-size="8.8" fill="#52635c">
      Prepared in accordance with Lismore CKPoM (2013) &amp; NSW Koala Habitat Protection Guidelines
    </text>
  </svg>`;
}

/** 13. KPoM — PKFT DBH Size-Class & CKPoM s4.5 Offset Chart (Drawing KPOM-CHART-01) */
export function renderKpomOffsetChartSvg(kpomState) {
  const W = 740, H = 290;
  const trees = (kpomState?.trees || []).filter((t) => t.is_preferred_food_tree !== false);
  const tiers = [
    { label: "<200 mm (2:1)", min: 0, max: 199, ratio: 2 },
    { label: "200–399 mm (4:1)", min: 200, max: 399, ratio: 4 },
    { label: "400–599 mm (6:1)", min: 400, max: 599, ratio: 6 },
    { label: "≥600 mm (10:1)", min: 600, max: 9999, ratio: 10 },
  ];
  const stats = tiers.map((t) => {
    const ret = trees.filter((x) => x.action !== "Remove" && Number(x.dbh_mm) >= t.min && Number(x.dbh_mm) <= t.max).length;
    const rem = trees.filter((x) => x.action === "Remove" && Number(x.dbh_mm) >= t.min && Number(x.dbh_mm) <= t.max).length;
    return { ...t, ret, rem, offsets: rem * t.ratio };
  });
  const totalOffsets = stats.reduce((s, x) => s + x.offsets, 0);
  const maxVal = Math.max(4, ...stats.map((s) => Math.max(s.ret, s.rem, s.offsets)));
  const hScale = (v) => Math.round((v / maxVal) * 120);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="background:#ffffff; border:1px solid #d7dfd9; border-radius:8px; font-family:Inter,sans-serif;">
    <rect x="0" y="0" width="${W}" height="44" fill="#13261d" />
    <text x="16" y="20" font-size="11.8" font-weight="800" fill="#ffffff">PKFT DBH SIZE-CLASS SURVEY &amp; CKPOM s4.5 OFFSET STEMS (KPOM-CHART-01)</text>
    <text x="16" y="35" font-size="9" fill="#b7d7c8">Surveyed PKFTs: ${trees.length} · Total Compensatory Replacement Stems Required: ${totalOffsets} (${totalOffsets * 16} m² planting zone)</text>

    <line x1="50" y1="212" x2="700" y2="212" stroke="#94a3b8" stroke-width="1.4" />
    ${stats.map((s, i) => {
      const gx = 90 + i * 155;
      const hRet = hScale(s.ret);
      const hRem = hScale(s.rem);
      const hOff = hScale(s.offsets);
      return `
        <rect x="${gx}" y="${212 - hRet}" width="26" height="${hRet}" fill="#16a34a" rx="3" />
        <text x="${gx + 13}" y="${206 - hRet}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#166534">${s.ret}</text>
        <rect x="${gx + 32}" y="${212 - hRem}" width="26" height="${hRem}" fill="#dc2626" rx="3" />
        <text x="${gx + 45}" y="${206 - hRem}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#991b1b">${s.rem}</text>
        <rect x="${gx + 64}" y="${212 - hOff}" width="26" height="${hOff}" fill="#d97706" rx="3" />
        <text x="${gx + 77}" y="${206 - hOff}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#92400e">${s.offsets}</text>
        <text x="${gx + 45}" y="230" text-anchor="middle" font-size="8.6" font-weight="700" fill="#334155">${s.label}</text>
      `;
    }).join("")}

    <!-- Legend -->
    <rect x="170" y="246" width="400" height="28" rx="6" fill="#f8fafc" stroke="#cbd5e1" />
    <rect x="184" y="255" width="10" height="10" fill="#16a34a" rx="2" /><text x="198" y="264" font-size="8.5" font-weight="700" fill="#166534">Retained PKFTs</text>
    <rect x="304" y="255" width="10" height="10" fill="#dc2626" rx="2" /><text x="318" y="264" font-size="8.5" font-weight="700" fill="#991b1b">Removed PKFTs</text>
    <rect x="424" y="255" width="10" height="10" fill="#d97706" rx="2" /><text x="438" y="264" font-size="8.5" font-weight="700" fill="#92400e">Replacement Offset Trees</text>
  </svg>`;
}
