/**
 * Specialist Report Tabs Controller (SECP / SWMP, VMP, KPoM & Council RFI Response)
 * Zero-latency deterministic JS live previews + Cross-report auto-sync + Gemini drafting + Pyodide .DOCX export.
 */

let ctx = null; // { getAssessment, getSpatial, getPhotos, callPyWorker, renderMapPngs, getAiHeaders, getSharedContext, showToast, markDirty, saveD1 }
const compiledSpec = { secp: null, vmp: null, kpom: null, rfi: null };

const MORAND_K = {
  wo: 0.015, bg: 0.018, al: 0.016, co: 0.022, ge: 0.032, cl: 0.035, mc: 0.038, li: 0.036, wy: 0.042,
};

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 400);
}

// ============================================================================
// DEFAULT STATE CREATORS
// ============================================================================
export function ensureSpecialistState(a) {
  if (!a.secp_state) {
    a.secp_state = {
      proposal_title: "Proposed Works — Soil & Erosion Control Plan",
      disturbed_area_m2: 600,
      slope_pct: a.site_eval?.slope_pct ?? 7,
      slope_length_m: 40,
      cut_max_m: 0.8,
      fill_max_m: 0.6,
      construction_duration_months: 6,
      morand_code: a.morand_code || "co",
      soil_texture_label: "Red Ferrosol / Strongly Structured Clay Loam",
      emerson_dispersive_class: 2,
      rainfall_erosivity_r: 5200,
      receiving_waterway: "Local unnamed drainage line / Wilsons River catchment",
      distance_to_waterway_m: 60,
      include_stabilised_access: true,
      include_sediment_fence: true,
      include_diversion_bund: true,
      include_stockpile_bunding: true,
      include_concrete_washout: true,
      custom_narratives: {},
    };
  }
  if (!a.vmp_state) {
    a.vmp_state = {
      proposal_title: "Vegetation Management Plan — Native Restoration & Weed Control",
      trigger_basis: "dcp_ch14_clearing_offset",
      maintenance_years: 5,
      linked_kpom_offset_trees: 0,
      bushfire_apz_present: false,
      apz_distance_m: 0,
      stock_exclusion_fencing_m: 0,
      zones: [
        {
          zone_id: "MZ1",
          zone_name: "Riparian / Big Scrub Revegetation Zone",
          zone_type: "riparian_50m_buffer",
          area_m2: 600,
          planting_spacing_m: 2.0,
          existing_weed_cover_pct: 35,
          primary_weeds: ["Camphor Laurel", "Lantana", "Privet"],
        },
      ],
      custom_narratives: {},
    };
  }
  if (!a.kpom_state) {
    a.kpom_state = {
      proposal_title: "Koala Plan of Management & Preferred Food Tree Assessment",
      in_se_lismore_ckpom_override: null,
      contiguous_native_veg_ha: 0.5,
      habitat_quality_class: "Secondary Koala Habitat",
      koala_friendly_fencing: true,
      dog_containment_committed: true,
      swimming_pool_proposed: false,
      driveway_speed_limit_20kph: true,
      spotter_catcher_committed: true,
      trees: [
        { tree_id: "T1", species: "Eucalyptus tereticornis (Forest Red Gum)", is_preferred_food_tree: true, dbh_mm: 420, height_m: 18, health: "Good", koala_evidence: "None", action: "Retain" },
        { tree_id: "T2", species: "Eucalyptus microcorys (Tallowwood)", is_preferred_food_tree: true, dbh_mm: 280, height_m: 14, health: "Good", koala_evidence: "None", action: "Retain" },
      ],
      custom_narratives: {},
    };
  }
  if (!a.rfi_state) {
    a.rfi_state = {
      council_da_ref: "DA2026/",
      rfi_date: new Date().toISOString().slice(0, 10),
      council_officer: "Development Assessment Team, Lismore City Council",
      proposal_title: "Response to Lismore City Council Request for Information (RFI)",
      cover_summary: "On behalf of the applicant, Field To Forest Environmental Consulting provides the following item-by-item response addressing all matters raised in Council's Request for Information.",
      items: [],
      attached_documents: [],
    };
  }
}

