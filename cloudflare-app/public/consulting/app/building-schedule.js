/**
 * Parametric Unified Site Building Schedule & Cross-Report Sync UI Controller (SEE / OSSM / Base Map).
 */

import { escHtml, showToast } from "./dom-utils.js?v=59645714";
import { computePinSetbacksMeters } from "./lismore-engine.js?v=59645714";
import {
  CHANGE_OF_USE_LABELS,
  DA_STATUS_LABELS,
  computeUnifiedSiteMetrics,
} from "./site-sync.js?v=59645714";

export function renderBuildingScheduleCardHtml(metrics, contextMode = "see") {
  const bldgs = metrics.buildings || [];
  const ri = metrics.road_info || {};
  const roadBadge = ri.hasRoad
    ? `<span class="badge badge-pass">🛣 Public Road${ri.roadSource === "drawn" ? " (Drawn)" : ""}: ${escHtml(ri.roadName || "Drawn Frontage")}${ri.surface ? ` (${escHtml(ri.surface)})` : ""} · ${ri.roadClass === "regional_rms" ? "Regional 28m" : "Local 15m"}</span>`
    : `<span class="badge badge-warn" title="Fetch Live NSW GIS or draw a Public Road polyline on the Base Map to classify Front vs Side/Rear boundaries">○ No Public Road detected — draw Public Road on Base Map for Front/Rear setbacks</span>`;

  if (!bldgs.length) {
    return `
      <div class="card" style="border-left:4px solid var(--forest-700);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div>
            <strong style="font-size:0.9rem; color:var(--heading);">📐 Unified Site Building Schedule (0 Buildings Placed)</strong>
            <div style="font-size:0.78rem; color:var(--muted); margin-top:2px;">Drop building pins (Dwelling, Cabins, Food Shed, Farm Shed) on the <strong>Shared Site Base Map</strong> and click each building to set Proposed / Change of Use / Existing, bedrooms, height &amp; materials — SEE, OSSM &amp; SECP will auto-calculate setbacks, DA GFA, parking, traffic &amp; hydraulic loads.</div>
          </div>
          ${roadBadge}
        </div>
      </div>
    `;
  }

  const rfsBadge =
    metrics.rfs_70m_all_covered === true
      ? `<span class="badge badge-pass">✓ RFS 70m Hose Reach OK</span>`
      : metrics.rfs_70m_all_covered === false
        ? `<span class="badge badge-warn" title="Outside 70m of nearest RFS water tank: ${escHtml(metrics.rfs_70m_failures.join(", "))}">⚠ RFS >70m: ${escHtml(metrics.rfs_70m_failures.join(", "))}</span>`
        : "";
  const creekBadge = metrics.works_within_40m_waterfront
    ? `<span class="badge badge-warn">⚠ Works ${metrics.nearest_waterway_to_works_m}m from Creek (&lt;40m WMA s.91)</span>`
    : metrics.nearest_waterway_to_works_m != null
      ? `<span class="badge badge-pass">✓ Creek ${metrics.nearest_waterway_to_works_m}m (&gt;40m)</span>`
      : "";

  const rowsHtml = bldgs
    .map((b) => {
      const stCls = b.da_status === "proposed" ? "badge-pass" : b.da_status === "change_of_use" ? "badge-warn" : "badge-info";
      const stLbl = DA_STATUS_LABELS[b.da_status] || b.da_status;
      const couTxt = b.da_status === "change_of_use" ? (b.change_of_use_custom || CHANGE_OF_USE_LABELS[b.change_of_use_type] || "") : "";
      const sbParts =
        [
          b.front_setback_m != null ? `F:${b.front_setback_m}m` : null,
          b.side_setback_m != null ? `S:${b.side_setback_m}m` : null,
          b.rear_setback_m != null ? `R:${b.rear_setback_m}m` : null,
        ]
          .filter(Boolean)
          .join(" · ") || "—";
      return `
        <tr style="${b.in_da ? "" : "opacity:0.65;"}">
          <td>
            <strong style="color:var(--heading);">${escHtml(b.label)}</strong>
            ${couTxt ? `<div style="font-size:0.69rem; color:var(--warn-fg);">${escHtml(couTxt)}</div>` : ""}
            ${b.materials_colours ? `<div style="font-size:0.69rem; color:var(--muted);">${escHtml(b.materials_colours)}</div>` : ""}
          </td>
          <td style="white-space:nowrap;"><span class="badge ${stCls}" style="font-size:0.67rem;">${escHtml(stLbl)}</span></td>
          <td style="text-align:center;">${b.bedrooms > 0 ? `${b.bedrooms} BR` : "—"}</td>
          <td style="white-space:nowrap;">${b.length_m}×${b.width_m} m${b.storeys > 1 ? ` (${b.storeys}st)` : ""}</td>
          <td style="white-space:nowrap; font-weight:700;">${b.gfa_m2} m²${b.in_da ? "" : " <span style='font-weight:400; font-size:0.68rem;'>(excl)</span>"}</td>
          <td style="white-space:nowrap;">${b.building_height_m} m</td>
          <td style="white-space:nowrap; font-size:0.74rem;">${sbParts}</td>
          <td><button type="button" class="btn btn-outline btn-sm" data-edit-bldg-pin="${b.pinIdx}" style="padding:1px 7px; font-size:0.7rem;">✎ Edit</button></td>
        </tr>
      `;
    })
    .join("");

  return `
    <div class="card" style="border-left:4px solid var(--forest-700);">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
        <div>
          <strong style="font-size:0.94rem; color:var(--heading);">📐 Live Site Building &amp; Setback Schedule (From Unified Base Map · ${bldgs.length} Building${bldgs.length === 1 ? "" : "s"})</strong>
          <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:4px;">
            ${roadBadge}
            ${rfsBadge}
            ${creekBadge}
            ${metrics.driveway_count > 1 ? `<span class="badge badge-info">🚗 ${metrics.driveway_count} Separate Driveways (Max: ${metrics.max_single_driveway_length_m} m${metrics.any_driveway_exceeds_200m ? " · >200m passing bay" : " · all ≤200m ✓"})</span>` : metrics.driveway_length_m > 0 ? `<span class="badge badge-info">Driveway: ${metrics.driveway_length_m} m (${metrics.driveway_width_m} m wide)</span>` : ""}
          </div>
        </div>
        ${contextMode === "base" ? `<button type="button" class="btn btn-accent btn-sm" data-quick-sync-see>↻ Push to SEE Step 1</button>` : ""}
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(128px, 1fr)); gap:7px; margin-bottom:10px;">
        <div class="kpi" style="padding:7px 10px;"><div class="kpi-label">DA GFA (Excl. Existing)</div><div style="font-weight:800; font-size:0.98rem;">${metrics.total_da_gfa_m2} m²</div><div style="font-size:0.67rem; color:var(--muted);">${metrics.existing_excluded_gfa_m2 > 0 ? `Excl. ${metrics.existing_excluded_gfa_m2} m² existing` : "All placed in DA"}</div></div>
        <div class="kpi" style="padding:7px 10px;"><div class="kpi-label">Max Height / Storeys</div><div style="font-weight:800; font-size:0.98rem;">${metrics.max_height_m ?? "—"} m</div><div style="font-size:0.67rem; color:var(--muted);">${metrics.max_storeys ?? 1} storey max</div></div>
        <div class="kpi" style="padding:7px 10px;"><div class="kpi-label">Min Setbacks (F/S/R)</div><div style="font-weight:800; font-size:0.88rem;">${metrics.min_front_setback_m ?? "—"} / ${metrics.min_side_setback_m ?? "—"} / ${metrics.min_rear_setback_m ?? "—"} m</div><div style="font-size:0.67rem; color:var(--muted);">DA buildings to lot edges</div></div>
        <div class="kpi" style="padding:7px 10px;"><div class="kpi-label">Req. Parking (Ch. 7)</div><div style="font-weight:800; font-size:0.98rem;">${metrics.required_parking_spaces} spaces</div><div style="font-size:0.67rem; color:var(--muted);">~${metrics.est_vehicle_movements_per_day} veh/day (TfNSW)</div></div>
        <div class="kpi" style="padding:7px 10px;"><div class="kpi-label">Est. Disturbed Area</div><div style="font-weight:800; font-size:0.98rem;">${metrics.estimated_disturbed_m2 ?? "—"} m²</div><div style="font-size:0.67rem; color:var(--muted);">Proposed works + driveway</div></div>
      </div>

      <div class="table-scroll">
        <table class="data-table" style="font-size:0.77rem;">
          <thead><tr><th>Building &amp; Materials</th><th>DA Status</th><th>Beds</th><th>Footprint</th><th>GFA</th><th>Height</th><th>Setbacks (F · S · R)</th><th></th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
  `;
}

