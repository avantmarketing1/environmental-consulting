/**
 * Shared Architectural / Engineering Pin Feature Registry, CAD Drawing Specs & Layer Filters.
 */
import { escHtml as esc } from "./dom-utils.js?v=f93a8915";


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
