/**
 * Native Multi-System OSSM Engine for Field To Forest Compliance Studio.
 * Allows a single project/lot to independently model 2+ separate septic/treatment/LAA systems
 * (e.g., Existing Unapproved Dwelling System + Proposed New Cabins/Food Shed System)
 * while computing cumulative whole-of-lot EP, L/day, LAA area, >2,000 L/d / 10 EP triggers,
 * Drinking Water Catchment cumulative impact, and MGA56 inter-LAA separation.
 */

import { escHtml } from "./dom-utils.js?v=46d1eb2f";
import {
  auditLismoreComplianceJS,
  runLismoreModelJS,
  wgs84ToMga56,
} from "./lismore-engine.js?v=46d1eb2f";

export const OSSM_ROLE_LABELS = {
  proposed_new: "Proposed New (s.68 Item 5)",
  existing_unapproved_audit: "Existing Unapproved Audit / Upgrade (s.68 Item 5/6)",
  existing_approved_upgrade: "Existing Approved Upgrade (s.68 Item 5)",
};

export const OSSM_SYSTEM_FIELDS = [
  "ossm_system_name",
  "ossm_system_role",
  "ossm_served_buildings",
  "development_category",
  "development_description",
  "bedrooms",
  "persons_override",
  "water_supply",
  "wastewater_components",
  "wastewater_sources",
  "grease_arrestor_required",
  "grease_arrestor_capacity_l",
  "surge_balance_tank_l",
  "treatment_system",
  "tank_construction",
  "reed_bed_construction",
  "awts_model",
  "eta_design_style",
  "land_application_type",
  "composting_toilet_model",
  "composting_accreditation_ref",
  "composting_humus_burial_setback_m",
  "is_existing_system_upgrade",
  "existing_s68_approval_ref",
  "existing_tank_capacity_l",
  "existing_laa_area_m2",
  "existing_system_condition",
  "buffer_feature",
  "buffer_distance_m",
  "morand_code",
  "soil_texture_id",
  "reed_bed_wetted_depth_m",
  "reed_bed_area_override_m2",
  "root_zone_depth_mm",
  "gravel_depth_mm",
  "trench_width_m",
  "trench_separation_m",
  "number_of_trenches_override",
  "site_eval",
  "boreholes",
  "custom_narratives",
];

function deepClone(val) {
  if (val == null) return val;
  return JSON.parse(JSON.stringify(val));
}