// ============================================================================
// 1. DETERMINISTIC SECP / RUSLE LIVE ENGINE
// ============================================================================
function computeSecpLive(s, spatial) {
  const areaM2 = Math.max(10, Number(s.disturbed_area_m2 || 600));
  const areaHa = areaM2 / 10000;
  const slopePct = Math.max(0.5, Number(s.slope_pct || 7));
  const slopeLen = Math.max(5, Number(s.slope_length_m || 40));
  const emerson = Number(s.emerson_dispersive_class || 2);
  const R = Number(s.rainfall_erosivity_r || 5200);
  const K = MORAND_K[String(s.morand_code || "co").toLowerCase()] ?? (emerson >= 3 ? 0.040 : 0.028);
  const theta = Math.atan(slopePct / 100);
  const sinT = Math.sin(theta);
  const beta = (sinT / 0.0896) / (3 * Math.pow(sinT, 0.8) + 0.56);
  const mExp = beta / (1 + beta);
  const L = Math.pow(slopeLen / 22.13, mExp);
  const S = slopePct < 9 ? 10.8 * sinT + 0.03 : 16.8 * sinT - 0.5;
  const LS = Math.max(0.15, L * S);
  const P = 1.3;
  const C = 1.0;
  const soilLossTHa = Math.round(R * K * LS * P * C * 10) / 10;
  const soilLossM3 = Math.round(((soilLossTHa * areaHa) / 1.3) * 10) / 10;
  const isSwmp = areaM2 >= 2500;
  const soilType = emerson >= 3 ? "Type D (Dispersive)" : "Type F (Fine)";
  const needsBasin = isSwmp && (soilLossM3 > 150 || Boolean(spatial?.drinking_water_catchment));
  let basinTotal = 0;
  if (needsBasin) {
    const settling = 10000 * areaHa * 0.55 * 0.048;
    const storage = Math.max(soilLossM3 / 6, settling * 0.5);
    basinTotal = Math.round((settling + storage) * 10) / 10;
  }
  const fenceSpacing = slopePct <= 2 ? 60 : slopePct <= 5 ? 45 : slopePct <= 10 ? 30 : slopePct <= 15 ? 20 : 15;
  const hazard = soilLossTHa <= 150 ? "Very Low" : soilLossTHa <= 225 ? "Low" : soilLossTHa <= 350 ? "Moderate" : soilLossTHa <= 500 ? "High" : "Very High";
  return { areaM2, isSwmp, soilType, R, K, LS: Math.round(LS * 1000) / 1000, soilLossTHa, soilLossM3, hazard, needsBasin, basinTotal, fenceSpacing };
}

function renderSecpLive() {
  const a = ctx?.getAssessment();
  if (!a) return;
  ensureSpecialistState(a);
  const s = a.secp_state;
  const r = computeSecpLive(s, ctx.getSpatial());
  const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setT("secpKpiTier", r.isSwmp ? "SWMP (RUSLE)" : "ESCP (<2,500 m²)");
  setT("secpKpiLoss", `${r.soilLossTHa} t/ha/yr`);
  setT("secpKpiVol", `${r.soilLossM3} m³/yr (${r.hazard})`);
  setT("secpKpiBasin", r.needsBasin ? `${r.basinTotal} m³ Req.` : "Not Required");
  setT("secpKpiFence", `Max ${r.fenceSpacing} m · ${r.soilType}`);
  const badge = document.getElementById("navSecpBadge");
  if (badge) badge.textContent = r.isSwmp ? "SWMP" : "ESCP";
}

// ============================================================================
// 2. DETERMINISTIC VMP LIVE ENGINE & ZONE EDITOR
// ============================================================================
function renderVmpZonesEditor() {
  const a = ctx?.getAssessment();
  const box = document.getElementById("vmpZonesBox");
  if (!a || !box) return;
  ensureSpecialistState(a);
  const zones = a.vmp_state.zones || [];

  let totalArea = 0;
  let totalStems = 0;
  let totalMulch = 0;

  box.innerHTML = zones
    .map((z, idx) => {
      const area = Math.max(10, Number(z.area_m2 || 100));
      const sp = Math.max(1, Number(z.planting_spacing_m || 2));
      let stems = z.zone_type === "apz_exclusion" ? 0 : Math.max(1, Math.ceil(area / (sp * sp)));
      if (z.zone_type === "koala_offset_planting" && Number(a.vmp_state.linked_kpom_offset_trees || 0) > stems) {
        stems = Number(a.vmp_state.linked_kpom_offset_trees);
      }
      const mulch = Math.round(stems * 0.08 * 10) / 10;
      totalArea += area;
      totalStems += stems;
      totalMulch += mulch;
      return `<div class="spec-row-card" data-vmp-idx="${idx}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
          <strong style="font-size:0.86rem; color:var(--heading);">${esc(z.zone_id)} · ${stems} stems · ${mulch} m³ mulch</strong>
          ${zones.length > 1 ? `<button type="button" class="btn btn-danger-outline btn-sm" data-del-vmp="${idx}">Remove</button>` : ""}
        </div>
        <div class="grid-3" style="gap:8px;">
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Zone Name</label><input data-vmp-f="zone_name" value="${esc(z.zone_name)}" /></div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Zone Type</label>
            <select data-vmp-f="zone_type">
              <option value="riparian_50m_buffer" ${z.zone_type === "riparian_50m_buffer" ? "selected" : ""}>Riparian / 50 m Creek Buffer</option>
              <option value="big_scrub_regen" ${z.zone_type === "big_scrub_regen" ? "selected" : ""}>Big Scrub Rainforest Regen</option>
              <option value="ch11_agricultural_bio_buffer" ${z.zone_type === "ch11_agricultural_bio_buffer" ? "selected" : ""}>DCP Ch. 11 Bio-Buffer (30 m Ag)</option>
              <option value="koala_offset_planting" ${z.zone_type === "koala_offset_planting" ? "selected" : ""}>Koala PKFT Offset Planting</option>
              <option value="apz_exclusion" ${z.zone_type === "apz_exclusion" ? "selected" : ""}>Bushfire APZ Exclusion (0 Stems)</option>
            </select>
          </div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Area (m²)</label><input type="number" step="50" min="10" data-vmp-f="area_m2" value="${area}" /></div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Spacing (m)</label><input type="number" step="0.5" min="1" max="6" data-vmp-f="planting_spacing_m" value="${sp}" /></div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Existing Weed Cover (%)</label><input type="number" min="0" max="100" data-vmp-f="existing_weed_cover_pct" value="${z.existing_weed_cover_pct ?? 35}" /></div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Primary Weeds (comma list)</label><input data-vmp-f="primary_weeds" value="${esc((z.primary_weeds || []).join(", "))}" /></div>
        </div>
      </div>`;
    })
    .join("");

  box.querySelectorAll("[data-vmp-f]").forEach((el) => {
    el.addEventListener("change", () => {
      const idx = Number(el.closest("[data-vmp-idx]").dataset.vmpIdx);
      const field = el.dataset.vmpF;
      if (field === "area_m2" || field === "planting_spacing_m" || field === "existing_weed_cover_pct") {
        a.vmp_state.zones[idx][field] = Number(el.value || 0);
      } else if (field === "primary_weeds") {
        a.vmp_state.zones[idx][field] = el.value.split(",").map((w) => w.trim()).filter(Boolean);
      } else {
        a.vmp_state.zones[idx][field] = el.value;
      }
      ctx.markDirty();
      renderVmpZonesEditor();
    });
  });
  box.querySelectorAll("[data-del-vmp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      a.vmp_state.zones.splice(Number(btn.dataset.delVmp), 1);
      ctx.markDirty();
      renderVmpZonesEditor();
    });
  });

  const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setT("vmpKpiArea", `${totalArea.toLocaleString()} m²`);
  setT("vmpKpiStems", `${totalStems.toLocaleString()} stems`);
  setT("vmpKpiMulch", `${Math.round(totalMulch * 10) / 10} m³`);
  const badge = document.getElementById("navVmpBadge");
  if (badge) badge.textContent = `${totalStems} stems`;
}