export function createBuildingScheduleController(hooks) {
  function applySiteMetricsToSeeForm(forceOverwrite = false) {
    const assessment = hooks.getAssessment();
    const spatial = hooks.getSpatial();
    if (!assessment) return;
    const metrics = computeUnifiedSiteMetrics(assessment, spatial);
    if (!metrics.da_buildings.length) {
      if (forceOverwrite) {
        showToast("Place at least one Proposed or Change-of-Use building on the Shared Site Base Map first.", "warn", 3000);
      }
      return;
    }
    if (!forceOverwrite && assessment.see_map_synced_once) {
      // Even after initial sync, always fill any blank setbacks from live map geometry
      const fillBlank = (id, val) => {
        const el = document.getElementById(id);
        if (el && (el.value === "" || el.value == null) && val != null && val !== "") el.value = val;
      };
      fillBlank("seeSetbackFront", metrics.min_front_setback_m);
      fillBlank("seeSetbackSide", metrics.min_side_setback_m);
      fillBlank("seeSetbackRear", metrics.min_rear_setback_m);
      return;
    }

    const setEl = (id, val) => {
      const el = document.getElementById(id);
      if (el && val != null && val !== "") el.value = val;
    };

    setEl("seeGfa", Math.round(metrics.total_da_gfa_m2));
    if (metrics.max_height_m != null) setEl("seeHeight", metrics.max_height_m);
    if (metrics.max_storeys != null) setEl("seeStoreys", metrics.max_storeys);
    if (metrics.min_front_setback_m != null) setEl("seeSetbackFront", metrics.min_front_setback_m);
    if (metrics.min_side_setback_m != null) setEl("seeSetbackSide", metrics.min_side_setback_m);
    if (metrics.min_rear_setback_m != null) setEl("seeSetbackRear", metrics.min_rear_setback_m);
    if (metrics.road_info?.roadClass) setEl("seeRoadClass", metrics.road_info.roadClass);
    if (metrics.required_parking_spaces > 0) setEl("seeParking", metrics.required_parking_spaces);
    if (metrics.est_vehicle_movements_per_day > 0) setEl("seeTraffic", metrics.est_vehicle_movements_per_day);
    if (metrics.estimated_disturbed_m2 != null) setEl("seeDisturbed", metrics.estimated_disturbed_m2);
    if (metrics.materials_summary) setEl("seeMaterials", metrics.materials_summary);
    if (metrics.existing_structures_summary) setEl("seeExisting", metrics.existing_structures_summary);
    if (metrics.max_cabin_guests > 0) {
      setEl(
        "seeStaffGuests",
        `Max ${metrics.max_cabin_guests} overnight guests across ${metrics.da_buildings.filter((b) => b.feature_type === "tourist_cabin").length} farm-stay cabin(s)`,
      );
    }
    const wfChk = document.getElementById("seeWaterfront40");
    if (wfChk && metrics.works_within_40m_waterfront) wfChk.checked = true;

    if (metrics.inferred_dev_types.length) {
      const infSet = new Set(metrics.inferred_dev_types);
      document.querySelectorAll(".see-devtype-chk").forEach((chk) => {
        if (forceOverwrite) chk.checked = infSet.has(chk.value);
        else if (infSet.has(chk.value)) chk.checked = true;
      });
      hooks.syncSeeDevTypePriorityFromCheckboxes();
    }
    if (metrics.inferred_custom_dev_types) {
      setEl("seeCustomDevTypes", metrics.inferred_custom_dev_types);
    }

    assessment.see_map_synced_once = true;
    hooks.syncStateFromForm();
    if (forceOverwrite) {
      showToast(
        `Synced SEE from Base Map: ${metrics.total_da_gfa_m2} m² DA GFA, ${metrics.max_height_m} m max height, ${metrics.required_parking_spaces} parking spaces, ~${metrics.est_vehicle_movements_per_day} veh/day.`,
        "pass",
        3600,
      );
    }
  }

  function applySiteMetricsToOssmForm() {
    const assessment = hooks.getAssessment();
    const spatial = hooks.getSpatial();
    if (!assessment) return;
    const metrics = computeUnifiedSiteMetrics(assessment, spatial);
    if (!metrics.ossm_sources_preview.length) {
      showToast("Place habitable buildings (Dwelling, Cabins, Food Shed) on the Shared Site Base Map first.", "warn", 3000);
      return;
    }
    assessment.wastewater_sources = metrics.ossm_sources_preview.map((s) => ({ ...s }));
    assessment.grease_arrestor_required = Boolean(metrics.ossm_grease_required);
    const gChk = document.getElementById("mGreaseReq");
    if (gChk) gChk.checked = assessment.grease_arrestor_required;

    const types = new Set(metrics.ossm_sources_preview.map((s) => s.source_type));
    const catSel = document.getElementById("mDevCategory");
    if (catSel) {
      if (types.size > 1 && types.has("food_processing_commercial")) catSel.value = "mixed_farm_development";
      else if (types.has("agritourism_cabin")) catSel.value = "agritourism_cabins";
      else if (types.has("food_processing_commercial")) catSel.value = "food_processing_commercial";
      else if (types.has("secondary_dwelling") || metrics.ossm_sources_preview.filter((s) => s.source_type === "dwelling").length >= 2)
        catSel.value = "dual_occupancy";
      else catSel.value = "single_dwelling";
    }

    const pinSetbacks = computePinSetbacksMeters(assessment.field_pins || [], spatial);
    if (pinSetbacks?.boundary_m != null) document.getElementById("fDistBound").value = pinSetbacks.boundary_m;
    if (pinSetbacks?.watercourse_m != null) document.getElementById("fDistWater").value = pinSetbacks.watercourse_m;

    hooks.renderSourcesEditor();
    hooks.syncStateFromForm();
    showToast(
      `Synced ${metrics.ossm_sources_preview.length} wastewater source(s) from Base Map${metrics.ossm_grease_required ? " (+ Grease Arrestor ON)" : ""} — OSmodel recalculated.`,
      "pass",
      3400,
    );
  }

  function renderSiteBuildingSchedules() {
    const assessment = hooks.getAssessment();
    const spatial = hooks.getSpatial();
    if (!assessment) return;
    const metrics = computeUnifiedSiteMetrics(assessment, spatial);
    const targets = [
      { id: "baseBuildingScheduleBox", mode: "base" },
      { id: "seeBuildingScheduleBox", mode: "see" },
    ];
    for (const t of targets) {
      const el = document.getElementById(t.id);
      if (!el) continue;
      el.innerHTML = renderBuildingScheduleCardHtml(metrics, t.mode);
      el.querySelectorAll("[data-edit-bldg-pin]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.editBldgPin);
          const p = assessment?.field_pins?.[idx];
          const ll = p ? hooks.getPinLatLng(p) : null;
          if (t.mode !== "base") hooks.switchTab("panel-setup-base");
          setTimeout(() => {
            const wbMap = hooks.getWbMap();
            if (ll && wbMap) {
              wbMap.invalidateSize();
              wbMap.setView(ll, Math.max(wbMap.getZoom(), 18), { animate: true });
            }
            document.querySelector(`[data-edit-pin="${idx}"]`)?.click();
          }, t.mode !== "base" ? 140 : 20);
        });
      });
      el.querySelector("[data-quick-sync-see]")?.addEventListener("click", () => {
        applySiteMetricsToSeeForm(true);
        hooks.switchTab("panel-see-plan");
      });
    }
  }

  function syncMapSetbacksToSeeForm(showNotice = false) {
    const assessment = hooks.getAssessment();
    const spatial = hooks.getSpatial();
    if (!assessment) return;
    const metrics = computeUnifiedSiteMetrics(assessment, spatial);
    if (!metrics.da_buildings.length) return;
    const setEl = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val != null && val !== "" ? val : "";
    };
    setEl("seeSetbackFront", metrics.min_front_setback_m);
    setEl("seeSetbackSide", metrics.min_side_setback_m);
    setEl("seeSetbackRear", metrics.min_rear_setback_m);
    if (metrics.road_info?.roadClass) setEl("seeRoadClass", metrics.road_info.roadClass);
    if (metrics.estimated_disturbed_m2 != null) setEl("seeDisturbed", metrics.estimated_disturbed_m2);
    hooks.syncStateFromForm();
    if (showNotice) {
      showToast(
        `SEE setbacks updated from Base Map — Front: ${metrics.min_front_setback_m ?? "—"} m · Side: ${metrics.min_side_setback_m ?? "—"} m · Rear: ${metrics.min_rear_setback_m ?? "—"} m.`,
        "pass",
        3400,
      );
    }
  }

  document.getElementById("btnSyncSeeFromMap")?.addEventListener("click", () => applySiteMetricsToSeeForm(true));
  document.getElementById("btnSyncOssmFromMap")?.addEventListener("click", applySiteMetricsToOssmForm);

  return {
    renderSiteBuildingSchedules,
    applySiteMetricsToSeeForm,
    applySiteMetricsToOssmForm,
    syncMapSetbacksToSeeForm,
  };
}