function extractSystemFields(src, fallbackName = "System 1 — Primary OSSM") {
  const out = {
    id: src.id || `sys_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
  };
  for (const key of OSSM_SYSTEM_FIELDS) {
    if (src[key] !== undefined) {
      out[key] = deepClone(src[key]);
    }
  }
  out.ossm_system_name = String(out.ossm_system_name || fallbackName).trim() || fallbackName;
  out.ossm_system_role = OSSM_ROLE_LABELS[out.ossm_system_role]
    ? out.ossm_system_role
    : out.is_existing_system_upgrade
      ? "existing_approved_upgrade"
      : "proposed_new";
  out.ossm_served_buildings = String(out.ossm_served_buildings || "").trim();
  out.is_existing_system_upgrade = Boolean(out.is_existing_system_upgrade);
  return out;
}

export function ensureOssmSystemsState(assessment) {
  if (!assessment) return [];
  if (!Array.isArray(assessment.ossm_systems) || assessment.ossm_systems.length === 0) {
    const first = extractSystemFields(assessment, "System 1 — Primary OSSM");
    assessment.ossm_systems = [first];
    assessment.active_ossm_system_idx = 0;
    assessment.ossm_system_name = first.ossm_system_name;
    assessment.ossm_system_role = first.ossm_system_role;
    assessment.ossm_served_buildings = first.ossm_served_buildings;
  } else {
    const idx = Number(assessment.active_ossm_system_idx ?? 0);
    assessment.active_ossm_system_idx = Math.max(0, Math.min(assessment.ossm_systems.length - 1, Number.isFinite(idx) ? idx : 0));
  }
  return assessment.ossm_systems;
}

export function snapshotActiveOssmSystem(assessment) {
  if (!assessment) return null;
  const list = ensureOssmSystemsState(assessment);
  const idx = assessment.active_ossm_system_idx || 0;
  const existing = list[idx] || {};
  const snap = extractSystemFields(assessment, existing.ossm_system_name || `System ${idx + 1}`);
  snap.id = existing.id || snap.id;
  list[idx] = snap;
  return snap;
}

export function applySystemToAssessmentTopLevel(assessment, sys) {
  if (!assessment || !sys) return;
  for (const key of OSSM_SYSTEM_FIELDS) {
    if (sys[key] !== undefined) {
      assessment[key] = deepClone(sys[key]);
    } else {
      delete assessment[key];
    }
  }
  assessment.ossm_system_name = sys.ossm_system_name || "System 1";
  assessment.ossm_system_role = sys.ossm_system_role || "proposed_new";
  assessment.ossm_served_buildings = sys.ossm_served_buildings || "";
  if (!assessment.wastewater_components) {
    assessment.wastewater_components = { toilet: true, bathroom: true, laundry: true, kitchen: true };
  }
  if (!Array.isArray(assessment.wastewater_sources)) assessment.wastewater_sources = [];
  if (!Array.isArray(assessment.boreholes)) assessment.boreholes = [];
}

export function switchActiveOssmSystem(assessment, nextIdx) {
  if (!assessment) return false;
  const list = ensureOssmSystemsState(assessment);
  const target = Number(nextIdx);
  if (!Number.isInteger(target) || target < 0 || target >= list.length) return false;
  snapshotActiveOssmSystem(assessment);
  assessment.active_ossm_system_idx = target;
  applySystemToAssessmentTopLevel(assessment, list[target]);
  return true;
}

export function addOssmSystem(assessment, preset = "proposed_new") {
  if (!assessment) return -1;
  const list = ensureOssmSystemsState(assessment);
  const baseSnap = snapshotActiveOssmSystem(assessment);
  const nextNum = list.length + 1;

  const nextSys = deepClone(baseSnap);
  nextSys.id = `sys_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  nextSys.custom_narratives = null;

  if (preset === "existing_unapproved_audit") {
    nextSys.ossm_system_name = `System ${nextNum} — Existing Unapproved OSSM`;
    nextSys.ossm_system_role = "existing_unapproved_audit";
    nextSys.ossm_served_buildings = "Existing Dwelling / Structure";
    nextSys.is_existing_system_upgrade = true;
    nextSys.existing_s68_approval_ref = "Unapproved — Retrospective Audit (LG Act s.68 Item 5/6)";
    nextSys.existing_tank_capacity_l = 3000;
    nextSys.existing_laa_area_m2 = 25;
    nextSys.existing_system_condition = "Existing unapproved septic tank & disposal area; subject to licensed plumber pump-out, baffle & trench inspection.";
    nextSys.development_category = "existing_system_upgrade";
    nextSys.development_description = "Audit & Upgrade of Existing Unapproved On-Site Sewage Management System";
    nextSys.wastewater_sources = [];
    nextSys.grease_arrestor_required = false;
    nextSys.bedrooms = 3;
    nextSys.treatment_system = "secondary_reed_bed";
    nextSys.land_application_type = "eta_beds";
  } else {
    nextSys.ossm_system_name = `System ${nextNum} — Proposed New OSSM`;
    nextSys.ossm_system_role = "proposed_new";
    nextSys.ossm_served_buildings = "Proposed Cabins / Secondary Structure";
    nextSys.is_existing_system_upgrade = false;
    nextSys.existing_s68_approval_ref = null;
    nextSys.existing_tank_capacity_l = null;
    nextSys.existing_laa_area_m2 = null;
    nextSys.existing_system_condition = null;
    nextSys.development_category = "agritourism_cabins";
    nextSys.development_description = "Proposed Secondary On-Site Wastewater Treatment & Land Application System";
    nextSys.wastewater_sources = [];
    nextSys.grease_arrestor_required = false;
    nextSys.bedrooms = 2;
    nextSys.treatment_system = "secondary_reed_bed";
    nextSys.land_application_type = "eta_beds";
  }

  list.push(nextSys);
  const newIdx = list.length - 1;
  assessment.active_ossm_system_idx = newIdx;
  applySystemToAssessmentTopLevel(assessment, nextSys);
  return newIdx;
}

export function deleteOssmSystem(assessment, idxToRemove) {
  if (!assessment) return false;
  const list = ensureOssmSystemsState(assessment);
  if (list.length <= 1) return false;
  const idx = Number(idxToRemove);
  if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return false;
  snapshotActiveOssmSystem(assessment);
  list.splice(idx, 1);
  const nextActive = Math.min(idx, list.length - 1);
  assessment.active_ossm_system_idx = nextActive;
  applySystemToAssessmentTopLevel(assessment, list[nextActive]);
  return true;
}

export function buildAssessmentForSystem(assessment, sysEntry, cumulativeSummary = null) {
  const copy = deepClone(assessment);
  delete copy.ossm_systems;
  delete copy.active_ossm_system_idx;
  applySystemToAssessmentTopLevel(copy, sysEntry);
  if (cumulativeSummary && cumulativeSummary.system_count >= 2) {
    copy.cumulative_site_systems = cumulativeSummary.systems.map((s) => ({
      name: s.name,
      role: s.role,
      role_label: s.role_label,
      served_buildings: s.served_buildings,
      design_persons: s.design_persons,
      total_flow_ld: s.total_flow_ld,
      required_laa_m2: s.required_laa_m2,
      reserve_laa_m2: s.reserve_laa_m2,
      treatment_system: s.treatment_system,
      land_application_type: s.land_application_type,
    }));
  } else {
    copy.cumulative_site_systems = [];
  }
  return copy;
}

export function computeMinLaaSeparationMeters(assessment) {
  const laaPins = (assessment?.field_pins || []).filter((p) => p && p.feature_type === "eta_bed");
  if (laaPins.length < 2) return null;
  const pts = laaPins
    .map((p) => {
      if (p.latitude != null && p.longitude != null) return wgs84ToMga56(Number(p.longitude), Number(p.latitude));
      if (p.easting_mga56 != null && p.northing_mga56 != null) return [Number(p.easting_mga56), Number(p.northing_mga56)];
      return null;
    })
    .filter(Boolean);
  if (pts.length < 2) return null;
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      if (d < best) best = d;
    }
  }
  return Number.isFinite(best) ? Math.round(best * 10) / 10 : null;
}