// ============================================================================
// 3. DETERMINISTIC KPOM PKFT SURVEY & OFFSET CALCULATOR
// ============================================================================
function ckpomRatio(dbh) {
  if (dbh < 200) return 2;
  if (dbh < 400) return 4;
  if (dbh < 600) return 6;
  return 10;
}

function renderKpomTreesEditor() {
  const a = ctx?.getAssessment();
  const box = document.getElementById("kpomTreesBox");
  if (!a || !box) return;
  ensureSpecialistState(a);
  const trees = a.kpom_state.trees || [];
  const sp = ctx.getSpatial();
  const inCkpom = a.kpom_state.in_se_lismore_ckpom_override !== null
    ? Boolean(a.kpom_state.in_se_lismore_ckpom_override)
    : Boolean(sp?.in_lismore_ckpom_area);

  let removedCount = 0;
  let totalOffsets = 0;

  box.innerHTML = trees
    .map((t, idx) => {
      const ratio = t.is_preferred_food_tree && t.action === "Remove" ? ckpomRatio(Number(t.dbh_mm || 200)) : 0;
      if (t.is_preferred_food_tree && t.action === "Remove") {
        removedCount++;
        totalOffsets += ratio;
      }
      return `<div class="spec-row-card" data-kpom-idx="${idx}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
          <strong style="font-size:0.84rem; color:var(--heading);">${esc(t.tree_id)} · ${t.action === "Remove" ? `REMOVE (${ratio}:1 → ${ratio} offset trees)` : "RETAIN"}</strong>
          <button type="button" class="btn btn-danger-outline btn-sm" data-del-kpom="${idx}">Remove Row</button>
        </div>
        <div class="grid-4" style="gap:8px;">
          <div class="field" style="margin:0; grid-column:span 2;"><label style="font-size:0.72rem;">Species (PKFT)</label>
            <input data-kpom-f="species" value="${esc(t.species)}" list="pkftSpeciesList" />
          </div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">DBH (mm)</label><input type="number" min="20" step="10" data-kpom-f="dbh_mm" value="${t.dbh_mm}" /></div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Action</label>
            <select data-kpom-f="action">
              <option value="Retain" ${t.action === "Retain" ? "selected" : ""}>Retain</option>
              <option value="Remove" ${t.action === "Remove" ? "selected" : ""}>Remove</option>
            </select>
          </div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Height (m)</label><input type="number" step="1" min="2" data-kpom-f="height_m" value="${t.height_m ?? 15}" /></div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Koala Evidence</label>
            <select data-kpom-f="koala_evidence">
              <option value="None" ${t.koala_evidence === "None" ? "selected" : ""}>None</option>
              <option value="Scratches" ${t.koala_evidence === "Scratches" ? "selected" : ""}>Scratches</option>
              <option value="Scats" ${t.koala_evidence === "Scats" ? "selected" : ""}>Scats</option>
              <option value="Visual Sighting" ${t.koala_evidence === "Visual Sighting" ? "selected" : ""}>Visual Sighting</option>
            </select>
          </div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Health</label>
            <select data-kpom-f="health">
              <option value="Good" ${t.health === "Good" ? "selected" : ""}>Good</option>
              <option value="Fair" ${t.health === "Fair" ? "selected" : ""}>Fair</option>
              <option value="Declining" ${t.health === "Declining" ? "selected" : ""}>Declining</option>
              <option value="Dead/Stag" ${t.health === "Dead/Stag" ? "selected" : ""}>Dead/Stag</option>
            </select>
          </div>
          <label style="display:flex; align-items:center; gap:6px; font-size:0.75rem; font-weight:700;">
            <input type="checkbox" style="width:auto;" data-kpom-f="is_preferred_food_tree" ${t.is_preferred_food_tree ? "checked" : ""} /> Primary PKFT
          </label>
        </div>
      </div>`;
    })
    .join("");

  box.querySelectorAll("[data-kpom-f]").forEach((el) => {
    el.addEventListener("change", () => {
      const idx = Number(el.closest("[data-kpom-idx]").dataset.kpomIdx);
      const f = el.dataset.kpomF;
      if (f === "is_preferred_food_tree") a.kpom_state.trees[idx][f] = el.checked;
      else if (f === "dbh_mm" || f === "height_m") a.kpom_state.trees[idx][f] = Number(el.value || 0);
      else a.kpom_state.trees[idx][f] = el.value;
      ctx.markDirty();
      renderKpomTreesEditor();
    });
  });
  box.querySelectorAll("[data-del-kpom]").forEach((btn) => {
    btn.addEventListener("click", () => {
      a.kpom_state.trees.splice(Number(btn.dataset.delKpom), 1);
      ctx.markDirty();
      renderKpomTreesEditor();
    });
  });

  // Sync replacement count directly into VMP linked offset field!
  a.vmp_state.linked_kpom_offset_trees = totalOffsets;
  const vmpLinkEl = document.getElementById("vmpLinkedKpom");
  if (vmpLinkEl) vmpLinkEl.value = totalOffsets;

  const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setT("kpomKpiPathway", inCkpom ? "SE Lismore CKPoM 2013" : "Koala SEPP 2021 Ch. 4");
  setT("kpomKpiSurvey", `${trees.length} trees (${removedCount} rem.)`);
  setT("kpomKpiOffsets", `${totalOffsets} PKFTs (${totalOffsets * 16} m²)`);
  const badge = document.getElementById("navKpomBadge");
  if (badge) badge.textContent = totalOffsets > 0 ? `${totalOffsets} offsets` : (inCkpom ? "CKPoM" : "SEPP");
}

