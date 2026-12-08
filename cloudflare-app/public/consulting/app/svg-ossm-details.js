/**
 * Programmatic OSSM Engineering Cross-Sections, Treatment Train, Borehole Profile & Sizing Charts.
 */
import { escHtml as esc } from "./dom-utils.js?v=601dcd16";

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
export function resolveReedBedDims(model, inp) {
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