export function computeCumulativeOssmSummary(assessment, spatial, rules, climate) {
  if (!assessment || !rules || !climate) return null;
  const list = ensureOssmSystemsState(assessment);
  snapshotActiveOssmSystem(assessment);

  const results = list.map((sys, idx) => {
    const sysInput = buildAssessmentForSystem(assessment, sys, null);
    const model = runLismoreModelJS(sysInput, rules, climate);
    const audit = auditLismoreComplianceJS(sysInput, spatial, model, rules);
    return {
      idx,
      id: sys.id,
      name: sys.ossm_system_name || `System ${idx + 1}`,
      role: sys.ossm_system_role || "proposed_new",
      role_label: OSSM_ROLE_LABELS[sys.ossm_system_role] || "Proposed New (s.68 Item 5)",
      served_buildings: sys.ossm_served_buildings || "",
      design_persons: model.design_persons,
      total_flow_ld: model.total_flow_ld,
      annual_flow_m3: model.annual_flow_m3,
      required_laa_m2: model.required_laa_m2,
      reserve_laa_m2: model.reserve_laa_m2,
      septic_tank_min_l: model.septic_tank_min_l,
      grease_arrestor_min_l: model.grease_arrestor_min_l || 0,
      treatment_system: sysInput.treatment_system,
      land_application_type: sysInput.land_application_type,
      departures_count: (audit.departures_from_strategy || []).length,
      overall_no_limitations: Boolean(audit.overall_no_limitations),
      model,
      audit,
      sysInput,
    };
  });

  const totalEp = results.reduce((s, r) => s + Number(r.design_persons || 0), 0);
  const totalFlow = Math.round(results.reduce((s, r) => s + Number(r.total_flow_ld || 0), 0));
  const totalLaa = Math.round(results.reduce((s, r) => s + Number(r.required_laa_m2 || 0), 0) * 10) / 10;
  const totalReserve = Math.round(results.reduce((s, r) => s + Number(r.reserve_laa_m2 || 0), 0) * 10) / 10;
  const minLaaSep = computeMinLaaSeparationMeters(assessment);

  return {
    system_count: results.length,
    active_idx: assessment.active_ossm_system_idx || 0,
    systems: results,
    total_lot_ep: totalEp,
    total_lot_flow_ld: totalFlow,
    total_lot_laa_m2: totalLaa,
    total_lot_reserve_m2: totalReserve,
    exceeds_2000ld_or_10ep: totalFlow > 2000 || totalEp > 10,
    has_unapproved_system: results.some((r) => r.role === "existing_unapproved_audit"),
    in_drinking_water_catchment: Boolean(spatial?.drinking_water_catchment),
    min_laa_separation_m: minLaaSep,
  };
}