// ============================================================================
// 4. COUNCIL RFI RESPONSE EDITOR
// ============================================================================
function renderRfiItemsEditor() {
  const a = ctx?.getAssessment();
  const box = document.getElementById("rfiItemsBox");
  if (!a || !box) return;
  ensureSpecialistState(a);
  const items = a.rfi_state.items || [];
  if (!items.length) {
    box.innerHTML = `<div style="font-size:0.84rem; color:var(--muted); padding:10px;">No RFI items yet. Upload Lismore Council's RFI PDF above and click <strong>Extract RFI Items with Gemini</strong>, or click <strong>+ Add RFI Item</strong> manually.</div>`;
  } else {
    box.innerHTML = items
      .map(
        (it, idx) => `<div class="spec-row-card" data-rfi-idx="${idx}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
          <strong style="font-size:0.85rem; color:var(--heading);">RFI Item ${esc(it.item_number)} — ${esc(it.council_topic)}</strong>
          <button type="button" class="btn btn-danger-outline btn-sm" data-del-rfi="${idx}">Remove</button>
        </div>
        <div class="grid-3" style="gap:8px; margin-bottom:6px;">
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Item #</label><input data-rfi-f="item_number" value="${esc(it.item_number)}" /></div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Topic</label><input data-rfi-f="council_topic" value="${esc(it.council_topic)}" /></div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">LEP / DCP Clause</label><input data-rfi-f="statutory_clause" value="${esc(it.statutory_clause)}" /></div>
        </div>
        <div class="grid-2" style="gap:8px;">
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Council Request</label><textarea rows="2" data-rfi-f="council_request">${esc(it.council_request)}</textarea></div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Consultant Response</label><textarea rows="2" data-rfi-f="consultant_response">${esc(it.consultant_response)}</textarea></div>
        </div>
        <div class="grid-2" style="gap:8px; margin-top:6px;">
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Supporting Attachment</label><input data-rfi-f="supporting_attachment" value="${esc(it.supporting_attachment)}" /></div>
          <div class="field" style="margin:0;"><label style="font-size:0.72rem;">Status</label>
            <select data-rfi-f="status">
              <option value="ADDRESSED" ${it.status === "ADDRESSED" ? "selected" : ""}>ADDRESSED</option>
              <option value="CLIENT_INPUT_NEEDED" ${it.status === "CLIENT_INPUT_NEEDED" ? "selected" : ""}>CLIENT_INPUT_NEEDED</option>
              <option value="SPECIALIST_PENDING" ${it.status === "SPECIALIST_PENDING" ? "selected" : ""}>SPECIALIST_PENDING</option>
            </select>
          </div>
        </div>
      </div>`,
      )
      .join("");
    box.querySelectorAll("[data-rfi-f]").forEach((el) => {
      el.addEventListener("change", () => {
        const idx = Number(el.closest("[data-rfi-idx]").dataset.rfiIdx);
        a.rfi_state.items[idx][el.dataset.rfiF] = el.value;
        ctx.markDirty();
      });
    });
    box.querySelectorAll("[data-del-rfi]").forEach((btn) => {
      btn.addEventListener("click", () => {
        a.rfi_state.items.splice(Number(btn.dataset.delRfi), 1);
        ctx.markDirty();
        renderRfiItemsEditor();
      });
    });
  }
  const badge = document.getElementById("navRfiBadge");
  if (badge) badge.textContent = `${items.length} items`;
}

