/**
 * SECP (Blue Book / RUSLE), VMP (Vegetation Stratum & KPI Timeline) & KPoM (Koala Offset) SVG Charts.
 */
import { escHtml as esc } from "./dom-utils.js?v=ad0ae816";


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