/**
 * Renders the interactive Multi-System OSSM Switcher Bar & Cumulative Whole-of-Lot Summary
 * at the top of the OSSM workflow (visible across all 6 steps).
 */
export function renderOssmMultiSystemBar({
  containerId = "ossmMultiSystemBar",
  assessment,
  summary,
  onSwitch,
  onAdd,
  onDelete,
  onMetaChange,
}) {
  const el = document.getElementById(containerId);
  if (!el || !assessment) return;
  const systems = summary?.systems || [];
  const activeIdx = summary?.active_idx ?? (assessment.active_ossm_system_idx || 0);
  const activeSys = systems[activeIdx];
  const isMulti = systems.length >= 2;

  const compileSingleBtn = document.getElementById("btnCompilePackage");
  const compileMultiBtn = document.getElementById("btnCompileMultiOssm");
  if (compileSingleBtn) {
    compileSingleBtn.textContent = isMulti
      ? `Compile System ${activeIdx + 1} Only (.DOCX + .DXF)`
      : "Compile .DOCX + .DXF Package";
  }
  if (compileMultiBtn) {
    compileMultiBtn.style.display = isMulti ? "inline-flex" : "none";
    compileMultiBtn.textContent = `Compile Combined ${systems.length}-System .DOCX`;
  }

  const pillsHtml = systems
    .map((s, idx) => {
      const on = idx === activeIdx;
      const roleDot = s.role === "existing_unapproved_audit" ? "⚠" : s.role === "existing_approved_upgrade" ? "↻" : "💧";
      return `
        <button type="button" data-ossm-sys-idx="${idx}" class="btn btn-sm ${on ? "btn-primary" : "btn-outline"}" style="padding:5px 10px; font-size:0.77rem; display:inline-flex; align-items:center; gap:6px;">
          <span>${roleDot}</span>
          <span>${escHtml(s.name)}</span>
          <span style="opacity:0.85; font-weight:500;">(${s.total_flow_ld} L/d · ${s.required_laa_m2} m²)</span>
        </button>`;
    })
    .join("");

  const cumBannerHtml = isMulti
    ? `
      <div style="margin-top:10px; padding:9px 12px; border-radius:8px; background:var(--surface-alt); border:1px solid var(--border); display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between;">
        <div style="font-size:0.79rem; color:var(--heading);">
          <strong>Cumulative Whole-of-Lot Load (${summary.system_count} Systems):</strong>
          ${summary.total_lot_ep} EP · ${summary.total_lot_flow_ld} L/day · ${summary.total_lot_laa_m2} m² Active LAA (+ ${summary.total_lot_reserve_m2} m² Reserve)
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <span class="badge ${summary.exceeds_2000ld_or_10ep ? "badge-warn" : "badge-pass"}" style="font-size:0.69rem;">
            ${summary.exceeds_2000ld_or_10ep ? "⚠ >2,000 L/d or >10 EP Cumulative Threshold" : "✓ Within ≤2,000 L/d & ≤10 EP"}
          </span>
          ${summary.in_drinking_water_catchment ? `<span class="badge badge-warn" style="font-size:0.69rem;">💧 Drinking Water Catchment (Cumulative NorBE)</span>` : ""}
          ${summary.has_unapproved_system ? `<span class="badge badge-warn" style="font-size:0.69rem;">⚠ Existing Unapproved System (s.68 Item 5/6)</span>` : ""}
          ${summary.min_laa_separation_m != null ? `<span class="badge ${summary.min_laa_separation_m >= 10 ? "badge-pass" : "badge-warn"}" style="font-size:0.69rem;">LAA Separation: ${summary.min_laa_separation_m} m</span>` : ""}
        </div>
      </div>`
    : "";

  const metaEditorHtml = activeSys
    ? `
      <div style="margin-top:10px; padding-top:10px; border-top:1px dashed var(--border); display:grid; grid-template-columns:1.2fr 1.2fr 1.2fr auto; gap:8px; align-items:end;">
        <div>
          <label style="display:block; font-size:0.7rem; font-weight:700; color:var(--muted); margin-bottom:2px;">Active System Name</label>
          <input id="ossmSysNameInput" type="text" value="${escHtml(activeSys.name)}" style="width:100%; padding:5px 8px; font-size:0.8rem;" placeholder="e.g. System 1 — Existing Dwelling" />
        </div>
        <div>
          <label style="display:block; font-size:0.7rem; font-weight:700; color:var(--muted); margin-bottom:2px;">Regulatory Pathway (LG Act s.68)</label>
          <select id="ossmSysRoleSelect" style="width:100%; padding:5px 8px; font-size:0.8rem;">
            <option value="proposed_new" ${activeSys.role === "proposed_new" ? "selected" : ""}>Proposed New System (s.68 Item 5)</option>
            <option value="existing_unapproved_audit" ${activeSys.role === "existing_unapproved_audit" ? "selected" : ""}>Existing Unapproved — Audit / Upgrade (s.68 Item 5/6)</option>
            <option value="existing_approved_upgrade" ${activeSys.role === "existing_approved_upgrade" ? "selected" : ""}>Existing Approved — Upgrade / Alteration (s.68 Item 5)</option>
          </select>
        </div>
        <div>
          <label style="display:block; font-size:0.7rem; font-weight:700; color:var(--muted); margin-bottom:2px;">Buildings Served by This System</label>
          <input id="ossmSysBuildingsInput" type="text" value="${escHtml(activeSys.served_buildings)}" style="width:100%; padding:5px 8px; font-size:0.8rem;" placeholder="e.g. Existing 3-BR Dwelling or 2× Eco-Cabins + Food Shed" />
        </div>
        <div>
          ${isMulti ? `<button type="button" id="btnDeleteOssmSys" class="btn btn-danger-outline btn-sm" style="padding:6px 9px; font-size:0.74rem;" title="Remove this OSSM system from project">🗑 Remove</button>` : ""}
        </div>
      </div>`
    : "";

  el.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
      <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
        <strong style="font-size:0.84rem; color:var(--heading);">💧 OSSM Systems on This Lot (${systems.length}):</strong>
        ${pillsHtml}
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" id="btnAddOssmExisting" class="btn btn-outline btn-sm" style="font-size:0.74rem; padding:4px 9px;">+ Add Existing / Unapproved System</button>
        <button type="button" id="btnAddOssmProposed" class="btn btn-outline btn-sm" style="font-size:0.74rem; padding:4px 9px;">+ Add Proposed System</button>
      </div>
    </div>
    ${metaEditorHtml}
    ${cumBannerHtml}
  `;

  el.querySelectorAll("[data-ossm-sys-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.ossmSysIdx);
      if (idx !== activeIdx) onSwitch?.(idx);
    });
  });
  el.querySelector("#btnAddOssmExisting")?.addEventListener("click", () => onAdd?.("existing_unapproved_audit"));
  el.querySelector("#btnAddOssmProposed")?.addEventListener("click", () => onAdd?.("proposed_new"));
  el.querySelector("#btnDeleteOssmSys")?.addEventListener("click", () => onDelete?.(activeIdx));

  const nameIn = el.querySelector("#ossmSysNameInput");
  const roleSel = el.querySelector("#ossmSysRoleSelect");
  const bldgIn = el.querySelector("#ossmSysBuildingsInput");
  nameIn?.addEventListener("change", () => onMetaChange?.({ name: nameIn.value.trim() }));
  roleSel?.addEventListener("change", () => onMetaChange?.({ role: roleSel.value }));
  bldgIn?.addEventListener("change", () => onMetaChange?.({ served_buildings: bldgIn.value.trim() }));
}