// ============================================================================
// HYDRATE & SYNC HELPERS
// ============================================================================
export function hydrateSpecialistTabsFromState() {
  const a = ctx?.getAssessment();
  if (!a) return;
  ensureSpecialistState(a);
  const setV = (id, v) => { const el = document.getElementById(id); if (el && v != null) el.value = v; };
  const setC = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };

  const s = a.secp_state;
  setV("secpTitle", s.proposal_title);
  setV("secpDisturbed", s.disturbed_area_m2);
  setV("secpSlope", s.slope_pct);
  setV("secpSlopeLen", s.slope_length_m);
  setV("secpEmerson", s.emerson_dispersive_class);
  setV("secpRainfallR", s.rainfall_erosivity_r);
  setV("secpWaterway", s.receiving_waterway);
  setV("secpWaterDist", s.distance_to_waterway_m);
  setV("secpSoilLabel", s.soil_texture_label);
  setC("secpCtlAccess", s.include_stabilised_access);
  setC("secpCtlFence", s.include_sediment_fence);
  setC("secpCtlDivert", s.include_diversion_bund);
  setC("secpCtlStockpile", s.include_stockpile_bunding);
  setC("secpCtlWashout", s.include_concrete_washout);
  setV("secpNarExec", s.custom_narratives?.executive_summary || "");
  setV("secpNarStrategy", s.custom_narratives?.erosion_and_sediment_strategy || "");

  const v = a.vmp_state;
  setV("vmpTitle", v.proposal_title);
  setV("vmpTrigger", v.trigger_basis);
  setV("vmpYears", v.maintenance_years);
  setV("vmpLinkedKpom", v.linked_kpom_offset_trees);
  setC("vmpApzPresent", v.bushfire_apz_present);
  setV("vmpApzDist", v.apz_distance_m);
  setV("vmpNarExec", v.custom_narratives?.executive_summary || "");
  setV("vmpNarMethod", v.custom_narratives?.restoration_and_planting_methodology || "");

  const k = a.kpom_state;
  setV("kpomTitle", k.proposal_title);
  setV("kpomPathwayOverride", k.in_se_lismore_ckpom_override === null ? "auto" : String(k.in_se_lismore_ckpom_override));
  setV("kpomHabitatClass", k.habitat_quality_class);
  setV("kpomContigHa", k.contiguous_native_veg_ha);
  setC("kpomFencing", k.koala_friendly_fencing);
  setC("kpomDogs", k.dog_containment_committed);
  setC("kpomPool", k.swimming_pool_proposed);
  setC("kpomDriveway", k.driveway_speed_limit_20kph);
  setC("kpomSpotter", k.spotter_catcher_committed);
  setV("kpomNarExec", k.custom_narratives?.executive_summary || "");
  setV("kpomNarOffset", k.custom_narratives?.impact_minimisation_and_offset_strategy || "");

  const r = a.rfi_state;
  setV("rfiDaRef", r.council_da_ref);
  setV("rfiDate", r.rfi_date);
  setV("rfiOfficer", r.council_officer);
  setV("rfiSummary", r.cover_summary);
  setV("rfiAttachments", (r.attached_documents || []).join("\n"));

  renderSecpLive();
  renderVmpZonesEditor();
  renderKpomTreesEditor();
  renderRfiItemsEditor();
}

export function syncSpecialistTabsToState() {
  const a = ctx?.getAssessment();
  if (!a) return;
  ensureSpecialistState(a);
  const gV = (id, fb = "") => document.getElementById(id)?.value ?? fb;
  const gN = (id, fb = 0) => Number(document.getElementById(id)?.value ?? fb);
  const gC = (id, fb = false) => Boolean(document.getElementById(id)?.checked ?? fb);

  const s = a.secp_state;
  s.proposal_title = gV("secpTitle", s.proposal_title);
  s.disturbed_area_m2 = gN("secpDisturbed", 600);
  s.slope_pct = gN("secpSlope", 7);
  s.slope_length_m = gN("secpSlopeLen", 40);
  s.emerson_dispersive_class = gN("secpEmerson", 2);
  s.rainfall_erosivity_r = gN("secpRainfallR", 5200);
  s.receiving_waterway = gV("secpWaterway", s.receiving_waterway);
  s.distance_to_waterway_m = gN("secpWaterDist", 60);
  s.soil_texture_label = gV("secpSoilLabel", s.soil_texture_label);
  s.morand_code = a.morand_code || s.morand_code || "co";
  s.include_stabilised_access = gC("secpCtlAccess", true);
  s.include_sediment_fence = gC("secpCtlFence", true);
  s.include_diversion_bund = gC("secpCtlDivert", true);
  s.include_stockpile_bunding = gC("secpCtlStockpile", true);
  s.include_concrete_washout = gC("secpCtlWashout", true);
  s.custom_narratives = {
    ...(s.custom_narratives || {}),
    executive_summary: gV("secpNarExec").trim() || null,
    erosion_and_sediment_strategy: gV("secpNarStrategy").trim() || null,
  };

  const v = a.vmp_state;
  v.proposal_title = gV("vmpTitle", v.proposal_title);
  v.trigger_basis = gV("vmpTrigger", "dcp_ch14_clearing_offset");
  v.maintenance_years = gN("vmpYears", 5);
  v.linked_kpom_offset_trees = gN("vmpLinkedKpom", 0);
  v.bushfire_apz_present = gC("vmpApzPresent", false);
  v.apz_distance_m = gN("vmpApzDist", 0);
  v.custom_narratives = {
    ...(v.custom_narratives || {}),
    executive_summary: gV("vmpNarExec").trim() || null,
    restoration_and_planting_methodology: gV("vmpNarMethod").trim() || null,
  };

  const k = a.kpom_state;
  k.proposal_title = gV("kpomTitle", k.proposal_title);
  const ov = gV("kpomPathwayOverride", "auto");
  k.in_se_lismore_ckpom_override = ov === "auto" ? null : ov === "true";
  k.habitat_quality_class = gV("kpomHabitatClass", "Secondary Koala Habitat");
  k.contiguous_native_veg_ha = gN("kpomContigHa", 0.5);
  k.koala_friendly_fencing = gC("kpomFencing", true);
  k.dog_containment_committed = gC("kpomDogs", true);
  k.swimming_pool_proposed = gC("kpomPool", false);
  k.driveway_speed_limit_20kph = gC("kpomDriveway", true);
  k.spotter_catcher_committed = gC("kpomSpotter", true);
  k.custom_narratives = {
    ...(k.custom_narratives || {}),
    executive_summary: gV("kpomNarExec").trim() || null,
    impact_minimisation_and_offset_strategy: gV("kpomNarOffset").trim() || null,
  };

  const r = a.rfi_state;
  r.council_da_ref = gV("rfiDaRef", r.council_da_ref);
  r.rfi_date = gV("rfiDate", r.rfi_date);
  r.council_officer = gV("rfiOfficer", r.council_officer);
  r.cover_summary = gV("rfiSummary", r.cover_summary);
  r.attached_documents = gV("rfiAttachments", "").split("\n").map((x) => x.trim()).filter(Boolean);
}

// ============================================================================
// INIT & EVENT WIRING
// ============================================================================
export function initSpecialistReports(contextBridge) {
  ctx = contextBridge;

  // Live SECP recalculation on change
  ["secpDisturbed", "secpSlope", "secpSlopeLen", "secpEmerson", "secpRainfallR"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", () => {
      syncSpecialistTabsToState();
      renderSecpLive();
      ctx.markDirty();
    });
  });

  // Cross-report Auto-Sync buttons
  document.getElementById("btnSyncSecpFromHub")?.addEventListener("click", () => {
    const a = ctx.getAssessment();
    ensureSpecialistState(a);
    const worstEmerson = Math.max(
      1,
      ...(a.boreholes || []).flatMap((b) => (b.horizons || []).map((h) => Number(h.dispersive_class || 1))),
    );
    a.secp_state.disturbed_area_m2 = Number(document.getElementById("seeDisturbed")?.value || a.secp_state.disturbed_area_m2 || 600);
    a.secp_state.slope_pct = Number(a.site_eval?.slope_pct || 7);
    a.secp_state.morand_code = a.morand_code || "co";
    a.secp_state.emerson_dispersive_class = worstEmerson;
    a.secp_state.distance_to_waterway_m = ctx.getSpatial()?.nearest_watercourse_m ?? a.site_eval?.dist_gully_m ?? 60;
    hydrateSpecialistTabsFromState();
    ctx.markDirty();
    ctx.showToast("Synced disturbed area, slope, Morand soil & Emerson class from SEE/OSSM.", "pass");
  });

  document.getElementById("btnAddVmpZone")?.addEventListener("click", () => {
    const a = ctx.getAssessment();
    ensureSpecialistState(a);
    const nextN = (a.vmp_state.zones?.length || 0) + 1;
    a.vmp_state.zones.push({
      zone_id: `MZ${nextN}`,
      zone_name: `Management Zone ${nextN}`,
      zone_type: "big_scrub_regen",
      area_m2: 400,
      planting_spacing_m: 2.0,
      existing_weed_cover_pct: 25,
      primary_weeds: ["Camphor Laurel", "Lantana"],
    });
    ctx.markDirty();
    renderVmpZonesEditor();
  });

  document.getElementById("btnAddKpomTree")?.addEventListener("click", () => {
    const a = ctx.getAssessment();
    ensureSpecialistState(a);
    const nextN = (a.kpom_state.trees?.length || 0) + 1;
    a.kpom_state.trees.push({
      tree_id: `T${nextN}`,
      species: "Eucalyptus tereticornis (Forest Red Gum)",
      is_preferred_food_tree: true,
      dbh_mm: 300,
      height_m: 15,
      health: "Good",
      koala_evidence: "None",
      action: "Retain",
    });
    ctx.markDirty();
    renderKpomTreesEditor();
  });

  document.getElementById("kpomPathwayOverride")?.addEventListener("change", () => {
    syncSpecialistTabsToState();
    renderKpomTreesEditor();
  });

  document.getElementById("btnAddRfiItem")?.addEventListener("click", () => {
    const a = ctx.getAssessment();
    ensureSpecialistState(a);
    const nextN = (a.rfi_state.items?.length || 0) + 1;
    a.rfi_state.items.push({
      item_number: String(nextN),
      council_topic: "Planning / Environmental Matter",
      statutory_clause: "Lismore LEP 2012 / DCP",
      council_request: "",
      consultant_response: "",
      supporting_attachment: "See attached revised report",
      status: "ADDRESSED",
    });
    ctx.markDirty();
    renderRfiItemsEditor();
  });

  // Gemini AI Drafters for SECP, VMP, KPoM
  async function runGeminiSpecialist(kind, statusElId, btnId, onFill) {
    syncSpecialistTabsToState();
    const a = ctx.getAssessment();
    const btn = document.getElementById(btnId);
    const st = document.getElementById(statusElId);
    const model = document.getElementById("aiModelInput")?.value?.trim() || "gemini-4-hydrogen";
    btn.disabled = true;
    st.textContent = `Drafting ${kind.toUpperCase()} prose with Gemini (${model})...`;
    try {
      const payloadInput = kind === "secp" ? buildSecpPayload(a) : kind === "vmp" ? buildVmpPayload(a) : buildKpomPayload(a);
      const resp = await fetch("/consulting/api/ai/draft-specialist", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...ctx.getAiHeaders() },
        body: JSON.stringify({
          report_kind: kind,
          report_input: payloadInput,
          spatial: ctx.getSpatial(),
          document_summary: ctx.getSharedContext(),
          model,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || data.error || `HTTP ${resp.status}`);
      onFill(data.custom_narratives || {});
      st.textContent = `${kind.toUpperCase()} narrative drafted via ${data.model_used} ✓`;
      ctx.markDirty();
    } catch (err) {
      st.textContent = `Error: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  }

  document.getElementById("btnAiDraftSecp")?.addEventListener("click", () =>
    runGeminiSpecialist("secp", "secpAiStatus", "btnAiDraftSecp", (cn) => {
      document.getElementById("secpNarExec").value = cn.executive_summary || "";
      document.getElementById("secpNarStrategy").value = cn.erosion_and_sediment_strategy || "";
      ctx.getAssessment().secp_state.custom_narratives = cn;
    }),
  );

  document.getElementById("btnAiDraftVmp")?.addEventListener("click", () =>
    runGeminiSpecialist("vmp", "vmpAiStatus", "btnAiDraftVmp", (cn) => {
      document.getElementById("vmpNarExec").value = cn.executive_summary || "";
      document.getElementById("vmpNarMethod").value = cn.restoration_and_planting_methodology || "";
      ctx.getAssessment().vmp_state.custom_narratives = cn;
    }),
  );

  document.getElementById("btnAiDraftKpom")?.addEventListener("click", () =>
    runGeminiSpecialist("kpom", "kpomAiStatus", "btnAiDraftKpom", (cn) => {
      document.getElementById("kpomNarExec").value = cn.executive_summary || "";
      document.getElementById("kpomNarOffset").value = cn.impact_minimisation_and_offset_strategy || "";
      ctx.getAssessment().kpom_state.custom_narratives = cn;
    }),
  );

  // Gemini Council RFI Extractor
  document.getElementById("btnAiExtractRfi")?.addEventListener("click", async () => {
    const a = ctx.getAssessment();
    ensureSpecialistState(a);
    const btn = document.getElementById("btnAiExtractRfi");
    const st = document.getElementById("rfiAiStatus");
    const fileInput = document.getElementById("rfiFileInput");
    const notes = document.getElementById("rfiRawNotes")?.value?.trim() || "";
    const fd = new FormData();
    if (notes) fd.append("notes", notes);
    fd.append("model", document.getElementById("aiModelInput")?.value?.trim() || "gemini-4-hydrogen");
    fd.append("project_context", JSON.stringify({ project_ref: a.project_ref, site: a.site_address, lot: a.lot_number, plan: a.plan_label, spatial: ctx.getSpatial()?.pre_site_flags || [] }));
    for (const f of fileInput?.files || []) fd.append("files", f);

    btn.disabled = true;
    st.textContent = "Extracting numbered Council RFI items & drafting clause-by-clause responses...";
    try {
      const resp = await fetch("/consulting/api/ai/extract-rfi", { method: "POST", headers: ctx.getAiHeaders(), body: fd });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || data.error || `HTTP ${resp.status}`);
      const rfi = data.rfi || {};
      if (rfi.council_da_ref) a.rfi_state.council_da_ref = rfi.council_da_ref;
      if (rfi.rfi_date) a.rfi_state.rfi_date = rfi.rfi_date;
      if (rfi.council_officer) a.rfi_state.council_officer = rfi.council_officer;
      if (rfi.cover_summary) a.rfi_state.cover_summary = rfi.cover_summary;
      if (Array.isArray(rfi.items) && rfi.items.length) a.rfi_state.items = rfi.items;
      hydrateSpecialistTabsFromState();
      ctx.markDirty();
      st.textContent = `Extracted ${(rfi.items || []).length} Council RFI items via ${data.model_used} ✓`;
    } catch (err) {
      st.textContent = `RFI Extraction Error: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  });

  // Pyodide .DOCX compilers for SECP, VMP, KPoM & RFI
  async function compileSpecialistDocx(kind, action, btnId, logId, dlBtnId, suffix) {
    syncSpecialistTabsToState();
    const a = ctx.getAssessment();
    const btn = document.getElementById(btnId);
    const log = document.getElementById(logId);
    const dlBtn = document.getElementById(dlBtnId);
    btn.disabled = true;
    log.textContent = `Compiling ${kind.toUpperCase()} .DOCX in Browser Pyodide WebAssembly...`;
    try {
      let res;
      if (kind === "rfi") {
        res = await ctx.callPyWorker("generate_rfi", { rfiInput: buildRfiPayload(a) });
      } else {
        const { gisPngBytes, pinMapPngBytes } = await ctx.renderMapPngs();
        const reportInput = kind === "secp" ? buildSecpPayload(a) : kind === "vmp" ? buildVmpPayload(a) : buildKpomPayload(a);
        res = await ctx.callPyWorker(action, {
          reportInput,
          spatial: ctx.getSpatial(),
          gisPngBytes,
          pinMapPngBytes,
          photos: ctx.getPhotos(),
        });
      }
      const blob = new Blob([res.docxBuffer], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
      const slug = `Lot${a.lot_number}_${a.plan_label}_${suffix}.docx`.replace(/[^a-zA-Z0-9._-]/g, "_");
      compiledSpec[kind] = { blob, slug };
      dlBtn.style.display = "inline-flex";
      log.textContent = `Compiled ${slug} (${Math.round(blob.size / 1024)} KB, ${res.embeddedCount} embedded figures/items) ✓`;
      ctx.showToast(`${suffix} Word report compiled ready for download!`, "pass");
      downloadBlob(blob, slug);
    } catch (err) {
      log.textContent = `Compilation Error: ${err.message}`;
      ctx.showToast(`${kind.toUpperCase()} compile failed: ${err.message}`, "error");
    } finally {
      btn.disabled = false;
    }
  }

  document.getElementById("btnCompileSecp")?.addEventListener("click", () =>
    compileSpecialistDocx("secp", "generate_secp", "btnCompileSecp", "secpLog", "btnDownloadSecp", "Lismore_SECP"),
  );
  document.getElementById("btnDownloadSecp")?.addEventListener("click", () => {
    if (compiledSpec.secp) downloadBlob(compiledSpec.secp.blob, compiledSpec.secp.slug);
  });

  document.getElementById("btnCompileVmp")?.addEventListener("click", () =>
    compileSpecialistDocx("vmp", "generate_vmp", "btnCompileVmp", "vmpLog", "btnDownloadVmp", "Lismore_VMP"),
  );
  document.getElementById("btnDownloadVmp")?.addEventListener("click", () => {
    if (compiledSpec.vmp) downloadBlob(compiledSpec.vmp.blob, compiledSpec.vmp.slug);
  });

  document.getElementById("btnCompileKpom")?.addEventListener("click", () =>
    compileSpecialistDocx("kpom", "generate_kpom", "btnCompileKpom", "kpomLog", "btnDownloadKpom", "Lismore_KPoM"),
  );
  document.getElementById("btnDownloadKpom")?.addEventListener("click", () => {
    if (compiledSpec.kpom) downloadBlob(compiledSpec.kpom.blob, compiledSpec.kpom.slug);
  });

  document.getElementById("btnCompileRfi")?.addEventListener("click", () =>
    compileSpecialistDocx("rfi", "generate_rfi", "btnCompileRfi", "rfiLog", "btnDownloadRfi", "Council_RFI_Response"),
  );
  document.getElementById("btnDownloadRfi")?.addEventListener("click", () => {
    if (compiledSpec.rfi) downloadBlob(compiledSpec.rfi.blob, compiledSpec.rfi.slug);
  });
}

function buildBaseMeta(a, suffix) {
  return {
    project_ref: `${a.project_ref}-${suffix}`,
    assessment_date: a.site_eval?.assessment_date || new Date().toISOString().slice(0, 10),
    applicant_name: a.applicant_name || "Applicant",
    site_address: a.site_address || "Lismore NSW 2480",
    lot_number: a.lot_number || "1",
    plan_label: a.plan_label || "DP000000",
    lga: a.lga || "Lismore City Council",
    block_size_m2: Number(a.block_size_m2 || 10000),
    consultant: {
      ...(a.consultant || {}),
      name: a.consultant?.name || "Field To Forest Environmental Consulting",
      email: "hello@fieldtoforestfarm.com.au",
    },
  };
}

function buildSecpPayload(a) {
  ensureSpecialistState(a);
  return { ...buildBaseMeta(a, "SECP"), ...a.secp_state };
}

function buildVmpPayload(a) {
  ensureSpecialistState(a);
  return { ...buildBaseMeta(a, "VMP"), ...a.vmp_state };
}

function buildKpomPayload(a) {
  ensureSpecialistState(a);
  return { ...buildBaseMeta(a, "KPOM"), ...a.kpom_state };
}

function buildRfiPayload(a) {
  ensureSpecialistState(a);
  const { block_size_m2, ...meta } = buildBaseMeta(a, "RFI");
  return { ...meta, ...a.rfi_state };
}
