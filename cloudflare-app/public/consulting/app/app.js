import {
  auditLismoreComplianceJS,
  computePinSetbacksMeters,
  loadLismoreDatasets,
  renderCadLayoutSvg,
  runLismoreModelJS,
  wgs84ToMga56,
} from "./lismore-engine.js?v=28";
import {
  BUILDING_DEFAULT_DIMS,
  DEFAULT_PIN_LAYERS,
  MAP_DRAWING_SPECS,
  PIN_FEATURE_SPECS,
  computeCustomBoundsViewport,
  computePbpSwsVolumeL,
  computePinMapViewport,
  computeWastewaterDetailViewport,
  computeWholeLotViewport,
  getEffectiveLayersForItem,
  itemMatchesReportFilter,
  renderAwtsCrossSectionSvg,
  renderBoreholeProfileSvg,
  renderCompostingCrossSectionSvg,
  renderCustomPlanViewSvg,
  renderEtaCrossSectionSvg,
  renderGisPinDetailMapSvg,
  renderGisSiteMapSvg,
  renderGreaseArrestorCrossSectionSvg,
  renderPinMarkerSvg,
  renderReedBedCrossSectionSvg,
  renderSdiCrossSectionSvg,
  renderSepticCrossSectionSvg,
  renderSizingAndWaterBalanceSvg,
  renderSprayCrossSectionSvg,
  renderTreatmentTrainSvg,
  renderWastewaterDetailPlanSvg,
} from "./diagrams.js?v=38";
import {
  deleteOfflineDraft,
  deleteOfflinePhoto,
  getDraftKey,
  getLastOfflineDraft,
  getOfflineDraft,
  listAllUnsyncedPhotos,
  listOfflineDrafts,
  listOfflinePhotos,
  markOfflinePhotoSynced,
  rekeyOfflinePhotos,
  saveOfflineDraft,
  saveOfflinePhoto,
} from "./offline-store.js";
import {
  ensureSpecialistState,
  hydrateSpecialistTabsFromState,
  initSpecialistReports,
  refreshAllSpecialistPreviews,
  renderSeeLiveComplianceMatrix,
  syncSpecialistTabsToState,
} from "./specialist-reports.js?v=32";
import {
  buildMapContextForAi,
  buildQuestionnairePayloadForAi,
  closeQuestionnaireModal,
  ensureQuestionnaireState,
  initQuestionnaires,
  updateAllQuestionnaireBadges,
} from "./questionnaires.js?v=2";
import {
  BUILDING_PIN_TYPES,
  CHANGE_OF_USE_LABELS,
  DA_STATUS_LABELS,
  computeUnifiedSiteMetrics,
  resolveBuildingMeta,
} from "./site-sync.js?v=1";
import {
  closeAiReviewModal,
  closeSavedClarificationsModal,
  ensureAiClarificationsState,
  openSavedClarificationsModal,
  runAiPreDraftReviewAndConfirm,
  updateAllClarificationBadges,
} from "./ai-review.js?v=2";

// ============================================================================
// STATE & OFFLINE LOCAL MIRROR
// ============================================================================
const STORAGE_KEY = "ftf_ossm_draft_v1";

let rules = null;
let climate = null;
let activeJobId = null;
let assessment = null;
let spatial = null;
let lastModel = null;
let lastAudit = null;
let compiledArtifacts = null; // { docxBlob, dxfBlob, auditBlob, slug }
let compiledSeeArtifact = null; // { docxBlob, slug }
let localPhotos = []; // [{ id, caption, ext, bytes: ArrayBuffer, previewUrl }]
let vaultFiles = []; // Shared File objects uploaded for this job (readable by BOTH OSSM & SEE!)
let r2JobFiles = [];
let pendingAiExtract = null;
let uploadedDocsSummary = "";
let dashboardJobsCache = [];
let isDirty = false;
let lastSavedAt = null;

let wbMap = null;
let wbBaseLayer = null;
let wbBaseRefLayer = null;
let wbCadastreLayer = null;
let wbRoadsLayer = null;
let wbContoursLayer = null;
let wbWaterLayer = null;
let wbDrawingsLayer = null;
let wbFootprintsLayer = null;
let wbRotateHandleLayer = null;
let wbBoundaryEditLayer = null;
let wbPinsLayer = null;
let wbMeasureLayer = null;
let wbParcelBounds = null;
let wbNeedsFitLot = false;
let activeBasemap = localStorage.getItem("ftf_basemap") || "satellite";
let activeMapScope = "base"; // "base" | "see" | "ossm" | "secp" | "vmp" | "kpom"
let activeMapReportFilter = "common";
let activeMediaScope = "see"; // "see" | "ossm" | "secp" | "vmp" | "kpom"
let drawMode = null; // { kind: "polyline"|"polygon"|"dimension", subtype: string, points: [lat, lng][] }
let editingDrawingId = null;
let editingPlanViewIdx = null;
let measureModeActive = false;
let measurePoints = [];
let boundaryEditMode = false;
let boundaryEditRings = null;
let selectedRotPinIdx = null;
const aerialBackdropCache = new Map();
let pinMapPreviewSeq = 0;

// ============================================================================
// NON-BLOCKING TOASTS, STYLED CONFIRM MODAL, LIGHTBOX & SAVE STATE UI
// ============================================================================
function showToast(message, variant = "info", durationMs = 3600) {
  const stack = document.getElementById("toastStack");
  if (!stack) return;
  const item = document.createElement("div");
  item.className = `toast-item ${variant}`;
  item.textContent = message;
  stack.appendChild(item);
  setTimeout(() => {
    item.style.opacity = "0";
    item.style.transition = "opacity 0.2s ease";
    setTimeout(() => item.remove(), 220);
  }, durationMs);
}

function showConfirmDialog(title, body, okLabel = "Confirm") {
  return new Promise((resolve) => {
    const modal = document.getElementById("confirmModal");
    if (!modal) return resolve(window.confirm(`${title}\n\n${body}`));
    document.getElementById("confirmModalTitle").textContent = title;
    document.getElementById("confirmModalBody").textContent = body;
    const okBtn = document.getElementById("btnConfirmOk");
    const cancelBtn = document.getElementById("btnConfirmCancel");
    okBtn.textContent = okLabel;
    modal.classList.add("open");

    const cleanup = (result) => {
      modal.classList.remove("open");
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      modal.removeEventListener("click", onBackdrop);
      resolve(result);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onBackdrop = (e) => { if (e.target === modal) cleanup(false); };
    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
    modal.addEventListener("click", onBackdrop);
  });
}

function updateSaveStateUi() {
  const btn = document.getElementById("btnSaveJob");
  const meta = document.getElementById("saveStateMeta");
  if (btn && !btn.disabled) {
    btn.innerHTML = isDirty ? `<span class="save-dot"></span>Save Job to D1` : "Save Job to D1";
  }
  if (meta) {
    if (isDirty) {
      meta.textContent = "Unsaved edits";
    } else if (lastSavedAt) {
      meta.textContent = `Saved ${lastSavedAt}`;
    } else {
      meta.textContent = "";
    }
  }
}

function markDirty() {
  isDirty = true;
  updateSaveStateUi();
}

function markSaved() {
  isDirty = false;
  lastSavedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  updateSaveStateUi();
}

// Drawing Zoom Lightbox (click any .drawing-frame to inspect SVG at full resolution)
function openDrawingLightbox(frameEl) {
  const svg = frameEl?.querySelector("svg");
  const modal = document.getElementById("drawingLightbox");
  const canvas = document.getElementById("lightboxCanvas");
  const titleEl = document.getElementById("lightboxTitle");
  if (!svg || !modal || !canvas) return;
  titleEl.textContent = frameEl.dataset.zoomTitle || "Engineering Drawing Preview";
  canvas.innerHTML = svg.outerHTML;
  modal.classList.add("open");
}

function openSvgLightbox(title, svgMarkup) {
  const modal = document.getElementById("drawingLightbox");
  const canvas = document.getElementById("lightboxCanvas");
  const titleEl = document.getElementById("lightboxTitle");
  if (!svgMarkup || !modal || !canvas) return;
  titleEl.textContent = title || "Engineering Drawing Preview";
  canvas.innerHTML = svgMarkup;
  modal.classList.add("open");
}

function closeDrawingLightbox() {
  document.getElementById("drawingLightbox")?.classList.remove("open");
}

document.getElementById("btnCloseLightbox")?.addEventListener("click", closeDrawingLightbox);
document.getElementById("drawingLightbox")?.addEventListener("click", (e) => {
  if (e.target.id === "drawingLightbox") closeDrawingLightbox();
});
document.addEventListener("click", (e) => {
  const frame = e.target.closest(".drawing-frame");
  if (frame && frame.querySelector("svg")) {
    openDrawingLightbox(frame);
  }
});

// Global Keyboard Shortcuts: Escape closes modals/drawers/expanded map; Ctrl+S / Cmd+S saves active job to D1
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeDrawingLightbox();
    closeQuestionnaireModal();
    closeAiReviewModal({ proceed: false });
    closeSavedClarificationsModal();
    closeMobileDrawer();
    document.getElementById("newJobModal")?.classList.remove("open");
    document.getElementById("ragQaModal")?.classList.remove("open");
    const mapCard = document.getElementById("mapStudioCard");
    if (mapCard?.classList.contains("map-expanded")) {
      mapCard.classList.remove("map-expanded");
      const btn = document.getElementById("btnMapExpand");
      if (btn) btn.textContent = "⛶ Expand";
      setTimeout(() => wbMap?.invalidateSize(), 60);
    }
    if (measureModeActive || drawMode || boundaryEditMode || document.getElementById("pinTypeSelect")?.value) {
      exitMapInteractiveModes();
    }
    const pvPanel = document.getElementById("planViewCapturePanel");
    if (pvPanel) pvPanel.style.display = "none";
    editingPlanViewIdx = null;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    saveActiveJobToD1();
  }
});

// Mobile Drawer Controls
function openMobileDrawer() {
  document.getElementById("wsSidebar")?.classList.add("drawer-open");
  document.getElementById("wsDrawerBackdrop")?.classList.add("open");
}
function closeMobileDrawer() {
  document.getElementById("wsSidebar")?.classList.remove("drawer-open");
  document.getElementById("wsDrawerBackdrop")?.classList.remove("open");
}
document.getElementById("btnMobileMenu")?.addEventListener("click", openMobileDrawer);
document.getElementById("btnCloseDrawer")?.addEventListener("click", closeMobileDrawer);
document.getElementById("wsDrawerBackdrop")?.addEventListener("click", closeMobileDrawer);

// Pyodide Web Worker
let pyWorker = null;
let pyReqSeq = 0;
const pyPending = new Map();

function getPyWorker() {
  if (!pyWorker) {
    pyWorker = new Worker("/consulting/app/pyodide-worker.js?v=30");
    pyWorker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === "status") {
        document.getElementById("pyBadge").textContent = "Pyodide: Loading...";
        logExport(msg.message);
        return;
      }
      if (msg.type === "ready") {
        document.getElementById("pyBadge").textContent = "Pyodide: Ready (WASM)";
        document.getElementById("pyBadge").className = "badge badge-pass";
        return;
      }
      const p = pyPending.get(msg.id);
      if (p) {
        pyPending.delete(msg.id);
        if (msg.ok) p.resolve(msg.result);
        else p.reject(new Error(msg.error));
      }
    };
  }
  return pyWorker;
}

function callPyWorker(action, payload = {}) {
  const id = ++pyReqSeq;
  return new Promise((resolve, reject) => {
    pyPending.set(id, { resolve, reject });
    getPyWorker().postMessage({ id, action, payload });
  });
}

function logExport(text) {
  const el = document.getElementById("exportLog");
  el.textContent = `[${new Date().toLocaleTimeString()}] ${text}`;
}

// ============================================================================
// THEME (LIGHT / DARK MODE), SIDEBAR NAVIGATION & SCOPE-DRIVEN WORKFLOWS
// ============================================================================
function syncThemeButton() {
  const btn = document.getElementById("btnThemeToggle");
  if (!btn) return;
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  btn.textContent = isDark ? "☀ Light" : "🌙 Dark";
}

document.getElementById("btnThemeToggle")?.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("ftf_theme", next);
  syncThemeButton();
});

const SCOPE_KEYS = ["ossm", "see", "secp", "vmp", "kpom", "rfi"];
const SCOPE_META = {
  ossm: { btnId: "scopeBtnOssm", navId: "navTabOssm", label: "OSSM", badge: "OSSM (s68)", cls: "badge-info" },
  see: { btnId: "scopeBtnSee", navId: "navTabSee", label: "SEE", badge: "SEE (DA)", cls: "badge-pass" },
  secp: { btnId: "scopeBtnSecp", navId: "navTabSecp", label: "SECP", badge: "SECP", cls: "badge-info" },
  vmp: { btnId: "scopeBtnVmp", navId: "navTabVmp", label: "VMP", badge: "VMP", cls: "badge-pass" },
  kpom: { btnId: "scopeBtnKpom", navId: "navTabKpom", label: "KPoM", badge: "KPoM", cls: "badge-warn" },
  rfi: { btnId: "scopeBtnRfi", navId: "navTabRfi", label: "RFI", badge: "Council RFI", cls: "badge-warn" },
};

function getScope() {
  const d = assessment?.deliverables || {};
  return {
    ossm: d.ossm !== undefined ? Boolean(d.ossm) : true,
    see: d.see !== undefined ? Boolean(d.see) : true,
    secp: Boolean(d.secp),
    vmp: Boolean(d.vmp),
    kpom: Boolean(d.kpom),
    rfi: Boolean(d.rfi),
  };
}

function applyScopeVisibility() {
  const sc = getScope();
  const badges = [];
  for (const key of SCOPE_KEYS) {
    const meta = SCOPE_META[key];
    const on = Boolean(sc[key]);
    const btn = document.getElementById(meta.btnId);
    if (btn) {
      btn.classList.toggle("on", on);
      btn.textContent = on ? `✓ ${meta.label}` : `+ ${meta.label}`;
    }
    const navEl = document.getElementById(meta.navId);
    if (navEl) navEl.style.display = on ? "flex" : "none";
    if (on) badges.push(`<span class="badge ${meta.cls}">${meta.badge}</span>`);
  }

  ["kpiFlowWrap", "kpiLaaWrap", "kpiRbWrap"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = sc.ossm ? "block" : "none";
  });

  const scopeBadges = document.getElementById("ribbonScopeBadges");
  if (scopeBadges) scopeBadges.innerHTML = badges.join("");

  const btnStartFirst = document.getElementById("btnStartFirstReport");
  if (btnStartFirst) {
    const order = ["see", "ossm", "secp", "vmp", "kpom", "rfi"];
    const firstActive = order.find((k) => sc[k]) || "see";
    btnStartFirst.textContent = `Start ${SCOPE_META[firstActive].badge} Workflow →`;
  }
  renderAutoRecommendedReports();
}

const SUBTAB_PARENTS = {
  "panel-setup-property": "panel-hub",
  "panel-setup-scope": "panel-hub",
  "panel-setup-base": "panel-hub",
  "panel-see-plan": "panel-report-see",
  "panel-see-controls": "panel-report-see",
  "panel-see-map": "panel-report-see",
  "panel-see-media": "panel-report-see",
  "panel-see-matrix": "panel-report-see",
  "panel-see-export": "panel-report-see",
  "panel-ossm-soil": "panel-report-ossm",
  "panel-ossm-model": "panel-report-ossm",
  "panel-ossm-map": "panel-report-ossm",
  "panel-ossm-media": "panel-report-ossm",
  "panel-ossm-ai": "panel-report-ossm",
  "panel-ossm-export": "panel-report-ossm",
  "panel-secp-inputs": "panel-report-secp",
  "panel-secp-map": "panel-report-secp",
  "panel-secp-media": "panel-report-secp",
  "panel-secp-export": "panel-report-secp",
  "panel-vmp-inputs": "panel-report-vmp",
  "panel-vmp-map": "panel-report-vmp",
  "panel-vmp-media": "panel-report-vmp",
  "panel-vmp-export": "panel-report-vmp",
  "panel-kpom-inputs": "panel-report-kpom",
  "panel-kpom-map": "panel-report-kpom",
  "panel-kpom-media": "panel-report-kpom",
  "panel-kpom-export": "panel-report-kpom",
  "panel-rfi-edit": "panel-report-rfi",
  "panel-rfi-export": "panel-report-rfi",
};

const MAP_STEP_SLOTS = {
  "panel-setup-base": { scope: "base", slotId: "mapSlotBase" },
  "panel-see-map": { scope: "see", slotId: "mapSlotSee" },
  "panel-ossm-map": { scope: "ossm", slotId: "mapSlotOssm" },
  "panel-secp-map": { scope: "secp", slotId: "mapSlotSecp" },
  "panel-vmp-map": { scope: "vmp", slotId: "mapSlotVmp" },
  "panel-kpom-map": { scope: "kpom", slotId: "mapSlotKpom" },
};

const MEDIA_STEP_SLOTS = {
  "panel-see-media": { scope: "see", slotId: "mediaSlotSee" },
  "panel-ossm-media": { scope: "ossm", slotId: "mediaSlotOssm" },
  "panel-secp-media": { scope: "secp", slotId: "mediaSlotSecp" },
  "panel-vmp-media": { scope: "vmp", slotId: "mediaSlotVmp" },
  "panel-kpom-media": { scope: "kpom", slotId: "mediaSlotKpom" },
};

const MAP_SCOPE_META = {
  base: {
    title: "Shared Site Base Map (Boundary, Public Road, Buildings & Driveway)",
    subtitle: "Inherited cleanly by every report map. Show or draw the public road frontage and place your buildings & driveway once here to auto-fill setbacks, GFA, parking & OSSM loads.",
    palette: ["", "dwelling", "secondary_dwelling", "tourist_cabin", "farm_shed", "commercial_kitchen", "water_tank"],
    lines: ["public_road", "driveway"],
    zones: ["custom_zone"],
    allowDim: false,
    allowCapture: false,
  },
  see: {
    title: "SEE Map Studio — Bushfire (RFS), APZ, Setbacks & DA Plans",
    subtitle: "Inherits your Shared Site Base automatically. Drop RFS tanks, APZ, setback distances & capture custom SEE plan sheets (SEE-GIS-03, 04...).",
    palette: ["", "rfs_water_tank", "rfs_turning_circle", "bio_buffer", "tree", "custom_label", "custom", "dwelling", "tourist_cabin", "farm_shed", "commercial_kitchen"],
    lines: ["public_road", "driveway", "stormwater_pipe", "diversion_swale"],
    zones: ["apz_zone", "bio_buffer_zone", "custom_zone"],
    allowDim: true,
    allowCapture: true,
  },
  ossm: {
    title: "OSSM Map Studio — Wastewater Treatment, Disposal & Boreholes",
    subtitle: "Inherits your Shared Site Base automatically. Drop tanks, reed beds, ETA/reserve LAA, boreholes, effluent pipes & capture custom OSSM sheets.",
    palette: ["", "septic_tank", "awts", "composting_toilet", "grease_arrestor", "reed_bed", "distribution_box", "pump_well", "eta_bed", "reserve_laa", "borehole", "swale", "water_tank", "custom_label"],
    lines: ["effluent_pipe", "diversion_swale"],
    zones: ["custom_zone"],
    allowDim: true,
    allowCapture: true,
  },
  secp: {
    title: "SECP / SWMP Map Studio — NSW Blue Book Erosion & Sediment Controls",
    subtitle: "Inherits your Shared Site Base automatically. Draw silt fences (SD 6-8), clean-water swales, earthworks zones & capture custom SECP sheets.",
    palette: ["", "sediment_fence", "diversion_bank", "stabilised_entry", "stockpile", "sediment_basin", "concrete_washout", "swale", "custom_label"],
    lines: ["silt_fence", "diversion_swale", "stormwater_pipe"],
    zones: ["earthworks_zone", "custom_zone"],
    allowDim: true,
    allowCapture: true,
  },
  vmp: {
    title: "VMP Map Studio — Native Restoration Zones & Ch. 11 Bio-Buffers",
    subtitle: "Inherits your Shared Site Base automatically. Draw VMP management zones, biological buffers, photopoints & capture custom VMP sheets.",
    palette: ["", "vmp_zone", "bio_buffer", "photopoint", "tree", "custom_label"],
    lines: ["koala_fence", "diversion_swale"],
    zones: ["vmp_zone", "bio_buffer_zone", "custom_zone"],
    allowDim: true,
    allowCapture: true,
  },
  kpom: {
    title: "KPoM Map Studio — Preferred Koala Food Trees (PKFT) & Offsets",
    subtitle: "Inherits your Shared Site Base automatically. Plot surveyed PKFTs, offset planting zones, koala-safe fencing & capture custom KPoM sheets.",
    palette: ["", "koala_food_tree", "photopoint", "tree", "custom_label"],
    lines: ["koala_fence"],
    zones: ["koala_offset_zone", "custom_zone"],
    allowDim: true,
    allowCapture: true,
  },
};

function mountMapStudio(scope, slotId) {
  const card = document.getElementById("mapStudioCard");
  const slot = document.getElementById(slotId);
  if (!card || !slot) return;
  if (card.parentElement !== slot) {
    slot.appendChild(card);
  }
  activeMapScope = MAP_SCOPE_META[scope] ? scope : "base";
  const meta = MAP_SCOPE_META[activeMapScope];
  const showAll = Boolean(document.getElementById("chkShowAllReportItems")?.checked);
  activeMapReportFilter = showAll ? "all" : (activeMapScope === "base" ? "common" : activeMapScope);

  const titleEl = document.getElementById("mapStudioTitle");
  const subEl = document.getElementById("mapStudioSubtitle");
  if (titleEl) titleEl.textContent = meta.title;
  if (subEl) subEl.textContent = meta.subtitle;

  const lineSel = document.getElementById("drawLineTypeSelect");
  if (lineSel) {
    let firstValid = null;
    Array.from(lineSel.options).forEach((opt) => {
      const ok = meta.lines.includes(opt.value);
      opt.hidden = !ok;
      opt.disabled = !ok;
      if (ok && !firstValid) firstValid = opt.value;
    });
    if (firstValid && !meta.lines.includes(lineSel.value)) lineSel.value = firstValid;
  }
  const zoneSel = document.getElementById("drawZoneTypeSelect");
  const zoneBtn = document.getElementById("btnDrawZone");
  if (zoneSel) {
    let firstValid = null;
    Array.from(zoneSel.options).forEach((opt) => {
      const ok = meta.zones.includes(opt.value);
      opt.hidden = !ok;
      opt.disabled = !ok;
      if (ok && !firstValid) firstValid = opt.value;
    });
    if (firstValid && !meta.zones.includes(zoneSel.value)) zoneSel.value = firstValid;
    const hideZone = activeMapScope === "base";
    zoneSel.style.display = hideZone ? "none" : "";
    if (zoneBtn) zoneBtn.style.display = hideZone ? "none" : "";
  }
  const dimBtn = document.getElementById("btnDrawDim");
  const capBtn = document.getElementById("btnCapturePlanView");
  const pvPanel = document.getElementById("planViewCapturePanel");
  if (dimBtn) dimBtn.style.display = meta.allowDim ? "" : "none";
  if (capBtn) capBtn.style.display = meta.allowCapture ? "" : "none";
  if (!meta.allowCapture && pvPanel) pvPanel.style.display = "none";

  const pinSel = document.getElementById("pinTypeSelect");
  if (pinSel && pinSel.value && !meta.palette.includes(pinSel.value)) {
    pinSel.value = "";
  }
  if (drawMode) setDrawMode(null);

  renderPinPalette();
  renderMapPins();
  renderDrawingsOnMap();
  renderCustomPlanSheetsList();
  updatePinModeUi();

  if (wbMap) {
    setTimeout(() => {
      wbMap.invalidateSize({ animate: false, pan: false });
      fitMapToParcelIfVisible();
    }, 70);
  }
}

const MEDIA_SCOPE_META = {
  see: { heading: "SEE Field Observations & Voice Dictation", sub: "Notes saved for your Statement of Environmental Effects (sightlines, buffers, neighbourhood character).", photoHeading: "SEE Site Photographs (Embedded in SEE .DOCX)", showExisting: true },
  ossm: { heading: "OSSM Field Notes & Soil Pit Observations", sub: "Notes saved for your Section 68 OSSM report (boreholes, drainage, existing septic condition).", photoHeading: "OSSM Site & Soil Pit Photographs (Embedded in OSSM .DOCX)", showExisting: true },
  secp: { heading: "SECP / Erosion Field Notes", sub: "Notes saved for your Soil & Erosion Control Plan (slopes, drainage paths, dispersive soils).", photoHeading: "SECP Site Photographs (Embedded in SECP .DOCX)", showExisting: false },
  vmp: { heading: "VMP Vegetation & Weed Survey Notes", sub: "Notes saved for your Vegetation Management Plan (native species, weed cover, riparian condition).", photoHeading: "VMP Photopoints & Site Photos (Embedded in VMP .DOCX)", showExisting: false },
  kpom: { heading: "KPoM Koala Habitat & Tree Inspection Notes", sub: "Notes saved for your Koala Plan of Management (PKFT condition, scats/scratches, corridors).", photoHeading: "KPoM Habitat & PKFT Photos (Embedded in KPoM .DOCX)", showExisting: false },
};

function saveActiveReportFieldNotes() {
  if (!assessment) return;
  const ta = document.getElementById("fVoiceTranscript");
  if (!ta) return;
  assessment.report_field_notes = assessment.report_field_notes || {};
  assessment.report_field_notes[activeMediaScope] = ta.value;
  if (activeMediaScope === "ossm" && assessment.site_eval) {
    assessment.site_eval.voice_transcript = ta.value;
  }
}

function mountMediaStudio(scope, slotId) {
  saveActiveReportFieldNotes();
  const card = document.getElementById("reportMediaCard");
  const slot = document.getElementById(slotId);
  if (!card || !slot) return;
  if (card.parentElement !== slot) {
    slot.appendChild(card);
  }
  activeMediaScope = MEDIA_SCOPE_META[scope] ? scope : "see";
  const meta = MEDIA_SCOPE_META[activeMediaScope];
  const h1 = document.getElementById("mediaNotesHeading");
  const s1 = document.getElementById("mediaNotesSub");
  const h2 = document.getElementById("mediaPhotosHeading");
  const exWrap = document.getElementById("existingSystemNotesWrap");
  if (h1) h1.textContent = meta.heading;
  if (s1) s1.textContent = meta.sub;
  if (h2) h2.textContent = meta.photoHeading;
  if (exWrap) exWrap.style.display = meta.showExisting ? "" : "none";

  const ta = document.getElementById("fVoiceTranscript");
  if (ta && assessment) {
    assessment.report_field_notes = assessment.report_field_notes || {};
    ta.value = assessment.report_field_notes[activeMediaScope] || "";
  }
  renderLocalPhotos();
}

function activateMountedStudiosForSubpanel(subpanelId) {
  if (MAP_STEP_SLOTS[subpanelId]) {
    const { scope, slotId } = MAP_STEP_SLOTS[subpanelId];
    mountMapStudio(scope, slotId);
  }
  if (MEDIA_STEP_SLOTS[subpanelId]) {
    const { scope, slotId } = MEDIA_STEP_SLOTS[subpanelId];
    mountMediaStudio(scope, slotId);
  }
}

function switchReportSubtab(subpanelId) {
  const parentId = SUBTAB_PARENTS[subpanelId];
  if (!parentId) return;
  const parent = document.getElementById(parentId);
  if (!parent) return;
  parent.querySelectorAll(".report-subpanel").forEach((el) => el.classList.toggle("active", el.id === subpanelId));
  parent.querySelectorAll(".report-subtab-btn").forEach((b) => b.classList.toggle("active", b.dataset.subtab === subpanelId));
  activateMountedStudiosForSubpanel(subpanelId);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function switchTab(panelId) {
  const alias = {
    "tab-dashboard": "panel-dashboard",
    "tab-gis": "panel-setup-property",
    "tab-field": "panel-see-media",
    "panel-field": "panel-see-media",
    "tab-model": "panel-ossm-model",
    "tab-export": "panel-ossm-export",
    "tab-see": "panel-see-plan",
    "panel-secp-diagrams": "panel-secp-export",
    "panel-vmp-diagrams": "panel-vmp-export",
    "panel-kpom-diagrams": "panel-kpom-export",
  };
  const resolved = alias[panelId] || panelId;
  const topTarget = SUBTAB_PARENTS[resolved] || resolved;
  document.querySelectorAll(".ws-nav-item").forEach((b) => b.classList.toggle("active", b.dataset.panel === topTarget));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === topTarget));
  if (SUBTAB_PARENTS[resolved]) {
    switchReportSubtab(resolved);
  } else {
    const activeSub = document.querySelector(`#${topTarget} .report-subpanel.active`);
    if (activeSub?.id) activateMountedStudiosForSubpanel(activeSub.id);
  }
  const activeBtn = document.querySelector(`.ws-nav-item[data-panel="${topTarget}"] .ws-nav-left`);
  const mobLbl = document.getElementById("mobileActiveStepLabel");
  if (mobLbl && activeBtn) {
    mobLbl.textContent = activeBtn.textContent.replace(/^[^\w]+/, "").trim();
  }
  closeMobileDrawer();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function computeRecommendedReports() {
  const sp = spatial || {};
  const zoneRaw = (sp.land_zoning || [])[0] || "";
  const zone = zoneRaw.toUpperCase().split(/[\s—-]/)[0] || "";
  const isRural = ["RU1", "RU2", "RU4", "C2", "C3", "C4", "R5"].includes(zone) || !zone;
  const allDev = getSelectedSeeDevTypes();
  const disturbedM2 = Number(document.getElementById("seeDisturbed")?.value || 450);
  const treesRemoved = Number(document.getElementById("seeTrees")?.value || 0);
  const clearingHa = Number(document.getElementById("seeClearingHa")?.value || 0);
  const adjAg = document.getElementById("seeAdjoiningAg")?.value || "none_pasture";
  const needsOssm = document.getElementById("seeLinkOssm")?.checked !== false;
  const within40m = Boolean(document.getElementById("seeWaterfront40")?.checked);
  const isBfpl = Boolean((sp.bushfire_prone_land || []).length);
  const isSfpp = allDev.some((t) => ["agritourism_farm_stay", "subdivision_rural", "rural_landsharing_community"].includes(t));
  const isKoala = Boolean(sp.in_lismore_ckpom_area || sp.koala_management_area || sp.terrestrial_biodiversity);

  return [
    {
      key: "see",
      title: "📋 Statement of Environmental Effects (SEE)",
      level: "required",
      badgeText: isBfpl && isSfpp ? "Required · Integrated DA (s.100B)" : "Required for DA",
      reason: isBfpl && isSfpp
        ? "Mandatory DA assessment under EP&A Act s.4.15 — Bushfire Prone Land + Farm-Stay/Subdivision triggers NSW RFS s.100B Integrated Development."
        : "Mandatory planning report under EP&A Act s.4.15 addressing Lismore LEP 2012 & DCP 2012.",
    },
    {
      key: "ossm",
      title: "💧 Section 68 OSSM Report & CAD (.DXF)",
      level: needsOssm || isRural ? "required" : "optional",
      badgeText: needsOssm || isRural ? "Required · LEP Cl. 6.9" : "Optional (Reticulated Sewer)",
      reason: needsOssm || isRural
        ? `Unsewered / rural site (${zone || "verify LEP"}) requires concurrent s.68 On-Site Sewage Management sizing & CAD layout.`
        : "Only required if property is not connected to reticulated town sewer.",
    },
    {
      key: "secp",
      title: "🏔 Soil & Erosion Control Plan (SECP / SWMP)",
      level: disturbedM2 >= 2500 ? "required" : disturbedM2 > 0 ? "recommended" : "optional",
      badgeText: disturbedM2 >= 2500 ? "Required · Full SWMP + RUSLE" : "Required · Blue Book ESCP",
      reason: disturbedM2 >= 2500
        ? `Disturbed area ${disturbedM2.toLocaleString("en-AU")} m² ≥ 2,500 m² triggers a full NSW Blue Book SWMP with RUSLE calculations.`
        : `Earthworks (~${disturbedM2.toLocaleString("en-AU")} m²) require a Lismore DCP Ch. 22 / NSW Blue Book ESCP.`,
    },
    {
      key: "vmp",
      title: "🌿 Vegetation Management Plan (VMP)",
      level: (treesRemoved > 0 || clearingHa > 0 || adjAg !== "none_pasture" || within40m) ? "recommended" : "optional",
      badgeText: (treesRemoved > 0 || clearingHa > 0 || adjAg !== "none_pasture" || within40m) ? "Triggered · DCP Ch. 11/14" : "Optional",
      reason: adjAg !== "none_pasture"
        ? `Adjoining ${adjAg.replace(/_/g, " ")} may require a DCP Ch. 11 planted biological buffer (30 m wide) designed in a VMP.`
        : (treesRemoved > 0 || clearingHa > 0 || within40m)
          ? `Native clearing (${treesRemoved} trees / ${clearingHa} ha) or riparian proximity triggers a DCP Ch. 14 VMP.`
          : "Not triggered unless planting a Ch. 11 agricultural buffer, riparian restoration, or clearing offsets.",
    },
    {
      key: "kpom",
      title: "🐨 Koala Plan of Management (KPoM)",
      level: (isKoala && (treesRemoved > 0 || clearingHa > 0)) ? "required" : isKoala ? "recommended" : "optional",
      badgeText: (isKoala && (treesRemoved > 0 || clearingHa > 0)) ? "Triggered · CKPoM / Koala SEPP" : isKoala ? "Recommended · Mapped Habitat" : "Optional",
      reason: isKoala
        ? "Site intersects mapped Koala Habitat / Lismore CKPoM or Terrestrial Biodiversity — confirm PKFT retention & koala-safe safeguards."
        : "Not currently triggered by NSW GIS overlays (enable if preferred koala food trees are impacted).",
    },
    {
      key: "rfi",
      title: "📨 Council RFI Response Letter",
      level: "optional",
      badgeText: "Post-Lodgement Tool",
      reason: "Enable only if Lismore City Council has issued a formal Request for Information (RFI) on an already-lodged DA.",
    },
  ];
}

function renderAutoRecommendedReports() {
  const box = document.getElementById("autoRecommendedReportsBox");
  if (!box || !assessment) return;
  const sc = getScope();
  const recs = computeRecommendedReports();
  box.innerHTML = recs
    .map((r) => {
      const on = Boolean(sc[r.key]);
      const badgeCls = r.level === "required" ? "badge-warn" : r.level === "recommended" ? "badge-info" : "badge-pass";
      const missingReq = r.level === "required" && !on;
      return `
        <div class="rec-report-card${on ? " enabled" : ""}${missingReq ? " required-missing" : ""}">
          <div>
            <div class="rec-report-top">
              <div class="rec-report-title">${r.title}</div>
              <span class="badge ${badgeCls}" style="font-size:0.66rem; flex-shrink:0;">${escHtml(r.badgeText)}</span>
            </div>
            <div class="rec-report-reason" style="margin-top:5px;">${escHtml(r.reason)}</div>
          </div>
          <div class="rec-report-footer">
            <span style="font-size:0.74rem; font-weight:700; color:${on ? "var(--pass-fg)" : "var(--muted)"};">${on ? "✓ Included in Sidebar" : "Disabled"}</span>
            <button type="button" class="btn ${on ? "btn-outline" : "btn-primary"} btn-sm" data-rec-toggle="${r.key}" style="padding:3px 10px; font-size:0.73rem;">${on ? "Turn Off" : "+ Include Report"}</button>
          </div>
        </div>
      `;
    })
    .join("");

  box.querySelectorAll("[data-rec-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.recToggle;
      const cur = getScope();
      const activeCount = SCOPE_KEYS.filter((k) => cur[k]).length;
      if (cur[key] && activeCount <= 1) {
        showToast("Keep at least one active report enabled.", "warn");
        return;
      }
      assessment.deliverables = { ...cur, [key]: !cur[key] };
      applyScopeVisibility();
      syncStateFromForm();
    });
  });
}

document.querySelectorAll(".ws-nav-item[data-panel]").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.panel));
});
document.querySelectorAll(".report-subtab-btn[data-subtab]").forEach((btn) => {
  btn.addEventListener("click", () => switchReportSubtab(btn.dataset.subtab));
});
document.querySelectorAll("[data-goto]").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.goto));
});
document.getElementById("btnStartFirstReport")?.addEventListener("click", () => {
  const sc = getScope();
  const order = ["see", "ossm", "secp", "vmp", "kpom", "rfi"];
  const firstActive = order.find((k) => sc[k]) || "see";
  switchTab(`panel-report-${firstActive}`);
});
document.getElementById("btnApplyRecReports")?.addEventListener("click", () => {
  const recs = computeRecommendedReports();
  const next = {};
  for (const r of recs) {
    next[r.key] = r.level === "required" || r.level === "recommended";
  }
  assessment.deliverables = next;
  applyScopeVisibility();
  syncStateFromForm();
  showToast("Applied recommended Lismore DA report bundle.", "pass", 2400);
});
document.getElementById("btnOpenRagModal")?.addEventListener("click", () => {
  document.getElementById("ragQaModal")?.classList.add("open");
  setTimeout(() => document.getElementById("ragQuestionInput")?.focus(), 80);
});
document.getElementById("btnCloseRagModal")?.addEventListener("click", () => {
  document.getElementById("ragQaModal")?.classList.remove("open");
});
document.getElementById("ragQaModal")?.addEventListener("click", (e) => {
  if (e.target?.id === "ragQaModal") e.target.classList.remove("open");
});
document.getElementById("chkShowAllReportItems")?.addEventListener("change", (e) => {
  activeMapReportFilter = e.target.checked ? "all" : (activeMapScope === "base" ? "common" : activeMapScope);
  renderMapPins();
  renderDrawingsOnMap();
});

document.querySelectorAll(".scope-pill[data-scope-key]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.scopeKey;
    const cur = getScope();
    const activeCount = SCOPE_KEYS.filter((k) => cur[k]).length;
    if (cur[key] && activeCount <= 1) {
      showToast("Keep at least one active report tab enabled.", "warn");
      return;
    }
    assessment.deliverables = { ...cur, [key]: !cur[key] };
    applyScopeVisibility();
    syncStateFromForm();
  });
});

function updateSidebarProgress() {
  const gisBadge = document.getElementById("navGisBadge");
  if (gisBadge) {
    gisBadge.textContent = spatial?.fetched_live ? "GIS ✓" : "GIS";
    document.getElementById("navHub")?.classList.toggle("done", Boolean(spatial?.fetched_live));
  }
  const photoBadge = document.getElementById("navPhotoBadge");
  if (photoBadge) {
    const cnt = localPhotos.length + r2JobFiles.filter((f) => f.kind === "photo").length;
    photoBadge.textContent = `${cnt} photo${cnt === 1 ? "" : "s"}`;
    document.getElementById("navField")?.classList.toggle("done", cnt > 0);
  }
  const bhBadge = document.getElementById("navBhBadge");
  if (bhBadge && assessment) {
    const nBh = (assessment.boreholes || []).length;
    bhBadge.textContent = `${nBh} BH${nBh >= 2 ? " ✓" : ""}`;
    document.getElementById("navOssmSoil")?.classList.toggle("done", nBh >= 2);
  }
  const laaBadge = document.getElementById("navLaaBadge");
  if (laaBadge && lastModel) {
    laaBadge.textContent = `${lastModel.required_laa_m2} m²`;
    document.getElementById("navOssmModel")?.classList.toggle("done", (lastAudit?.departures_from_strategy?.length ?? 1) === 0);
  }
  const zBadge = document.getElementById("navSeeZoneBadge");
  const zRibbon = document.getElementById("ribbonZone");
  const zoneShort = spatial?.land_zoning?.length ? spatial.land_zoning[0].split(" ")[0] : "Fetch GIS";
  if (zBadge) zBadge.textContent = spatial?.land_zoning?.length ? `${zoneShort} ✓` : "LEP";
  if (zRibbon) zRibbon.textContent = zoneShort;
}

async function updateNetBadge() {
  const b = document.getElementById("netBadge");
  if (!b) return;
  const unsyncedPhotos = await listAllUnsyncedPhotos().catch(() => []);
  const pendingCount = unsyncedPhotos.length;
  if (navigator.onLine) {
    b.textContent = pendingCount > 0 ? `Online · Syncing ${pendingCount}...` : "Online · D1/R2";
    b.className = pendingCount > 0 ? "badge badge-info" : "badge badge-pass";
  } else {
    b.textContent = pendingCount > 0 ? `Offline (IndexedDB · ${pendingCount} queued)` : "Offline (IndexedDB)";
    b.className = "badge badge-warn";
  }
}

async function flushOfflineSyncQueue() {
  if (!navigator.onLine) return;
  try {
    const unsynced = await listAllUnsyncedPhotos();
    if (unsynced.length && activeJobId) {
      const curKey = getDraftKey(activeJobId, assessment);
      for (const ph of unsynced) {
        if (ph.draftKey !== curKey) continue;
        try {
          const blob = new Blob([ph.bytes], { type: ph.mimeType || "image/jpeg" });
          const fd = new FormData();
          fd.append("file", blob, `${ph.id}.${ph.ext || "jpg"}`);
          fd.append("kind", "photo");
          fd.append("caption", ph.caption || "Field photo");
          const resp = await fetch(`/consulting/api/jobs/${activeJobId}/files`, { method: "POST", body: fd });
          if (resp.ok) {
            await markOfflinePhotoSynced(ph.id, curKey);
          }
        } catch (_) {}
      }
      loadJobFiles(activeJobId);
    }
  } catch (_) {}
  await updateNetBadge();
}

window.addEventListener("online", async () => {
  await updateNetBadge();
  await flushOfflineSyncQueue();
  refreshDashboard();
});
window.addEventListener("offline", updateNetBadge);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/consulting/sw.js").catch(() => {});
}

// ============================================================================
// DEFAULT ASSESSMENT FACTORY
// ============================================================================
function createBlankAssessment() {
  const today = new Date().toISOString().slice(0, 10);
  return {
    project_ref: `FTF-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
    applicant_name: "New Client",
    site_address: "Lismore NSW 2480",
    lot_number: "1",
    plan_label: "DP100000",
    lga: "Lismore City Council",
    is_multiple_occupancy: false,
    block_size_m2: 10000,
    development_description: "Combined Secondary On-Site Wastewater Treatment and Disposal System",
    development_category: "single_dwelling",
    pin_map_backdrop: "aerial",
    tank_construction: "grahams_concrete",
    reed_bed_construction: "grahams_concrete_cell",
    awts_model: "taylex_abs",
    eta_design_style: "lcc_design_2_arch",
    deliverables: { ossm: true, see: true },
    project_brief: "",
    wastewater_sources: [],
    grease_arrestor_required: false,
    grease_arrestor_capacity_l: null,
    surge_balance_tank_l: null,
    custom_narratives: null,
    bedrooms: 3,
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
      assessment_date: today,
      recent_weather: "Intermittent showers",
      existing_system_notes: "",
      existing_vegetation: "Mixed native shrubs, scattered trees and grass cover",
      slope_pct: 7.0,
      slope_range_text: "5–7%",
      landform: "linear_planar",
      landform_notes: "Linear planar slope across proposed disposal area",
      aspect: "North-East",
      exposure: "high",
      boulders_rocks: "None encountered",
      boulders_limiting: false,
      flooding_potential: "None (above 1:20 and 1:100 year flood levels)",
      below_1_in_20_flood: false,
      below_1_in_100_flood: false,
      site_drainage: "Good; no channelled runoff or wetness observed",
      surface_dampness: false,
      waterlogging_vegetation: "No sign of sedges or bullrushes",
      waterlogging_present: false,
      surface_condition: "Grassed; no cracking or ponding",
      surface_cracking_or_bare: false,
      fill_notes: "None",
      contains_fill: false,
      erosion_notes: "No rills, slips, or cracks observed",
      erosion_present: false,
      depth_to_water_table_m: 3.0,
      run_on_diversion_proposed: "Construct upslope run-on diversion swale above reed bed and ETA bed",
      run_off_control_proposed: "Plant double row of Lomandra hystrix (1.0 m offset) downslope of ETA bed",
      reserve_laa_available: true,
      dist_perennial_watercourse_m: 150,
      dist_gully_m: 45,
      dist_domestic_bore_m: 300,
      dist_property_boundary_m: 25,
      boundary_is_downgradient: true,
      dist_dwelling_m: 16,
      septic_to_dwelling_m: 4.5,
      dist_nearest_small_tree_m: 6,
    },
    boreholes: [
      {
        borehole_id: "BH1 (Upper LAA)",
        bolus_ribbon_mm: "40–50 mm",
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
        bolus_ribbon_mm: "40–50 mm",
        bolus_description: "Consistent profile confirming uniform LAA",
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
      email: "consulting@fieldtoforestfarm.com.au",
      postal_address: "Lismore NSW 2480",
    },
    field_pins: [],
    map_drawings: [],
    custom_plan_views: [],
    questionnaires: {},
    ai_clarifications: {},
    photos: [],
  };
}

// ============================================================================
// FORM BINDING & LIVE RECALCULATION
// ============================================================================
function populateSelects() {
  const mSel = document.getElementById("mMorand");
  mSel.innerHTML = Object.entries(rules.morand_soil_units)
    .sort((a, b) => a[1].unit.localeCompare(b[1].unit))
    .map(([code, u]) => `<option value="${code}">${u.unit} (${code}) — ${u.group} [P: ${u.p_sorption ?? "Unsuitable"}]</option>`)
    .join("");

  const sSel = document.getElementById("mSoilTexture");
  sSel.innerHTML = rules.soil_textures
    .map((t) => `<option value="${t.id}">Cat ${t.category}: ${t.name} (2ndry DLR ${t.secondary_trench_dlr} mm/d)</option>`)
    .join("");
}

const PURE_WASTEWATER_PIN_TYPES = new Set([
  "septic_tank",
  "awts",
  "composting_toilet",
  "distribution_box",
  "grease_arrestor",
  "reed_bed",
  "pump_well",
  "eta_bed",
  "reserve_laa",
  "borehole",
]);

function tidyLegacyPinLayers(forceResetAll = false) {
  let changed = 0;
  for (const p of assessment?.field_pins || []) {
    if (!p) continue;
    if (forceResetAll) {
      const def = [...(DEFAULT_PIN_LAYERS[p.feature_type] || ["common"])];
      if (JSON.stringify(p.layers || []) !== JSON.stringify(def)) changed++;
      p.layers = def;
      delete p.layers_customized;
    } else if (
      PURE_WASTEWATER_PIN_TYPES.has(p.feature_type) &&
      !p.layers_customized &&
      Array.isArray(p.layers) &&
      p.layers.includes("see") &&
      p.layers.includes("ossm") &&
      p.layers.length === 2
    ) {
      p.layers = ["ossm"];
      changed++;
    }
  }
  return changed;
}

const BASE_BUILDING_PIN_TYPES = new Set([
  "dwelling",
  "secondary_dwelling",
  "tourist_cabin",
  "farm_shed",
  "commercial_kitchen",
]);

function migrateLegacyJobToScopedMaps(a) {
  if (!a) return;
  a.report_field_notes = a.report_field_notes || {};
  const legacyNotes = (a.site_eval?.voice_transcript || "").trim();
  if (legacyNotes) {
    if (!a.report_field_notes.ossm) a.report_field_notes.ossm = legacyNotes;
    if (!a.report_field_notes.see) a.report_field_notes.see = legacyNotes;
  }
  if ((a.map_schema_version || 0) >= 2) return;

  for (const p of a.field_pins || []) {
    if (!p) continue;
    const ft = p.feature_type;
    if (BASE_BUILDING_PIN_TYPES.has(ft) || ft === "water_tank") {
      p.layers = ["common"];
    } else if (PURE_WASTEWATER_PIN_TYPES.has(ft)) {
      p.layers = ["ossm"];
    } else if (["rfs_water_tank", "rfs_turning_circle"].includes(ft)) {
      p.layers = ["see"];
    } else if (["sediment_fence", "diversion_bank", "stabilised_entry", "stockpile", "sediment_basin", "concrete_washout"].includes(ft)) {
      p.layers = ["secp"];
    } else if (["vmp_zone", "bio_buffer"].includes(ft)) {
      p.layers = ["vmp", "see"];
    } else if (ft === "koala_food_tree") {
      p.layers = ["kpom"];
    } else if (ft === "custom_label") {
      if (!Array.isArray(p.layers) || p.layers.includes("common")) p.layers = ["see", "ossm"];
    }
  }
  for (const d of a.map_drawings || []) {
    if (!d) continue;
    if (d.subtype === "driveway") d.layers = ["common"];
    else if (d.subtype === "effluent_pipe") d.layers = ["ossm"];
    else if (d.subtype === "apz_zone") d.layers = ["see"];
    else if (d.subtype === "silt_fence" || d.subtype === "earthworks_zone") d.layers = ["secp"];
    else if (d.subtype === "vmp_zone") d.layers = ["vmp"];
    else if (d.subtype === "koala_offset_zone" || d.subtype === "koala_fence") d.layers = ["kpom"];
    else if (d.kind === "dimension" && (!Array.isArray(d.layers) || d.layers.includes("common"))) {
      d.layers = ["see", "ossm"];
    }
  }
  a.map_schema_version = 2;
}

function hydrateFormFromState() {
  const a = assessment;
  a.field_pins = Array.isArray(a.field_pins) ? a.field_pins : [];
  a.map_drawings = Array.isArray(a.map_drawings) ? a.map_drawings : [];
  a.custom_plan_views = Array.isArray(a.custom_plan_views) ? a.custom_plan_views : [];
  migrateLegacyJobToScopedMaps(a);
  tidyLegacyPinLayers(false);
  ensureQuestionnaireState(a);
  ensureAiClarificationsState(a);
  updateAllQuestionnaireBadges(a);
  updateAllClarificationBadges(a);
  if (a?.consultant?.licence_number && String(a.consultant.licence_number).trim().toUpperCase() === "FTF-NSW") {
    a.consultant.licence_number = null;
  }
  if (a?.consultant) {
    const q = String(a.consultant.qualification || "").trim();
    if (!q || /accredited wastewater consultant|environmental\s*&\s*planning consultant/i.test(q)) {
      a.consultant.qualification = "B.App.Sci. (Natural Resource Management)";
    }
  }
  const se = a.site_eval;
  document.getElementById("fProjectRef").value = a.project_ref || "";
  document.getElementById("fDate").value = se.assessment_date || new Date().toISOString().slice(0, 10);
  document.getElementById("fApplicant").value = a.applicant_name || "";
  document.getElementById("fBlockM2").value = a.block_size_m2 ?? 10000;
  document.getElementById("fAddress").value = a.site_address || "";
  document.getElementById("fLot").value = a.lot_number || "";
  document.getElementById("fPlan").value = a.plan_label || "";

  document.getElementById("fSlope").value = se.slope_pct ?? 7;
  document.getElementById("fAspect").value = se.aspect || "";
  document.getElementById("fExposure").value = se.exposure || "medium";
  document.getElementById("fLandform").value = se.landform || "linear_planar";
  document.getElementById("fWtDepth").value = se.depth_to_water_table_m ?? 3.0;
  document.getElementById("fDistGully").value = se.dist_gully_m ?? 45;
  document.getElementById("fDistWater").value = se.dist_perennial_watercourse_m ?? 150;
  document.getElementById("fDistBound").value = se.dist_property_boundary_m ?? 25;
  document.getElementById("fDistSeptic").value = se.septic_to_dwelling_m ?? 4.5;
  document.getElementById("fReserve").value = String(se.reserve_laa_available !== false);
  document.getElementById("fExistingNotes").value = se.existing_system_notes || "";
  document.getElementById("fRunOn").value = se.run_on_diversion_proposed || "";

  document.getElementById("mDevCategory").value = a.development_category || "single_dwelling";
  document.getElementById("mDevDesc").value = a.development_description || "";
  document.getElementById("mGreaseReq").checked = Boolean(a.grease_arrestor_required);
  document.getElementById("mGreaseCap").value = a.grease_arrestor_capacity_l ?? 0;
  document.getElementById("mSurgeCap").value = a.surge_balance_tank_l ?? 0;
  document.getElementById("mBedrooms").value = a.bedrooms ?? 2;
  document.getElementById("mWaterSupply").value = a.water_supply || "roof_full_water_saving";
  document.getElementById("mTreatment").value = a.treatment_system || "secondary_reed_bed";
  document.getElementById("mLaaType").value = a.land_application_type || "eta_beds";
  const elTankC = document.getElementById("mTankConst");
  if (elTankC) elTankC.value = a.tank_construction || "grahams_concrete";
  const elRbC = document.getElementById("mRbConst");
  if (elRbC) elRbC.value = a.reed_bed_construction || "grahams_concrete_cell";
  const elAwtsM = document.getElementById("mAwtsModel");
  if (elAwtsM) elAwtsM.value = a.awts_model || "taylex_abs";
  const elEtaD = document.getElementById("mEtaDesign");
  if (elEtaD) elEtaD.value = a.eta_design_style || "lcc_design_2_arch";
  syncTreatmentConstructionFields();
  document.getElementById("mMorand").value = a.morand_code || "co";
  document.getElementById("mSoilTexture").value = String(a.soil_texture_id ?? 9);
  document.getElementById("mRbDepth").value = a.reed_bed_wetted_depth_m ?? 0.7;
  document.getElementById("mRootMm").value = a.root_zone_depth_mm ?? 300;
  document.getElementById("mGravelMm").value = a.gravel_depth_mm ?? 300;
  document.getElementById("mTrenchW").value = a.trench_width_m ?? 2.0;
  const setOptV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ""; };
  const setOptC = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
  setOptC("mIsUpgrade", a.is_existing_system_upgrade);
  setOptV("mExistingRef", a.existing_s68_approval_ref);
  setOptV("mExistingTankL", a.existing_tank_capacity_l ?? "");
  setOptV("mExistingLaaM2", a.existing_laa_area_m2 ?? "");
  setOptV("mCompModel", a.composting_toilet_model);
  setOptV("mCompAccred", a.composting_accreditation_ref);
  setOptV("mCompBurialM", a.composting_humus_burial_setback_m ?? "");

  const cn = a.custom_narratives || {};
  document.getElementById("narExec").value = cn.executive_summary || "";
  document.getElementById("narJust").value = cn.system_selection_justification || "";
  document.getElementById("narCtx").value = cn.development_context || "";
  document.getElementById("narComm").value = cn.commercial_trade_waste_notes || "";
  document.getElementById("narSoil").value = cn.site_soil_interpretation || "";
  document.getElementById("narOm").value = cn.custom_om_notes || "";
  if (cn.source_documents_summary) uploadedDocsSummary = cn.source_documents_summary;

  const briefEl = document.getElementById("aiNotesInput");
  if (briefEl) briefEl.value = a.project_brief || "";
  if (a.see_state) {
    const s = a.see_state;
    const setV = (id, v) => { const el = document.getElementById(id); if (el && v != null) el.value = v; };
    setV("seeDevType", s.development_type);
    const savedDevTypes = new Set([s.development_type, ...((s.additional_development_types || []).filter(Boolean))].filter(Boolean));
    document.querySelectorAll(".see-devtype-chk").forEach((chk) => {
      chk.checked = savedDevTypes.has(chk.value);
    });
    setV("seeCustomDevTypes", s.custom_development_types || "");
    setV("seeCost", s.estimated_cost_aud);
    setV("seeTitle", s.proposal_title);
    setV("seeGfa", s.gross_floor_area_m2);
    setV("seeHeight", s.building_height_m);
    setV("seeStoreys", s.storeys);
    setV("seeParking", s.proposed_parking_spaces);
    setV("seeCut", s.cut_max_m);
    setV("seeFill", s.fill_max_m);
    setV("seeDisturbed", s.disturbed_area_m2);
    setV("seeTrees", s.native_trees_removed);
    setV("seeTraffic", s.vehicle_movements_per_day);
    setV("seeHours", s.operating_hours || "");
    setV("seeStaffGuests", s.staff_or_guests_max || "");
    setV("seeSummary", s.proposal_summary || "");
    setV("seeMaterials", s.materials_and_colours);
    setV("seeExisting", s.existing_use_and_structures);
    setV("seeAccess", s.existing_access);
    setV("seeStormwater", s.stormwater_management);
    setV("seeVeg", s.vegetation_notes);
    setV("seeEscp", s.construction_waste_and_escp);
    setV("seeAmenity", s.neighbour_amenity_notes);
    setV("seeContam", s.contamination_history);
    setV("seeSetbackFront", s.front_setback_m ?? "");
    setV("seeSetbackSide", s.side_setback_m ?? "");
    setV("seeSetbackRear", s.rear_setback_m ?? "");
    setV("seeRoadClass", s.road_classification || "local");
    setV("seeAdjoiningAg", s.adjoining_land_use || "none_pasture");
    setV("seeDistAg", s.distance_to_adjoining_ag_m ?? "");
    setV("seeBioBufW", s.biological_buffer_width_m ?? 0);
    setV("seeDualDist", s.distance_between_dwellings_m ?? "");
    setV("seeClearingHa", s.clearing_area_ha ?? 0);
    setV("seeSubLots", s.proposed_lots_count ?? 2);
    setV("seeCattleDipDist", s.distance_to_cattle_dip_m ?? "");
    setV("seeEntBasis", s.dwelling_entitlement_basis || "");
    setV("seeWaterSupply", s.water_supply_method);
    setV("seeElecComms", s.electricity_and_comms);
    setV("seeHeritageCheck", s.heritage_and_aboriginal_check);
    setV("seeSwmmpDemo", s.swmmp_demolition_waste);
    setV("seeSwmmpConst", s.swmmp_construction_waste);
    setV("seeSwmmpOngoing", s.swmmp_ongoing_waste);
    const setC = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
    setC("seeSharedAccess", s.shared_vehicular_access !== false);
    setC("seeDwellingEntConfirmed", s.dwelling_entitlement_confirmed);
    setC("seeCattleDip", s.near_legacy_cattle_dip);
    setC("seeWaterfront40", s.works_within_40m_waterfront);
    setC("seeNewCrossover", s.new_or_upgraded_driveway_crossover);
    setC("chkSeeIncludeAutoPinMap", s.include_auto_pin_map !== false);
    const scn = s.custom_narratives || {};
    setV("seeNarExec", scn.executive_summary || "");
    setV("seeNarSite", scn.site_and_locality_context || "");
    setV("seeNarProp", scn.proposal_details_narrative || "");
    setV("seeNarZone", scn.statutory_zone_justification || "");
    setV("seeNarImp", scn.environmental_impacts_and_mitigation || "");
    setV("seeNarSuit", scn.site_suitability_and_public_interest || "");
  } else {
    document.querySelectorAll(".see-devtype-chk").forEach((chk) => { chk.checked = false; });
    syncSeeCheckboxesFromPrimarySelect();
    const customEl = document.getElementById("seeCustomDevTypes");
    if (customEl) customEl.value = "";
    const incAutoEl = document.getElementById("chkSeeIncludeAutoPinMap");
    if (incAutoEl) incAutoEl.checked = true;
    ["seeNarExec", "seeNarSite", "seeNarProp", "seeNarZone", "seeNarImp", "seeNarSuit"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
  }

  a.report_field_notes = a.report_field_notes || {};
  const taNotes = document.getElementById("fVoiceTranscript");
  if (taNotes) taNotes.value = a.report_field_notes[activeMediaScope] || "";
  ensureSpecialistState(a);
  hydrateSpecialistTabsFromState();
  applyScopeVisibility();
  renderAutoRecommendedReports();
  renderVaultFilesChips();
  renderSourcesEditor();
  renderBoreholesEditor();
  recalculateAndRender();
}

function syncStateFromForm() {
  const a = assessment;
  const se = a.site_eval;
  a.project_ref = document.getElementById("fProjectRef").value.trim() || a.project_ref;
  se.assessment_date = document.getElementById("fDate").value || se.assessment_date;
  a.applicant_name = document.getElementById("fApplicant").value.trim();
  a.block_size_m2 = Number(document.getElementById("fBlockM2").value || 10000);
  a.site_address = document.getElementById("fAddress").value.trim();
  a.lot_number = document.getElementById("fLot").value.trim();
  a.plan_label = document.getElementById("fPlan").value.trim().toUpperCase();

  se.slope_pct = Number(document.getElementById("fSlope").value || 0);
  se.slope_range_text = `${se.slope_pct}%`;
  se.aspect = document.getElementById("fAspect").value.trim();
  se.exposure = document.getElementById("fExposure").value;
  se.landform = document.getElementById("fLandform").value;
  se.depth_to_water_table_m = Number(document.getElementById("fWtDepth").value || 3.0);
  se.dist_gully_m = Number(document.getElementById("fDistGully").value || 45);
  a.buffer_distance_m = se.dist_gully_m;
  se.dist_perennial_watercourse_m = Number(document.getElementById("fDistWater").value || 150);
  se.dist_property_boundary_m = Number(document.getElementById("fDistBound").value || 25);
  se.septic_to_dwelling_m = Number(document.getElementById("fDistSeptic").value || 4.5);
  se.reserve_laa_available = document.getElementById("fReserve").value === "true";
  se.existing_system_notes = document.getElementById("fExistingNotes").value.trim();
  saveActiveReportFieldNotes();
  se.run_on_diversion_proposed = document.getElementById("fRunOn").value.trim();

  a.development_category = document.getElementById("mDevCategory").value || "single_dwelling";
  a.development_description = document.getElementById("mDevDesc").value.trim() || a.development_description;
  a.grease_arrestor_required = document.getElementById("mGreaseReq").checked;
  const gCap = Number(document.getElementById("mGreaseCap").value || 0);
  a.grease_arrestor_capacity_l = gCap > 0 ? gCap : null;
  const sCap = Number(document.getElementById("mSurgeCap").value || 0);
  a.surge_balance_tank_l = sCap > 0 ? sCap : null;
  a.bedrooms = Number(document.getElementById("mBedrooms").value || 1);
  a.water_supply = document.getElementById("mWaterSupply").value;
  a.treatment_system = document.getElementById("mTreatment").value;
  a.land_application_type = document.getElementById("mLaaType").value;
  const elTankC = document.getElementById("mTankConst");
  if (elTankC) a.tank_construction = elTankC.value || "grahams_concrete";
  const elRbC = document.getElementById("mRbConst");
  if (elRbC) a.reed_bed_construction = elRbC.value || "auto";
  const elAwtsM = document.getElementById("mAwtsModel");
  if (elAwtsM) a.awts_model = elAwtsM.value || "taylex_abs";
  const elEtaD = document.getElementById("mEtaDesign");
  if (elEtaD) a.eta_design_style = elEtaD.value || "lcc_design_2_arch";
  syncTreatmentConstructionFields();
  a.morand_code = document.getElementById("mMorand").value;
  a.soil_texture_id = Number(document.getElementById("mSoilTexture").value || 9);
  a.reed_bed_wetted_depth_m = Number(document.getElementById("mRbDepth").value || 0.7);
  a.root_zone_depth_mm = Number(document.getElementById("mRootMm").value || 300);
  a.gravel_depth_mm = Number(document.getElementById("mGravelMm").value || 300);
  a.trench_width_m = Number(document.getElementById("mTrenchW").value || 2.0);
  a.is_existing_system_upgrade = Boolean(document.getElementById("mIsUpgrade")?.checked);
  a.existing_s68_approval_ref = document.getElementById("mExistingRef")?.value?.trim() || null;
  const exTank = Number(document.getElementById("mExistingTankL")?.value || 0);
  a.existing_tank_capacity_l = exTank > 0 ? exTank : null;
  const exLaa = Number(document.getElementById("mExistingLaaM2")?.value || 0);
  a.existing_laa_area_m2 = exLaa > 0 ? exLaa : null;
  a.composting_toilet_model = document.getElementById("mCompModel")?.value?.trim() || null;
  a.composting_accreditation_ref = document.getElementById("mCompAccred")?.value?.trim() || null;
  const cBurial = Number(document.getElementById("mCompBurialM")?.value || 0);
  a.composting_humus_burial_setback_m = cBurial > 0 ? cBurial : null;

  const narExec = document.getElementById("narExec").value.trim();
  const narJust = document.getElementById("narJust").value.trim();
  const narCtx = document.getElementById("narCtx").value.trim();
  const narComm = document.getElementById("narComm").value.trim();
  const narSoil = document.getElementById("narSoil").value.trim();
  const narOm = document.getElementById("narOm").value.trim();
  if (narExec || narJust || narCtx || narComm || narSoil || narOm || uploadedDocsSummary) {
    a.custom_narratives = {
      ...(a.custom_narratives || {}),
      executive_summary: narExec || null,
      system_selection_justification: narJust || null,
      development_context: narCtx || null,
      commercial_trade_waste_notes: narComm || null,
      site_soil_interpretation: narSoil || null,
      custom_om_notes: narOm || null,
      source_documents_summary: uploadedDocsSummary || a.custom_narratives?.source_documents_summary || null,
    };
  } else {
    a.custom_narratives = null;
  }

  const briefEl = document.getElementById("aiNotesInput");
  if (briefEl) a.project_brief = briefEl.value.trim();
  a.see_state = buildSeeInputFromForm();
  renderSeeLiveComplianceMatrix(a.see_state, spatial);
  renderAutoRecommendedReports();
  syncSpecialistTabsToState();

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ activeJobId, assessment, spatial }));
  } catch (_) {
    try {
      const slimSpatial = spatial ? { ...spatial, contours_geojson: [], neighbour_parcels_geojson: [] } : null;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ activeJobId, assessment, spatial: slimSpatial }));
    } catch (_) {}
  }
  // Persist full multi-job draft asynchronously in IndexedDB
  saveOfflineDraft({
    draftKey: getDraftKey(activeJobId, assessment),
    activeJobId,
    assessment,
    spatial,
    dirty: true,
  }).catch(() => {});
  markDirty();
  recalculateAndRender();
}

function recalculateAndRender() {
  if (!rules || !climate || !assessment) return;
  lastModel = runLismoreModelJS(assessment, rules, climate);
  lastAudit = auditLismoreComplianceJS(assessment, spatial, lastModel, rules);

  // Header Ribbon
  document.getElementById("activeJobHeader").textContent =
    `${assessment.project_ref} — ${assessment.applicant_name} · ${assessment.site_address} (Lot ${assessment.lot_number} ${assessment.plan_label})`;
  document.getElementById("ribbonFlow").textContent = `${lastModel.total_flow_ld} L/d (${lastModel.design_persons} EP)`;
  document.getElementById("ribbonLaa").textContent = `${lastModel.required_laa_m2} m² (${lastModel.limiting_factor})`;
  document.getElementById("ribbonRb").textContent = lastModel.reed_bed_required_m2 > 0
    ? `${lastModel.reed_bed_required_m2} m² (${lastModel.reed_bed_hrt_days} d)`
    : "N/A";
  document.getElementById("ribbonStatus").innerHTML = lastAudit.departures_from_strategy.length === 0
    ? `<span class="badge badge-pass">0 Departures</span>`
    : `<span class="badge badge-warn">${lastAudit.departures_from_strategy.length} Departure(s)</span>`;

  // Model KPIs
  document.getElementById("outHyd").textContent = `${lastModel.hydraulic_area_m2} m²`;
  document.getElementById("outHydSub").textContent = `Exceed: ${lastModel.exceedance_pct_of_days}% of 7,670 d`;
  document.getElementById("outNit").textContent = `${lastModel.nitrogen_area_m2} m²`;
  document.getElementById("outNitSub").textContent = `N rem ${lastModel.n_removal_pct}% · perc ${lastModel.n_percolation_granted_kg_yr} kg/yr`;
  document.getElementById("outPhos").textContent = `${lastModel.phosphorus_area_m2} m²`;
  document.getElementById("outPhosSub").textContent = `${lastModel.morand_unit_name} (${lastModel.p_sorption_kg_ha_m.toLocaleString()} kg/ha·m)`;

  const tr = lastModel.trench_layout;
  const isIrrig = assessment.land_application_type !== "eta_beds";
  const layoutRowLabel = isIrrig
    ? "Contiguous Irrigation Zone (No Trench Separation)"
    : "Rectangular ETA Bed Layout (LCC Designer)";
  const layoutRowVal = isIrrig
    ? `<strong>${tr.trench_length_m} m × ${tr.trench_width_m} m = ${tr.envelope_area_m2} m²</strong> (0 m separation · ~${Math.round(lastModel.required_laa_m2)} m drip laterals @ 1.0 m · 1800 L pump well + CIDP req.)`
    : `<strong>${tr.number_of_trenches}× bed(s) ${tr.trench_length_m} m × ${tr.trench_width_m} m</strong> (sep ${tr.trench_separation_m} m; envelope ${tr.envelope_area_m2} m²)`;

  const multiRowsHtml = (lastModel.source_breakdown || []).length
    ? `<tr><td>Multi-Use Sources (${lastModel.source_breakdown.length})</td><td>${lastModel.source_breakdown.map((s) => `${s.label}: <strong>${s.daily_flow_ld} L/d</strong> (${s.ep_equivalent} EP, BOD ${s.influent_bod_mgl})`).join("<br/>")}<br/><span style="color:var(--muted);">Weighted Influent BOD5: <strong>${lastModel.weighted_influent_bod_mgl} mg/L</strong></span></td></tr>`
    : "";
  const greaseRowHtml = lastModel.grease_arrestor_min_l > 0
    ? `<tr><td>Commercial Grease Arrestor (AS/NZS 3500.2)</td><td><strong>${lastModel.grease_arrestor_min_l} L</strong> upstream of septic (3–6 monthly pump-out)</td></tr>`
    : "";
  const surgeRowHtml = lastModel.surge_tank_min_l > 0
    ? `<tr><td>Flow Equalisation / Surge Balance Tank</td><td><strong>${lastModel.surge_tank_min_l} L</strong> timer-dosed buffer for peak weekend/batch surges</td></tr>`
    : "";

  document.getElementById("modelSummaryTable").innerHTML = `
    <table class="data-table">
      <thead><tr><th>Parameter</th><th>Calculated Value</th></tr></thead>
      <tbody>
        ${multiRowsHtml}
        ${greaseRowHtml}
        <tr><td>Septic Tank (AS/NZS 1547 Table J1)</td><td><strong>${lastModel.septic_tank_min_l} L</strong> (${lastModel.septic_retention_days} days retention)</td></tr>
        ${surgeRowHtml}
        <tr><td>Soil ${isIrrig ? "DIR" : "DLR"} &amp; Bucket Cap (Sat / AWC)</td><td>${lastModel.max_deep_drainage_mmd} mm/d · ${lastModel.bucket_cap_sat_mm} mm / ${lastModel.bucket_cap_awc_mm} mm</td></tr>
        <tr><td>Reed Bed (Headley &amp; Davidson 2003)</td><td>${lastModel.reed_bed_required_m2 > 0 ? `${lastModel.reed_bed_required_m2} m² req → <strong>${lastModel.recommended_reed_bed_count}× ${lastModel.recommended_reed_bed_model}</strong> (${lastModel.recommended_reed_bed_provided_m2} m²)` : "Not nominated"}</td></tr>
        <tr><td>${layoutRowLabel}</td><td>${layoutRowVal}</td></tr>
        <tr><td>Actual Loading Rate &amp; Reserve LAA</td><td>${lastModel.daily_loading_rate_actual_mmd} mm/d · 100% Reserve: <strong>${lastModel.reserve_laa_m2} m²</strong></td></tr>
      </tbody>
    </table>
    ${isIrrig ? `<div style="margin-top:8px; padding:8px 10px; border-radius:8px; background:var(--forest-50); border:1px solid var(--border); font-size:0.8rem; color:var(--muted);">
      <strong>Note:</strong> Sub-surface / spray irrigation uses AS/NZS 1547's conservative Design Irrigation Rate (${lastModel.max_deep_drainage_mmd} mm/d, 0 mm gravel storage), requiring a larger contiguous grassed zone (~${tr.trench_length_m} m × ${tr.trench_width_m} m). On slopes &lt; 15%, Lismore City Council prefers passive <strong>ETA Beds</strong> which have much smaller footprints.
    </div>` : ""}
  `;

  // Live Borehole Profile + Sizing/Water-Balance Chart + CAD SVG + Export Embedded Drawings Preview + Readiness Bars
  renderSiteBuildingSchedules();
  const liveBhBox = document.getElementById("liveBoreholeSvgBox");
  if (liveBhBox) liveBhBox.innerHTML = renderBoreholeProfileSvg(assessment, lastModel, lastAudit);
  const liveSizingBox = document.getElementById("liveSizingSvgBox");
  if (liveSizingBox) liveSizingBox.innerHTML = renderSizingAndWaterBalanceSvg(assessment, lastModel);
  document.getElementById("cadSvgBox").innerHTML = renderCadLayoutSvg(assessment, lastModel);
  renderEmbeddedDrawingsPreview();
  renderReadinessBars();
  renderSeeTriggerBanner();
  updateSidebarProgress();

  // Compliance Audit
  const depBox = document.getElementById("departuresBox");
  if (lastAudit.departures_from_strategy.length) {
    depBox.innerHTML = `<div style="background:var(--warn-bg); color:var(--warn-fg); padding:10px 12px; border-radius:8px; font-size:0.84rem;">
      <strong>Mandatory Executive Summary Departures:</strong>
      <ul style="margin:4px 0 0; padding-left:18px;">${lastAudit.departures_from_strategy.map((d) => `<li>${d}</li>`).join("")}</ul>
    </div>`;
  } else {
    depBox.innerHTML = `<div style="background:var(--pass-bg); color:var(--pass-fg); padding:8px 12px; border-radius:8px; font-size:0.84rem; font-weight:600;">
      ✓ Zero Strategy Departures — Ready for Section 68 Submission
    </div>`;
  }

  document.getElementById("complianceTableBox").innerHTML = `
    <table class="data-table">
      <thead><tr><th>Code</th><th>Parameter</th><th>Value</th><th>Clause</th><th>Status</th></tr></thead>
      <tbody>
        ${lastAudit.checks.map((c) => {
          const cls = c.status === "PASS" ? "badge-pass" : c.status === "FAIL" ? "badge-fail" : "badge-warn";
          return `<tr>
            <td><code>${c.code}</code></td>
            <td>${c.parameter}</td>
            <td>${c.measured_value}</td>
            <td style="font-size:0.78rem; color:var(--muted);">${c.clause}</td>
            <td><span class="badge ${cls}">${c.status}</span></td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
  `;
}

function renderReadinessBars() {
  if (!assessment || !lastModel || !lastAudit) return;
  const hasGis = Boolean(spatial?.fetched_live);
  const photoCnt = localPhotos.length + r2JobFiles.filter((f) => f.kind === "photo").length;
  const bhs = assessment.boreholes || [];
  const minBhDepth = bhs.length
    ? Math.min(...bhs.map((b) => Math.max(0, ...(b.horizons || []).map((h) => Number(h.depth_bottom_mm || 0)))))
    : 0;
  const bhOk = bhs.length >= 2 && minBhDepth >= 1000;
  const failCount = (lastAudit.checks || []).filter((c) => c.status === "FAIL").length;
  const pinCount = (assessment.field_pins || []).length;

  const chip = (cls, text, target) =>
    `<button type="button" class="readiness-chip ${cls}" data-jump-panel="${target}">${text}</button>`;

  const ossmBar = document.getElementById("ossmReadinessBar");
  if (ossmBar) {
    const ossmPhotoCnt = getPhotosForReport("ossm").length + r2JobFiles.filter((f) => f.kind === "photo").length;
    ossmBar.innerHTML =
      `<strong style="color:var(--heading); margin-right:4px;">Pre-Lodgement Check:</strong>` +
      chip(hasGis ? "ok" : "warn", hasGis ? "✓ Live NSW GIS" : "⚠ Fetch Live GIS", "panel-setup-property") +
      chip(ossmPhotoCnt > 0 ? "ok" : "warn", ossmPhotoCnt > 0 ? `✓ ${ossmPhotoCnt} OSSM Photo${ossmPhotoCnt === 1 ? "" : "s"}` : "⚠ Add OSSM Photos", "panel-ossm-media") +
      chip(bhOk ? "ok" : "warn", bhOk ? `✓ ${bhs.length} BH (≥1000 mm)` : `⚠ ${bhs.length} BH / ${minBhDepth} mm`, "panel-ossm-soil") +
      chip(failCount === 0 ? "ok" : "fail", failCount === 0 ? "✓ 0 Compliance FAILs" : `✕ ${failCount} Compliance FAIL`, "panel-ossm-model") +
      chip(pinCount > 0 ? "ok" : "warn", pinCount > 0 ? `✓ ${pinCount} MGA56 Pin${pinCount === 1 ? "" : "s"}` : "○ Drop OSSM Pins", "panel-ossm-map");
    ossmBar.querySelectorAll("[data-jump-panel]").forEach((b) =>
      b.addEventListener("click", () => switchTab(b.dataset.jumpPanel)),
    );
  }

  const seeBar = document.getElementById("seeReadinessBar");
  if (seeBar) {
    const seeSummary = (document.getElementById("seeSummary")?.value || "").trim();
    const linkOssm = document.getElementById("seeLinkOssm")?.checked !== false;
    const includeAutoPin = document.getElementById("chkSeeIncludeAutoPinMap")?.checked !== false;
    const seeCustomViews = (assessment.custom_plan_views || []).filter((pv) => String(pv.report_type || "").toLowerCase() === "see");
    const seePhotoCnt = getPhotosForReport("see").length + r2JobFiles.filter((f) => f.kind === "photo").length;
    const mapCodes = ["SEE-GIS-01"];
    if (includeAutoPin && pinCount > 0) mapCodes.push("SEE-GIS-02");
    seeCustomViews.forEach((pv) => mapCodes.push(pv.drawing_code || "SEE-CUSTOM"));
    const seeQEntries = Object.values(assessment.questionnaires?.see || {}).filter((x) => x && x.status);
    const seeQaCount = (assessment.ai_clarifications?.see || []).length;
    const hasCustomProse = ["seeNarExec", "seeNarSite", "seeNarProp", "seeNarZone", "seeNarImp", "seeNarSuit"]
      .some((id) => (document.getElementById(id)?.value || "").trim().length > 0);
    const proseBadge = document.getElementById("seeProseStatusBadge");
    if (proseBadge) {
      proseBadge.textContent = hasCustomProse ? "✓ Custom Gemini Prose Loaded" : "Standard Template";
      proseBadge.className = `badge ${hasCustomProse ? "badge-pass" : "badge-info"}`;
    }
    seeBar.innerHTML =
      `<strong style="color:var(--heading); margin-right:4px;">DA Readiness:</strong>` +
      chip(hasGis ? "ok" : "warn", hasGis ? "✓ Live LEP / Hazard GIS" : "⚠ Fetch Live GIS", "panel-setup-property") +
      chip(seePhotoCnt > 0 ? "ok" : "warn", seePhotoCnt > 0 ? `✓ ${seePhotoCnt} SEE Photo${seePhotoCnt === 1 ? "" : "s"}` : "⚠ Add SEE Photos", "panel-see-media") +
      chip(seeSummary.length > 10 ? "ok" : "warn", seeSummary.length > 10 ? "✓ Proposal Summary" : "⚠ Add Proposal Summary", "panel-see-plan") +
      chip(linkOssm ? "ok" : "warn", linkOssm ? "✓ Linked OSSM Cl. 6.9" : "○ OSSM Unlinked", "panel-setup-scope") +
      chip("ok", `🗺 ${mapCodes.length} SEE Map${mapCodes.length === 1 ? "" : "s"} (${mapCodes.join(", ")})`, "panel-see-map") +
      `<button type="button" class="readiness-chip ${seeQEntries.length >= 6 ? "ok" : "warn"}" data-readiness-action="see-q">${seeQEntries.length > 0 ? `✓ DA Questionnaire (${seeQEntries.length}/12)` : "○ DA Questionnaire (0/12)"}</button>` +
      (seeQaCount > 0 ? `<button type="button" class="readiness-chip ok" data-readiness-action="see-qa">💬 ${seeQaCount} Saved AI Q&amp;A</button>` : "") +
      chip(hasCustomProse ? "ok" : "warn", hasCustomProse ? "✓ Gemini Prose Ready" : "○ Draft Gemini Prose", "panel-see-matrix");
    seeBar.querySelectorAll("[data-jump-panel]").forEach((b) =>
      b.addEventListener("click", () => switchTab(b.dataset.jumpPanel)),
    );
    seeBar.querySelector('[data-readiness-action="see-q"]')?.addEventListener("click", () => {
      document.querySelector('[data-open-questionnaire="see"]')?.click();
    });
    seeBar.querySelector('[data-readiness-action="see-qa"]')?.addEventListener("click", () => {
      document.querySelector('[data-open-saved-qa="see"]')?.click();
    });
  }
}

function syncTreatmentConstructionFields() {
  const trt = document.getElementById("mTreatment")?.value || "secondary_reed_bed";
  const laa = document.getElementById("mLaaType")?.value || "eta_beds";
  const isAwts = trt === "secondary_awts";
  const hasRb = trt === "secondary_reed_bed" || trt === "composting_toilet_greywater";
  const isEta = laa === "eta_beds";
  const show = (id, on) => { const el = document.getElementById(id); if (el) el.style.display = on ? "" : "none"; };
  show("wrapTankConst", !isAwts);
  show("wrapRbConst", hasRb);
  show("wrapAwtsModel", isAwts);
  show("wrapEtaDesign", isEta);
}

function getPinMapBackdropMode() {
  return assessment?.pin_map_backdrop === "vector" ? "vector" : "aerial";
}

function syncPinBackdropButtons() {
  const mode = getPinMapBackdropMode();
  document.querySelectorAll("[data-pin-backdrop]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.pinBackdrop === mode);
  });
}

document.querySelectorAll("[data-pin-backdrop]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!assessment) return;
    assessment.pin_map_backdrop = btn.dataset.pinBackdrop === "aerial" ? "aerial" : "vector";
    syncPinBackdropButtons();
    syncStateFromForm();
    if (assessment.pin_map_backdrop === "aerial") {
      showToast("Switched zoomed pin plan to Aerial Imagery backdrop.", "info", 2200);
    }
  });
});

function loadCorsImage(url, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const img = new Image();
    // Only set crossOrigin="anonymous" for cross-origin URLs; same-origin /consulting/api/* requests
    // must carry the HttpOnly admin session cookie and never taint the canvas.
    if (!url.startsWith("/")) {
      img.crossOrigin = "anonymous";
    }
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

/**
 * Stitches legally licensed ArcGIS Location Platform (Esri World Imagery) or NSW Spatial Services
 * (CC BY 4.0) aerial tiles into a crisp 2x retina JPEG data URL aligned to exact Web Mercator
 * coordinates of computePinMapViewport() / computeWholeLotViewport().
 */
async function captureAerialBackdropDataUrl(vp) {
  if (!vp || !navigator.onLine) return null;

  const arcgisProvider = {
    id: "esri_arcgis",
    label: "Powered by Esri (Esri, Maxar)",
    maxZoom: 18,
    url: (z, x, y) => `/consulting/api/spatial/imagery/world_imagery/${z}/${y}/${x}`,
  };
  const nswPortalProvider = {
    id: "nsw_web_imagery",
    label: "NSW Spatial Services (CC BY 4.0)",
    maxZoom: 19,
    url: (z, x, y) => `https://portal.spatial.nsw.gov.au/aid/tile/rest/services/NSWWebImagery/MapServer/tile/${z}/${y}/${x}`,
  };
  const nswSixProvider = {
    id: "nsw_six_aerial",
    label: "NSW Spatial Services (CC BY 4.0)",
    maxZoom: 19,
    url: (z, x, y) => `https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/tile/${z}/${y}/${x}`,
  };

  // Default: authenticated ArcGIS World Imagery (2025, 31cm) primary with NSW Spatial Services (CC BY 4.0) fallback.
  // If consultant explicitly selected "NSW Aerial" in the interactive map, prefer NSW Spatial Services first.
  const providers =
    activeBasemap === "nsw_aerial"
      ? [nswPortalProvider, nswSixProvider, arcgisProvider]
      : [arcgisProvider, nswPortalProvider, nswSixProvider];

  for (const prov of providers) {
    const z = Math.min(prov.maxZoom, vp.zoom);
    const key = `${prov.id}:${z}:${vp.mercMinX.toFixed(7)}:${vp.mercMaxX.toFixed(7)}:${vp.mercMinY.toFixed(7)}:${vp.mercMaxY.toFixed(7)}`;
    if (aerialBackdropCache.has(key)) return aerialBackdropCache.get(key);

    const nTiles = 2 ** z;
    const minTx = Math.floor(vp.mercMinX * nTiles);
    const maxTx = Math.floor(vp.mercMaxX * nTiles);
    const minTy = Math.floor(vp.mercMinY * nTiles);
    const maxTy = Math.floor(vp.mercMaxY * nTiles);

    const tileJobs = [];
    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        tileJobs.push({ tx, ty, promise: loadCorsImage(prov.url(z, tx, ty)) });
      }
    }
    const loaded = await Promise.all(tileJobs.map(async (j) => ({ ...j, img: await j.promise })));
    const okTiles = loaded.filter((t) => t.img);
    if (!okTiles.length) continue;

    try {
      const scaleOut = 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(vp.mapW * scaleOut);
      canvas.height = Math.round(vp.mapH * scaleOut);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#1a2420";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const spanX = vp.mercMaxX - vp.mercMinX;
      const spanY = vp.mercMaxY - vp.mercMinY;
      for (const t of okTiles) {
        const tMinX = t.tx / nTiles;
        const tMaxX = (t.tx + 1) / nTiles;
        const tMinY = t.ty / nTiles;
        const tMaxY = (t.ty + 1) / nTiles;
        const dx = ((tMinX - vp.mercMinX) / spanX) * canvas.width;
        const dy = ((tMinY - vp.mercMinY) / spanY) * canvas.height;
        const dw = ((tMaxX - tMinX) / spanX) * canvas.width;
        const dh = ((tMaxY - tMinY) / spanY) * canvas.height;
        // +0.6px bleed eliminates hairline seams between adjacent tiles
        ctx.drawImage(t.img, dx, dy, dw + 0.6, dh + 0.6);
      }
      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      const res = { dataUrl, attribution: prov.label };
      aerialBackdropCache.set(key, res);
      return res;
    } catch (_) {
      // Canvas tainted or CORS blocked on this provider — try fallback provider
      continue;
    }
  }
  return null;
}

async function buildWholeLotGisSvgWithBackdrop(drawingCode, submissionLabel) {
  const mode = getPinMapBackdropMode();
  let aerial = null;
  if (mode === "aerial" && spatial?.parcel_geojson) {
    const wholeVp = computeWholeLotViewport(spatial);
    if (wholeVp) aerial = await captureAerialBackdropDataUrl(wholeVp);
  }
  return renderGisSiteMapSvg(assessment, spatial, {
    drawingCode,
    submissionLabel,
    model: lastModel,
    backdropMode: aerial ? "aerial" : "vector",
    aerialDataUrl: aerial?.dataUrl || null,
    aerialAttribution: aerial?.attribution || null,
  });
}

function inferReportFilterFromCode(drawingCode) {
  const dc = String(drawingCode || "").toUpperCase();
  if (dc.startsWith("OSSM")) return "ossm";
  if (dc.startsWith("SEE")) return "see";
  if (dc.startsWith("SECP")) return "secp";
  if (dc.startsWith("VMP")) return "vmp";
  if (dc.startsWith("KPOM")) return "kpom";
  return "all";
}

async function buildPinDetailSvgWithBackdrop(drawingCode, submissionLabel) {
  const mode = getPinMapBackdropMode();
  const reportFilter = inferReportFilterFromCode(drawingCode);
  const vp = computePinMapViewport(assessment, spatial, { reportFilter });
  if (!vp) {
    return renderGisPinDetailMapSvg(assessment, spatial, { drawingCode, submissionLabel, reportFilter, model: lastModel, backdropMode: "vector" });
  }
  let aerial = null;
  if (mode === "aerial") {
    aerial = await captureAerialBackdropDataUrl(vp);
  }
  return renderGisPinDetailMapSvg(assessment, spatial, {
    drawingCode,
    submissionLabel,
    reportFilter,
    model: lastModel,
    backdropMode: aerial ? "aerial" : "vector",
    aerialDataUrl: aerial?.dataUrl || null,
    aerialAttribution: aerial?.attribution || null,
  });
}

async function buildWastewaterDetailSvgWithBackdrop(drawingCode = "OSSM-GIS-03", submissionLabel = "S68 SUBMISSION") {
  const mode = getPinMapBackdropMode();
  const vp = computeWastewaterDetailViewport(assessment, spatial);
  if (!vp) {
    return renderWastewaterDetailPlanSvg(assessment, spatial, { drawingCode, submissionLabel, model: lastModel, backdropMode: "vector" });
  }
  let aerial = null;
  if (mode === "aerial") {
    aerial = await captureAerialBackdropDataUrl(vp);
  }
  return renderWastewaterDetailPlanSvg(assessment, spatial, {
    drawingCode,
    submissionLabel,
    model: lastModel,
    backdropMode: aerial ? "aerial" : "vector",
    aerialDataUrl: aerial?.dataUrl || null,
    aerialAttribution: aerial?.attribution || null,
  });
}

async function buildCustomPlanViewSvgWithBackdrop(planView) {
  const mode = getPinMapBackdropMode();
  const vp = computeCustomBoundsViewport(assessment, planView?.bounds);
  if (!vp) {
    return renderCustomPlanViewSvg(assessment, spatial, planView, { model: lastModel, backdropMode: "vector" });
  }
  let aerial = null;
  if (mode === "aerial") {
    aerial = await captureAerialBackdropDataUrl(vp);
  }
  return renderCustomPlanViewSvg(assessment, spatial, planView, {
    model: lastModel,
    backdropMode: aerial ? "aerial" : "vector",
    aerialDataUrl: aerial?.dataUrl || null,
    aerialAttribution: aerial?.attribution || null,
  });
}

async function rasterizeCustomPlanSheetsForReport(reportType) {
  const target = String(reportType || "").toLowerCase();
  const views = (assessment?.custom_plan_views || []).filter((pv) => String(pv.report_type || "").toLowerCase() === target);
  if (!views.length) return [];
  const results = [];
  for (const pv of views) {
    try {
      const svg = await buildCustomPlanViewSvgWithBackdrop(pv);
      const pngBytes = await rasterizeSvgToPngArrayBuffer(svg, pv.title || pv.drawing_code || "Custom Plan Sheet");
      if (pngBytes) {
        results.push({
          code: pv.drawing_code || `${target.toUpperCase()}-CUSTOM`,
          title: pv.title || "Custom Site Plan",
          bytes: pngBytes,
        });
      }
    } catch (_) {}
  }
  return results;
}

function renderEmbeddedDrawingsPreview() {
  if (!assessment || !lastModel || !lastAudit) return;
  syncPinBackdropButtons();
  const elTT = document.getElementById("prevTreatmentTrain");
  const elGis = document.getElementById("prevGisMap");
  const elPinMap = document.getElementById("prevPinMap");
  const elWwDetailMap = document.getElementById("prevWastewaterDetailMap");
  const elSeePinMap = document.getElementById("prevSeePinMap");
  const elBh = document.getElementById("prevBoreholeProfile");
  const elSizing = document.getElementById("prevSizingChart");
  const elGrWrap = document.getElementById("prevGreaseWrap");
  const elGr = document.getElementById("prevGreaseXsec");
  const elSep = document.getElementById("prevSepticXsec");
  const elRbWrap = document.getElementById("prevReedBedWrap");
  const elRb = document.getElementById("prevReedBedXsec");
  const elLaa = document.getElementById("prevLaaXsec");
  const elLaaLabel = document.getElementById("prevLaaLabel");

  if (elTT) elTT.innerHTML = renderTreatmentTrainSvg(assessment, lastModel);
  const gisSvgStr = renderGisSiteMapSvg(assessment, spatial, { drawingCode: "OSSM-GIS-01", submissionLabel: "S68 SUBMISSION", model: lastModel });
  if (elGis) elGis.innerHTML = gisSvgStr;
  if (elBh) elBh.innerHTML = renderBoreholeProfileSvg(assessment, lastModel, lastAudit);
  if (elSizing) elSizing.innerHTML = renderSizingAndWaterBalanceSvg(assessment, lastModel);
  const elSeeGis = document.getElementById("prevSeeGisMap");
  if (elSeeGis) {
    elSeeGis.innerHTML = renderGisSiteMapSvg(assessment, spatial, { drawingCode: "SEE-GIS-01", submissionLabel: "DA SUBMISSION", model: lastModel });
  }

  // Render CAD Site Plan (Map 2) + Zoomed Wastewater Detail Plan (Map 3) immediately in Vector, then swap in stitched Aerial Backdrop when selected
  const seq = ++pinMapPreviewSeq;
  const vectorOssmPinSvg = renderGisPinDetailMapSvg(assessment, spatial, { drawingCode: "OSSM-GIS-02", submissionLabel: "S68 SUBMISSION", model: lastModel, backdropMode: "vector" });
  const vectorWwDetailSvg = renderWastewaterDetailPlanSvg(assessment, spatial, { drawingCode: "OSSM-GIS-03", submissionLabel: "S68 SUBMISSION", model: lastModel, backdropMode: "vector" });
  const vectorSeePinSvg = renderGisPinDetailMapSvg(assessment, spatial, { drawingCode: "SEE-GIS-02", submissionLabel: "DA SUBMISSION", model: lastModel, backdropMode: "vector" });
  if (elPinMap) elPinMap.innerHTML = vectorOssmPinSvg;
  if (elWwDetailMap) elWwDetailMap.innerHTML = vectorWwDetailSvg;
  if (elSeePinMap) elSeePinMap.innerHTML = vectorSeePinSvg;

  if (getPinMapBackdropMode() === "aerial") {
    const hasOssmPinsVp = Boolean(computePinMapViewport(assessment, spatial, { reportFilter: "ossm" }));
    const hasSeePinsVp = Boolean(computePinMapViewport(assessment, spatial, { reportFilter: "see" }));
    const hasWwVp = Boolean(computeWastewaterDetailViewport(assessment, spatial));
    Promise.all([
      spatial?.parcel_geojson ? buildWholeLotGisSvgWithBackdrop("OSSM-GIS-01", "S68 SUBMISSION") : Promise.resolve(null),
      spatial?.parcel_geojson ? buildWholeLotGisSvgWithBackdrop("SEE-GIS-01", "DA SUBMISSION") : Promise.resolve(null),
      hasOssmPinsVp ? buildPinDetailSvgWithBackdrop("OSSM-GIS-02", "S68 SUBMISSION") : Promise.resolve(null),
      hasWwVp ? buildWastewaterDetailSvgWithBackdrop("OSSM-GIS-03", "S68 SUBMISSION") : Promise.resolve(null),
      hasSeePinsVp ? buildPinDetailSvgWithBackdrop("SEE-GIS-02", "DA SUBMISSION") : Promise.resolve(null),
    ]).then(([ossmWholeSvg, seeWholeSvg, ossmAerialSvg, wwDetailAerialSvg, seeAerialSvg]) => {
      if (seq !== pinMapPreviewSeq) return;
      if (elGis && ossmWholeSvg) elGis.innerHTML = ossmWholeSvg;
      if (elSeeGis && seeWholeSvg) elSeeGis.innerHTML = seeWholeSvg;
      if (elPinMap && ossmAerialSvg) elPinMap.innerHTML = ossmAerialSvg;
      if (elWwDetailMap && wwDetailAerialSvg) elWwDetailMap.innerHTML = wwDetailAerialSvg;
      if (elSeePinMap && seeAerialSvg) elSeePinMap.innerHTML = seeAerialSvg;
    }).catch(() => {});
  }

  renderAllReportCustomPlanPreviews(seq);

  const hasGrease = (lastModel.grease_arrestor_min_l || 0) > 0;
  if (elGrWrap) elGrWrap.style.display = hasGrease ? "block" : "none";
  if (elGr && hasGrease) elGr.innerHTML = renderGreaseArrestorCrossSectionSvg(lastModel);

  const isComposting = assessment.treatment_system === "composting_toilet_greywater";
  const isAwts = assessment.treatment_system === "secondary_awts";
  const hasRb = assessment.treatment_system === "secondary_reed_bed" || isComposting;
  const elCompWrap = document.getElementById("prevCompostingWrap");
  const elComp = document.getElementById("prevCompostingXsec");
  if (elCompWrap) elCompWrap.style.display = isComposting ? "block" : "none";
  if (elComp && isComposting) elComp.innerHTML = renderCompostingCrossSectionSvg(assessment, lastModel);

  const elSepLabel = document.getElementById("prevSepticLabel");
  if (elSepLabel) {
    elSepLabel.textContent = isAwts
      ? "Section 9.2 — AWTS 4-Chamber Cross-Section (AS/NZS 1546.3)"
      : isComposting
        ? "Section 9.2 — Greywater Septic Tank Cross-Section (AS/NZS 1546.1)"
        : "Section 9.2 — Primary Septic Tank Cross-Section (AS/NZS 1546.1)";
  }
  if (elSep) {
    elSep.innerHTML = isAwts
      ? renderAwtsCrossSectionSvg(assessment, lastModel)
      : renderSepticCrossSectionSvg(lastModel, assessment);
  }

  if (elRbWrap) elRbWrap.style.display = hasRb ? "block" : "none";
  if (elRb && hasRb) elRb.innerHTML = renderReedBedCrossSectionSvg(assessment, lastModel);

  const isIrrig = assessment.land_application_type !== "eta_beds";
  const isSpray = assessment.land_application_type === "surface_spray_irrigation";
  if (elLaaLabel) {
    elLaaLabel.textContent = isSpray
      ? "Section 9.4 — Surface Spray Irrigation Cross-Section"
      : isIrrig
        ? "Section 9.4 — Sub-Surface Drip Irrigation Cross-Section"
        : assessment.eta_design_style === "lcc_design_2_arch"
          ? "Section 9.4 — ETA Bed Cross-Section (LCC Design 2 — 250 mm Arch)"
          : assessment.eta_design_style === "skinny_trench"
            ? "Section 9.4 — Skinny ETA Trench Cross-Section"
            : "Section 9.4 — ETA Bed Cross-Section (LCC Design 1)";
  }
  if (elLaa) {
    elLaa.innerHTML = isSpray
      ? renderSprayCrossSectionSvg(assessment, lastModel)
      : isIrrig
        ? renderSdiCrossSectionSvg(assessment, lastModel)
        : renderEtaCrossSectionSvg(assessment, lastModel, lastAudit);
  }
}

// ============================================================================
// BOREHOLES EDITOR
// ============================================================================
function renderBoreholesEditor() {
  const box = document.getElementById("boreholesContainer");
  box.innerHTML = (assessment.boreholes || []).map((bh, bIdx) => `
    <div style="border:1px solid var(--border); border-radius:8px; padding:10px; margin-bottom:10px; background:var(--surface-alt); color:var(--ink);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <strong style="color:var(--heading);">${bh.borehole_id}</strong>
        <span style="font-size:0.78rem; color:var(--muted);">Ribbon: ${bh.bolus_ribbon_mm || "40-50 mm"}</span>
      </div>
      <table class="data-table" style="font-size:0.78rem;">
        <thead><tr><th>Hor</th><th>Bottom mm</th><th>Class</th><th>Struct</th><th>pH</th><th>Emerson</th></tr></thead>
        <tbody>
          ${bh.horizons.map((h, hIdx) => `
            <tr>
              <td>${h.horizon}</td>
              <td><input data-bh="${bIdx}" data-hr="${hIdx}" data-k="depth_bottom_mm" type="number" value="${h.depth_bottom_mm}" style="width:64px; padding:3px;" /></td>
              <td><input data-bh="${bIdx}" data-hr="${hIdx}" data-k="classification" value="${h.classification}" style="width:110px; padding:3px;" /></td>
              <td><input data-bh="${bIdx}" data-hr="${hIdx}" data-k="structure_moist" value="${h.structure_moist}" style="width:74px; padding:3px;" /></td>
              <td><input data-bh="${bIdx}" data-hr="${hIdx}" data-k="ph" type="number" step="0.5" value="${h.ph ?? 6.0}" style="width:52px; padding:3px;" /></td>
              <td><input data-bh="${bIdx}" data-hr="${hIdx}" data-k="dispersive_class" type="number" min="1" max="4" value="${h.dispersive_class ?? 2}" style="width:44px; padding:3px;" /></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `).join("");

  box.querySelectorAll("input[data-bh]").forEach((inp) => {
    inp.addEventListener("change", () => {
      const b = Number(inp.dataset.bh), h = Number(inp.dataset.hr), k = inp.dataset.k;
      const val = inp.type === "number" ? Number(inp.value) : inp.value;
      assessment.boreholes[b].horizons[h][k] = val;
      recalculateAndRender();
    });
  });
}

document.getElementById("btnAddBorehole").addEventListener("click", () => {
  const n = (assessment.boreholes?.length || 0) + 1;
  assessment.boreholes.push({
    borehole_id: `BH${n}`,
    bolus_ribbon_mm: "40–50 mm",
    bolus_description: "Clay loam / light clay",
    depth_to_bedrock_m: 3.0,
    depth_to_water_table_m: 3.0,
    horizons: [
      { horizon: "A", depth_top_mm: 0, depth_bottom_mm: 150, classification: "Topsoil", texture_moist: "loamy", structure_moist: "moderate", colour: "Dark brown", coarse_fragments_pct: 5, ph: 6.0, dispersive_class: 2, is_disposal_level: false },
      { horizon: "B", depth_top_mm: 150, depth_bottom_mm: 1000, classification: "Clay loam", texture_moist: "plastic", structure_moist: "moderate", colour: "Brown", coarse_fragments_pct: 5, ph: 6.0, dispersive_class: 2, is_disposal_level: true },
    ],
  });
  renderBoreholesEditor();
  recalculateAndRender();
});

// ============================================================================
// INTERACTIVE GIS & PIN MAP STUDIO (BASEMAPS, CUSTOM SVGS, DRAG/EDIT/MEASURE)
// ============================================================================
const MAP_BASEMAPS = {
  satellite: {
    name: "Satellite",
    url: "/consulting/api/spatial/imagery/world_imagery/{z}/{y}/{x}",
    attribution: "Powered by Esri | Imagery &copy; Esri, Maxar | Cadastre &copy; State of NSW (DCS Spatial Services, CC BY 4.0)",
    maxNativeZoom: 18,
    maxZoom: 22,
  },
  hybrid: {
    name: "Hybrid",
    url: "/consulting/api/spatial/imagery/world_imagery/{z}/{y}/{x}",
    refUrl: "/consulting/api/spatial/imagery/world_boundaries/{z}/{y}/{x}",
    attribution: "Powered by Esri | Imagery &amp; Labels &copy; Esri, Maxar | Cadastre &copy; State of NSW (CC BY 4.0)",
    maxNativeZoom: 18,
    maxZoom: 22,
  },
  nsw_aerial: {
    name: "NSW Aerial",
    url: "https://portal.spatial.nsw.gov.au/aid/tile/rest/services/NSWWebImagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Aerial &amp; Cadastre &copy; State of NSW (DCS Spatial Services, CC BY 4.0)",
    maxNativeZoom: 19,
    maxZoom: 22,
  },
  topo: {
    name: "Topo",
    url: "/consulting/api/spatial/imagery/world_topo/{z}/{y}/{x}",
    attribution: "Powered by Esri | Topographic &copy; Esri | Cadastre &copy; State of NSW (CC BY 4.0)",
    maxNativeZoom: 18,
    maxZoom: 22,
  },
  terrain: {
    name: "Terrain",
    url: "https://tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: "Map data &copy; OpenStreetMap, SRTM | Style &copy; OpenTopoMap",
    maxNativeZoom: 17,
    maxZoom: 22,
  },
  street: {
    name: "Street",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors | Cadastre &copy; NSW Spatial Services",
    maxNativeZoom: 19,
    maxZoom: 22,
  },
};

const PALETTE_TYPES = [
  { type: "", label: "Pan / Drag" },
  { type: "dwelling", label: "Dwelling" },
  { type: "secondary_dwelling", label: "2nd Dwelling" },
  { type: "tourist_cabin", label: "Tourist Cabin" },
  { type: "farm_shed", label: "Farm Shed" },
  { type: "commercial_kitchen", label: "Food Shed" },
  { type: "rfs_water_tank", label: "RFS Tank" },
  { type: "rfs_turning_circle", label: "RFS 12m Turn" },
  { type: "septic_tank", label: "Septic" },
  { type: "grease_arrestor", label: "Grease Trap" },
  { type: "reed_bed", label: "Reed Bed" },
  { type: "pump_well", label: "Pump Well" },
  { type: "eta_bed", label: "ETA / LAA" },
  { type: "reserve_laa", label: "Reserve" },
  { type: "borehole", label: "Borehole" },
  { type: "water_tank", label: "Water Tank" },
  { type: "swale", label: "Swale" },
  { type: "koala_food_tree", label: "PKFT (Koala)" },
  { type: "vmp_zone", label: "VMP Zone" },
  { type: "bio_buffer", label: "Bio-Buffer" },
  { type: "photopoint", label: "Photopoint" },
  { type: "sediment_fence", label: "Silt Fence" },
  { type: "diversion_bank", label: "Diversion" },
  { type: "stabilised_entry", label: "Site Entry" },
  { type: "stockpile", label: "Stockpile" },
  { type: "sediment_basin", label: "Sed. Basin" },
  { type: "concrete_washout", label: "Washout" },
  { type: "custom_label", label: "Text Label" },
  { type: "custom", label: "Custom" },
];

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getPinLatLng(p) {
  const lat = p.latitude != null ? Number(p.latitude) : (p.northing_mga56 && Math.abs(p.northing_mga56) <= 90 ? Number(p.northing_mga56) : null);
  const lng = p.longitude != null ? Number(p.longitude) : (p.easting_mga56 && Math.abs(p.easting_mga56) <= 180 ? Number(p.easting_mga56) : null);
  return lat != null && lng != null ? [lat, lng] : null;
}

function recomputePinLocalCoords() {
  const pins = assessment?.field_pins || [];
  if (!pins.length) return;
  const resolveMga = (p) => {
    if (p.longitude != null && p.latitude != null) {
      return wgs84ToMga56(Number(p.longitude), Number(p.latitude));
    }
    if (p.easting_mga56 && p.northing_mga56 && Math.abs(p.northing_mga56) > 1000) {
      return [Number(p.easting_mga56), Number(p.northing_mga56)];
    }
    if (p.easting_mga56 && p.northing_mga56 && Math.abs(p.northing_mga56) <= 90) {
      return wgs84ToMga56(Number(p.easting_mga56), Number(p.northing_mga56));
    }
    return null;
  };
  const BUILDING_TYPES = new Set(["dwelling", "secondary_dwelling", "tourist_cabin", "farm_shed", "commercial_kitchen"]);
  const dwPin = pins.find((p) => p.feature_type === "dwelling") || pins.find((p) => BUILDING_TYPES.has(p.feature_type));
  let origin = dwPin ? resolveMga(dwPin) : null;
  if (!origin && spatial?.centroid_easting_mga56 && spatial?.centroid_northing_mga56) {
    origin = [Number(spatial.centroid_easting_mga56), Number(spatial.centroid_northing_mga56)];
  }
  if (!origin) origin = resolveMga(pins[0]);
  if (!origin) return;

  for (const p of pins) {
    const mga = resolveMga(p);
    if (!mga) continue;
    p.easting_mga56 = mga[0];
    p.northing_mga56 = mga[1];
    p.local_x_m = Math.round((mga[0] - origin[0]) * 100) / 100;
    p.local_y_m = Math.round((mga[1] - origin[1]) * 100) / 100;
  }
}

function nextDefaultLabelForType(ptype) {
  const existing = (assessment.field_pins || []).filter((p) => p.feature_type === ptype);
  if (ptype === "borehole") return `BH${existing.length + 1}`;
  if (ptype === "rfs_water_tank") {
    const swsL = computePbpSwsVolumeL(assessment?.block_size_m2, document.getElementById("seeDevType")?.value || assessment?.see_state?.development_type);
    const kl = Math.round(swsL / 1000);
    return existing.length === 0 ? `RFS SWS TANK (${kl} kL)` : `RFS SWS TANK ${existing.length + 1} (${kl} kL)`;
  }
  if (ptype === "custom_label") {
    return existing.length === 0 ? "EXISTING ACCESS TRACK" : `MAP NOTE ${existing.length + 1}`;
  }
  const base = PIN_FEATURE_SPECS[ptype]?.shortLabel || ptype.replace(/_/g, " ").toUpperCase();
  return existing.length === 0 ? base : `${base} ${existing.length + 1}`;
}

function dropPinAtLatLng(ptype, lat, lng, customLabel = null) {
  const [easting, northing] = wgs84ToMga56(lng, lat);
  assessment.field_pins = assessment.field_pins || [];
  const label = customLabel || nextDefaultLabelForType(ptype);
  const bDims = BUILDING_DEFAULT_DIMS[ptype];
  const isBldg = ["dwelling", "secondary_dwelling", "tourist_cabin", "farm_shed", "commercial_kitchen"].includes(ptype);
  const scopedLayers = isBldg || activeMapScope === "base"
    ? ["common"]
    : [activeMapScope];
  assessment.field_pins.push({
    label,
    feature_type: ptype,
    local_x_m: 0,
    local_y_m: 0,
    length_m: isBldg && bDims ? bDims.lM : null,
    width_m: isBldg && bDims ? bDims.wM : null,
    rotation_deg: 0,
    layers: scopedLayers,
    easting_mga56: easting,
    northing_mga56: northing,
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
  });
  recomputePinLocalCoords();
  renderMapPins();
  syncStateFromForm();
  return { label, easting, northing };
}

function renderPinPalette() {
  const bar = document.getElementById("pinPaletteBar");
  if (!bar) return;
  const cur = document.getElementById("pinTypeSelect")?.value || "";
  const allowed = MAP_SCOPE_META[activeMapScope]?.palette || null;
  const items = allowed
    ? allowed.map((t) => PALETTE_TYPES.find((p) => p.type === t)).filter(Boolean)
    : PALETTE_TYPES;
  bar.innerHTML = items.map((item) => {
    const icon = item.type
      ? renderPinMarkerSvg(item.type, 17)
      : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="16" height="16"><path d="M10 2 L13 5 H11 V9 H15 V7 L18 10 L15 13 V11 H11 V15 H13 L10 18 L7 15 H9 V11 H5 V13 L2 10 L5 7 V9 H9 V5 H7 Z" fill="currentColor"/></svg>`;
    const isActive = !measureModeActive && !drawMode && cur === item.type;
    return `<button type="button" class="pin-palette-btn${isActive ? " active" : ""}" data-palette-type="${item.type}" title="${item.type ? `Drop ${PIN_FEATURE_SPECS[item.type]?.label || item.label} pin` : "Pan map and drag existing pins"}">${icon}<span>${item.label}</span></button>`;
  }).join("");

  bar.querySelectorAll("[data-palette-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (measureModeActive) setMeasureMode(false);
      if (drawMode) setDrawMode(null);
      const sel = document.getElementById("pinTypeSelect");
      if (sel) sel.value = btn.dataset.paletteType;
      updatePinModeUi();
    });
  });
}

function exitMapInteractiveModes() {
  const sel = document.getElementById("pinTypeSelect");
  if (sel) sel.value = "";
  if (measureModeActive) setMeasureMode(false);
  if (boundaryEditMode) setBoundaryEditMode(false);
  if (drawMode) setDrawMode(null);
  updatePinModeUi();
}

function updatePinModeUi() {
  const sel = document.getElementById("pinTypeSelect");
  const mapEl = document.getElementById("wbMap");
  const banner = document.getElementById("pinModeBanner");
  const txt = document.getElementById("pinModeText");
  const clrBtn = document.getElementById("btnClearMeasure");
  const bTools = document.getElementById("boundaryAreaTools");
  const dTools = document.getElementById("drawShapeTools");
  const val = sel?.value || "";

  if (mapEl) {
    const isPlacing = Boolean(val) || Boolean(drawMode) || measureModeActive || locatePropertyMode;
    mapEl.classList.toggle("pin-mode", (Boolean(val) || Boolean(drawMode)) && !measureModeActive && !boundaryEditMode);
    mapEl.classList.toggle("measure-mode", measureModeActive);
    mapEl.classList.toggle("draw-passthrough", isPlacing && !boundaryEditMode);
  }
  if (banner) banner.classList.toggle("active", Boolean(val) || Boolean(drawMode) || measureModeActive || boundaryEditMode);
  if (wbMap) {
    requestAnimationFrame(() => wbMap?.invalidateSize({ animate: false, pan: false }));
  }
  if (clrBtn) clrBtn.style.display = measureModeActive ? "inline-flex" : "none";
  if (bTools) bTools.style.display = boundaryEditMode ? "inline-flex" : "none";
  if (dTools) dTools.style.display = drawMode && drawMode.kind !== "dimension" ? "inline-flex" : "none";
  if (txt) {
    if (boundaryEditMode) {
      const areaM2 = boundaryEditRings ? computeRingsAreaM2(boundaryEditRings) : Number(spatial?.parcel_area_m2 || 0);
      const areaHa = areaM2 / 10000;
      txt.textContent = `Edit Boundary Mode · Live Area: ${areaHa.toFixed(2)} ha (${Math.round(areaM2).toLocaleString("en-AU")} m²) — Drag amber corners, drag + midpoints to add corner, right-click corner to delete.`;
    } else if (drawMode) {
      const dSpec = MAP_DRAWING_SPECS[drawMode.subtype] || { label: drawMode.subtype };
      const nPts = drawMode.points.length;
      if (drawMode.kind === "dimension") {
        txt.textContent = nPts === 0
          ? "Pin Distance Mode — Click the START point on the map for your permanent metric dimension line."
          : "Pin Distance Mode — Now click the END point to lock the permanent distance callout onto exported plans.";
      } else if (drawMode.kind === "polygon") {
        const liveArea = nPts >= 3 ? computePolygonAreaM2(drawMode.points) : 0;
        const areaStr = liveArea >= 10000 ? `${(liveArea / 10000).toFixed(2)} ha` : `${Math.round(liveArea).toLocaleString("en-AU")} m²`;
        txt.textContent = `Draw Zone (${dSpec.label}) · ${nPts} corner(s)${nPts >= 3 ? ` · Live Area: ${areaStr}` : ""} — Click to add corners, then click "Finish Shape".`;
      } else {
        const liveLen = nPts >= 2 ? computePolylineLengthM(drawMode.points) : 0;
        txt.textContent = `Draw Line (${dSpec.label}) · ${nPts} point(s)${nPts >= 2 ? ` · Length: ${liveLen.toFixed(1)} m` : ""} — Click to add vertices, then click "Finish Shape".`;
      }
    } else if (measureModeActive) {
      const totalM = computeMeasureTotalMeters();
      txt.textContent = measurePoints.length
        ? `Measure Mode: ${measurePoints.length} point(s) · Total Distance = ${totalM.toFixed(1)} m — click to add vertices.`
        : "Measure Mode Active — click two or more points on the map to measure distance in metres.";
    } else if (val) {
      const label = PIN_FEATURE_SPECS[val]?.label || val;
      txt.textContent = `Pin-Drop Mode (${label}) — click map or tap "My GPS" to place pin. Drag any pin to reposition.`;
    }
  }
  const btnLine = document.getElementById("btnDrawLine");
  const btnZone = document.getElementById("btnDrawZone");
  const btnDim = document.getElementById("btnDrawDim");
  if (btnLine) { btnLine.classList.toggle("btn-accent", drawMode?.kind === "polyline"); btnLine.classList.toggle("btn-outline", drawMode?.kind !== "polyline"); }
  if (btnZone) { btnZone.classList.toggle("btn-accent", drawMode?.kind === "polygon"); btnZone.classList.toggle("btn-outline", drawMode?.kind !== "polygon"); }
  if (btnDim) { btnDim.classList.toggle("btn-accent", drawMode?.kind === "dimension"); btnDim.classList.toggle("btn-outline", drawMode?.kind !== "dimension"); }
  renderPinPalette();
}

function getContourLayerStyle(feature) {
  const elev = Number(feature?.properties?.elevation);
  const isIndex = Number.isFinite(elev) && elev % 50 === 0;
  const isDarkAerial = ["satellite", "hybrid", "nsw_aerial"].includes(activeBasemap);
  const isTopoBase = ["topo", "terrain"].includes(activeBasemap);
  return {
    color: isDarkAerial ? "#fde68a" : "#92400e",
    weight: isIndex ? 1.55 : 0.9,
    opacity: isTopoBase ? (isIndex ? 0.45 : 0.25) : (isDarkAerial ? (isIndex ? 0.82 : 0.56) : (isIndex ? 0.65 : 0.42)),
  };
}

function renderContoursOnMap() {
  if (!wbContoursLayer) return;
  wbContoursLayer.clearLayers();
  if (!spatial?.contours_geojson?.length) return;
  L.geoJSON(spatial.contours_geojson, {
    style: getContourLayerStyle,
    interactive: false,
  }).addTo(wbContoursLayer);
}

function setBasemap(key) {
  const cfg = MAP_BASEMAPS[key] || MAP_BASEMAPS.satellite;
  activeBasemap = key in MAP_BASEMAPS ? key : "satellite";
  localStorage.setItem("ftf_basemap", activeBasemap);
  if (wbMap) {
    if (wbBaseLayer) wbMap.removeLayer(wbBaseLayer);
    if (wbBaseRefLayer) {
      wbMap.removeLayer(wbBaseRefLayer);
      wbBaseRefLayer = null;
    }
    wbBaseLayer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxNativeZoom: cfg.maxNativeZoom || 18,
      maxZoom: cfg.maxZoom || 22,
    }).addTo(wbMap);
    wbBaseLayer.bringToBack();
    if (cfg.refUrl) {
      wbBaseRefLayer = L.tileLayer(cfg.refUrl, {
        maxNativeZoom: cfg.maxNativeZoom || 18,
        maxZoom: cfg.maxZoom || 22,
        opacity: 0.92,
      }).addTo(wbMap);
    }
    renderContoursOnMap();
  }
  document.querySelectorAll("#mapBasemapBar .basemap-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.basemap === activeBasemap);
  });
  if (assessment && lastModel && lastAudit && (activeBasemap === "nsw_aerial" || activeBasemap === "satellite" || activeBasemap === "hybrid")) {
    renderEmbeddedDrawingsPreview();
  }
}

function computeMeasureTotalMeters() {
  let sum = 0;
  for (let i = 1; i < measurePoints.length; i++) {
    sum += measurePoints[i - 1].distanceTo(measurePoints[i]);
  }
  return sum;
}

function renderMeasureOverlay() {
  if (!wbMeasureLayer) return;
  wbMeasureLayer.clearLayers();
  const readout = document.getElementById("mapMeasureReadout");
  if (!measurePoints.length) {
    if (readout) readout.textContent = "Drag any pin to move · Click a pin to rename, rotate or delete";
    return;
  }
  const latlngs = measurePoints.map((p) => [p.lat, p.lng]);
  if (latlngs.length >= 2) {
    L.polyline(latlngs, { color: "#0284c7", weight: 3, dashArray: "6,6" }).addTo(wbMeasureLayer);
  }
  let running = 0;
  measurePoints.forEach((pt, idx) => {
    if (idx > 0) {
      const seg = measurePoints[idx - 1].distanceTo(pt);
      running += seg;
      const mid = [(measurePoints[idx - 1].lat + pt.lat) / 2, (measurePoints[idx - 1].lng + pt.lng) / 2];
      L.marker(mid, {
        interactive: false,
        icon: L.divIcon({
          className: "leaflet-custom-pin",
          html: `<div class="ftf-map-pin-label" style="background:#0c4a6e;color:#fff;border-color:#38bdf8;">${seg.toFixed(1)} m</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(wbMeasureLayer);
    }
    L.circleMarker(pt, { radius: 5, color: "#fff", weight: 2, fillColor: "#0284c7", fillOpacity: 1 }).addTo(wbMeasureLayer);
  });
  if (readout) {
    readout.textContent = `Measured: ${running.toFixed(1)} m (${measurePoints.length} pts)`;
  }
  updatePinModeUi();
}

function setMeasureMode(on) {
  measureModeActive = Boolean(on);
  const btn = document.getElementById("btnMapMeasure");
  if (btn) {
    btn.classList.toggle("btn-accent", measureModeActive);
    btn.classList.toggle("btn-outline", !measureModeActive);
  }
  if (measureModeActive) {
    const sel = document.getElementById("pinTypeSelect");
    if (sel) sel.value = "";
  } else {
    measurePoints = [];
    renderMeasureOverlay();
  }
  updatePinModeUi();
}

// ============================================================================
// INTERACTIVE PROPERTY BOUNDARY EDITOR (DRAG CORNERS, ADD/DELETE VERTICES, LIVE AREA)
// ============================================================================
function computeRingsAreaM2(rings) {
  let total = 0;
  for (const ring of rings || []) {
    if (!ring || ring.length < 3) continue;
    const pts = ring.map(([lon, lat]) => wgs84ToMga56(lon, lat));
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      s += x1 * y2 - x2 * y1;
    }
    total += Math.abs(s) / 2;
  }
  return total;
}

function extractEditableOuterRings(parcelGeoJson) {
  const geom = parcelGeoJson?.geometry;
  if (!geom) return [];
  const cleanRing = (ring) => {
    const copy = ring.map(([lon, lat]) => [Number(lon), Number(lat)]);
    if (copy.length > 1) {
      const f = copy[0], l = copy[copy.length - 1];
      if (Math.abs(f[0] - l[0]) < 1e-9 && Math.abs(f[1] - l[1]) < 1e-9) copy.pop();
    }
    return copy;
  };
  if (geom.type === "Polygon" && geom.coordinates?.length) {
    return [cleanRing(geom.coordinates[0])];
  }
  if (geom.type === "MultiPolygon" && geom.coordinates?.length) {
    return geom.coordinates.map((poly) => cleanRing(poly[0])).filter((r) => r.length >= 3);
  }
  return [];
}

function buildGeoJsonFromOuterRings(rings, prevFeature) {
  const closed = rings
    .filter((r) => r.length >= 3)
    .map((r) => [...r.map(([lo, la]) => [Number(lo.toFixed(7)), Number(la.toFixed(7))]), [Number(r[0][0].toFixed(7)), Number(r[0][1].toFixed(7))]]);
  const geometry =
    closed.length === 1
      ? { type: "Polygon", coordinates: [closed[0]] }
      : { type: "MultiPolygon", coordinates: closed.map((c) => [c]) };
  return {
    type: "Feature",
    properties: { ...(prevFeature?.properties || {}), boundary_edited: true },
    geometry,
  };
}

function renderBoundaryEditorOverlay() {
  if (!wbBoundaryEditLayer || !wbMap) return;
  wbBoundaryEditLayer.clearLayers();
  if (!boundaryEditMode || !boundaryEditRings?.length) return;

  // Draw live editable dashed amber polygon(s)
  boundaryEditRings.forEach((ring, rIdx) => {
    const latlngs = ring.map(([lon, lat]) => [lat, lon]);
    const livePoly = L.polygon(latlngs, {
      color: "#facc15",
      weight: 3,
      dashArray: "7,4",
      fillColor: "#facc15",
      fillOpacity: 0.14,
      interactive: false,
    }).addTo(wbBoundaryEditLayer);

    // Midpoint "+" handles to insert new corner vertices
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const midLon = (a[0] + b[0]) / 2;
      const midLat = (a[1] + b[1]) / 2;
      const midMarker = L.marker([midLat, midLon], {
        draggable: true,
        icon: L.divIcon({
          className: "leaflet-custom-pin",
          html: `<div title="Drag to insert new boundary corner" style="width:12px;height:12px;border-radius:50%;background:rgba(255,255,255,0.88);border:1.5px solid #d97706;color:#b45309;font-size:10px;font-weight:900;line-height:9px;text-align:center;cursor:copy;box-shadow:0 1px 3px rgba(0,0,0,0.4);">+</div>`,
          iconSize: [12, 12],
          iconAnchor: [6, 6],
        }),
      }).addTo(wbBoundaryEditLayer);
      midMarker.on("dragend", () => {
        const pos = midMarker.getLatLng();
        ring.splice(i + 1, 0, [pos.lng, pos.lat]);
        renderBoundaryEditorOverlay();
        updatePinModeUi();
      });
    }

    // Draggable corner vertex handles (right-click to delete)
    ring.forEach(([lon, lat], vIdx) => {
      const vMarker = L.marker([lat, lon], {
        draggable: true,
        icon: L.divIcon({
          className: "leaflet-custom-pin",
          html: `<div title="Drag corner to adjust boundary · Right-click to remove corner" style="width:13px;height:13px;border-radius:2px;background:#facc15;border:2px solid #0f172a;cursor:move;box-shadow:0 1px 4px rgba(0,0,0,0.55);"></div>`,
          iconSize: [13, 13],
          iconAnchor: [6.5, 6.5],
        }),
      }).addTo(wbBoundaryEditLayer);

      vMarker.on("drag", () => {
        const pos = vMarker.getLatLng();
        ring[vIdx] = [pos.lng, pos.lat];
        livePoly.setLatLngs(ring.map(([lo, la]) => [la, lo]));
        const areaM2 = computeRingsAreaM2(boundaryEditRings);
        const txt = document.getElementById("pinModeText");
        if (txt) {
          txt.textContent = `Edit Boundary Mode · Live Area: ${(areaM2 / 10000).toFixed(2)} ha (${Math.round(areaM2).toLocaleString("en-AU")} m²) — Drag amber corners · Click Save Boundary when finished.`;
        }
      });
      vMarker.on("dragend", () => {
        const pos = vMarker.getLatLng();
        ring[vIdx] = [pos.lng, pos.lat];
        renderBoundaryEditorOverlay();
        updatePinModeUi();
      });
      vMarker.on("contextmenu", (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (ring.length <= 3) {
          showToast("A property boundary must have at least 3 corners.", "warn", 2200);
          return;
        }
        ring.splice(vIdx, 1);
        renderBoundaryEditorOverlay();
        updatePinModeUi();
      });
    });
  });
}

function setBoundaryEditMode(on) {
  if (on && !spatial?.parcel_geojson) {
    showToast("Fetch Live NSW Cadastre first before editing the property boundary.", "warn", 2800);
    return;
  }
  boundaryEditMode = Boolean(on);
  const btn = document.getElementById("btnEditBoundary");
  if (btn) {
    btn.classList.toggle("btn-accent", boundaryEditMode);
    btn.classList.toggle("btn-outline", !boundaryEditMode);
  }
  if (boundaryEditMode) {
    const sel = document.getElementById("pinTypeSelect");
    if (sel) sel.value = "";
    if (measureModeActive) setMeasureMode(false);
    if (!spatial.original_parcel_geojson) {
      spatial.original_parcel_geojson = JSON.parse(JSON.stringify(spatial.parcel_geojson));
      spatial.original_parcel_area_m2 = spatial.parcel_area_m2;
      spatial.original_parcel_area_ha = spatial.parcel_area_ha;
    }
    boundaryEditRings = extractEditableOuterRings(spatial.parcel_geojson);
    const dpInput = document.getElementById("dpAreaOverrideInput");
    if (dpInput) {
      dpInput.value = spatial.dp_area_override_ha ? String(spatial.dp_area_override_ha) : "";
      dpInput.placeholder = `${(computeRingsAreaM2(boundaryEditRings) / 10000).toFixed(2)}`;
    }
    renderBoundaryEditorOverlay();
  } else {
    boundaryEditRings = null;
    if (wbBoundaryEditLayer) wbBoundaryEditLayer.clearLayers();
  }
  updatePinModeUi();
}

function saveEditedBoundary() {
  if (!spatial || !boundaryEditRings?.length) return;
  const newGeoJson = buildGeoJsonFromOuterRings(boundaryEditRings, spatial.parcel_geojson);
  const calcM2 = computeRingsAreaM2(boundaryEditRings);
  const dpOverrideRaw = Number(document.getElementById("dpAreaOverrideInput")?.value || 0);
  const finalM2 = dpOverrideRaw > 0 ? Math.round(dpOverrideRaw * 10000) : Math.round(calcM2);
  const finalHa = Number((finalM2 / 10000).toFixed(2));

  // Recalculate centroid from edited outer rings
  const allPts = boundaryEditRings.flat();
  const cLon = allPts.reduce((s, p) => s + p[0], 0) / allPts.length;
  const cLat = allPts.reduce((s, p) => s + p[1], 0) / allPts.length;
  const [cE, cN] = wgs84ToMga56(cLon, cLat);

  spatial.parcel_geojson = newGeoJson;
  spatial.parcel_area_m2 = finalM2;
  spatial.parcel_area_ha = finalHa;
  spatial.dp_area_override_ha = dpOverrideRaw > 0 ? dpOverrideRaw : null;
  spatial.centroid_lon = Number(cLon.toFixed(6));
  spatial.centroid_lat = Number(cLat.toFixed(6));
  spatial.centroid_easting_mga56 = Math.round(cE * 10) / 10;
  spatial.centroid_northing_mga56 = Math.round(cN * 10) / 10;
  spatial.boundary_edited = true;

  if (assessment && !assessment.is_multiple_occupancy) {
    assessment.block_size_m2 = finalM2;
    const fBlock = document.getElementById("fBlockM2");
    if (fBlock) fBlock.value = String(finalM2);
  }

  setBoundaryEditMode(false);
  aerialBackdropCache.clear();
  renderSpatialOnMap({ preserveView: true });
  recalculateAndRender();
  markDirty();
  if (typeof saveActiveJobToD1 === "function" && activeJobId && navigator.onLine) {
    saveActiveJobToD1().catch(() => {});
  }
  showToast(`Saved edited DP boundary (${finalHa} ha / ${finalM2.toLocaleString("en-AU")} m²) & updated all plans.`, "pass", 3600);
}

function resetBoundaryToNsw() {
  if (!spatial?.original_parcel_geojson) {
    showToast("Boundary is already using the original NSW Spatial Services polygon.", "info", 2400);
    return;
  }
  spatial.parcel_geojson = JSON.parse(JSON.stringify(spatial.original_parcel_geojson));
  spatial.parcel_area_m2 = spatial.original_parcel_area_m2 ?? Math.round(computeRingsAreaM2(extractEditableOuterRings(spatial.parcel_geojson)));
  spatial.parcel_area_ha = spatial.original_parcel_area_ha ?? Number((spatial.parcel_area_m2 / 10000).toFixed(2));
  spatial.dp_area_override_ha = null;
  spatial.boundary_edited = false;
  if (assessment && !assessment.is_multiple_occupancy && spatial.parcel_area_m2) {
    assessment.block_size_m2 = Math.round(spatial.parcel_area_m2);
    const fBlock = document.getElementById("fBlockM2");
    if (fBlock) fBlock.value = String(assessment.block_size_m2);
  }
  setBoundaryEditMode(false);
  aerialBackdropCache.clear();
  renderSpatialOnMap({ preserveView: true });
  recalculateAndRender();
  markDirty();
  showToast(`Restored original NSW cadastre boundary (${spatial.parcel_area_ha} ha).`, "info", 2800);
}

document.getElementById("pinTypeSelect")?.addEventListener("change", updatePinModeUi);
document.getElementById("btnExitPinMode")?.addEventListener("click", exitMapInteractiveModes);
document.getElementById("btnEditBoundary")?.addEventListener("click", () => setBoundaryEditMode(!boundaryEditMode));
document.getElementById("btnSaveBoundary")?.addEventListener("click", saveEditedBoundary);
document.getElementById("btnResetBoundary")?.addEventListener("click", resetBoundaryToNsw);
document.getElementById("btnMapMeasure")?.addEventListener("click", () => setMeasureMode(!measureModeActive));
document.getElementById("btnClearMeasure")?.addEventListener("click", () => {
  measurePoints = [];
  renderMeasureOverlay();
});
document.getElementById("btnMapFitLot")?.addEventListener("click", () => {
  if (!wbMap) return;
  if (wbParcelBounds) {
    wbMap.fitBounds(wbParcelBounds.pad(0.25));
  } else if ((assessment?.field_pins || []).length) {
    const pts = assessment.field_pins.map(getPinLatLng).filter(Boolean);
    if (pts.length) wbMap.fitBounds(L.latLngBounds(pts).pad(0.35));
  } else {
    showToast("Fetch Live NSW Cadastre first to zoom to the parcel.", "warn");
  }
});
document.getElementById("btnMapExpand")?.addEventListener("click", () => {
  const card = document.getElementById("mapStudioCard");
  const btn = document.getElementById("btnMapExpand");
  if (!card) return;
  const expanded = card.classList.toggle("map-expanded");
  if (btn) btn.textContent = expanded ? "✕ Collapse" : "⛶ Expand";
  setTimeout(() => wbMap?.invalidateSize(), 80);
});
document.querySelectorAll("#mapBasemapBar .basemap-btn").forEach((btn) => {
  btn.addEventListener("click", () => setBasemap(btn.dataset.basemap));
});

function syncMapOverlayVisibility() {
  if (!wbMap) return;
  const toggleLayer = (chkId, layer) => {
    if (!layer) return;
    const on = document.getElementById(chkId)?.checked !== false;
    if (on && !wbMap.hasLayer(layer)) wbMap.addLayer(layer);
    if (!on && wbMap.hasLayer(layer)) wbMap.removeLayer(layer);
  };
  toggleLayer("chkLayerCadastre", wbCadastreLayer);
  toggleLayer("chkLayerRoads", wbRoadsLayer);
  toggleLayer("chkLayerContours", wbContoursLayer);
  toggleLayer("chkLayerWater", wbWaterLayer);
  toggleLayer("chkLayerFootprints", wbFootprintsLayer);
  renderMapPins();
}

["chkLayerCadastre", "chkLayerRoads", "chkLayerContours", "chkLayerWater", "chkLayerFootprints", "chkLayerLabels"].forEach((id) => {
  document.getElementById(id)?.addEventListener("change", syncMapOverlayVisibility);
});

document.getElementById("btnDropGpsPin")?.addEventListener("click", () => {
  if (!navigator.geolocation) {
    showToast("GPS geolocation is not supported on this browser.", "warn");
    return;
  }
  const sel = document.getElementById("pinTypeSelect");
  const ptype = sel?.value || "eta_bed";
  if (sel && !sel.value) {
    sel.value = ptype;
    updatePinModeUi();
  }
  const btn = document.getElementById("btnDropGpsPin");
  btn.disabled = true;
  btn.textContent = "Locating...";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      btn.disabled = false;
      btn.textContent = "📍 My GPS";
      const { latitude, longitude, accuracy } = pos.coords;
      const dropped = dropPinAtLatLng(ptype, latitude, longitude);
      if (wbMap) wbMap.setView([latitude, longitude], Math.max(wbMap.getZoom(), 18));
      showToast(`Pinned ${dropped.label} via GPS (±${Math.round(accuracy)} m · E${Math.round(dropped.easting)} N${Math.round(dropped.northing)})`, "pass");
    },
    (err) => {
      btn.disabled = false;
      btn.textContent = "📍 My GPS";
      showToast(`GPS error: ${err.message}`, "error");
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
  );
});

function initWbMap() {
  if (wbMap) return;
  wbMap = L.map("wbMap", { maxZoom: 22 }).setView([-28.58, 153.18], 13);
  setBasemap(activeBasemap);
  wbCadastreLayer = L.layerGroup().addTo(wbMap);
  wbRoadsLayer = L.layerGroup().addTo(wbMap);
  wbContoursLayer = L.layerGroup().addTo(wbMap);
  wbWaterLayer = L.layerGroup().addTo(wbMap);
  wbDrawingsLayer = L.layerGroup().addTo(wbMap);
  wbFootprintsLayer = L.layerGroup().addTo(wbMap);
  wbRotateHandleLayer = L.layerGroup().addTo(wbMap);
  wbBoundaryEditLayer = L.layerGroup().addTo(wbMap);
  wbPinsLayer = L.layerGroup().addTo(wbMap);
  wbMeasureLayer = L.layerGroup().addTo(wbMap);

  L.control.scale({ metric: true, imperial: false, position: "bottomleft" }).addTo(wbMap);

  // Keep Leaflet's projection synced whenever banners open/close or map expands/resizes
  const mapDom = wbMap.getContainer();
  if (typeof ResizeObserver !== "undefined" && mapDom) {
    const ro = new ResizeObserver(() => {
      if (!wbMap) return;
      wbMap.invalidateSize({ animate: false, pan: false });
      if ((wbNeedsFitLot || wbMap.getZoom() < 5) && mapDom.offsetWidth > 40 && mapDom.offsetHeight > 40) {
        fitMapToParcelIfVisible();
      }
    });
    ro.observe(mapDom);
  }

  // Exact pixel-to-LatLng projection directly from live container bounds (eliminates banner/scroll shift drift!)
  const getExactClickLatLng = (ev) => {
    const oe = ev?.originalEvent;
    if (oe && typeof oe.clientX === "number" && typeof oe.clientY === "number" && mapDom) {
      const rect = mapDom.getBoundingClientRect();
      const pt = L.point(oe.clientX - rect.left, oe.clientY - rect.top);
      return wbMap.containerPointToLatLng(pt);
    }
    return ev.latlng;
  };

  wbMap.on("mousemove", (ev) => {
    const el = document.getElementById("mapCursorCoords");
    if (!el) return;
    const { lat, lng } = getExactClickLatLng(ev);
    const [e, n] = wgs84ToMga56(lng, lat);
    el.textContent = `GDA2020 MGA56: E ${Math.round(e)}  N ${Math.round(n)}  |  WGS84: ${lat.toFixed(5)}, ${lng.toFixed(5)}  (Z${wbMap.getZoom()})`;
  });

  wbMap.on("zoomend", () => {
    renderMapPins();
  });

  wbMap.on("click", (ev) => {
    if (boundaryEditMode) return;
    const exactLl = getExactClickLatLng(ev);
    if (locatePropertyMode) {
      const { lat, lng } = exactLl;
      setLocatePropertyMode(false);
      placeDraggablePropertyPin(lat, lng, { reverseGeocode: true, panToPin: false });
      return;
    }
    if (measureModeActive) {
      measurePoints.push(exactLl);
      renderMeasureOverlay();
      return;
    }
    if (drawMode) {
      drawMode.points.push([Number(exactLl.lat.toFixed(6)), Number(exactLl.lng.toFixed(6))]);
      if (drawMode.kind === "dimension" && drawMode.points.length >= 2) {
        finishCurrentDrawing();
      } else {
        renderDrawingsOnMap();
        updatePinModeUi();
      }
      return;
    }
    const ptype = document.getElementById("pinTypeSelect")?.value;
    if (!ptype) {
      if (editingDrawingId) {
        editingDrawingId = null;
        renderDrawingsOnMap();
      }
      return;
    }
    const { lat, lng } = exactLl;
    const dropped = dropPinAtLatLng(ptype, lat, lng);
    showToast(`Pinned ${dropped.label} (MGA56 E${Math.round(dropped.easting)} N${Math.round(dropped.northing)})`, "info", 2200);
  });

  renderPinPalette();
}

function getFootprintDimsForPin(pin) {
  const ft = pin.feature_type;
  let lM = pin.length_m ? Number(pin.length_m) : 0;
  let wM = pin.width_m ? Number(pin.width_m) : 0;
  if ((!lM || !wM) && BUILDING_DEFAULT_DIMS[ft]) {
    lM = lM || BUILDING_DEFAULT_DIMS[ft].lM;
    wM = wM || BUILDING_DEFAULT_DIMS[ft].wM;
  }
  if ((!lM || !wM) && lastModel) {
    const tr = lastModel.trench_layout || {};
    if (ft === "eta_bed" || ft === "reserve_laa") {
      lM = Number(tr.trench_length_m || 0);
      const nTr = Math.max(1, Number(tr.number_of_trenches || 1));
      wM = nTr * Number(tr.trench_width_m || 2) + (nTr - 1) * Number(tr.trench_separation_m || 0);
    } else if (ft === "reed_bed" && (lastModel.recommended_reed_bed_count || 0) > 0) {
      const nRb = Math.max(1, Number(lastModel.recommended_reed_bed_count || 1));
      const d = lastModel.recommended_reed_bed_dims || { length_m: 3.0, width_m: 1.9 };
      lM = nRb * Number(d.length_m || 3.0) + (nRb - 1) * 0.5;
      wM = Number(d.width_m || 1.9);
    } else if (ft === "septic_tank") {
      lM = 2.6;
      wM = 1.6;
    } else if (ft === "grease_arrestor") {
      lM = 1.8;
      wM = 1.2;
    }
  }
  return lM > 0 && wM > 0 ? { lM, wM } : null;
}

function rotateLocalToLatLng(lat, lng, dxM, dyScreenM, rotDeg = 0) {
  const mPerDegLat = 111132;
  const mPerDegLon = 111320 * Math.cos((lat * Math.PI) / 180);
  const rad = (Number(rotDeg || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Matches SVG clockwise screen rotation: +dxM = East, +dyScreenM = South (so -dyScreenM = North / Upslope)
  const rx = dxM * cos - dyScreenM * sin;
  const ry = dxM * sin + dyScreenM * cos;
  return [lat - ry / mPerDegLat, lng + rx / mPerDegLon];
}

function buildRotatedFootprintLatLngs(lat, lng, lM, wM, rotDeg = 0, offsetYScreenM = 0, offsetXM = 0) {
  const corners = [
    [offsetXM - lM / 2, offsetYScreenM - wM / 2],
    [offsetXM + lM / 2, offsetYScreenM - wM / 2],
    [offsetXM + lM / 2, offsetYScreenM + wM / 2],
    [offsetXM - lM / 2, offsetYScreenM + wM / 2],
  ];
  return corners.map(([dx, dy]) => rotateLocalToLatLng(lat, lng, dx, dy, rotDeg));
}

/** Computes the exact clockwise screen rotation angle (0..360°) of the nearest NSW elevation contour segment. */
function computeNearestContourAngleDeg(lat, lng) {
  const contours = spatial?.contours_geojson || [];
  if (!contours.length) return null;
  const mPerDegLat = 111132;
  const mPerDegLon = 111320 * Math.cos((lat * Math.PI) / 180);
  let best = null;
  for (const cf of contours) {
    const geom = cf?.geometry;
    if (!geom) continue;
    const lines = geom.type === "LineString" ? [geom.coordinates] : geom.type === "MultiLineString" ? geom.coordinates : [];
    for (const line of lines) {
      for (let i = 0; i < line.length - 1; i++) {
        const [x1, y1] = line[i];
        const [x2, y2] = line[i + 1];
        const ax = (x1 - lng) * mPerDegLon;
        const ay = (y1 - lat) * mPerDegLat;
        const bx = (x2 - lng) * mPerDegLon;
        const by = (y2 - lat) * mPerDegLat;
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy;
        if (len2 < 0.5) continue;
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
        const dM = Math.hypot(ax + t * dx, ay + t * dy);
        if (!best || dM < best.dM) {
          // Convert geographic (+East, +North) to SVG screen (+East, +South -> -dy)
          let deg = (Math.atan2(-dy, dx) * 180) / Math.PI;
          deg = ((deg % 360) + 360) % 360;
          if (deg >= 180) deg -= 180; // prefer clean 0..179° (user can Flip 180° for upslope catch drain)
          best = { dM, deg: Math.round(deg) };
        }
      }
    }
  }
  return best ? best.deg : null;
}

/** Draws true to-scale individual parallel ETA beds + upslope catch drain + individual reed bed cells + live rotation handle on Leaflet. */
function renderFootprintsOnMap(opts = {}) {
  if (!wbFootprintsLayer || !wbMap) return;
  wbFootprintsLayer.clearLayers();
  if (wbRotateHandleLayer && !opts.keepHandle) wbRotateHandleLayer.clearLayers();
  const pins = assessment?.field_pins || [];
  const isEtaLaa = (assessment?.land_application_type || "eta_beds") === "eta_beds";
  const reedBedPins = pins.filter((x) => x.feature_type === "reed_bed");
  const totalModelRb = Math.max(1, Number(lastModel?.recommended_reed_bed_count || 1));

  const BUILDING_TYPES = new Set(["dwelling", "secondary_dwelling", "tourist_cabin", "farm_shed", "commercial_kitchen"]);

  pins.forEach((p, idx) => {
    if (!itemMatchesReportFilter(p, activeMapReportFilter)) return;
    const ll = getPinLatLng(p);
    if (!ll) return;
    const [lat, lng] = ll;
    const spec = PIN_FEATURE_SPECS[p.feature_type] || PIN_FEATURE_SPECS.custom;
    const rot = Number(p.rotation_deg || 0);
    let handleOffsetM = 0;

    if ((p.feature_type === "eta_bed" || p.feature_type === "reserve_laa") && lastModel && isEtaLaa) {
      const tr = lastModel.trench_layout || {};
      const nBeds = Math.max(1, Number(tr.number_of_trenches || 1));
      const bLen = Number(p.length_m || tr.trench_length_m || 12);
      const bWid = Number(p.width_m || tr.trench_width_m || 2.0);
      const bSep = Number(tr.trench_separation_m || 2.0);
      const envW = nBeds * bWid + (nBeds - 1) * bSep;
      const isRes = p.feature_type === "reserve_laa";
      const col = isRes ? "#facc15" : "#ef4444";
      for (let b = 0; b < nBeds; b++) {
        const yOff = -envW / 2 + b * (bWid + bSep) + bWid / 2;
        L.polygon(buildRotatedFootprintLatLngs(lat, lng, bLen, bWid, rot, yOff), {
          color: isRes ? "#fde047" : "#fecaca",
          weight: 1.8,
          dashArray: isRes ? "5,4" : undefined,
          fillColor: col,
          fillOpacity: isRes ? 0.24 : 0.42,
          interactive: false,
        }).addTo(wbFootprintsLayer);
        if (!isRes) {
          L.polyline(
            [rotateLocalToLatLng(lat, lng, -bLen / 2 + 0.5, yOff, rot), rotateLocalToLatLng(lat, lng, bLen / 2 - 0.5, yOff, rot)],
            { color: "#fef08a", weight: 1.2, dashArray: "4,3", interactive: false },
          ).addTo(wbFootprintsLayer);
        }
      }
      if (!isRes) {
        // Upslope Catch Drain line (cyan dashed) — visually shows which side is upslope!
        const swaleY = -envW / 2 - 2.2;
        L.polyline(
          [rotateLocalToLatLng(lat, lng, -bLen / 2 - 2.2, swaleY, rot), rotateLocalToLatLng(lat, lng, bLen / 2 + 2.2, swaleY, rot)],
          { color: "#38bdf8", weight: 2.5, dashArray: "6,4", interactive: false },
        ).addTo(wbFootprintsLayer);
      }
      handleOffsetM = bLen / 2 + 4.5;
    } else if (p.feature_type === "reed_bed" && lastModel && (lastModel.recommended_reed_bed_count || 0) > 0) {
      const d = lastModel.recommended_reed_bed_dims || { length_m: 3.0, width_m: 2.4 };
      const cL = Number(p.length_m || d.length_m || 3.0);
      const cW = Number(p.width_m || d.width_m || 2.4);
      const mPerDegLat = 111132;
      const mPerDegLon = 111320 * Math.cos((lat * Math.PI) / 180);
      const localNeighbors = reedBedPins.filter((other) => {
        if (other === p) return false;
        const oll = getPinLatLng(other);
        return oll && Math.hypot((oll[1] - lng) * mPerDegLon, (oll[0] - lat) * mPerDegLat) <= 25;
      }).length;
      const nCells = Math.max(1, Math.round(totalModelRb / (localNeighbors + 1)));
      const gap = 0.45;
      const totL = nCells * cL + (nCells - 1) * gap;
      for (let c = 0; c < nCells; c++) {
        const xOff = -totL / 2 + c * (cL + gap) + cL / 2;
        L.polygon(buildRotatedFootprintLatLngs(lat, lng, cL, cW, rot, 0, xOff), {
          color: "#86efac",
          weight: 1.8,
          fillColor: "#16a34a",
          fillOpacity: 0.48,
          interactive: false,
        }).addTo(wbFootprintsLayer);
      }
      handleOffsetM = totL / 2 + 3.5;
    } else if (p.feature_type === "rfs_turning_circle") {
      const diamM = Number(p.length_m || p.width_m || 12.0);
      L.circle([lat, lng], {
        radius: diamM / 2,
        color: "#ef4444",
        weight: 2.2,
        dashArray: "6,4",
        fillColor: "#f87171",
        fillOpacity: 0.2,
        interactive: false,
      }).addTo(wbFootprintsLayer);
    } else if (p.feature_type === "rfs_water_tank") {
      const diamM = Number(p.length_m || 3.8);
      // 70 m dashed AS 2419.1 / RFS working hose-lay reach ring so you can visually verify all cabin/dwelling far walls fall within 70 m
      L.circle([lat, lng], {
        radius: 70,
        color: "#ef4444",
        weight: 1.5,
        dashArray: "7,5",
        fillColor: "#ef4444",
        fillOpacity: 0.04,
        interactive: false,
      }).addTo(wbFootprintsLayer);
      L.circle([lat, lng], {
        radius: Math.max(1.5, diamM / 2),
        color: "#ffffff",
        weight: 2.2,
        fillColor: "#dc2626",
        fillOpacity: 0.65,
        interactive: false,
      }).addTo(wbFootprintsLayer);
    } else if (BUILDING_TYPES.has(p.feature_type)) {
      const fp = getFootprintDimsForPin(p);
      if (fp) {
        const bMeta = resolveBuildingMeta(p);
        const bStroke = bMeta.da_status === "change_of_use" ? "#fbbf24" : bMeta.da_status === "existing_retained" ? "#cbd5e1" : "#ffffff";
        const bFill = bMeta.da_status === "change_of_use" ? "#b45309" : bMeta.da_status === "existing_retained" ? "#64748b" : "#15803d";
        const bDash = bMeta.da_status === "change_of_use" ? "6,3" : bMeta.da_status === "existing_retained" ? "3,3" : undefined;
        L.polygon(buildRotatedFootprintLatLngs(lat, lng, fp.lM, fp.wM, rot), {
          color: bStroke,
          weight: 2.3,
          dashArray: bDash,
          fillColor: bFill,
          fillOpacity: bMeta.da_status === "existing_retained" ? 0.3 : 0.48,
          interactive: false,
        }).addTo(wbFootprintsLayer);
        // Roof ridge centerline along building length
        L.polyline(
          [rotateLocalToLatLng(lat, lng, -fp.lM / 2, 0, rot), rotateLocalToLatLng(lat, lng, fp.lM / 2, 0, rot)],
          { color: bStroke, weight: 1.2, dashArray: "5,3", interactive: false },
        ).addTo(wbFootprintsLayer);
        handleOffsetM = fp.lM / 2 + 4.0;
      }
    } else {
      const fp = getFootprintDimsForPin(p);
      if (fp) {
        L.polygon(buildRotatedFootprintLatLngs(lat, lng, fp.lM, fp.wM, rot), {
          color: spec.color,
          weight: 2,
          dashArray: p.feature_type === "reserve_laa" ? "5,4" : undefined,
          fillColor: spec.color,
          fillOpacity: 0.28,
          interactive: false,
        }).addTo(wbFootprintsLayer);
        if (["eta_bed", "reserve_laa", "reed_bed"].includes(p.feature_type)) {
          handleOffsetM = fp.lM / 2 + 4;
        }
      }
    }

    // Live draggable CAD rotation handle for the selected rotatable wastewater or building pin!
    if (
      !opts.keepHandle &&
      wbRotateHandleLayer &&
      selectedRotPinIdx === idx &&
      handleOffsetM > 0 &&
      (["eta_bed", "reserve_laa", "reed_bed"].includes(p.feature_type) || BUILDING_TYPES.has(p.feature_type))
    ) {
      const hLatLng = rotateLocalToLatLng(lat, lng, handleOffsetM, 0, rot);
      const tetherLine = L.polyline([[lat, lng], hLatLng], { color: "#facc15", weight: 1.8, dashArray: "4,3", interactive: false }).addTo(wbRotateHandleLayer);
      const rHandle = L.marker(hLatLng, {
        draggable: true,
        zIndexOffset: 900,
        icon: L.divIcon({
          className: "leaflet-custom-pin",
          html: `<div title="Drag in a circle to rotate bed along the contour line (${Math.round(rot)}°)" style="width:20px;height:20px;border-radius:50%;background:#facc15;border:2px solid #0f172a;color:#0f172a;font-size:12px;font-weight:900;line-height:16px;text-align:center;cursor:grab;box-shadow:0 2px 6px rgba(0,0,0,0.5);">↻</div>`,
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        }),
      }).addTo(wbRotateHandleLayer);

      const mPerDegLat = 111132;
      const mPerDegLon = 111320 * Math.cos((lat * Math.PI) / 180);
      rHandle.on("drag", () => {
        const pos = rHandle.getLatLng();
        tetherLine.setLatLngs([[lat, lng], [pos.lat, pos.lng]]);
        const dxM = (pos.lng - lng) * mPerDegLon;
        const dyScreenM = -(pos.lat - lat) * mPerDegLat;
        let deg = (Math.atan2(dyScreenM, dxM) * 180) / Math.PI;
        deg = Math.round(((deg % 360) + 360) % 360);
        p.rotation_deg = deg;
        const readout = document.getElementById("mapMeasureReadout");
        if (readout) readout.textContent = `Rotating ${p.label}: ${deg}° (align blue catch drain upslope along contour)`;
        renderFootprintsOnMap({ keepHandle: true });
      });
      rHandle.on("dragend", () => {
        renderFootprintsOnMap();
        syncStateFromForm();
        showToast(`Rotated "${p.label}" to ${Math.round(p.rotation_deg || 0)}° — updated CAD plans.`, "pass", 2000);
      });
    }
  });
}

function buildLayerCheckboxesHtml(selectedLayers, cls = "pp-layer-chk") {
  const active = new Set(selectedLayers || ["common"]);
  const opts = [
    ["common", "All"],
    ["ossm", "OSSM"],
    ["see", "SEE"],
    ["secp", "SECP"],
    ["vmp", "VMP"],
    ["kpom", "KPoM"],
  ];
  return `
    <div class="ftf-popup-subbox">
      <div class="ftf-popup-subbox-title"><span>Show on Report Plans:</span></div>
      <div class="ftf-popup-layers-grid">
        ${opts.map(([k, lbl]) => `<label><input type="checkbox" class="${cls}" value="${k}" ${active.has(k) ? "checked" : ""} />${lbl}</label>`).join("")}
      </div>
    </div>
  `;
}

function buildPinEditorPopupHtml(pin, idx) {
  const typeOpts = Object.entries(PIN_FEATURE_SPECS)
    .map(([k, spec]) => `<option value="${k}" ${k === pin.feature_type ? "selected" : ""}>${escHtml(spec.label)}</option>`)
    .join("");
  const fp = getFootprintDimsForPin(pin);
  const rotVal = Math.round(((Number(pin.rotation_deg || 0) % 360) + 360) % 360);
  const isBuilding = BUILDING_PIN_TYPES.has(pin.feature_type);
  const isHabitable = ["dwelling", "secondary_dwelling", "tourist_cabin"].includes(pin.feature_type);
  const isRotatable = Boolean(fp) || isBuilding || ["eta_bed", "reserve_laa", "reed_bed"].includes(pin.feature_type);
  const effLayers = getEffectiveLayersForItem(pin);
  const bMeta = isBuilding ? resolveBuildingMeta(pin) : null;
  const couOpts = Object.entries(CHANGE_OF_USE_LABELS)
    .filter(([k]) => k !== "")
    .map(([k, lbl]) => `<option value="${k}" ${bMeta?.change_of_use_type === k ? "selected" : ""}>${escHtml(lbl)}</option>`)
    .join("");
  return `
    <div class="ftf-pin-popup" data-pin-popup-idx="${idx}" style="max-height:72vh; overflow-y:auto;">
      <div style="display:flex; align-items:center; gap:7px; margin-bottom:4px;">
        ${renderPinMarkerSvg(pin.feature_type, 24)}
        <strong style="font-size:0.86rem;">${isBuilding ? "Edit Building &amp; DA Specs" : "Edit Map Pin"}</strong>
      </div>
      <label>Pin Label</label>
      <input type="text" class="pp-label" value="${escHtml(pin.label)}" />
      <label>Feature Type</label>
      <select class="pp-type">${typeOpts}</select>
      ${isBuilding && bMeta ? `
        <div class="ftf-popup-subbox">
          <div class="ftf-popup-subbox-title">
            <span>Building DA Status &amp; Specs</span>
            <span class="pp-gfa-readout" style="color:var(--forest-700);">${bMeta.gfa_m2} m² GFA</span>
          </div>
          <label style="font-size:0.68rem;">DA Status</label>
          <select class="pp-da-status">
            <option value="proposed" ${bMeta.da_status === "proposed" ? "selected" : ""}>Proposed New Building (In DA)</option>
            <option value="change_of_use" ${bMeta.da_status === "change_of_use" ? "selected" : ""}>Existing — Change of Use (In DA)</option>
            <option value="existing_retained" ${bMeta.da_status === "existing_retained" ? "selected" : ""}>Existing Retained (Not in DA)</option>
          </select>
          <div class="pp-cou-wrap" style="display:${bMeta.da_status === "change_of_use" ? "block" : "none"}; margin-top:4px;">
            <label style="font-size:0.68rem;">Change of Use Type</label>
            <select class="pp-cou-type">${couOpts}</select>
            <input type="text" class="pp-cou-custom" placeholder="Custom CoU detail (optional)" value="${escHtml(bMeta.change_of_use_custom)}" style="margin-top:4px;" />
          </div>
          <div style="display:grid; grid-template-columns:${isHabitable ? "1fr 1fr 1fr" : "1fr 1fr"}; gap:5px; margin-top:5px;">
            ${isHabitable ? `<div><label style="font-size:0.66rem;">Bedrooms</label><input type="number" class="pp-beds" min="0" max="10" value="${bMeta.bedrooms}" /></div>` : ""}
            <div><label style="font-size:0.66rem;">Height (m)</label><input type="number" class="pp-height" step="0.1" min="2" max="15" value="${bMeta.building_height_m}" /></div>
            <div><label style="font-size:0.66rem;">Storeys</label><input type="number" class="pp-storeys" min="1" max="4" value="${bMeta.storeys}" /></div>
          </div>
          <div style="margin-top:5px;">
            <label style="font-size:0.66rem;">External Materials &amp; Colours</label>
            <input type="text" class="pp-materials" placeholder="e.g. Colorbond Monument roof, timber cladding" value="${escHtml(bMeta.materials_colours)}" />
          </div>
        </div>` : ""}
      ${isRotatable ? `
        <div class="ftf-popup-subbox">
          <div class="ftf-popup-subbox-title">
            <span>${isBuilding ? "Footprint &amp; Orientation" : "Rotation along Contour"}</span>
            <span class="pp-rot-val">${rotVal}°</span>
          </div>
          <input type="range" class="pp-rot" min="0" max="359" step="1" value="${rotVal}" />
          <div style="display:flex; gap:4px; margin-top:3px;">
            <button type="button" class="btn btn-outline btn-sm pp-snap-contour" style="flex:1; padding:2px 6px; font-size:0.7rem;" title="Align parallel to nearest NSW elevation contour">🧭 Snap to Contour</button>
            <button type="button" class="btn btn-outline btn-sm pp-flip-180" style="padding:2px 6px; font-size:0.7rem;" title="Flip 180°">⇄ Flip 180°</button>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:5px;">
            <div>
              <label style="font-size:0.68rem;">${pin.feature_type === "rfs_turning_circle" || pin.feature_type === "rfs_water_tank" ? "Diameter (m)" : "Length (m)"}</label>
              <input type="number" class="pp-len" step="0.1" min="0.5" placeholder="${fp ? fp.lM.toFixed(1) : "Auto"}" value="${pin.length_m ? Number(pin.length_m) : ""}" />
            </div>
            <div>
              <label style="font-size:0.68rem;">Width (m)</label>
              <input type="number" class="pp-wid" step="0.1" min="0.5" placeholder="${fp ? fp.wM.toFixed(1) : "Auto"}" value="${pin.width_m ? Number(pin.width_m) : ""}" />
            </div>
          </div>
        </div>` : ""}
      ${buildLayerCheckboxesHtml(effLayers, "pp-layer-chk")}
      <div class="ftf-popup-meta">
        MGA56: E ${Math.round(pin.easting_mga56 || 0)} · N ${Math.round(pin.northing_mga56 || 0)}<br/>
        Lat/Lng: ${Number(pin.latitude || 0).toFixed(5)}, ${Number(pin.longitude || 0).toFixed(5)}
      </div>
      <div style="display:flex; gap:6px; margin-top:8px;">
        <button type="button" class="btn btn-primary btn-sm pp-save" style="flex:1;">Apply</button>
        <button type="button" class="btn btn-outline btn-sm pp-dup" title="Duplicate pin nearby">Copy</button>
        <button type="button" class="btn btn-danger-outline btn-sm pp-del">Delete</button>
      </div>
    </div>
  `;
}

function renderMapPins() {
  if (!wbPinsLayer || !wbMap) return;
  wbPinsLayer.clearLayers();
  if (wbFootprintsLayer) wbFootprintsLayer.clearLayers();
  const pins = assessment?.field_pins || [];
  const zoom = wbMap.getZoom();
  // Compact precision markers; labels show on hover only by default (unless user checks 'Labels')
  const iconPx = zoom >= 19 ? 20 : zoom >= 17 ? 17 : 14;
  const showLabels = Boolean(document.getElementById("chkLayerLabels")?.checked);
  const markerMap = new Map();

  // Render true to-scale individual ETA beds, upslope catch drain, reed bed cells, buildings & active CAD rotation handle
  renderFootprintsOnMap();
  renderDrawingsOnMap();

  pins.forEach((p, idx) => {
    if (!itemMatchesReportFilter(p, activeMapReportFilter)) return;
    const ll = getPinLatLng(p);
    if (!ll) return;
    const [lat, lng] = ll;
    const spec = PIN_FEATURE_SPECS[p.feature_type] || PIN_FEATURE_SPECS.custom;

    const isTextLabel = p.feature_type === "custom_label";
    const iconHtml = isTextLabel
      ? `<div class="ftf-map-text-overlay" title="Drag anywhere on label to move · Click to edit or delete"><span style="opacity:0.75;font-size:10px;">⋮⋮</span><span>${escHtml(p.label)}</span></div>`
      : `
      <div class="ftf-map-pin-wrap${showLabels ? "" : " hide-lbl"}">
        ${renderPinMarkerSvg(p.feature_type, iconPx)}
        <span class="ftf-map-pin-label" style="border-left:3px solid ${spec.color};">${escHtml(p.label)}</span>
      </div>
    `;
    const marker = L.marker([lat, lng], {
      draggable: true,
      zIndexOffset: isTextLabel ? 500 : 0,
      icon: L.divIcon({
        className: "leaflet-custom-pin",
        html: iconHtml,
        iconSize: isTextLabel ? null : [iconPx, iconPx],
        iconAnchor: isTextLabel ? [0, 0] : [iconPx / 2, iconPx / 2],
        popupAnchor: isTextLabel ? [0, -16] : [0, -iconPx / 2 - 4],
      }),
    }).addTo(wbPinsLayer);

    marker.bindPopup(() => buildPinEditorPopupHtml(assessment.field_pins[idx], idx), { maxWidth: 300 });
    marker.on("popupopen", (ev) => {
      selectedRotPinIdx = idx;
      renderFootprintsOnMap();
      const root = ev.popup.getElement();
      if (!root) return;
      const rotSlider = root.querySelector(".pp-rot");
      const rotReadout = root.querySelector(".pp-rot-val");
      const statusSel = root.querySelector(".pp-da-status");
      const couWrap = root.querySelector(".pp-cou-wrap");
      const updateGfaPreview = () => {
        const gfaEl = root.querySelector(".pp-gfa-readout");
        if (!gfaEl) return;
        const l = Number(root.querySelector(".pp-len")?.value || getFootprintDimsForPin(assessment.field_pins[idx])?.lM || 10);
        const w = Number(root.querySelector(".pp-wid")?.value || getFootprintDimsForPin(assessment.field_pins[idx])?.wM || 7);
        const st = Math.max(1, Number(root.querySelector(".pp-storeys")?.value || 1));
        gfaEl.textContent = `${Math.round(l * w * st * 10) / 10} m² GFA`;
      };
      statusSel?.addEventListener("change", () => {
        if (couWrap) couWrap.style.display = statusSel.value === "change_of_use" ? "block" : "none";
      });
      root.querySelector(".pp-len")?.addEventListener("input", updateGfaPreview);
      root.querySelector(".pp-wid")?.addEventListener("input", updateGfaPreview);
      root.querySelector(".pp-storeys")?.addEventListener("input", updateGfaPreview);
      const applyLiveRot = (deg) => {
        const curPin = assessment.field_pins[idx];
        if (!curPin) return;
        const norm = Math.round(((Number(deg) % 360) + 360) % 360);
        curPin.rotation_deg = norm;
        if (rotSlider) rotSlider.value = String(norm);
        if (rotReadout) rotReadout.textContent = `${norm}°`;
        renderFootprintsOnMap();
        renderEmbeddedDrawingsPreview();
      };
      root.querySelector(".pp-save")?.addEventListener("click", () => {
        const curPin = assessment.field_pins[idx];
        if (!curPin) return;
        const nextLbl = root.querySelector(".pp-label")?.value.trim();
        const nextType = root.querySelector(".pp-type")?.value;
        const nextRot = rotSlider?.value;
        const nextLen = root.querySelector(".pp-len")?.value;
        const nextWid = root.querySelector(".pp-wid")?.value;
        const checkedLayers = Array.from(root.querySelectorAll(".pp-layer-chk:checked")).map((c) => c.value);
        if (nextLbl) curPin.label = nextLbl;
        if (nextType) curPin.feature_type = nextType;
        if (nextRot != null) curPin.rotation_deg = Number(nextRot);
        curPin.length_m = nextLen ? Number(nextLen) : null;
        curPin.width_m = nextWid ? Number(nextWid) : null;
        if (statusSel) {
          curPin.da_status = statusSel.value;
          curPin.change_of_use_type = root.querySelector(".pp-cou-type")?.value || "";
          curPin.change_of_use_custom = root.querySelector(".pp-cou-custom")?.value.trim() || "";
          const bedsEl = root.querySelector(".pp-beds");
          if (bedsEl) curPin.bedrooms = Number(bedsEl.value || 0);
          const hEl = root.querySelector(".pp-height");
          if (hEl && hEl.value) curPin.building_height_m = Number(hEl.value);
          const stEl = root.querySelector(".pp-storeys");
          if (stEl && stEl.value) curPin.storeys = Math.max(1, Number(stEl.value));
          curPin.materials_colours = root.querySelector(".pp-materials")?.value.trim() || "";
        }
        curPin.layers = checkedLayers.length ? checkedLayers : ["common"];
        curPin.layers_customized = true;
        marker.closePopup();
        recomputePinLocalCoords();
        renderMapPins();
        if (BUILDING_PIN_TYPES.has(curPin.feature_type)) {
          applySiteMetricsToSeeForm(false);
        }
        syncStateFromForm();
        showToast(`Updated "${curPin.label}".`, "pass", 2000);
      });
      rotSlider?.addEventListener("input", (e) => applyLiveRot(e.target.value));
      root.querySelector(".pp-snap-contour")?.addEventListener("click", () => {
        const curPin = assessment.field_pins[idx];
        const cll = curPin ? getPinLatLng(curPin) : null;
        if (!cll) return;
        const contourDeg = computeNearestContourAngleDeg(cll[0], cll[1]);
        if (contourDeg == null) {
          showToast("No NSW elevation contours loaded near this pin.", "warn", 2400);
          return;
        }
        applyLiveRot(contourDeg);
        showToast(`Aligned "${curPin.label}" parallel to contour (${contourDeg}°). Tap Flip 180° if catch drain is downhill.`, "pass", 3000);
      });
      root.querySelector(".pp-flip-180")?.addEventListener("click", () => {
        const curPin = assessment.field_pins[idx];
        if (!curPin) return;
        applyLiveRot((Number(curPin.rotation_deg || 0) + 180) % 360);
      });
      root.querySelector(".pp-dup")?.addEventListener("click", () => {
        const curPin = assessment.field_pins[idx];
        if (!curPin) return;
        marker.closePopup();
        dropPinAtLatLng(curPin.feature_type, Number(curPin.latitude) + 0.00009, Number(curPin.longitude) + 0.00009);
        showToast(`Duplicated "${curPin.label}" nearby — drag to position.`, "info", 2400);
      });
      root.querySelector(".pp-del")?.addEventListener("click", () => {
        const removed = assessment.field_pins.splice(idx, 1)[0];
        marker.closePopup();
        recomputePinLocalCoords();
        renderMapPins();
        syncStateFromForm();
        showToast(`Removed pin "${removed?.label || "Pin"}".`, "warn", 2200);
      });
    });

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      const [easting, northing] = wgs84ToMga56(pos.lng, pos.lat);
      p.latitude = Number(pos.lat.toFixed(6));
      p.longitude = Number(pos.lng.toFixed(6));
      p.easting_mga56 = easting;
      p.northing_mga56 = northing;
      recomputePinLocalCoords();
      renderMapPins();
      syncStateFromForm();
      showToast(`Moved ${p.label} → MGA56 E${Math.round(easting)} N${Math.round(northing)}`, "info", 2000);
    });

    markerMap.set(idx, marker);
  });

  // Live MGA56 setback calculations (LAA -> Boundary, LAA -> Watercourse, Septic -> Dwelling)
  const etaPin = pins.find((p) => p.feature_type === "eta_bed");
  const septicPin = pins.find((p) => p.feature_type === "septic_tank");
  const dwellingPin =
    pins.find((p) => p.feature_type === "dwelling") ||
    pins.find((p) => ["secondary_dwelling", "tourist_cabin", "farm_shed", "commercial_kitchen"].includes(p.feature_type));
  let setbackBanner = "";
  let measuredSetbacks = null;
  let septicToDwellingM = null;
  const parts = [];
  if (etaPin && etaPin.easting_mga56 && etaPin.northing_mga56 && Math.abs(etaPin.northing_mga56) > 1000 && spatial) {
    measuredSetbacks = computePinSetbacksMeters([etaPin.easting_mga56, etaPin.northing_mga56], spatial);
    if (measuredSetbacks.boundary_m != null) parts.push(`LAA→Boundary: <strong>${measuredSetbacks.boundary_m} m</strong>`);
    if (measuredSetbacks.watercourse_m != null) parts.push(`LAA→Watercourse: <strong>${measuredSetbacks.watercourse_m} m</strong>`);
  }
  if (septicPin?.easting_mga56 && dwellingPin?.easting_mga56) {
    septicToDwellingM = Math.round(Math.hypot(septicPin.easting_mga56 - dwellingPin.easting_mga56, septicPin.northing_mga56 - dwellingPin.northing_mga56) * 10) / 10;
    parts.push(`Septic→Dwelling: <strong>${septicToDwellingM} m</strong>`);
  }
  if (parts.length) {
    setbackBanner = `<div style="margin-top:8px; padding:7px 10px; border-radius:8px; background:var(--forest-50); border:1px solid var(--border); display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
      <span>Measured Setbacks (MGA56): ${parts.join(" · ")}</span>
      <button type="button" id="btnApplyPinSetbacks" class="btn btn-primary btn-sm" style="padding:3px 9px; font-size:0.74rem;">Apply to Setback Fields</button>
    </div>`;
  }

  const listEl = document.getElementById("pinsList");
  if (!listEl) {
    renderMapDrawingsList();
    renderCustomPlanSheetsList();
    return;
  }
  if (!pins.length) {
    listEl.innerHTML = `Pick any feature icon above and click the map (or tap <strong>My GPS</strong>) to place scaled GDA2020 pins. Drag pins directly on the map to adjust.`;
    renderMapDrawingsList();
    renderCustomPlanSheetsList();
    return;
  }

  const visibleCount = pins.filter((p) => itemMatchesReportFilter(p, activeMapReportFilter)).length;
  const filterNote = activeMapReportFilter === "all" ? `${pins.length}` : `${visibleCount} of ${pins.length} shown (${activeMapReportFilter.toUpperCase()} layer)`;
  listEl.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
      <strong style="color:var(--heading);">Placed Site Pins (${filterNote}) — drag cards to set plan legend order, click to edit:</strong>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" id="btnResetPinLayers" class="btn btn-outline btn-sm" style="padding:2px 8px; font-size:0.72rem;" title="Reset all pins back to clean default report layers (keeps wastewater pins on OSSM only)">🧹 Reset Pin Layers</button>
        <button type="button" id="btnClearAllPins" class="btn btn-danger-outline btn-sm" style="padding:2px 8px; font-size:0.72rem;">Clear All Pins</button>
      </div>
    </div>
    <div class="pin-manager-list" id="pinManagerList">
      ${pins.map((p, idx) => {
        const effLayers = getEffectiveLayersForItem(p);
        const isShown = itemMatchesReportFilter(p, activeMapReportFilter);
        const layerTags = effLayers.map((l) => {
          const lbl = l === "common" ? "ALL" : l.toUpperCase();
          return `<span class="pin-layer-tag layer-${escHtml(l)}">${escHtml(lbl)}</span>`;
        }).join("");
        return `
        <div class="pin-card${isShown ? "" : " pin-card-dimmed"}" draggable="true" data-pin-idx="${idx}">
          <div class="pin-card-main" data-zoom-pin="${idx}" title="Drag to reorder legend · Click to pan &amp; open editor">
            <span class="pin-drag-handle" aria-hidden="true">⋮⋮</span>
            ${renderPinMarkerSvg(p.feature_type, 24)}
            <div style="min-width:0;">
              <div class="pin-card-title">${escHtml(p.label)}</div>
              <div class="pin-card-coords">E ${Math.round(p.easting_mga56 || 0)} · N ${Math.round(p.northing_mga56 || 0)}</div>
              <div class="pin-layer-tags">${layerTags}</div>
            </div>
          </div>
          <div class="pin-card-actions">
            <button type="button" class="pin-icon-btn" data-edit-pin="${idx}" title="Rename, change type, layers or rotate">✎</button>
            <button type="button" class="pin-icon-btn danger" data-rm-pin="${idx}" title="Delete pin">✕</button>
          </div>
        </div>
      `;
      }).join("")}
    </div>
    ${setbackBanner}
  `;

  // Drag-and-drop pin reordering (directly controls Feature Legend & Coordinate Schedule sort order!)
  let draggedPinIdx = null;
  listEl.querySelectorAll(".pin-card[draggable='true']").forEach((card) => {
    card.addEventListener("dragstart", (e) => {
      draggedPinIdx = Number(card.dataset.pinIdx);
      card.classList.add("dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(draggedPinIdx));
      }
    });
    card.addEventListener("dragover", (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      if (Number(card.dataset.pinIdx) !== draggedPinIdx) {
        card.classList.add("drag-over");
      }
    });
    card.addEventListener("dragleave", () => {
      card.classList.remove("drag-over");
    });
    card.addEventListener("drop", (e) => {
      e.preventDefault();
      card.classList.remove("drag-over");
      const toIdx = Number(card.dataset.pinIdx);
      const fromIdx = draggedPinIdx != null ? draggedPinIdx : Number(e.dataTransfer?.getData("text/plain"));
      if (!Number.isInteger(fromIdx) || !Number.isInteger(toIdx) || fromIdx === toIdx) return;
      if (fromIdx < 0 || fromIdx >= assessment.field_pins.length || toIdx < 0 || toIdx >= assessment.field_pins.length) return;
      const [moved] = assessment.field_pins.splice(fromIdx, 1);
      assessment.field_pins.splice(toIdx, 0, moved);
      renderMapPins();
      syncStateFromForm();
      showToast(`Reordered "${moved.label}" in plan legend.`, "info", 1800);
    });
    card.addEventListener("dragend", () => {
      draggedPinIdx = null;
      listEl.querySelectorAll(".pin-card").forEach((c) => c.classList.remove("dragging", "drag-over"));
    });
  });

  listEl.querySelectorAll("[data-zoom-pin], [data-edit-pin]").forEach((el) => {
    el.addEventListener("click", () => {
      const idx = Number(el.dataset.zoomPin ?? el.dataset.editPin);
      const p = assessment.field_pins[idx];
      const ll = p ? getPinLatLng(p) : null;
      const m = markerMap.get(idx);
      if (ll && wbMap) {
        wbMap.setView(ll, Math.max(wbMap.getZoom(), 18), { animate: true });
      }
      if (m) m.openPopup();
    });
  });

  listEl.querySelectorAll("[data-rm-pin]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const removed = assessment.field_pins.splice(Number(btn.dataset.rmPin), 1)[0];
      recomputePinLocalCoords();
      renderMapPins();
      syncStateFromForm();
      showToast(`Removed pin "${removed?.label || "Pin"}".`, "warn", 2000);
    });
  });

  document.getElementById("btnResetPinLayers")?.addEventListener("click", () => {
    const n = tidyLegacyPinLayers(true);
    renderMapPins();
    syncStateFromForm();
    showToast(n > 0 ? `Tidied report layers on ${n} pin${n === 1 ? "" : "s"} (wastewater pins now OSSM-only).` : "All pins already use clean default report layers.", "pass", 2800);
  });

  document.getElementById("btnClearAllPins")?.addEventListener("click", async () => {
    const ok = await showConfirmDialog("Clear all map pins?", `Remove all ${pins.length} GDA2020 field pins from this project?`, "Clear All");
    if (!ok) return;
    assessment.field_pins = [];
    renderMapPins();
    syncStateFromForm();
    showToast("Cleared all map pins.", "info", 2000);
  });

  document.getElementById("btnApplyPinSetbacks")?.addEventListener("click", () => {
    if (measuredSetbacks?.boundary_m != null) {
      document.getElementById("fDistBound").value = measuredSetbacks.boundary_m;
    }
    if (measuredSetbacks?.watercourse_m != null) {
      document.getElementById("fDistWater").value = measuredSetbacks.watercourse_m;
    }
    if (septicToDwellingM != null) {
      document.getElementById("fDistSeptic").value = septicToDwellingM;
    }
    syncStateFromForm();
    showToast("Applied MGA56 pin setbacks to Site Evaluation form.", "pass", 2500);
  });

  renderMapDrawingsList();
  renderCustomPlanSheetsList();
}

// ============================================================================
// PHASE 1: INTERACTIVE CAD DRAWINGS (LINES, POLYGONS, DIMENSIONS) + REPORT LAYERS
// ============================================================================
function computePolylineLengthM(coordsLatLng) {
  let total = 0;
  for (let i = 1; i < (coordsLatLng || []).length; i++) {
    const [la1, lo1] = coordsLatLng[i - 1];
    const [la2, lo2] = coordsLatLng[i];
    const [e1, n1] = wgs84ToMga56(Number(lo1), Number(la1));
    const [e2, n2] = wgs84ToMga56(Number(lo2), Number(la2));
    total += Math.hypot(e2 - e1, n2 - n1);
  }
  return Math.round(total * 10) / 10;
}

function computePolygonAreaM2(coordsLatLng) {
  if (!coordsLatLng || coordsLatLng.length < 3) return 0;
  const pts = coordsLatLng.map(([la, lo]) => wgs84ToMga56(Number(lo), Number(la)));
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.round(Math.abs(s) / 2);
}

function setDrawMode(modeSpec) {
  if (modeSpec) {
    const sel = document.getElementById("pinTypeSelect");
    if (sel) sel.value = "";
    if (measureModeActive) setMeasureMode(false);
    if (boundaryEditMode) setBoundaryEditMode(false);
    drawMode = { kind: modeSpec.kind, subtype: modeSpec.subtype, points: [] };
  } else {
    drawMode = null;
  }
  renderDrawingsOnMap();
  updatePinModeUi();
}

function undoLastDrawPoint() {
  if (!drawMode || !drawMode.points.length) return;
  drawMode.points.pop();
  renderDrawingsOnMap();
  updatePinModeUi();
}

function finishCurrentDrawing() {
  if (!drawMode) return;
  const minPts = drawMode.kind === "polygon" ? 3 : 2;
  if (drawMode.points.length < minPts) {
    showToast(`Place at least ${minPts} points on the map before finishing.`, "warn", 2400);
    return;
  }
  const spec = MAP_DRAWING_SPECS[drawMode.subtype] || MAP_DRAWING_SPECS.custom_zone;
  assessment.map_drawings = assessment.map_drawings || [];
  const existingCount = assessment.map_drawings.filter((d) => d.subtype === drawMode.subtype).length;
  const baseLabel = drawMode.kind === "dimension"
    ? `${computePolylineLengthM(drawMode.points).toFixed(1)} m`
    : existingCount === 0
      ? spec.label
      : `${spec.label} ${existingCount + 1}`;
  const drwLayers = (drawMode.subtype === "public_road" || (drawMode.subtype === "driveway" && activeMapScope === "base") || activeMapScope === "base")
    ? ["common"]
    : [activeMapScope];
  const item = {
    id: `drw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: drawMode.kind,
    subtype: drawMode.subtype,
    label: baseLabel,
    coords: drawMode.points.map(([la, lo]) => [la, lo]),
    width_m: spec.widthM || null,
    length_m: drawMode.kind !== "polygon" ? computePolylineLengthM(drawMode.points) : null,
    area_m2: drawMode.kind === "polygon" ? computePolygonAreaM2(drawMode.points) : null,
    layers: drwLayers,
  };
  assessment.map_drawings.push(item);
  drawMode = null;
  renderDrawingsOnMap();
  renderMapDrawingsList();
  updatePinModeUi();
  syncStateFromForm();
  showToast(
    drawMode?.kind === "polygon" || item.area_m2
      ? `Saved CAD zone "${item.label}" (${item.area_m2 >= 10000 ? `${(item.area_m2 / 10000).toFixed(2)} ha` : `${item.area_m2} m²`}).`
      : `Saved CAD ${item.kind === "dimension" ? "distance" : "line"} "${item.label}" (${item.length_m} m).`,
    "pass",
    2800,
  );
}

function buildDrawingEditorPopupHtml(drw, idx) {
  const spec = MAP_DRAWING_SPECS[drw.subtype] || MAP_DRAWING_SPECS.custom_zone;
  const effLayers = getEffectiveLayersForItem(drw);
  const metricText = drw.kind === "polygon"
    ? `Area: ${drw.area_m2 >= 10000 ? `${(drw.area_m2 / 10000).toFixed(2)} ha` : `${Number(drw.area_m2 || 0).toLocaleString("en-AU")} m²`}`
    : `Length: ${Number(drw.length_m || 0).toFixed(1)} m`;
  return `
    <div class="ftf-pin-popup" data-drw-popup-idx="${idx}">
      <strong style="font-size:0.86rem; display:block; margin-bottom:4px;">Edit CAD ${drw.kind === "polygon" ? "Zone" : drw.kind === "dimension" ? "Distance Callout" : "Line"}</strong>
      <label>Label</label>
      <input type="text" class="dp-label" value="${escHtml(drw.label || spec.label)}" />
      ${drw.subtype === "driveway" ? `
        <label style="margin-top:4px;">Road / Driveway Width (m)</label>
        <input type="number" class="dp-width" step="0.5" min="2" max="15" value="${Number(drw.width_m || 4.0)}" />
      ` : ""}
      ${buildLayerCheckboxesHtml(effLayers, "dp-layer-chk")}
      <div class="ftf-popup-meta">${metricText} · ${drw.coords?.length || 0} vertices</div>
      <div style="display:flex; gap:5px; margin-top:8px; flex-wrap:wrap;">
        <button type="button" class="btn btn-primary btn-sm dp-save" style="flex:1;">Apply</button>
        ${drw.kind !== "dimension" ? `<button type="button" class="btn btn-outline btn-sm dp-edit-pts" title="Show draggable corner handles to move/add/delete vertices">${editingDrawingId === drw.id ? "✓ Done Pts" : "✎ Move Pts"}</button>` : ""}
        <button type="button" class="btn btn-danger-outline btn-sm dp-del">Delete</button>
      </div>
    </div>
  `;
}

function updateDimensionLabelMetres(drw, newLenM) {
  drw.length_m = newLenM;
  const formatted = `${newLenM.toFixed(1)} m`;
  const cur = String(drw.label || "").trim();
  if (!cur || /^\d+(?:\.\d+)?\s*m$/i.test(cur)) {
    drw.label = formatted;
  } else if (/\d+(?:\.\d+)?\s*m\b/i.test(cur)) {
    drw.label = cur.replace(/\d+(?:\.\d+)?\s*m\b/i, formatted);
  }
}

function renderDrawingsOnMap() {
  if (!wbDrawingsLayer || !wbMap) return;
  wbDrawingsLayer.clearLayers();
  const drawings = assessment?.map_drawings || [];

  drawings.forEach((drw, idx) => {
    if (!itemMatchesReportFilter(drw, activeMapReportFilter)) return;
    const pts = (drw.coords || []).filter((c) => Array.isArray(c) && c.length >= 2);
    if (pts.length < 2) return;
    const spec = MAP_DRAWING_SPECS[drw.subtype] || MAP_DRAWING_SPECS.custom_zone;
    let layer = null;
    let labelMarker = null;

    const attachDrawingLabelMarker = (defaultPos, html, borderCol) => {
      const pos = Array.isArray(drw.label_pos) && drw.label_pos.length >= 2 ? drw.label_pos : defaultPos;
      const lm = L.marker(pos, {
        draggable: true,
        zIndexOffset: 420,
        icon: L.divIcon({
          className: "leaflet-custom-pin",
          html: `<div class="ftf-cad-label-overlay" style="border-color:${borderCol};" title="Drag label to reposition · Click to edit">${html}</div>`,
          iconSize: null,
          iconAnchor: [0, 0],
          popupAnchor: [0, -14],
        }),
      }).addTo(wbDrawingsLayer);
      lm.on("dragend", () => {
        const p = lm.getLatLng();
        drw.label_pos = [Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6))];
        syncStateFromForm();
        showToast(`Repositioned "${drw.label}" label.`, "info", 1600);
      });
      return lm;
    };

    if (drw.kind === "polygon" && pts.length >= 3) {
      layer = L.polygon(pts, {
        color: spec.color || "#22c55e",
        weight: 2.2,
        dashArray: spec.dash || "6,3",
        fillColor: spec.color || "#22c55e",
        fillOpacity: 0.24,
      }).addTo(wbDrawingsLayer);
      const center = layer.getBounds().getCenter();
      const areaTxt = drw.area_m2 >= 10000 ? `${(drw.area_m2 / 10000).toFixed(2)} ha` : `${Number(drw.area_m2 || 0).toLocaleString("en-AU")} m²`;
      labelMarker = attachDrawingLabelMarker(
        [center.lat, center.lng],
        `<span style="opacity:0.7;font-size:9px;">⋮⋮</span><span>${escHtml(drw.label)} (${areaTxt})</span>`,
        spec.color || "#22c55e",
      );
    } else if (drw.kind === "dimension") {
      layer = L.polyline(pts, {
        color: "#facc15",
        weight: 2.5,
        dashArray: "5,3",
      }).addTo(wbDrawingsLayer);
      const mid = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
      labelMarker = attachDrawingLabelMarker(
        mid,
        `<span style="color:#fef08a;">↔ ${escHtml(drw.label || `${Number(drw.length_m || 0).toFixed(1)} m`)}</span>`,
        "#facc15",
      );

      // Always-draggable Start & End endpoint handles on pinned distance lines!
      [0, pts.length - 1].forEach((ptIdx) => {
        const endHandle = L.marker(pts[ptIdx], {
          draggable: true,
          zIndexOffset: 650,
          icon: L.divIcon({
            className: "leaflet-custom-pin",
            html: `<div title="Drag to reposition ${ptIdx === 0 ? "start" : "end"} point of distance line" style="width:14px;height:14px;border-radius:50%;background:#facc15;border:2.5px solid #0f172a;cursor:grab;box-shadow:0 1px 5px rgba(0,0,0,0.7);"></div>`,
            iconSize: [14, 14],
            iconAnchor: [7, 7],
          }),
        }).addTo(wbDrawingsLayer);
        endHandle.on("drag", () => {
          const p = endHandle.getLatLng();
          drw.coords[ptIdx] = [Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6))];
          layer.setLatLngs(drw.coords);
          const newLen = computePolylineLengthM(drw.coords);
          updateDimensionLabelMetres(drw, newLen);
          if (!drw.label_pos && labelMarker) {
            const mLat = (drw.coords[0][0] + drw.coords[drw.coords.length - 1][0]) / 2;
            const mLng = (drw.coords[0][1] + drw.coords[drw.coords.length - 1][1]) / 2;
            labelMarker.setLatLng([mLat, mLng]);
            const el = labelMarker.getElement()?.querySelector("span");
            if (el) el.textContent = `↔ ${drw.label}`;
          }
          const readout = document.getElementById("mapMeasureReadout");
          if (readout) readout.textContent = `Adjusting distance: ${drw.label} (${newLen.toFixed(1)} m)`;
        });
        endHandle.on("dragend", () => {
          renderDrawingsOnMap();
          renderMapDrawingsList();
          syncStateFromForm();
          showToast(`Updated distance to ${Number(drw.length_m || 0).toFixed(1)} m.`, "pass", 1800);
        });
      });
    } else {
      layer = L.polyline(pts, {
        color: drw.subtype === "driveway" ? "#e2e8f0" : (spec.color || "#f97316"),
        weight: drw.subtype === "driveway" ? 6 : 3,
        dashArray: drw.subtype === "driveway" ? undefined : (spec.dash || "5,3"),
        opacity: 0.92,
      }).addTo(wbDrawingsLayer);
      if (drw.subtype === "driveway") {
        L.polyline(pts, { color: "#475569", weight: 1.4, dashArray: "6,4", interactive: false }).addTo(wbDrawingsLayer);
      }
      const midIdx = Math.floor(pts.length / 2);
      const mid = pts.length === 2 ? [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2] : pts[midIdx];
      labelMarker = attachDrawingLabelMarker(
        mid,
        `<span style="opacity:0.7;font-size:9px;">⋮⋮</span><span>${escHtml(drw.label)}${drw.length_m ? ` (${Math.round(drw.length_m)} m)` : ""}</span>`,
        spec.color || "#e2e8f0",
      );
    }

    const bindDrawingPopup = (target) => {
      if (!target) return;
      target.bindPopup(() => buildDrawingEditorPopupHtml(assessment.map_drawings[idx], idx), { maxWidth: 270 });
      target.on("popupopen", (ev) => {
        const root = ev.popup.getElement();
        if (!root) return;
        root.querySelector(".dp-save")?.addEventListener("click", () => {
          const cur = assessment.map_drawings[idx];
          if (!cur) return;
          const nextLbl = root.querySelector(".dp-label")?.value.trim();
          const nextW = root.querySelector(".dp-width")?.value;
          const checked = Array.from(root.querySelectorAll(".dp-layer-chk:checked")).map((c) => c.value);
          if (nextLbl) cur.label = nextLbl;
          if (nextW) cur.width_m = Number(nextW);
          cur.layers = checked.length ? checked : ["common"];
          target.closePopup();
          renderDrawingsOnMap();
          renderMapDrawingsList();
          syncStateFromForm();
          showToast(`Updated "${cur.label}".`, "pass", 2000);
        });
        root.querySelector(".dp-edit-pts")?.addEventListener("click", () => {
          const cur = assessment.map_drawings[idx];
          if (!cur) return;
          editingDrawingId = editingDrawingId === cur.id ? null : cur.id;
          target.closePopup();
          renderDrawingsOnMap();
          if (editingDrawingId) {
            showToast(`Vertex edit active on "${cur.label}" — drag amber corners, drag + midpoints to add, right-click to delete.`, "info", 3200);
          }
        });
        root.querySelector(".dp-del")?.addEventListener("click", () => {
          const removed = assessment.map_drawings.splice(idx, 1)[0];
          if (editingDrawingId === removed?.id) editingDrawingId = null;
          target.closePopup();
          renderDrawingsOnMap();
          renderMapDrawingsList();
          syncStateFromForm();
          showToast(`Removed CAD drawing "${removed?.label || "Shape"}".`, "warn", 2000);
        });
      });
    };
    bindDrawingPopup(layer);
    bindDrawingPopup(labelMarker);

    // Interactive vertex editing handles for selected polyline or polygon CAD shape
    if (editingDrawingId && drw.id === editingDrawingId && drw.kind !== "dimension") {
      const isPoly = drw.kind === "polygon";
      const segCount = isPoly ? pts.length : pts.length - 1;
      for (let s = 0; s < segCount; s++) {
        const a = pts[s];
        const b = pts[(s + 1) % pts.length];
        const midM = L.marker([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], {
          draggable: true,
          zIndexOffset: 620,
          icon: L.divIcon({
            className: "leaflet-custom-pin",
            html: `<div title="Drag to insert new corner" style="width:12px;height:12px;border-radius:50%;background:#fff;border:1.5px solid #d97706;color:#b45309;font-size:10px;font-weight:900;line-height:9px;text-align:center;cursor:copy;">+</div>`,
            iconSize: [12, 12],
            iconAnchor: [6, 6],
          }),
        }).addTo(wbDrawingsLayer);
        midM.on("dragend", () => {
          const p = midM.getLatLng();
          drw.coords.splice(s + 1, 0, [Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6))]);
          if (isPoly) drw.area_m2 = computePolygonAreaM2(drw.coords);
          else drw.length_m = computePolylineLengthM(drw.coords);
          renderDrawingsOnMap();
          renderMapDrawingsList();
          syncStateFromForm();
        });
      }
      pts.forEach((pt, vIdx) => {
        const vM = L.marker(pt, {
          draggable: true,
          zIndexOffset: 660,
          icon: L.divIcon({
            className: "leaflet-custom-pin",
            html: `<div title="Drag corner to adjust · Right-click to delete corner" style="width:13px;height:13px;border-radius:2px;background:#facc15;border:2px solid #0f172a;cursor:move;box-shadow:0 1px 4px rgba(0,0,0,0.6);"></div>`,
            iconSize: [13, 13],
            iconAnchor: [6.5, 6.5],
          }),
        }).addTo(wbDrawingsLayer);
        vM.on("drag", () => {
          const p = vM.getLatLng();
          drw.coords[vIdx] = [Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6))];
          layer?.setLatLngs(drw.coords);
          const readout = document.getElementById("mapMeasureReadout");
          if (isPoly) {
            drw.area_m2 = computePolygonAreaM2(drw.coords);
            if (readout) readout.textContent = `Editing "${drw.label}": ${drw.area_m2 >= 10000 ? `${(drw.area_m2 / 10000).toFixed(2)} ha` : `${drw.area_m2} m²`}`;
          } else {
            drw.length_m = computePolylineLengthM(drw.coords);
            if (readout) readout.textContent = `Editing "${drw.label}": ${drw.length_m.toFixed(1)} m`;
          }
        });
        vM.on("dragend", () => {
          renderDrawingsOnMap();
          renderMapDrawingsList();
          syncStateFromForm();
        });
        vM.on("contextmenu", (ev) => {
          L.DomEvent.stopPropagation(ev);
          const minPts = isPoly ? 3 : 2;
          if (drw.coords.length <= minPts) {
            showToast(`Must keep at least ${minPts} points.`, "warn", 2000);
            return;
          }
          drw.coords.splice(vIdx, 1);
          if (isPoly) drw.area_m2 = computePolygonAreaM2(drw.coords);
          else drw.length_m = computePolylineLengthM(drw.coords);
          renderDrawingsOnMap();
          renderMapDrawingsList();
          syncStateFromForm();
        });
      });
    }
  });

  // Render live in-progress drawing sketch
  if (drawMode && drawMode.points.length) {
    const spec = MAP_DRAWING_SPECS[drawMode.subtype] || MAP_DRAWING_SPECS.custom_zone;
    if (drawMode.kind === "polygon" && drawMode.points.length >= 3) {
      L.polygon(drawMode.points, { color: spec.color || "#22c55e", weight: 2.5, dashArray: "6,4", fillOpacity: 0.22, interactive: false }).addTo(wbDrawingsLayer);
    } else if (drawMode.points.length >= 2) {
      L.polyline(drawMode.points, { color: spec.color || "#facc15", weight: 3, dashArray: "6,4", interactive: false }).addTo(wbDrawingsLayer);
    }
    drawMode.points.forEach((pt) => {
      L.circleMarker(pt, { radius: 5, color: "#0f172a", weight: 2, fillColor: spec.color || "#facc15", fillOpacity: 1, interactive: false }).addTo(wbDrawingsLayer);
    });
  }
}

function renderMapDrawingsList() {
  const el = document.getElementById("mapDrawingsList");
  if (!el) return;
  const drawings = assessment?.map_drawings || [];
  if (!drawings.length) {
    el.innerHTML = "";
    return;
  }
  el.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
      <strong style="color:var(--heading);">Drawn CAD Features (${drawings.length}) — click to pan/edit, layer badges control report visibility:</strong>
    </div>
    <div style="display:flex; flex-wrap:wrap; gap:6px;">
      ${drawings.map((d, idx) => {
        const spec = MAP_DRAWING_SPECS[d.subtype] || MAP_DRAWING_SPECS.custom_zone;
        const metric = d.kind === "polygon"
          ? (d.area_m2 >= 10000 ? `${(d.area_m2 / 10000).toFixed(2)} ha` : `${Number(d.area_m2 || 0).toLocaleString("en-AU")} m²`)
          : `${Number(d.length_m || 0).toFixed(1)} m`;
        const lyrs = getEffectiveLayersForItem(d).map((l) => l.toUpperCase()).join(",");
        return `<span class="vault-file-chip" style="border-left:3px solid ${spec.color}; gap:6px;">
          <button type="button" data-zoom-drw="${idx}" style="border:none; background:none; color:inherit; cursor:pointer; font-weight:700; padding:0;">${escHtml(d.label)} · ${metric}</button>
          <span style="font-size:0.68rem; color:var(--muted);">[${escHtml(lyrs)}]</span>
          <button type="button" data-rm-drw="${idx}" style="border:none; background:none; color:var(--fail-fg); cursor:pointer; font-weight:800; padding:0 2px;" title="Delete CAD feature">✕</button>
        </span>`;
      }).join("")}
    </div>
  `;
  el.querySelectorAll("[data-zoom-drw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const d = assessment.map_drawings[Number(btn.dataset.zoomDrw)];
      if (d?.coords?.length && wbMap) {
        wbMap.fitBounds(L.latLngBounds(d.coords).pad(0.4), { maxZoom: 19 });
      }
    });
  });
  el.querySelectorAll("[data-rm-drw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const removed = assessment.map_drawings.splice(Number(btn.dataset.rmDrw), 1)[0];
      renderDrawingsOnMap();
      renderMapDrawingsList();
      syncStateFromForm();
      showToast(`Removed "${removed?.label || "Drawing"}".`, "warn", 2000);
    });
  });
}

// ============================================================================
// PHASE 2: MULTI-VIEW CUSTOM PLAN SHEET MANAGER (CAPTURE, PREVIEW, DOCX EMBED)
// ============================================================================
function nextDrawingCodeForReport(rep) {
  const r = String(rep || "ossm").toLowerCase();
  const baseStart = r === "ossm" ? 4 : 3;
  const existing = (assessment?.custom_plan_views || []).filter((pv) => String(pv.report_type || "").toLowerCase() === r);
  return `${r.toUpperCase()}-GIS-0${baseStart + existing.length}`;
}

function syncPlanViewLayerDefaults(rep) {
  const r = String(rep || "ossm").toLowerCase();
  document.querySelectorAll("#planViewCapturePanel .pv-layer-chk").forEach((chk) => {
    chk.checked = chk.value === "common" || chk.value === r;
  });
  const codeInp = document.getElementById("pvDrawingCode");
  if (codeInp) codeInp.value = nextDrawingCodeForReport(r);
}

function openPlanViewCapturePanel(editIdx = null) {
  if (!wbMap) return;
  const panel = document.getElementById("planViewCapturePanel");
  if (!panel) return;
  editingPlanViewIdx = Number.isInteger(editIdx) ? editIdx : null;
  const repSel = document.getElementById("pvReportType");
  const codeInp = document.getElementById("pvDrawingCode");
  const titleInp = document.getElementById("pvTitle");
  const saveBtn = document.getElementById("btnSavePlanView");

  if (editingPlanViewIdx != null && assessment?.custom_plan_views?.[editingPlanViewIdx]) {
    const pv = assessment.custom_plan_views[editingPlanViewIdx];
    if (repSel) repSel.value = pv.report_type || "see";
    if (codeInp) codeInp.value = pv.drawing_code || "";
    if (titleInp) titleInp.value = pv.title || "";
    const activeL = new Set(pv.include_layers || ["common", pv.report_type || "see"]);
    document.querySelectorAll("#planViewCapturePanel .pv-layer-chk").forEach((chk) => {
      chk.checked = activeL.has(chk.value);
    });
    if (saveBtn) saveBtn.textContent = "💾 Update Plan Sheet (Keeps Bounds)";
  } else {
    const defaultRep = activeMapScope && activeMapScope !== "base" ? activeMapScope : "see";
    if (repSel) repSel.value = defaultRep;
    const curRep = repSel?.value || "see";
    syncPlanViewLayerDefaults(curRep);
    if (titleInp) {
      const defaultTitles = {
        ossm: "Wastewater System Detail Plan",
        see: "Proposed Site & RFS Bushfire Access Plan",
        secp: "Erosion & Sediment Control Detail Plan",
        vmp: "Vegetation Restoration & Buffer Plan",
        kpom: "Koala Habitat & Offset Plan",
      };
      titleInp.value = defaultTitles[curRep] || "Custom Site Plan";
    }
    if (saveBtn) saveBtn.textContent = "💾 Save Custom Plan Sheet";
  }
  panel.style.display = "block";
}

function saveCapturedPlanView() {
  if (!wbMap || !assessment) return;
  const b = wbMap.getBounds();
  const reportType = document.getElementById("pvReportType")?.value || "ossm";
  const drawingCode = (document.getElementById("pvDrawingCode")?.value || nextDrawingCodeForReport(reportType)).trim().toUpperCase();
  const title = (document.getElementById("pvTitle")?.value || "Custom Site Plan").trim();
  const includeLayers = Array.from(document.querySelectorAll("#planViewCapturePanel .pv-layer-chk:checked")).map((c) => c.value);

  assessment.custom_plan_views = assessment.custom_plan_views || [];
  if (editingPlanViewIdx != null && assessment.custom_plan_views[editingPlanViewIdx]) {
    const existing = assessment.custom_plan_views[editingPlanViewIdx];
    existing.report_type = reportType;
    existing.drawing_code = drawingCode;
    existing.title = title;
    existing.include_layers = includeLayers.length ? includeLayers : ["common", reportType];
    existing.show_contours = document.getElementById("chkLayerContours")?.checked !== false;
    existing.show_watercourses = document.getElementById("chkLayerWater")?.checked !== false;
    existing.show_cadastre = document.getElementById("chkLayerCadastre")?.checked !== false;
    editingPlanViewIdx = null;
    const panel = document.getElementById("planViewCapturePanel");
    if (panel) panel.style.display = "none";
    renderCustomPlanSheetsList();
    syncStateFromForm();
    showToast(`Updated custom plan sheet "${drawingCode}: ${title}".`, "pass", 2800);
    return;
  }

  assessment.custom_plan_views.push({
    id: `pv_${Date.now().toString(36)}`,
    report_type: reportType,
    drawing_code: drawingCode,
    title,
    bounds: {
      south: Number(b.getSouth().toFixed(6)),
      west: Number(b.getWest().toFixed(6)),
      north: Number(b.getNorth().toFixed(6)),
      east: Number(b.getEast().toFixed(6)),
    },
    include_layers: includeLayers.length ? includeLayers : ["common", reportType],
    show_contours: document.getElementById("chkLayerContours")?.checked !== false,
    show_watercourses: document.getElementById("chkLayerWater")?.checked !== false,
    show_cadastre: document.getElementById("chkLayerCadastre")?.checked !== false,
  });

  const panel = document.getElementById("planViewCapturePanel");
  if (panel) panel.style.display = "none";
  renderCustomPlanSheetsList();
  syncStateFromForm();
  showToast(`Saved custom plan sheet "${drawingCode}: ${title}" — will embed automatically into ${reportType.toUpperCase()} .DOCX!`, "pass", 3600);
}

function renderCustomPlanSheetsList() {
  const el = document.getElementById("customPlanSheetsList");
  if (!el) return;
  const allViews = assessment?.custom_plan_views || [];
  const indexedViews = allViews
    .map((pv, idx) => ({ pv, idx }))
    .filter(({ pv }) => activeMapScope === "base" || String(pv.report_type || "").toLowerCase() === activeMapScope);
  if (!indexedViews.length) {
    el.innerHTML = "";
    return;
  }
  const scopeTitle = activeMapScope === "base" ? "All Reports" : activeMapScope.toUpperCase();
  el.innerHTML = `
    <div style="border:1px solid var(--border); border-radius:8px; padding:8px 10px; background:var(--surface-alt);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <strong style="color:var(--heading);">📸 Saved ${escHtml(scopeTitle)} Custom Plan Sheets (${indexedViews.length}) — auto-embedded into ${escHtml(scopeTitle)} .DOCX:</strong>
      </div>
      <div style="display:flex; flex-direction:column; gap:6px;">
        ${indexedViews.map(({ pv, idx }) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; padding:5px 8px; border-radius:6px; background:var(--surface); border:1px solid var(--border);">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span class="badge badge-info">${escHtml((pv.report_type || "ossm").toUpperCase())}</span>
              <strong style="font-size:0.78rem; color:var(--heading);">${escHtml(pv.drawing_code)}</strong>
              <span style="font-size:0.78rem; color:var(--ink);">${escHtml(pv.title)}</span>
              <span style="font-size:0.7rem; color:var(--muted);">Layers: ${escHtml((pv.include_layers || []).map((l) => l.toUpperCase()).join(", "))}</span>
            </div>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" data-pv-preview="${idx}" style="padding:2px 8px; font-size:0.72rem;">👁 Preview</button>
              <button type="button" class="btn btn-outline btn-sm" data-pv-zoom="${idx}" style="padding:2px 8px; font-size:0.72rem;">⌖ Zoom</button>
              <button type="button" class="btn btn-outline btn-sm" data-pv-reframe="${idx}" style="padding:2px 8px; font-size:0.72rem;" title="Update this sheet's framing bounds to the current map view">↻ Re-frame</button>
              <button type="button" class="btn btn-outline btn-sm" data-pv-edit="${idx}" style="padding:2px 8px; font-size:0.72rem;" title="Edit title, drawing code, report or layers">✎ Edit</button>
              <button type="button" class="btn btn-danger-outline btn-sm" data-pv-del="${idx}" style="padding:2px 7px; font-size:0.72rem;">✕</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  el.querySelectorAll("[data-pv-preview]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const pv = assessment.custom_plan_views[Number(btn.dataset.pvPreview)];
      if (!pv) return;
      btn.disabled = true;
      btn.textContent = "Rendering...";
      try {
        const svg = await buildCustomPlanViewSvgWithBackdrop(pv);
        openSvgLightbox(`${pv.drawing_code} — ${pv.title}`, svg);
      } finally {
        btn.disabled = false;
        btn.textContent = "👁 Preview";
      }
    });
  });

  el.querySelectorAll("[data-pv-zoom]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pv = assessment.custom_plan_views[Number(btn.dataset.pvZoom)];
      if (pv?.bounds && wbMap) {
        wbMap.fitBounds([[pv.bounds.south, pv.bounds.west], [pv.bounds.north, pv.bounds.east]]);
      }
    });
  });

  el.querySelectorAll("[data-pv-reframe]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pv = assessment.custom_plan_views[Number(btn.dataset.pvReframe)];
      if (!pv || !wbMap) return;
      const b = wbMap.getBounds();
      pv.bounds = {
        south: Number(b.getSouth().toFixed(6)),
        west: Number(b.getWest().toFixed(6)),
        north: Number(b.getNorth().toFixed(6)),
        east: Number(b.getEast().toFixed(6)),
      };
      renderCustomPlanSheetsList();
      syncStateFromForm();
      showToast(`Re-framed "${pv.drawing_code}" to current map view.`, "pass", 2400);
    });
  });

  el.querySelectorAll("[data-pv-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openPlanViewCapturePanel(Number(btn.dataset.pvEdit));
    });
  });

  el.querySelectorAll("[data-pv-del]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const removed = assessment.custom_plan_views.splice(Number(btn.dataset.pvDel), 1)[0];
      renderCustomPlanSheetsList();
      syncStateFromForm();
      showToast(`Deleted custom plan sheet "${removed?.drawing_code || "Plan"}".`, "warn", 2000);
    });
  });
}

function renderAllReportCustomPlanPreviews(seq) {
  const allViews = assessment?.custom_plan_views || [];
  const isAerial = getPinMapBackdropMode() === "aerial";

  // Update SEE auto-pin-map toggle visual state & dynamic summary heading
  const incAuto = document.getElementById("chkSeeIncludeAutoPinMap")?.checked !== false;
  const seePinWrap = document.getElementById("prevSeePinMapWrap");
  const seeExclBadge = document.getElementById("seePinMapExcludedBadge");
  if (seePinWrap) seePinWrap.classList.toggle("map-sheet-excluded", !incAuto);
  if (seeExclBadge) seeExclBadge.style.display = incAuto ? "none" : "inline-flex";

  const seeViews = allViews.filter((pv) => String(pv.report_type || "").toLowerCase() === "see");
  const seeCodes = ["SEE-GIS-01"];
  if (incAuto) seeCodes.push("SEE-GIS-02");
  seeViews.forEach((pv) => seeCodes.push(pv.drawing_code || "SEE-CUSTOM"));

  const seeSummaryEl = document.getElementById("seeMapsPreviewSummary");
  if (seeSummaryEl) {
    seeSummaryEl.textContent = `Preview Embedded GIS Maps Included in Compiled SEE .DOCX (${seeCodes.join(", ")})`;
  }
  const seeCountBadge = document.getElementById("prevSeeCustomPlansCount");
  if (seeCountBadge) seeCountBadge.textContent = `${seeViews.length} custom sheet${seeViews.length === 1 ? "" : "s"}`;

  // Update SEE Tab 2 (Live LEP/DCP & Maps) queued maps summary pills
  const seeMatrixBox = document.getElementById("seeMatrixMapsSummary");
  if (seeMatrixBox) {
    const pills = [
      `<span class="badge badge-pass">✓ SEE-GIS-01 · Whole-Lot Location</span>`,
      incAuto
        ? `<span class="badge badge-pass">✓ SEE-GIS-02 · Auto Features Overview</span>`
        : `<span class="badge badge-warn">○ SEE-GIS-02 · Excluded (Custom Sheets Active)</span>`,
      ...seeViews.map((pv) => `<span class="badge badge-pass">✓ ${escHtml(pv.drawing_code)} · ${escHtml(pv.title)}</span>`),
    ];
    seeMatrixBox.innerHTML = pills.join("");
  }

  const slots = [
    { kind: "see", wrapId: "prevSeeCustomPlansWrap", gridId: "prevSeeCustomPlans" },
    { kind: "ossm", wrapId: "prevOssmCustomPlansWrap", gridId: "prevOssmCustomPlans" },
    { kind: "secp", wrapId: "prevSecpCustomPlansWrap", gridId: "prevSecpCustomPlans" },
    { kind: "vmp", wrapId: "prevVmpCustomPlansWrap", gridId: "prevVmpCustomPlans" },
    { kind: "kpom", wrapId: "prevKpomCustomPlansWrap", gridId: "prevKpomCustomPlans" },
  ];

  for (const slot of slots) {
    const wrap = document.getElementById(slot.wrapId);
    const grid = document.getElementById(slot.gridId);
    if (!wrap || !grid) continue;
    const matched = allViews
      .map((pv, globalIdx) => ({ pv, globalIdx }))
      .filter(({ pv }) => String(pv.report_type || "").toLowerCase() === slot.kind);
    if (!matched.length) {
      wrap.style.display = "none";
      grid.innerHTML = "";
      continue;
    }
    wrap.style.display = "block";
    grid.innerHTML = matched
      .map(({ pv, globalIdx }) => {
        const frameId = `prevCustomSheet_${slot.kind}_${globalIdx}`;
        const layersTxt = (pv.include_layers || []).map((l) => l.toUpperCase()).join(", ");
        return `
          <div>
            <div class="custom-sheet-card-hdr">
              <div class="kpi-label" style="margin:0;">${escHtml(pv.drawing_code)} — ${escHtml(pv.title)} <span style="font-weight:500; opacity:0.8;">(${escHtml(layersTxt)})</span></div>
              <div style="display:flex; gap:4px;">
                <button type="button" class="btn btn-outline btn-sm" data-prev-pv-goto="${globalIdx}" style="padding:1px 6px; font-size:0.68rem;" title="Jump to this view in Map Studio">⌖ Studio</button>
                <button type="button" class="btn btn-danger-outline btn-sm" data-prev-pv-del="${globalIdx}" style="padding:1px 6px; font-size:0.68rem;" title="Remove custom plan sheet">✕</button>
              </div>
            </div>
            <div class="drawing-frame" id="${frameId}" data-zoom-title="${escHtml(`${pv.drawing_code} — ${pv.title}`)}"></div>
          </div>
        `;
      })
      .join("");

    // Render crisp vector immediately, then upgrade to aerial backdrop if enabled
    matched.forEach(({ pv, globalIdx }) => {
      const frame = document.getElementById(`prevCustomSheet_${slot.kind}_${globalIdx}`);
      if (!frame) return;
      frame.innerHTML = renderCustomPlanViewSvg(assessment, spatial, pv, { model: lastModel, backdropMode: "vector" });
      if (isAerial) {
        buildCustomPlanViewSvgWithBackdrop(pv)
          .then((aerialSvg) => {
            if (seq !== pinMapPreviewSeq) return;
            const liveFrame = document.getElementById(`prevCustomSheet_${slot.kind}_${globalIdx}`);
            if (liveFrame && aerialSvg) liveFrame.innerHTML = aerialSvg;
          })
          .catch(() => {});
      }
    });

    grid.querySelectorAll("[data-prev-pv-goto]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pv = assessment?.custom_plan_views?.[Number(btn.dataset.prevPvGoto)];
        switchTab(`panel-${slot.kind}-map`);
        setTimeout(() => {
          if (pv?.bounds && wbMap) {
            wbMap.invalidateSize();
            wbMap.fitBounds([[pv.bounds.south, pv.bounds.west], [pv.bounds.north, pv.bounds.east]]);
          }
        }, 120);
      });
    });

    grid.querySelectorAll("[data-prev-pv-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const removed = assessment.custom_plan_views.splice(Number(btn.dataset.prevPvDel), 1)[0];
        renderCustomPlanSheetsList();
        syncStateFromForm();
        showToast(`Removed custom plan sheet "${removed?.drawing_code || "Plan"}".`, "warn", 2000);
      });
    });
  }
}

// Wire CAD Drawing Tools, Report Layer Filter Bar & Custom Plan Sheet Composer buttons
document.querySelectorAll("#mapReportFilterBar [data-report-filter]").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeMapReportFilter = btn.dataset.reportFilter || "all";
    document.querySelectorAll("#mapReportFilterBar [data-report-filter]").forEach((b) => {
      b.classList.toggle("active", b.dataset.reportFilter === activeMapReportFilter);
    });
    renderMapPins();
  });
});

document.getElementById("btnDrawLine")?.addEventListener("click", () => {
  if (drawMode?.kind === "polyline") { setDrawMode(null); return; }
  const subtype = document.getElementById("drawLineTypeSelect")?.value || "driveway";
  setDrawMode({ kind: "polyline", subtype });
});
document.getElementById("btnDrawZone")?.addEventListener("click", () => {
  if (drawMode?.kind === "polygon") { setDrawMode(null); return; }
  const subtype = document.getElementById("drawZoneTypeSelect")?.value || "earthworks_zone";
  setDrawMode({ kind: "polygon", subtype });
});
document.getElementById("btnDrawDim")?.addEventListener("click", () => {
  if (drawMode?.kind === "dimension") { setDrawMode(null); return; }
  setDrawMode({ kind: "dimension", subtype: "dimension" });
});
document.getElementById("btnUndoDrawPoint")?.addEventListener("click", undoLastDrawPoint);
document.getElementById("btnFinishDrawShape")?.addEventListener("click", finishCurrentDrawing);
document.getElementById("btnCapturePlanView")?.addEventListener("click", () => openPlanViewCapturePanel(null));
document.getElementById("btnCancelPlanView")?.addEventListener("click", () => {
  editingPlanViewIdx = null;
  const panel = document.getElementById("planViewCapturePanel");
  if (panel) panel.style.display = "none";
});
document.getElementById("pvReportType")?.addEventListener("change", (e) => {
  if (editingPlanViewIdx == null) syncPlanViewLayerDefaults(e.target.value);
});
document.getElementById("btnSavePlanView")?.addEventListener("click", saveCapturedPlanView);

function fitMapToParcelIfVisible() {
  if (!wbMap) return;
  const dom = wbMap.getContainer();
  if (!dom || dom.offsetWidth <= 40 || dom.offsetHeight <= 40) {
    wbNeedsFitLot = true;
    return;
  }
  wbMap.invalidateSize({ animate: false, pan: false });
  if (wbParcelBounds && wbParcelBounds.isValid()) {
    wbMap.fitBounds(wbParcelBounds.pad(0.25), { maxZoom: 18, animate: false });
    wbNeedsFitLot = false;
  } else if ((assessment?.field_pins || []).length) {
    const pts = assessment.field_pins.map(getPinLatLng).filter(Boolean);
    if (pts.length) {
      wbMap.fitBounds(L.latLngBounds(pts).pad(0.35), { maxZoom: 18, animate: false });
      wbNeedsFitLot = false;
    }
  } else if (wbMap.getZoom() < 5) {
    wbMap.setView([-28.81, 153.28], 12, { animate: false });
    wbNeedsFitLot = false;
  }
}

function renderSpatialOnMap(opts = {}) {
  initWbMap();
  wbCadastreLayer.clearLayers();
  if (wbRoadsLayer) wbRoadsLayer.clearLayers();
  wbContoursLayer.clearLayers();
  wbWaterLayer.clearLayers();
  wbParcelBounds = null;
  const box = document.getElementById("gisOverlaysBox");
  if (!spatial || !spatial.fetched_live) {
    box.textContent = spatial?.warnings?.join(" ") || "No live NSW GIS overlay fetched yet.";
    renderMapPins();
    return;
  }

  box.innerHTML = `
    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
      <span class="badge badge-info">${spatial.lot_id_string} (${spatial.parcel_area_ha} ha${spatial.boundary_edited ? " · DP Edited" : ""})</span>
      ${spatial.locality_suburb ? `<span class="badge badge-info">${spatial.locality_suburb}${spatial.lga_name ? ` · ${spatial.lga_name}` : ""}</span>` : ""}
      <span class="badge badge-info">Zone: ${(spatial.land_zoning || []).join(", ") || "Verify"}</span>
      ${spatial.min_lot_size?.length ? `<span class="badge badge-info">MLS: ${spatial.min_lot_size[0]}</span>` : ""}
      ${spatial.height_of_building?.length ? `<span class="badge badge-info">HOB: ${spatial.height_of_building[0]}</span>` : ""}
      <span class="badge ${spatial.heritage_items?.length ? "badge-warn" : "badge-pass"}">Heritage: ${spatial.heritage_items?.length ? spatial.heritage_items[0] : "Clear"}</span>
      <span class="badge ${spatial.drinking_water_catchment ? "badge-warn" : "badge-pass"}">Rous Water: ${spatial.drinking_water_catchment ? "YES" : "No"}</span>
      <span class="badge ${spatial.flood_planning ? "badge-warn" : "badge-pass"}">Flood: ${spatial.flood_planning ? "YES" : "No"}</span>
      <span class="badge ${spatial.acid_sulfate_soils?.length ? "badge-warn" : "badge-pass"}">ASS: ${spatial.acid_sulfate_soils?.length ? spatial.acid_sulfate_soils[0] : "None"}</span>
      <span class="badge ${spatial.bushfire_prone_land?.length ? "badge-warn" : "badge-pass"}">BFPL: ${spatial.bushfire_prone_land?.length ? "Yes" : "No"}</span>
      <span class="badge ${spatial.in_lismore_ckpom_area ? "badge-warn" : "badge-pass"}">SE Lismore CKPoM: ${spatial.in_lismore_ckpom_area ? "YES" : "No"}</span>
      ${
        spatial.morand_soil_primary
          ? `<span class="badge ${spatial.morand_soil_primary.unsuitable ? "badge-fail" : spatial.morand_soil_primary.code === "cl" || spatial.morand_soil_primary.code === "ep" ? "badge-warn" : "badge-pass"}" title="NSW SEED Soil Landscapes (${escHtml(spatial.morand_soil_primary.salis_code)})${spatial.morand_soil_primary.limitations ? " — " + escHtml(spatial.morand_soil_primary.limitations) : ""}">Soil: ${escHtml(spatial.morand_soil_primary.name)} (${escHtml(spatial.morand_soil_primary.code)})${spatial.morand_soils_all?.length > 1 ? ` +${spatial.morand_soils_all.length - 1}` : ""}</span>`
          : ""
      }
      ${spatial.airport_noise_anef?.length || spatial.obstacle_limitation_surface ? `<span class="badge badge-warn">Airport Cl. 6.5/6.6</span>` : ""}
      ${spatial.dcp_part_b_precinct ? `<span class="badge badge-info">${spatial.dcp_part_b_precinct}</span>` : ""}
    </div>
    <ul style="margin:0; padding-left:18px;">${(spatial.pre_site_flags || []).map((f) => `<li>${f}</li>`).join("")}</ul>
  `;

  if (spatial.neighbour_parcels_geojson?.length) {
    L.geoJSON(spatial.neighbour_parcels_geojson, {
      style: { color: "#cbd5e1", weight: 1, fillOpacity: 0.04 },
      interactive: false,
    }).addTo(wbCadastreLayer);
  }
  renderContoursOnMap();
  if (spatial.watercourses_geojson?.length) {
    // Soft buffer halo + crisp mapped watercourse polyline
    L.geoJSON(spatial.watercourses_geojson, {
      style: { color: "#38bdf8", weight: 14, opacity: 0.18, lineCap: "round" },
      interactive: false,
    }).addTo(wbWaterLayer);
    L.geoJSON(spatial.watercourses_geojson, {
      style: { color: "#0ea5e9", weight: 2.5, opacity: 0.95 },
      interactive: false,
    }).addTo(wbWaterLayer);
  }
  if (spatial.roads_geojson?.length && wbRoadsLayer) {
    L.geoJSON(spatial.roads_geojson, {
      style: { color: "#0f172a", weight: 7, opacity: 0.85, lineCap: "round" },
      interactive: false,
    }).addTo(wbRoadsLayer);
    L.geoJSON(spatial.roads_geojson, {
      style: { color: "#fbbf24", weight: 2.4, dashArray: "8,5", opacity: 0.95 },
      onEachFeature: (feat, layer) => {
        const p = feat.properties || {};
        const lbl = `${p.road_name || "Public Road"}${p.surface ? ` (${p.surface})` : ""}${p.road_class === "regional_rms" ? " · Regional/TfNSW" : " · Local"}`;
        layer.bindTooltip(lbl, { sticky: true });
      },
    }).addTo(wbRoadsLayer);
  }
  if (spatial.parcel_geojson) {
    const subj = L.geoJSON(spatial.parcel_geojson, {
      style: { color: "#ef4444", weight: 2.6, fillColor: "#f87171", fillOpacity: 0.16 },
      interactive: false,
    }).addTo(wbCadastreLayer);
    wbParcelBounds = subj.getBounds();
    if (!opts.preserveView) {
      wbNeedsFitLot = true;
      setTimeout(() => fitMapToParcelIfVisible(), 80);
    }
  }
  syncMapOverlayVisibility();
  renderEmbeddedDrawingsPreview();
  renderSeeTriggerBanner();
  renderSeeLiveComplianceMatrix(buildSeeInputFromForm(), spatial);
  refreshAllSpecialistPreviews();
  updateSidebarProgress();
}

async function upgradeLegacySpatialContoursIfNeeded() {
  if (!navigator.onLine || !spatial?.fetched_live || (spatial.contours_version || 0) >= 2) return;
  const lot = (assessment?.lot_number || "").trim();
  const plan = (assessment?.plan_label || "").trim().toUpperCase();
  if (!lot || !plan || plan === "DP000000" || plan === "DP100000") return;
  try {
    const qs = new URLSearchParams({ lot, plan, fresh: "1", t: String(Date.now()) });
    const r = await fetch(`/consulting/api/spatial/precheck?${qs.toString()}`, { cache: "no-store" });
    if (!r.ok) return;
    const freshData = await r.json();
    if (freshData?.fetched_live) {
      spatial = freshData;
      renderSpatialOnMap();
      recalculateAndRender();
      showToast("Refreshed full-property NSW elevation contours.", "info", 2400);
    }
  } catch (_) {}
}

// ============================================================================
// GOOGLE PLACES API (NEW) ADDRESS AUTOCOMPLETE, DRAGGABLE LOT PIN & SEED SOIL
// ============================================================================
let googleMapsLoaderPromise = null;
let studioPlacesLib = null;
let studioGeocoder = null;
let studioSessionToken = null;
let addrSuggestions = [];
let addrActiveIdx = -1;
let addrDebounceTimer = null;
let locatePropertyMode = false;
let wbPropertyLocatorMarker = null;

async function ensureGooglePlacesReady() {
  if (studioPlacesLib && studioGeocoder) return { placesLib: studioPlacesLib, geocoder: studioGeocoder };
  if (googleMapsLoaderPromise) return googleMapsLoaderPromise;

  googleMapsLoaderPromise = (async () => {
    let apiKey = "";
    for (const cfgUrl of ["/consulting/api/spatial/config", "/api/ecosystem/config"]) {
      try {
        const r = await fetch(cfgUrl);
        if (r.ok) {
          const j = await r.json();
          if (j?.googleMapsApiKey) {
            apiKey = String(j.googleMapsApiKey).trim();
            break;
          }
        }
      } catch (_) {}
    }
    if (!apiKey) return { placesLib: null, geocoder: null };

    await new Promise((resolve, reject) => {
      const waitForImport = () => {
        if (window.google?.maps?.importLibrary) return resolve();
        let tries = 0;
        const t = setInterval(() => {
          tries += 1;
          if (window.google?.maps?.importLibrary) {
            clearInterval(t);
            resolve();
          } else if (tries > 60) {
            clearInterval(t);
            resolve();
          }
        }, 50);
      };
      if (window.google?.maps?.importLibrary) return resolve();
      const existing = document.querySelector('script[src*="maps.googleapis.com/maps/api/js"]');
      if (existing) {
        if (window.google?.maps) return waitForImport();
        existing.addEventListener("load", waitForImport, { once: true });
        existing.addEventListener("error", () => reject(new Error("Google Maps failed to load")), { once: true });
        return;
      }
      const s = document.createElement("script");
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&v=weekly&loading=async`;
      s.async = true;
      s.defer = true;
      s.onload = waitForImport;
      s.onerror = () => reject(new Error("Failed to load Google Maps API"));
      document.head.appendChild(s);
    });

    if (window.google?.maps?.importLibrary) {
      try {
        studioPlacesLib = await window.google.maps.importLibrary("places");
      } catch (_) {
        studioPlacesLib = window.google?.maps?.places || null;
      }
      try {
        const gLib = await window.google.maps.importLibrary("geocoding");
        const Ctor = gLib?.Geocoder || window.google?.maps?.Geocoder;
        if (Ctor) studioGeocoder = new Ctor();
      } catch (_) {
        if (window.google?.maps?.Geocoder) studioGeocoder = new window.google.maps.Geocoder();
      }
    }
    return { placesLib: studioPlacesLib, geocoder: studioGeocoder };
  })();

  try {
    return await googleMapsLoaderPromise;
  } catch (_) {
    googleMapsLoaderPromise = null;
    return { placesLib: null, geocoder: null };
  }
}

function setLocatePropertyMode(active) {
  locatePropertyMode = Boolean(active);
  const btn = document.getElementById("btnLocatePropertyPin");
  if (btn) {
    btn.classList.toggle("btn-accent", locatePropertyMode);
    btn.classList.toggle("btn-outline", !locatePropertyMode);
    btn.textContent = locatePropertyMode ? "🎯 Click Map to Set Lot..." : "🎯 Pick Lot Pin";
  }
  if (locatePropertyMode) {
    // Pause feature pin drop while positioning property pin
    const sel = document.getElementById("pinTypeSelect");
    if (sel) sel.value = "";
    renderPinPalette();
  }
}

function applyMorandSoilFromSpatial(sp) {
  const m = sp?.morand_soil_primary;
  if (!m?.code) return;
  const sel = document.getElementById("mMorand");
  if (sel && Array.from(sel.options).some((o) => o.value === m.code)) {
    sel.value = m.code;
    assessment.morand_code = m.code;
    if (assessment.secp_state) {
      assessment.secp_state.morand_code = m.code;
    }
    showToast(
      `NSW SEED Morand Soil auto-selected: ${m.name} (${m.code} · ${m.salis_code})${m.unsuitable ? " — UNSUITABLE WARNING!" : ""}`,
      m.unsuitable ? "warn" : "pass",
      3600,
    );
  }
}

async function reverseGeocodeWithGoogle(lat, lng) {
  const { geocoder } = await ensureGooglePlacesReady();
  if (!geocoder) return null;
  return new Promise((resolve) => {
    try {
      geocoder.geocode({ location: { lat, lng } }, (results, status) => {
        if (status === "OK" && results?.[0]?.formatted_address) {
          resolve(results[0].formatted_address);
        } else {
          resolve(null);
        }
      });
    } catch (_) {
      resolve(null);
    }
  });
}

async function runSpatialPrecheckAtPoint(lat, lng, opts = {}) {
  const st = document.getElementById("gisStatus");
  if (st) st.textContent = `Resolving NSW Lot/DP, Overlays & SEED Morand Soil at ${lat.toFixed(5)}, ${lng.toFixed(5)}...`;

  const [precheckResp, revAddr] = await Promise.all([
    fetch(`/consulting/api/spatial/precheck?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&fresh=1&t=${Date.now()}`, {
      cache: "no-store",
    }),
    opts.reverseGeocode ? reverseGeocodeWithGoogle(lat, lng) : Promise.resolve(opts.formattedAddress || null),
  ]);

  if (revAddr) {
    document.getElementById("fAddress").value = revAddr;
    assessment.site_address = revAddr;
  }

  const data = await precheckResp.json();
  if (!precheckResp.ok) throw new Error(data.detail || data.error || `HTTP ${precheckResp.status}`);

  spatial = data;
  if (spatial.lot_number) {
    assessment.lot_number = spatial.lot_number;
    document.getElementById("fLot").value = spatial.lot_number;
  }
  if (spatial.plan_label) {
    assessment.plan_label = spatial.plan_label;
    document.getElementById("fPlan").value = spatial.plan_label;
  }
  if (spatial.parcel_area_m2 && !assessment.is_multiple_occupancy) {
    assessment.block_size_m2 = Math.round(spatial.parcel_area_m2);
    document.getElementById("fBlockM2").value = assessment.block_size_m2;
  }

  applyMorandSoilFromSpatial(spatial);

  if (st) {
    const soilTxt = spatial.morand_soil_primary ? ` · Soil: ${spatial.morand_soil_primary.name} (${spatial.morand_soil_primary.code})` : "";
    st.textContent = spatial.fetched_live
      ? `Resolved Lot ${spatial.lot_number} ${spatial.plan_label}${soilTxt} ✓ (Drag red pin on map to adjust)`
      : spatial.warnings?.[0] || "No Lot/DP at pin — drag red pin onto parcel";
  }

  renderSpatialOnMap();
  recalculateAndRender();
  markDirty();
}

function placeDraggablePropertyPin(lat, lng, opts = {}) {
  if (wbMap) {
    if (!wbPropertyLocatorMarker) {
      const icon = L.divIcon({
        className: "ftf-lot-locator-pin",
        html: `<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#dc2626;border:2.5px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.45);"></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 22],
      });
      wbPropertyLocatorMarker = L.marker([lat, lng], {
        draggable: true,
        icon,
        zIndexOffset: 900,
        title: "Drag to adjust property location (reverse geocodes address & re-queries NSW Lot/DP + Morand soil)",
      }).addTo(wbMap);

      wbPropertyLocatorMarker.on("dragend", async () => {
        const pos = wbPropertyLocatorMarker.getLatLng();
        try {
          await runSpatialPrecheckAtPoint(pos.lat, pos.lng, { reverseGeocode: true });
        } catch (err) {
          const st = document.getElementById("gisStatus");
          if (st) st.textContent = `Pin lookup error: ${err.message}`;
        }
      });
    } else {
      wbPropertyLocatorMarker.setLatLng([lat, lng]);
    }
    if (opts.panToPin !== false) {
      wbMap.setView([lat, lng], Math.max(wbMap.getZoom() || 15, 16));
    }
  }
  runSpatialPrecheckAtPoint(lat, lng, opts).catch((err) => {
    const st = document.getElementById("gisStatus");
    if (st) st.textContent = `Lookup error: ${err.message}`;
  });
}

function renderAddrSuggestions() {
  const listEl = document.getElementById("addrSuggestionsList");
  if (!listEl) return;
  if (!addrSuggestions.length) {
    listEl.innerHTML = "";
    listEl.classList.remove("open");
    return;
  }
  listEl.innerHTML = addrSuggestions
    .map(
      (item, idx) => `<button type="button" class="addr-ac-item ${idx === addrActiveIdx ? "active" : ""}" data-addr-idx="${idx}" role="option">
        <span class="addr-ac-main">${escHtml(item.mainText)}</span>
        ${item.secondaryText ? `<span class="addr-ac-sub">${escHtml(item.secondaryText)}</span>` : ""}
      </button>`,
    )
    .join("");
  listEl.classList.add("open");
  listEl.querySelectorAll("[data-addr-idx]").forEach((btn) => {
    btn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      const idx = Number(btn.dataset.addrIdx);
      if (addrSuggestions[idx]) selectAddrSuggestion(addrSuggestions[idx]);
    });
  });
}

async function selectAddrSuggestion(item) {
  addrSuggestions = [];
  addrActiveIdx = -1;
  renderAddrSuggestions();
  const inp = document.getElementById("fAddress");
  if (inp) inp.value = item.fullText;
  const st = document.getElementById("gisStatus");
  if (st) st.textContent = "Getting coordinates from Google Places...";

  try {
    const place = item.prediction.toPlace();
    await place.fetchFields({ fields: ["formattedAddress", "location", "displayName"] });
    studioSessionToken = null;
    const loc = place.location;
    if (!loc) throw new Error("No coordinates returned for that place.");
    const lat = typeof loc.lat === "function" ? loc.lat() : Number(loc.lat);
    const lng = typeof loc.lng === "function" ? loc.lng() : Number(loc.lng);
    const fmt = place.formattedAddress || item.fullText;
    if (inp) inp.value = fmt;
    assessment.site_address = fmt;
    placeDraggablePropertyPin(lat, lng, { reverseGeocode: false, formattedAddress: fmt, panToPin: true });
  } catch (err) {
    if (st) st.textContent = `Google Places error: ${err.message}`;
  }
}

document.getElementById("fAddress")?.addEventListener("input", (e) => {
  const val = e.target.value.trim();
  if (addrDebounceTimer) clearTimeout(addrDebounceTimer);
  if (val.length < 3) {
    addrSuggestions = [];
    renderAddrSuggestions();
    return;
  }
  addrDebounceTimer = setTimeout(async () => {
    const { placesLib } = await ensureGooglePlacesReady();
    const AutocompleteSuggestion = placesLib?.AutocompleteSuggestion;
    const AutocompleteSessionToken = placesLib?.AutocompleteSessionToken;
    if (!AutocompleteSuggestion?.fetchAutocompleteSuggestions) return;
    try {
      if (!studioSessionToken && AutocompleteSessionToken) {
        studioSessionToken = new AutocompleteSessionToken();
      }
      const req = { input: val, includedRegionCodes: ["au"] };
      if (studioSessionToken) req.sessionToken = studioSessionToken;
      const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions(req);
      addrSuggestions = (suggestions || [])
        .map((s, idx) => {
          const pred = s?.placePrediction;
          if (!pred) return null;
          const fullText = pred.text?.text || pred.text?.toString?.() || "";
          return {
            id: pred.placeId || `${idx}-${fullText}`,
            mainText: pred.mainText?.text || fullText,
            secondaryText: pred.secondaryText?.text || "",
            fullText,
            prediction: pred,
          };
        })
        .filter(Boolean);
      addrActiveIdx = addrSuggestions.length ? 0 : -1;
      renderAddrSuggestions();
    } catch (_) {
      addrSuggestions = [];
      renderAddrSuggestions();
    }
  }, 220);
});

document.getElementById("fAddress")?.addEventListener("keydown", (e) => {
  if (!addrSuggestions.length) return;
  if (e.key === "ArrowDown") {
    e.preventDefault();
    addrActiveIdx = (addrActiveIdx + 1) % addrSuggestions.length;
    renderAddrSuggestions();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    addrActiveIdx = addrActiveIdx <= 0 ? addrSuggestions.length - 1 : addrActiveIdx - 1;
    renderAddrSuggestions();
  } else if (e.key === "Enter" && addrActiveIdx >= 0 && addrSuggestions[addrActiveIdx]) {
    e.preventDefault();
    selectAddrSuggestion(addrSuggestions[addrActiveIdx]);
  } else if (e.key === "Escape") {
    addrSuggestions = [];
    renderAddrSuggestions();
  }
});

document.addEventListener("mousedown", (e) => {
  const wrap = document.getElementById("addrSearchWrap");
  if (wrap && !wrap.contains(e.target)) {
    addrSuggestions = [];
    renderAddrSuggestions();
  }
});

document.getElementById("btnLocatePropertyPin")?.addEventListener("click", () => {
  setLocatePropertyMode(!locatePropertyMode);
  if (locatePropertyMode) {
    showToast("Click anywhere on the satellite map to snap Lot/DP, reverse-geocode address & fetch Morand soil.", "info", 3200);
  }
});

document.getElementById("btnLookupAddress")?.addEventListener("click", async () => {
  const addr = (document.getElementById("fAddress")?.value || "").trim();
  const st = document.getElementById("gisStatus");
  if (addr.length < 4) {
    if (st) st.textContent = "Enter a street address first (e.g. 273 Koonorigan Rd, Koonorigan NSW).";
    return;
  }
  if (st) st.textContent = "Geocoding address with Google...";
  const { geocoder } = await ensureGooglePlacesReady();
  if (!geocoder) {
    if (st) st.textContent = "Google Maps API key unavailable on this host — enter Lot/DP directly or open via fieldtoforestfarm.com.au.";
    return;
  }
  const query = /\b(nsw|australia)\b/i.test(addr) ? addr : `${addr}, NSW, Australia`;
  geocoder.geocode({ address: query, componentRestrictions: { country: "AU" } }, (results, status) => {
    if (status !== "OK" || !results?.[0]?.geometry?.location) {
      if (st) st.textContent = `Google could not locate "${addr}" (${status}). Try selecting a suggestion or picking the lot on the map.`;
      return;
    }
    const loc = results[0].geometry.location;
    const fmt = results[0].formatted_address || addr;
    document.getElementById("fAddress").value = fmt;
    assessment.site_address = fmt;
    placeDraggablePropertyPin(loc.lat(), loc.lng(), { reverseGeocode: false, formattedAddress: fmt, panToPin: true });
  });
});

document.getElementById("btnRunGis").addEventListener("click", async () => {
  syncStateFromForm();
  const st = document.getElementById("gisStatus");
  st.textContent = "Querying live NSW Spatial Services & SEED Soil Landscapes...";
  try {
    const qs = new URLSearchParams({ lot: assessment.lot_number, plan: assessment.plan_label, fresh: "1", t: String(Date.now()) });
    const r = await fetch(`/consulting/api/spatial/precheck?${qs.toString()}`, { cache: "no-store" });
    const data = await r.json();
    if (!r.ok) throw new Error(data.detail || data.error);
    spatial = data;
    if (spatial.parcel_area_m2 && !assessment.is_multiple_occupancy) {
      assessment.block_size_m2 = Math.round(spatial.parcel_area_m2);
      document.getElementById("fBlockM2").value = assessment.block_size_m2;
    }
    applyMorandSoilFromSpatial(spatial);
    const soilTxt = spatial.morand_soil_primary ? ` · Soil: ${spatial.morand_soil_primary.name} (${spatial.morand_soil_primary.code})` : "";
    st.textContent = spatial.fetched_live ? `Live NSW GIS Loaded${soilTxt} ✓` : "Lot not found";
    renderSpatialOnMap();
    recalculateAndRender();
  } catch (err) {
    st.textContent = `Error: ${err.message}`;
  }
});

// ============================================================================
// VOICE DICTATION, AUDIO MEMO & R2 PHOTO UPLOAD
// ============================================================================
let recognition = null;
document.getElementById("btnDictate").addEventListener("click", () => {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const st = document.getElementById("voiceStatus");
  if (!SpeechRec) {
    st.textContent = "Speech recognition requires Chrome/Edge; use Audio Memo recorder instead.";
    return;
  }
  if (recognition) {
    recognition.stop();
    recognition = null;
    document.getElementById("btnDictate").textContent = "Start Voice Dictation";
    st.textContent = "Dictation stopped.";
    return;
  }
  recognition = new SpeechRec();
  recognition.lang = "en-AU";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onresult = (ev) => {
    let txt = "";
    for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript + " ";
    document.getElementById("fVoiceTranscript").value = txt.trim();
    saveActiveReportFieldNotes();
    syncStateFromForm();
  };
  recognition.start();
  document.getElementById("btnDictate").textContent = "Stop Dictation";
  st.textContent = "Listening (en-AU)...";
});

let mediaRec = null;
let audioChunks = [];
document.getElementById("btnRecordAudio").addEventListener("click", async () => {
  const st = document.getElementById("voiceStatus");
  if (mediaRec && mediaRec.state === "recording") {
    mediaRec.stop();
    document.getElementById("btnRecordAudio").textContent = "Record Audio Memo";
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRec = new MediaRecorder(stream);
    mediaRec.ondataavailable = (e) => audioChunks.push(e.data);
    mediaRec.onstop = async () => {
      const blob = new Blob(audioChunks, { type: "audio/webm" });
      if (activeJobId && navigator.onLine) {
        const fd = new FormData();
        fd.append("file", blob, `voice_memo_${Date.now()}.webm`);
        fd.append("kind", "audio");
        fd.append("caption", "Field voice memo");
        await fetch(`/consulting/api/jobs/${activeJobId}/files`, { method: "POST", body: fd });
        st.textContent = "Audio memo saved to Cloudflare R2 ✓";
        loadJobFiles(activeJobId);
      } else {
        st.textContent = `Audio recorded (${Math.round(blob.size / 1024)} KB) — Save Job to D1 to upload to R2.`;
      }
    };
    mediaRec.start();
    document.getElementById("btnRecordAudio").textContent = "Stop Recording";
    st.textContent = "Recording field voice memo...";
  } catch (err) {
    st.textContent = `Microphone error: ${err.message}`;
  }
});

const PHOTO_REPORT_SCOPES = ["see", "ossm", "secp", "vmp", "kpom"];

function getPhotoScopes(ph) {
  const mapVal = assessment?.photo_scopes_map?.[ph.id];
  if (Array.isArray(mapVal) && mapVal.length) return mapVal;
  if (Array.isArray(ph.report_scopes) && ph.report_scopes.length) return ph.report_scopes;
  return ["all"];
}

function photoMatchesReport(ph, reportKind) {
  const scopes = getPhotoScopes(ph);
  return scopes.includes("all") || scopes.includes(reportKind);
}

function setPhotoScopes(ph, nextScopes) {
  const cleaned = Array.from(new Set(nextScopes.filter(Boolean)));
  ph.report_scopes = cleaned.length ? cleaned : [activeMediaScope];
  if (assessment) {
    assessment.photo_scopes_map = assessment.photo_scopes_map || {};
    assessment.photo_scopes_map[ph.id] = [...ph.report_scopes];
  }
}

function getPhotosForReport(reportKind) {
  return localPhotos
    .filter((p) => photoMatchesReport(p, reportKind))
    .map((p) => ({
      caption: p.caption,
      ext: p.ext,
      bytes: p.bytes.slice(0),
    }));
}

function renderLocalPhotos() {
  const box = document.getElementById("localPhotosBox");
  const otherWrap = document.getElementById("otherProjectPhotosWrap");
  const otherBox = document.getElementById("otherProjectPhotosBox");
  if (!box) return;
  const scope = activeMediaScope || "see";
  const inThisReport = localPhotos.filter((ph) => photoMatchesReport(ph, scope));
  const inOtherReports = localPhotos.filter((ph) => !photoMatchesReport(ph, scope));

  if (!inThisReport.length) {
    box.innerHTML = `<div style="font-size:0.79rem; color:var(--muted);">No photos attached to ${scope.toUpperCase()} yet. Capture or choose a photo above.</div>`;
  } else {
    box.innerHTML = inThisReport
      .map((ph) => {
        const scopes = getPhotoScopes(ph);
        const pills = PHOTO_REPORT_SCOPES.map((k) => {
          const on = scopes.includes("all") || scopes.includes(k);
          return `<button type="button" class="photo-scope-pill${on ? " on" : ""}" data-ph-scope-id="${ph.id}" data-ph-scope-k="${k}" title="Toggle ${k.toUpperCase()} inclusion">${k.toUpperCase()}</button>`;
        }).join("");
        return `
          <div style="border:1px solid var(--border); border-radius:8px; padding:6px; width:152px; background:var(--surface-alt); font-size:0.74rem;">
            <img src="${ph.previewUrl}" alt="${escHtml(ph.caption)}" style="width:100%; height:84px; object-fit:cover; border-radius:5px;" />
            <div style="margin-top:4px; font-weight:600; color:var(--heading); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escHtml(ph.caption)}">${escHtml(ph.caption)}</div>
            <div class="photo-scope-pills">${pills}</div>
            <button type="button" data-rm-photo="${ph.id}" style="margin-top:5px; font-size:0.7rem; color:var(--fail-fg); background:none; border:none; cursor:pointer; padding:0;">Delete photo</button>
          </div>`;
      })
      .join("");
  }

  if (otherWrap && otherBox) {
    if (!inOtherReports.length) {
      otherWrap.style.display = "none";
      otherBox.innerHTML = "";
    } else {
      otherWrap.style.display = "block";
      otherBox.innerHTML = inOtherReports
        .map(
          (ph) => `
          <div style="border:1px dashed var(--border); border-radius:8px; padding:5px; width:132px; background:var(--surface); font-size:0.72rem; opacity:0.86;">
            <img src="${ph.previewUrl}" alt="${escHtml(ph.caption)}" style="width:100%; height:64px; object-fit:cover; border-radius:4px;" />
            <div style="margin-top:3px; font-weight:600; color:var(--heading); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escHtml(ph.caption)}">${escHtml(ph.caption)}</div>
            <button type="button" class="btn btn-outline btn-sm" data-inc-photo="${ph.id}" style="margin-top:4px; width:100%; padding:2px 4px; font-size:0.68rem;">+ Include in ${scope.toUpperCase()}</button>
          </div>`,
        )
        .join("");
    }
  }

  box.querySelectorAll("[data-ph-scope-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ph = localPhotos.find((p) => p.id === btn.dataset.phScopeId);
      if (!ph) return;
      const k = btn.dataset.phScopeK;
      let cur = getPhotoScopes(ph);
      if (cur.includes("all")) cur = [...PHOTO_REPORT_SCOPES];
      if (cur.includes(k)) {
        cur = cur.filter((x) => x !== k);
      } else {
        cur.push(k);
      }
      setPhotoScopes(ph, cur);
      renderLocalPhotos();
      syncStateFromForm();
    });
  });

  otherBox?.querySelectorAll("[data-inc-photo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ph = localPhotos.find((p) => p.id === btn.dataset.incPhoto);
      if (!ph) return;
      const cur = getPhotoScopes(ph);
      setPhotoScopes(ph, [...cur, scope]);
      renderLocalPhotos();
      syncStateFromForm();
      showToast(`Included "${ph.caption}" in ${scope.toUpperCase()} report.`, "pass", 2000);
    });
  });

  box.querySelectorAll("[data-rm-photo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rmId = btn.dataset.rmPhoto;
      localPhotos = localPhotos.filter((p) => p.id !== rmId);
      if (assessment?.photo_scopes_map) delete assessment.photo_scopes_map[rmId];
      deleteOfflinePhoto(rmId).catch(() => {});
      renderLocalPhotos();
      updateSidebarProgress();
      updateNetBadge();
    });
  });
}

async function restoreLocalPhotosFromIdb(draftKey) {
  localPhotos.forEach((p) => { if (p.previewUrl) URL.revokeObjectURL(p.previewUrl); });
  localPhotos = [];
  const savedPhotos = await listOfflinePhotos(draftKey).catch(() => []);
  for (const ph of savedPhotos) {
    if (!ph.bytes) continue;
    const blob = new Blob([ph.bytes], { type: ph.mimeType || "image/jpeg" });
    localPhotos.push({
      id: ph.id,
      caption: ph.caption,
      ext: ph.ext || "jpg",
      mimeType: ph.mimeType || "image/jpeg",
      bytes: ph.bytes,
      synced: Boolean(ph.synced),
      report_scopes: Array.isArray(ph.report_scopes) && ph.report_scopes.length ? ph.report_scopes : ["all"],
      previewUrl: URL.createObjectURL(blob),
    });
  }
  renderLocalPhotos();
  updateSidebarProgress();
}

document.getElementById("btnUploadPhoto").addEventListener("click", async () => {
  const fileEl = document.getElementById("photoFileInput");
  if (!fileEl.files.length) return showToast("Choose or capture a site photo first.", "warn");
  const file = fileEl.files[0];
  const caption = document.getElementById("photoCaptionInput").value.trim() || file.name.replace(/\.[^.]+$/, "");
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const mimeType = file.type || "image/jpeg";
  const bytes = await file.arrayBuffer();
  const previewUrl = URL.createObjectURL(file);
  const photoId = `ph_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const draftKey = getDraftKey(activeJobId, assessment);
  const targetScopes = [activeMediaScope || "see"];

  const photoObj = {
    id: photoId,
    caption,
    ext,
    mimeType,
    bytes,
    synced: false,
    report_scopes: targetScopes,
    previewUrl,
  };
  localPhotos.push(photoObj);
  setPhotoScopes(photoObj, targetScopes);
  await saveOfflinePhoto({
    id: photoId,
    draftKey,
    caption,
    ext,
    mimeType,
    bytes,
    synced: false,
    report_scopes: targetScopes,
  }).catch(() => {});
  renderLocalPhotos();
  updateSidebarProgress();
  document.getElementById("photoCaptionInput").value = "";
  fileEl.value = "";

  // Also persist to Cloudflare R2 if online & job can be saved
  if (navigator.onLine) {
    try {
      if (!activeJobId) await saveActiveJobToD1();
      if (activeJobId) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("kind", "photo");
        fd.append("caption", caption);
        const resp = await fetch(`/consulting/api/jobs/${activeJobId}/files`, { method: "POST", body: fd });
        if (resp.ok) {
          photoObj.synced = true;
          await markOfflinePhotoSynced(photoId, getDraftKey(activeJobId, assessment)).catch(() => {});
          loadJobFiles(activeJobId);
        }
      }
    } catch (_) {
      // Photo remains safely persisted in IndexedDB for offline .docx embedding & auto-sync when online
    }
  }
  updateNetBadge();
});

async function loadJobFiles(jobId) {
  if (!jobId) return;
  const r = await fetch(`/consulting/api/jobs/${jobId}`);
  if (!r.ok) return;
  const data = await r.json();
  const files = data.files || [];
  r2JobFiles = files;
  document.getElementById("r2FilesList").innerHTML = files.length
    ? `<strong>Stored in Cloudflare R2 (${files.length}):</strong> ` +
      files.map((f) => `<a href="/consulting/api/files/${f.r2_key}" target="_blank" class="badge badge-info" style="margin:2px;">${f.kind}: ${f.filename}</a>`).join("")
    : "No files uploaded to R2 for this job yet.";
}

// ============================================================================
// D1 DASHBOARD & JOB PERSISTENCE
// ============================================================================
function renderFilteredJobsTable() {
  const jBox = document.getElementById("jobsList");
  if (!jBox) return;
  const q = (document.getElementById("dashJobSearch")?.value || "").trim().toLowerCase();
  const statusF = (document.getElementById("dashJobStatusFilter")?.value || "").trim().toLowerCase();
  const filtered = dashboardJobsCache.filter((j) => {
    if (statusF && String(j.status || "").toLowerCase() !== statusF) return false;
    if (!q) return true;
    const hay = `${j.project_ref || ""} ${j.applicant_name || ""} ${j.site_address || ""} ${j.lot_number || ""} ${j.plan_label || ""}`.toLowerCase();
    return hay.includes(q);
  });

  if (!dashboardJobsCache.length) {
    jBox.innerHTML = `<p style="color:var(--muted);">No saved jobs in D1 yet. Click <strong>+ Create New Job</strong> to start a project.</p>`;
    return;
  }
  if (!filtered.length) {
    jBox.innerHTML = `<p style="color:var(--muted);">No jobs match your search/status filter.</p>`;
    return;
  }

  const escAttr = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const statuses = ["precheck", "field", "drafted", "qa", "lodged", "approved"];
  jBox.innerHTML = `<table class="data-table"><thead><tr><th>Ref</th><th>Client &amp; Lot</th><th>Status</th><th>Actions</th></tr></thead><tbody>` +
    filtered.map((j) => `<tr>
      <td><strong>${escAttr(j.project_ref)}</strong></td>
      <td>${escAttr(j.applicant_name)}<br/><span style="font-size:0.78rem; color:var(--muted);">Lot ${escAttr(j.lot_number)} ${escAttr(j.plan_label)}</span></td>
      <td>
        <select class="status-select" data-job-status="${escAttr(j.id)}" data-status="${escAttr(j.status)}" aria-label="Job status">
          ${statuses.map((st) => `<option value="${st}" ${st === j.status ? "selected" : ""}>${st}</option>`).join("")}
        </select>
      </td>
      <td>
        <div style="display:flex; gap:6px; flex-wrap:nowrap;">
          <button class="btn btn-outline btn-sm" data-open-job="${escAttr(j.id)}">Open</button>
          <button class="btn btn-danger-outline btn-sm" data-del-job="${escAttr(j.id)}" data-del-ref="${escAttr(j.project_ref)}" data-del-name="${escAttr(j.applicant_name)}" title="Permanently delete job, D1 records, and all R2 files">Delete</button>
        </div>
      </td>
    </tr>`).join("") + `</tbody></table>`;

  jBox.querySelectorAll("[data-open-job]").forEach((b) =>
    b.addEventListener("click", () => openJobFromD1(b.dataset.openJob)),
  );
  jBox.querySelectorAll("[data-del-job]").forEach((b) =>
    b.addEventListener("click", () => deleteJobFromD1(b.dataset.delJob, b.dataset.delRef, b.dataset.delName, b)),
  );
  jBox.querySelectorAll("[data-job-status]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const id = sel.dataset.jobStatus;
      const nextStatus = sel.value;
      sel.dataset.status = nextStatus;
      try {
        const resp = await fetch(`/consulting/api/jobs/${encodeURIComponent(id)}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const row = dashboardJobsCache.find((x) => x.id === id);
        if (row) row.status = nextStatus;
        showToast(`Status updated to '${nextStatus}'.`, "pass", 2200);
      } catch (err) {
        showToast(`Status update failed: ${err.message}`, "error");
      }
    });
  });
}

document.getElementById("dashJobSearch")?.addEventListener("input", renderFilteredJobsTable);
document.getElementById("dashJobStatusFilter")?.addEventListener("change", renderFilteredJobsTable);

async function refreshDashboard() {
  const offlineDrafts = await listOfflineDrafts().catch(() => []);
  const kpiOff = document.getElementById("dashKpiOffline");
  if (kpiOff) kpiOff.textContent = String(offlineDrafts.length);

  try {
    const [jr, er] = await Promise.all([
      fetch("/consulting/api/jobs"),
      fetch("/consulting/api/enquiries"),
    ]);
    const jobsData = jr.ok ? await jr.json() : { jobs: [] };
    const enqData = er.ok ? await er.json() : { enquiries: [] };
    dashboardJobsCache = jobsData.jobs || [];

    const jCnt = document.getElementById("navJobsCount");
    if (jCnt) jCnt.textContent = String(dashboardJobsCache.length || 0);
    const kpiTot = document.getElementById("dashKpiTotal");
    const kpiAct = document.getElementById("dashKpiActive");
    const kpiEnq = document.getElementById("dashKpiEnq");
    if (kpiTot) kpiTot.textContent = String(dashboardJobsCache.length);
    if (kpiAct) kpiAct.textContent = String(dashboardJobsCache.filter((j) => !["lodged", "approved"].includes(j.status)).length);
    if (kpiEnq) kpiEnq.textContent = String((enqData.enquiries || []).filter((e) => e.status === "new").length);

    renderFilteredJobsTable();

    const eBox = document.getElementById("enquiriesList");
    if (!enqData.enquiries.length) {
      eBox.innerHTML = `<p style="color:var(--muted);">No public quote requests yet. Test the quote form on <a href="/consulting/#quote">/consulting/</a>.</p>`;
    } else {
      eBox.innerHTML = `<table class="data-table"><thead><tr><th>Client</th><th>Lot/DP</th><th>Status</th><th></th></tr></thead><tbody>` +
        enqData.enquiries.map((e) => `<tr>
          <td><strong>${e.full_name}</strong><br/><span style="font-size:0.78rem; color:var(--muted);">${e.email}</span></td>
          <td>${e.lot_number ? `Lot ${e.lot_number} ${e.plan_label}` : e.site_address || "—"}</td>
          <td><span class="badge ${e.status === "converted" ? "badge-pass" : "badge-warn"}">${e.status}</span></td>
          <td>${e.status !== "converted" ? `<button class="btn btn-accent btn-sm" data-conv-enq="${e.id}">Convert &rarr; Job</button>` : ""}</td>
        </tr>`).join("") + `</tbody></table>`;
      eBox.querySelectorAll("[data-conv-enq]").forEach((b) =>
        b.addEventListener("click", async () => {
          const resp = await fetch(`/consulting/api/enquiries/${b.dataset.convEnq}/convert`, { method: "POST" });
          if (resp.ok) {
            const out = await resp.json();
            await refreshDashboard();
            await openJobFromD1(out.job_id);
          }
        }),
      );
    }
  } catch (err) {
    const offlineDrafts = await listOfflineDrafts().catch(() => []);
    const jBox = document.getElementById("jobsList");
    if (offlineDrafts.length) {
      const escAttr = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
      jBox.innerHTML =
        `<p style="color:var(--warn-fg); font-weight:600; margin-top:0;">Offline Mode — Showing ${offlineDrafts.length} local IndexedDB draft(s):</p>` +
        `<table class="data-table"><thead><tr><th>Ref</th><th>Client &amp; Lot</th><th>Saved</th><th></th></tr></thead><tbody>` +
        offlineDrafts.map((d) => `<tr>
          <td><strong>${escAttr(d.projectRef)}</strong></td>
          <td>${escAttr(d.applicantName)}<br/><span style="font-size:0.78rem; color:var(--muted);">Lot ${escAttr(d.lotNumber)} ${escAttr(d.planLabel)}</span></td>
          <td style="font-size:0.76rem; color:var(--muted);">${escAttr(String(d.updatedAt || "").slice(0, 16).replace("T", " "))}</td>
          <td><button class="btn btn-outline btn-sm" data-open-idb="${escAttr(d.draftKey)}">Open</button></td>
        </tr>`).join("") + `</tbody></table>`;
      jBox.querySelectorAll("[data-open-idb]").forEach((b) => {
        b.addEventListener("click", async () => {
          const rec = await getOfflineDraft(b.dataset.openIdb);
          if (!rec) return;
          activeJobId = rec.activeJobId || null;
          assessment = rec.assessment;
          spatial = rec.spatial || null;
          await restoreLocalPhotosFromIdb(rec.draftKey);
          hydrateFormFromState();
          renderSpatialOnMap();
          switchTab("panel-hub");
        });
      });
    } else {
      jBox.textContent = "Offline — using local IndexedDB storage.";
    }
  }
}

async function openJobFromD1(jobId) {
  const resp = await fetch(`/consulting/api/jobs/${jobId}`);
  if (!resp.ok) return;
  const data = await resp.json();
  activeJobId = data.id;
  assessment = data.assessment;
  spatial = data.spatial;
  vaultFiles = [];
  r2JobFiles = [];
  await restoreLocalPhotosFromIdb(getDraftKey(activeJobId, assessment));
  hydrateFormFromState();
  renderSpatialOnMap();
  loadJobFiles(jobId);
  switchTab("panel-hub");
  upgradeLegacySpatialContoursIfNeeded();
}

async function deleteJobFromD1(jobId, projectRef, applicantName, btnEl) {
  const label = `${projectRef || jobId}${applicantName ? ` (${applicantName})` : ""}`;
  const confirmed = await showConfirmDialog(
    `Delete job ${label}?`,
    "This permanently removes the D1 database record and ALL associated R2 files (uploaded documents, site photos, audio memos, and archived reports). This cannot be undone.",
    "Delete Permanently",
  );
  if (!confirmed) return;
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = "Deleting...";
  }
  try {
    const resp = await fetch(`/consulting/api/jobs/${encodeURIComponent(jobId)}`, { method: "DELETE" });
    const raw = await resp.text();
    let out = {};
    try { out = raw ? JSON.parse(raw) : {}; } catch (_) {}
    if (!resp.ok) throw new Error(out.error || `HTTP ${resp.status}`);

    await deleteOfflineDraft(`job:${jobId}`).catch(() => {});

    // If the currently open job was deleted, reset workspace cleanly to a fresh blank draft
    if (activeJobId === jobId) {
      activeJobId = null;
      spatial = null;
      localPhotos = [];
      vaultFiles = [];
      r2JobFiles = [];
      compiledArtifacts = null;
      compiledSeeArtifact = null;
      pendingAiExtract = null;
      assessment = createBlankAssessment();
      renderLocalPhotos();
      renderVaultFilesChips();
      const filesBox = document.getElementById("jobFilesList");
      if (filesBox) filesBox.innerHTML = `<span style="color:var(--muted);">No files uploaded yet.</span>`;
      hydrateFormFromState();
      if (wbMap) renderSpatialOnMap();
    }
    await refreshDashboard();
    showToast(`Deleted job ${label} and associated R2 files.`, "pass");
  } catch (err) {
    showToast(`Failed to delete job: ${err.message}`, "error");
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = "Delete";
    }
  }
}

async function saveActiveJobToD1() {
  syncStateFromForm();
  // Trim heavy raw GIS contour vertices client-side before sending to D1 (server also compacts)
  const spatialForApi = spatial
    ? {
        ...spatial,
        contours_geojson: (spatial.contours_geojson || []).slice(0, 150),
        neighbour_parcels_geojson: (spatial.neighbour_parcels_geojson || []).slice(0, 25),
        watercourses_geojson: (spatial.watercourses_geojson || []).slice(0, 45),
      }
    : null;
  const payload = {
    status: "field",
    assessment,
    spatial: spatialForApi,
    model_result: lastModel,
    audit_result: lastAudit,
  };
  const btn = document.getElementById("btnSaveJob");
  btn.disabled = true;
  try {
    let resp;
    if (activeJobId) {
      resp = await fetch(`/consulting/api/jobs/${activeJobId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } else {
      resp = await fetch("/consulting/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    }
    const rawText = await resp.text();
    let out = {};
    try {
      out = rawText ? JSON.parse(rawText) : {};
    } catch (_) {
      throw new Error(`HTTP ${resp.status}: ${rawText.slice(0, 200) || "Non-JSON server response"}`);
    }
    if (!resp.ok) throw new Error(out.error || out.detail || `Save failed (HTTP ${resp.status})`);
    const prevDraftKey = getDraftKey(activeJobId, assessment);
    activeJobId = out.id || activeJobId;
    const newDraftKey = getDraftKey(activeJobId, assessment);
    if (prevDraftKey !== newDraftKey) {
      await rekeyOfflinePhotos(prevDraftKey, newDraftKey).catch(() => {});
      await deleteOfflineDraft(prevDraftKey).catch(() => {});
    }
    await saveOfflineDraft({ draftKey: newDraftKey, activeJobId, assessment, spatial, dirty: false }).catch(() => {});
    await flushOfflineSyncQueue();
    markSaved();
    btn.textContent = "Saved to D1 ✓";
    showToast(`Saved ${assessment.project_ref} to Cloudflare D1.`, "pass", 2400);
    setTimeout(() => { updateSaveStateUi(); }, 1800);
    refreshDashboard();
  } catch (err) {
    showToast(`Saved locally in IndexedDB. D1 sync deferred: ${err.message}`, "warn", 4500);
  } finally {
    btn.disabled = false;
    updateSaveStateUi();
  }
}

document.getElementById("btnSaveJob")?.addEventListener("click", saveActiveJobToD1);
document.getElementById("btnRefreshDash")?.addEventListener("click", refreshDashboard);

// ============================================================================
// SHARED PROJECT EVIDENCE VAULT (DROPZONE + MULTI-FILE CHIPS)
// ============================================================================
function renderVaultFilesChips() {
  const box = document.getElementById("vaultFilesChips");
  if (!box) return;
  if (!vaultFiles.length) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = vaultFiles
    .map(
      (f, idx) => `
      <span class="vault-file-chip">
        📄 ${f.name} <span style="color:var(--muted); font-weight:500;">(${Math.max(1, Math.round(f.size / 1024))} KB)</span>
        <button type="button" data-rm-vault="${idx}" style="border:none; background:none; color:var(--fail-fg); cursor:pointer; font-weight:800; padding:0 2px;">✕</button>
      </span>`,
    )
    .join("");
  box.querySelectorAll("[data-rm-vault]").forEach((btn) => {
    btn.addEventListener("click", () => {
      vaultFiles.splice(Number(btn.dataset.rmVault), 1);
      renderVaultFilesChips();
    });
  });
}

function addFilesToVault(fileList) {
  for (const f of fileList || []) {
    if (!vaultFiles.some((x) => x.name === f.name && x.size === f.size)) {
      vaultFiles.push(f);
    }
  }
  renderVaultFilesChips();
}

const vaultZone = document.getElementById("vaultDropzone");
const aiFilesInputEl = document.getElementById("aiFilesInput");
if (vaultZone && aiFilesInputEl) {
  vaultZone.addEventListener("click", () => aiFilesInputEl.click());
  vaultZone.addEventListener("dragover", (e) => { e.preventDefault(); vaultZone.classList.add("dragover"); });
  vaultZone.addEventListener("dragleave", () => vaultZone.classList.remove("dragover"));
  vaultZone.addEventListener("drop", (e) => {
    e.preventDefault();
    vaultZone.classList.remove("dragover");
    addFilesToVault(e.dataTransfer?.files);
  });
  aiFilesInputEl.addEventListener("change", () => {
    addFilesToVault(aiFilesInputEl.files);
    aiFilesInputEl.value = "";
  });
}

// ============================================================================
// NEW PROJECT WIZARD MODAL (SCOPE + BRIEF + EXISTING DOCS)
// ============================================================================
const NJ_PRESETS = {
  rural_dwelling: { ossm: true, see: true, secp: true, vmp: false, kpom: false, rfi: false, devType: "dwelling_house" },
  dual_occ_ru1: { ossm: true, see: true, secp: true, vmp: false, kpom: false, rfi: false, devType: "detached_dual_occupancy_ru1" },
  agritourism: { ossm: true, see: true, secp: true, vmp: false, kpom: false, rfi: false, devType: "agritourism_farm_stay" },
  subdivision: { ossm: true, see: true, secp: true, vmp: true, kpom: true, rfi: false, devType: "subdivision_rural" },
  ossm_only: { ossm: true, see: false, secp: false, vmp: false, kpom: false, rfi: false, devType: "dwelling_house" },
  rfi_only: { ossm: false, see: false, secp: false, vmp: false, kpom: false, rfi: true, devType: "dwelling_house" },
};
let selectedNewJobPreset = "rural_dwelling";

function applyNewJobPreset(presetKey) {
  const p = NJ_PRESETS[presetKey] || NJ_PRESETS.rural_dwelling;
  selectedNewJobPreset = presetKey;
  const pairs = [
    ["ossm", "njScopeOssm", "choiceOssmCard"],
    ["see", "njScopeSee", "choiceSeeCard"],
    ["secp", "njScopeSecp", "choiceSecpCard"],
    ["vmp", "njScopeVmp", "choiceVmpCard"],
    ["kpom", "njScopeKpom", "choiceKpomCard"],
    ["rfi", "njScopeRfi", "choiceRfiCard"],
  ];
  for (const [k, chkId, cardId] of pairs) {
    const chk = document.getElementById(chkId);
    if (chk) chk.checked = Boolean(p[k]);
    document.getElementById(cardId)?.classList.toggle("selected", Boolean(p[k]));
  }
  document.querySelectorAll("#njPresetBar .preset-chip").forEach((b) => b.classList.toggle("active", b.dataset.preset === presetKey));
}

function openNewJobModal() {
  const modal = document.getElementById("newJobModal");
  if (!modal) return;
  document.getElementById("njApplicant").value = "";
  document.getElementById("njRef").value = `FTF-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
  document.getElementById("njAddress").value = "";
  document.getElementById("njLot").value = "";
  document.getElementById("njPlan").value = "";
  document.getElementById("njBrief").value = "";
  document.getElementById("njFiles").value = "";
  applyNewJobPreset("rural_dwelling");
  modal.classList.add("open");
}

function closeNewJobModal() {
  document.getElementById("newJobModal")?.classList.remove("open");
}

document.getElementById("btnOpenNewJob")?.addEventListener("click", openNewJobModal);
document.getElementById("btnNewJobDash")?.addEventListener("click", openNewJobModal);
document.getElementById("btnCloseNewJob")?.addEventListener("click", closeNewJobModal);
document.getElementById("btnCancelNewJob")?.addEventListener("click", closeNewJobModal);
document.querySelectorAll("#njPresetBar .preset-chip").forEach((btn) => {
  btn.addEventListener("click", () => applyNewJobPreset(btn.dataset.preset));
});
[
  ["njScopeOssm", "choiceOssmCard"],
  ["njScopeSee", "choiceSeeCard"],
  ["njScopeSecp", "choiceSecpCard"],
  ["njScopeVmp", "choiceVmpCard"],
  ["njScopeKpom", "choiceKpomCard"],
  ["njScopeRfi", "choiceRfiCard"],
].forEach(([chkId, cardId]) => {
  document.getElementById(chkId)?.addEventListener("change", (e) => {
    document.getElementById(cardId)?.classList.toggle("selected", e.target.checked);
  });
});

document.getElementById("btnConfirmNewJob")?.addEventListener("click", async () => {
  const deliverables = {
    ossm: Boolean(document.getElementById("njScopeOssm")?.checked),
    see: Boolean(document.getElementById("njScopeSee")?.checked),
    secp: Boolean(document.getElementById("njScopeSecp")?.checked),
    vmp: Boolean(document.getElementById("njScopeVmp")?.checked),
    kpom: Boolean(document.getElementById("njScopeKpom")?.checked),
    rfi: Boolean(document.getElementById("njScopeRfi")?.checked),
  };
  if (!Object.values(deliverables).some(Boolean)) {
    showToast("Select at least one report deliverable.", "warn");
    return;
  }

  activeJobId = null;
  spatial = null;
  localPhotos = [];
  vaultFiles = [];
  r2JobFiles = [];
  uploadedDocsSummary = "";
  pendingAiExtract = null;
  renderLocalPhotos();

  assessment = createBlankAssessment();
  assessment.deliverables = deliverables;
  assessment.project_ref = document.getElementById("njRef").value.trim() || assessment.project_ref;
  assessment.applicant_name = document.getElementById("njApplicant").value.trim() || "New Client";
  assessment.site_address = document.getElementById("njAddress").value.trim() || "Lismore NSW 2480";
  assessment.lot_number = document.getElementById("njLot").value.trim() || "1";
  assessment.plan_label = (document.getElementById("njPlan").value.trim() || "DP000000").replace(/\s+/g, "").toUpperCase();
  assessment.project_brief = document.getElementById("njBrief").value.trim();

  const preset = NJ_PRESETS[selectedNewJobPreset];
  if (preset?.devType) {
    const sel = document.getElementById("seeDevType");
    if (sel) sel.value = preset.devType;
  }

  const modalFiles = document.getElementById("njFiles")?.files;
  if (modalFiles?.length) addFilesToVault(modalFiles);

  if (assessment.project_brief) {
    document.getElementById("seeSummary").value = assessment.project_brief;
  }

  hydrateFormFromState();
  closeNewJobModal();
  switchTab("panel-hub");

  if (document.getElementById("njAutoGis")?.checked && assessment.lot_number && assessment.plan_label !== "DP000000") {
    document.getElementById("btnRunGis")?.click();
  }
});

// ============================================================================
// BROWSER PYODIDE EXPORT (.DOCX + .DXF + AUDIT JSON + R2 ARCHIVE)
// ============================================================================
async function rasterizeSvgToPngArrayBuffer(svgString, label = "SVG") {
  return new Promise((resolve) => {
    const vb = svgString.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
    const vw = vb ? Math.round(Number(vb[1])) : 740;
    const vh = vb ? Math.round(Number(vb[2])) : 560;
    // Ensure explicit pixel width/height attributes on root <svg> so headless/Image rasterizers never render 0x0
    let normalizedSvg = svgString.replace(/<svg\b([^>]*)>/, (m, attrs) => {
      const cleaned = attrs
        .replace(/\swidth="[^"]*"/g, "")
        .replace(/\sheight="[^"]*"/g, "");
      return `<svg${cleaned} width="${vw}" height="${vh}">`;
    });

    const img = new Image();
    const blob = new Blob([normalizedSvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = vw * 2;
      canvas.height = vh * 2;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(async (pngBlob) => {
        resolve(pngBlob ? await pngBlob.arrayBuffer() : null);
      }, "image/png");
    };
    img.onerror = (e) => {
      console.error(`[rasterizeSvgToPngArrayBuffer] Failed to rasterize ${label}:`, e);
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function downloadBlob(blob, filename) {
  const u = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = u;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}

document.getElementById("btnCompilePackage").addEventListener("click", async () => {
  syncStateFromForm();
  const btn = document.getElementById("btnCompilePackage");
  const prog = document.getElementById("ossmProgressTrack");
  btn.disabled = true;
  if (prog) prog.classList.add("active");
  try {
    logExport("Rasterizing GIS Site Map, CAD Layout Plan, Treatment Train & Engineering Cross-Sections...");
    const hasPins = Boolean(computePinMapViewport(assessment, spatial));
    const hasWwDetail = Boolean(computeWastewaterDetailViewport(assessment, spatial));
    const isComposting = assessment.treatment_system === "composting_toilet_greywater";
    const isAwts = assessment.treatment_system === "secondary_awts";
    const hasRb = assessment.treatment_system === "secondary_reed_bed" || isComposting;
    const isIrrig = assessment.land_application_type !== "eta_beds";
    const isSpray = assessment.land_application_type === "surface_spray_irrigation";
    const hasGrease = (lastModel.grease_arrestor_min_l || 0) > 0;

    const gisWholeSvg = await buildWholeLotGisSvgWithBackdrop("OSSM-GIS-01", "S68 SUBMISSION");
    const pinDetailSvg = hasPins
      ? await buildPinDetailSvgWithBackdrop("OSSM-GIS-02", "S68 SUBMISSION")
      : null;
    const wwDetailSvg = hasWwDetail
      ? await buildWastewaterDetailSvgWithBackdrop("OSSM-GIS-03", "S68 SUBMISSION")
      : null;

    const [
      cadPngBytes,
      gisPngBytes,
      pinMapPngBytes,
      wwDetailPngBytes,
      ttPngBytes,
      sizingPngBytes,
      bhPngBytes,
      greasePngBytes,
      compostingPngBytes,
      septicPngBytes,
      awtsPngBytes,
      rbPngBytes,
      laaPngBytes,
    ] = await Promise.all([
      rasterizeSvgToPngArrayBuffer(renderCadLayoutSvg(assessment, lastModel), "CAD Layout"),
      rasterizeSvgToPngArrayBuffer(gisWholeSvg, "GIS Site Map"),
      pinDetailSvg ? rasterizeSvgToPngArrayBuffer(pinDetailSvg, "Site Infrastructure & Wastewater Layout Plan") : Promise.resolve(null),
      wwDetailSvg ? rasterizeSvgToPngArrayBuffer(wwDetailSvg, "Zoomed Wastewater Detail Plan") : Promise.resolve(null),
      rasterizeSvgToPngArrayBuffer(renderTreatmentTrainSvg(assessment, lastModel), "Treatment Train"),
      rasterizeSvgToPngArrayBuffer(renderSizingAndWaterBalanceSvg(assessment, lastModel), "Sizing & Water Balance Chart"),
      (assessment.boreholes || []).length ? rasterizeSvgToPngArrayBuffer(renderBoreholeProfileSvg(assessment, lastModel, lastAudit), "Borehole Soil Profile") : Promise.resolve(null),
      hasGrease ? rasterizeSvgToPngArrayBuffer(renderGreaseArrestorCrossSectionSvg(lastModel), "Grease Arrestor Cross-Section") : Promise.resolve(null),
      isComposting ? rasterizeSvgToPngArrayBuffer(renderCompostingCrossSectionSvg(assessment, lastModel), "Composting Toilet Cross-Section") : Promise.resolve(null),
      !isAwts ? rasterizeSvgToPngArrayBuffer(renderSepticCrossSectionSvg(lastModel, assessment), "Septic Cross-Section") : Promise.resolve(null),
      isAwts ? rasterizeSvgToPngArrayBuffer(renderAwtsCrossSectionSvg(assessment, lastModel), "AWTS Cross-Section") : Promise.resolve(null),
      hasRb ? rasterizeSvgToPngArrayBuffer(renderReedBedCrossSectionSvg(assessment, lastModel), "Reed Bed Cross-Section") : Promise.resolve(null),
      rasterizeSvgToPngArrayBuffer(
        isSpray
          ? renderSprayCrossSectionSvg(assessment, lastModel)
          : isIrrig
            ? renderSdiCrossSectionSvg(assessment, lastModel)
            : renderEtaCrossSectionSvg(assessment, lastModel, lastAudit),
        isSpray ? "Spray Irrigation Cross-Section" : isIrrig ? "SDI Cross-Section" : "ETA Cross-Section",
      ),
    ]);

    const embeddedDrawingsCount = [cadPngBytes, gisPngBytes, pinMapPngBytes, wwDetailPngBytes, ttPngBytes, sizingPngBytes, bhPngBytes, greasePngBytes, compostingPngBytes, septicPngBytes, awtsPngBytes, rbPngBytes, laaPngBytes].filter(Boolean).length;
    logExport(`Rasterized ${embeddedDrawingsCount} engineering drawing(s). Compiling .DOCX + .DXF in Pyodide...`);

    const diagrams = {
      treatment_train: ttPngBytes,
      pin_detail_map: pinMapPngBytes,
      wastewater_detail_map: wwDetailPngBytes,
      sizing_chart: sizingPngBytes,
      borehole_profile: bhPngBytes,
      grease_xsec: greasePngBytes,
      composting_xsec: compostingPngBytes,
      septic_xsec: septicPngBytes,
      awts_xsec: awtsPngBytes,
      reed_bed_xsec: rbPngBytes,
      laa_xsec: laaPngBytes,
    };

    // Collect OSSM site photos (and fallback to R2 photos if local session is empty)
    const photosPayload = getPhotosForReport("ossm");
    if (!photosPayload.length && r2JobFiles.length && navigator.onLine) {
      const r2Photos = r2JobFiles.filter((f) => f.kind === "photo");
      for (const f of r2Photos) {
        try {
          const resp = await fetch(`/consulting/api/files/${f.r2_key}`);
          if (resp.ok) {
            const buf = await resp.arrayBuffer();
            const ext = (f.filename?.split(".").pop() || "jpg").toLowerCase();
            photosPayload.push({ caption: f.caption || f.filename, ext, bytes: buf });
          }
        } catch (_) {}
      }
    }

    const customPlanSheets = await rasterizeCustomPlanSheetsForReport("ossm");
    const out = await callPyWorker("generate", {
      assessment,
      spatial,
      cadPngBytes,
      gisPngBytes,
      diagrams,
      photos: photosPayload,
      customPlanSheets,
    });
    const slug = `${assessment.project_ref}_Lot${assessment.lot_number}_${assessment.plan_label}`.replace(/\s+/g, "_");
    compiledArtifacts = {
      slug,
      docxBlob: new Blob([out.docxBuffer], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }),
      dxfBlob: new Blob([out.dxfBuffer], { type: "application/dxf" }),
      auditBlob: new Blob([JSON.stringify({ input: assessment, spatial, model: out.model, audit: out.audit }, null, 2)], { type: "application/json" }),
    };

    logExport(`SUCCESS — Compiled ${slug}_OSSM_Report.docx (${Math.round(compiledArtifacts.docxBlob.size / 1024)} KB, embedded ${out.embeddedCount ?? embeddedDrawingsCount} image(s) incl. GIS Map, CAD Plan & Cross-Sections) & ${slug}_Layout_Plan.dxf (${Math.round(compiledArtifacts.dxfBlob.size / 1024)} KB) in browser WebAssembly.`);
    document.getElementById("exportDownloads").style.display = "grid";
    document.getElementById("btnArchiveR2").disabled = false;
    showToast("Compiled Section 68 OSSM .DOCX + .DXF package.", "pass");
  } catch (err) {
    logExport(`Compile error: ${err.message}`);
    showToast(`OSSM compile failed: ${err.message}`, "error");
  } finally {
    btn.disabled = false;
    if (prog) prog.classList.remove("active");
  }
});

document.getElementById("dlDocx").addEventListener("click", () => {
  if (compiledArtifacts) downloadBlob(compiledArtifacts.docxBlob, `${compiledArtifacts.slug}_OSSM_Report.docx`);
});
document.getElementById("dlDxf").addEventListener("click", () => {
  if (compiledArtifacts) downloadBlob(compiledArtifacts.dxfBlob, `${compiledArtifacts.slug}_Layout_Plan.dxf`);
});
document.getElementById("dlJson").addEventListener("click", () => {
  if (compiledArtifacts) downloadBlob(compiledArtifacts.auditBlob, `${compiledArtifacts.slug}_Audit_Bundle.json`);
});

document.getElementById("btnArchiveR2").addEventListener("click", async () => {
  if (!compiledArtifacts) return;
  if (!activeJobId) await saveActiveJobToD1();
  const btn = document.getElementById("btnArchiveR2");
  btn.disabled = true;
  logExport("Uploading .DOCX, .DXF & Audit JSON to Cloudflare R2...");
  try {
    const uploads = [
      [compiledArtifacts.docxBlob, `${compiledArtifacts.slug}_OSSM_Report.docx`, "docx"],
      [compiledArtifacts.dxfBlob, `${compiledArtifacts.slug}_Layout_Plan.dxf`, "dxf"],
      [compiledArtifacts.auditBlob, `${compiledArtifacts.slug}_Audit_Bundle.json`, "audit_json"],
    ];
    for (const [blob, fname, kind] of uploads) {
      const fd = new FormData();
      fd.append("file", blob, fname);
      fd.append("kind", kind);
      fd.append("caption", `Compiled ${kind}`);
      const r = await fetch(`/consulting/api/jobs/${activeJobId}/files`, { method: "POST", body: fd });
      if (!r.ok) throw new Error(`R2 upload failed for ${fname}`);
    }
    logExport("Archived all 3 deliverables to Cloudflare R2 & linked to D1 Job ✓");
    loadJobFiles(activeJobId);
  } catch (err) {
    logExport(`R2 archive error: ${err.message}`);
  } finally {
    btn.disabled = false;
  }
});

// ============================================================================
// MULTI-USE / AGRITOURISM / FOOD PROCESSING SOURCES EDITOR
// ============================================================================
const SOURCE_PRESETS = {
  dwelling: { label: "Primary Dwelling", source_type: "dwelling", units: 1, bedrooms_per_unit: 3, guests_per_unit: null, flow_rate_lpd_override: null, daily_flow_l_override: null, influent_bod_mgl: null, requires_grease_trap: false, peak_surge_factor: 1.0 },
  secondary_dwelling: { label: "Secondary Dwelling (Dual Occupancy)", source_type: "secondary_dwelling", units: 1, bedrooms_per_unit: 2, guests_per_unit: null, flow_rate_lpd_override: null, daily_flow_l_override: null, influent_bod_mgl: null, requires_grease_trap: false, peak_surge_factor: 1.0 },
  agritourism_cabin: { label: "Agritourism Eco-Cabins", source_type: "agritourism_cabin", units: 3, bedrooms_per_unit: 1, guests_per_unit: 2, flow_rate_lpd_override: 120, daily_flow_l_override: null, influent_bod_mgl: 250, requires_grease_trap: false, peak_surge_factor: 1.2 },
  food_processing_commercial: { label: "On-Farm Food Processing / Kitchen", source_type: "food_processing_commercial", units: 1, bedrooms_per_unit: 0, guests_per_unit: null, flow_rate_lpd_override: null, daily_flow_l_override: 450, influent_bod_mgl: 650, requires_grease_trap: true, peak_surge_factor: 1.2 },
  day_visitors_amenities: { label: "Farm-Gate Day Visitors / Toilets", source_type: "day_visitors_amenities", units: 20, bedrooms_per_unit: 0, guests_per_unit: null, flow_rate_lpd_override: 18, daily_flow_l_override: null, influent_bod_mgl: 220, requires_grease_trap: false, peak_surge_factor: 1.0 },
};

function renderSourcesEditor() {
  const box = document.getElementById("sourcesTableBox");
  if (!box) return;
  const srcs = assessment.wastewater_sources || [];
  if (!srcs.length) {
    box.innerHTML = `Standard single-dwelling mode (using Bedrooms field below). Click any button above to model Dual Occupancy, Agritourism Cabins, or Food Processing + Grease Arrestor.`;
    return;
  }
  box.innerHTML = `
    <table class="data-table" style="font-size:0.76rem;">
      <thead><tr><th>Label</th><th>Units</th><th>BR / Unit</th><th>Direct L/d (opt)</th><th>BOD mg/L</th><th>Grease</th><th></th></tr></thead>
      <tbody>
        ${srcs.map((s, idx) => `
          <tr>
            <td><input data-src="${idx}" data-k="label" value="${(s.label || "").replace(/"/g, "&quot;")}" style="width:155px; padding:3px;" /></td>
            <td><input data-src="${idx}" data-k="units" type="number" min="1" value="${s.units ?? 1}" style="width:48px; padding:3px;" /></td>
            <td><input data-src="${idx}" data-k="bedrooms_per_unit" type="number" min="0" value="${s.bedrooms_per_unit ?? 0}" style="width:48px; padding:3px;" /></td>
            <td><input data-src="${idx}" data-k="daily_flow_l_override" type="number" min="0" step="25" placeholder="Auto" value="${s.daily_flow_l_override ?? ""}" style="width:68px; padding:3px;" /></td>
            <td><input data-src="${idx}" data-k="influent_bod_mgl" type="number" min="50" max="2000" step="50" placeholder="250" value="${s.influent_bod_mgl ?? ""}" style="width:58px; padding:3px;" /></td>
            <td style="text-align:center;"><input data-src="${idx}" data-k="requires_grease_trap" type="checkbox" ${s.requires_grease_trap ? "checked" : ""} style="width:auto;" /></td>
            <td><button type="button" data-rm-src="${idx}" style="border:none; background:none; color:var(--fail-fg); cursor:pointer; font-weight:700;">✕</button></td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;

  box.querySelectorAll("input[data-src]").forEach((el) => {
    el.addEventListener("change", () => {
      const idx = Number(el.dataset.src);
      const k = el.dataset.k;
      if (el.type === "checkbox") {
        assessment.wastewater_sources[idx][k] = el.checked;
        if (el.checked) {
          assessment.grease_arrestor_required = true;
          document.getElementById("mGreaseReq").checked = true;
        }
      } else if (el.type === "number") {
        assessment.wastewater_sources[idx][k] = el.value === "" ? null : Number(el.value);
      } else {
        assessment.wastewater_sources[idx][k] = el.value;
      }
      recalculateAndRender();
    });
  });
  box.querySelectorAll("[data-rm-src]").forEach((btn) => {
    btn.addEventListener("click", () => {
      assessment.wastewater_sources.splice(Number(btn.dataset.rmSrc), 1);
      if (!assessment.wastewater_sources.length) {
        assessment.development_category = "single_dwelling";
        document.getElementById("mDevCategory").value = "single_dwelling";
      }
      renderSourcesEditor();
      recalculateAndRender();
    });
  });
}

document.querySelectorAll("[data-add-src]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const type = btn.dataset.addSrc;
    assessment.wastewater_sources = assessment.wastewater_sources || [];
    // If transitioning from single dwelling -> multi-use, seed existing primary dwelling first!
    if (assessment.wastewater_sources.length === 0 && type !== "dwelling") {
      assessment.wastewater_sources.push({
        ...SOURCE_PRESETS.dwelling,
        bedrooms_per_unit: Number(assessment.bedrooms || 3),
      });
    }
    const preset = { ...SOURCE_PRESETS[type] };
    assessment.wastewater_sources.push(preset);
    if (type === "food_processing_commercial") {
      assessment.grease_arrestor_required = true;
      document.getElementById("mGreaseReq").checked = true;
      assessment.development_category = assessment.wastewater_sources.length > 1 ? "mixed_farm_development" : "food_processing_commercial";
    } else if (type === "agritourism_cabin") {
      assessment.development_category = "agritourism_cabins";
    } else if (type === "secondary_dwelling") {
      assessment.development_category = "dual_occupancy";
    }
    document.getElementById("mDevCategory").value = assessment.development_category;
    renderSourcesEditor();
    recalculateAndRender();
  });
});

// ============================================================================
// GOOGLE GEMINI AI INTAKE & CUSTOM REPORT WRITER (gemini-4-hydrogen)
// ============================================================================
function getAiHeaders() {
  const headers = {};
  const sessionKey = (document.getElementById("aiSessionKeyInput")?.value || "").trim();
  if (sessionKey) headers["X-Gemini-Api-Key"] = sessionKey;
  return headers;
}

function renderRagCitations(containerId, citations, ragUsed, fallbackReason) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const list = Array.isArray(citations) ? citations : [];
  if (!ragUsed && list.length === 0) {
    if (fallbackReason) {
      el.innerHTML = `<span class="rag-cite-label" style="color:var(--warn-fg);">Standard Gemini Draft</span><span style="color:var(--muted);">Statutory RAG skipped (${escHtml(String(fallbackReason).slice(0, 120))})</span>`;
      el.classList.add("visible");
    } else {
      el.innerHTML = "";
      el.classList.remove("visible");
    }
    return;
  }
  if (list.length === 0) {
    el.innerHTML = `<span class="rag-cite-label">📚 Grounded via Legislation RAG</span><span style="color:var(--muted);">Verified against Lismore &amp; NSW statutory library</span>`;
    el.classList.add("visible");
    return;
  }
  const pills = list
    .slice(0, 10)
    .map((c) => {
      const cat = c.category ? `<span class="rag-cite-cat">[${escHtml(c.category)}]</span> ` : "";
      const pg = c.page_number ? ` · p.${c.page_number}` : "";
      const tip = c.source_excerpt ? ` title="${escHtml(c.source_excerpt)}"` : "";
      return `<span class="rag-cite-pill"${tip}>${cat}${escHtml(c.title || "Statutory PDF")}${pg}</span>`;
    })
    .join("");
  el.innerHTML = `<span class="rag-cite-label">📚 Grounded Sources (${list.length}):</span>${pills}`;
  el.classList.add("visible");
}

async function checkAiStatus() {
  const badge = document.getElementById("aiStatusBadge");
  if (!badge) return;
  try {
    const r = await fetch("/consulting/api/ai/status");
    if (!r.ok) return;
    const data = await r.json();
    if (data.model) document.getElementById("aiModelInput").value = data.model;
    if (data.configured) {
      if (data.rag_enabled) {
        const cnt = data.rag_docs_count || 20;
        badge.textContent = `Gemini AI + Legislation RAG (${cnt} PDFs · ${data.model})`;
      } else {
        badge.textContent = `Gemini AI Ready (${data.model})`;
      }
      badge.className = "badge badge-pass";
    } else {
      badge.textContent = `Gemini AI (${data.model}) — Add GEMINI_API_KEY in .dev.vars or Session Box`;
      badge.className = "badge badge-warn";
    }
  } catch (_) {
    badge.textContent = "Gemini AI: Offline";
    badge.className = "badge badge-warn";
  }
}

async function runAskLegislationQuery() {
  const input = document.getElementById("ragQuestionInput");
  const catSel = document.getElementById("ragCategorySelect");
  const btn = document.getElementById("btnAskLegislation");
  const st = document.getElementById("ragQaStatus");
  const box = document.getElementById("ragQaAnswerBox");
  const question = (input?.value || "").trim();
  if (question.length < 4) {
    if (st) st.textContent = "Enter a statutory question first.";
    return;
  }
  const model = document.getElementById("aiModelInput")?.value?.trim() || "gemini-4-hydrogen";
  const includeCtx = Boolean(document.getElementById("ragIncludeSiteCtx")?.checked);
  const projectSummary = includeCtx
    ? {
        site_address: assessment?.site_address,
        lot_dp: `${assessment?.lot_number || ""}/${assessment?.plan_label || ""}`,
        block_size_m2: assessment?.block_size_m2,
        zone: spatial?.land_zoning || null,
        min_lot_size: spatial?.min_lot_size || null,
        flood_planning: spatial?.flood_planning ?? null,
        bushfire_prone_land: spatial?.bushfire_prone_land ?? null,
        drinking_water_catchment: spatial?.drinking_water_catchment ?? null,
        in_lismore_ckpom_area: spatial?.in_lismore_ckpom_area ?? null,
        dcp_part_b_precinct: spatial?.dcp_part_b_precinct ?? null,
      }
    : null;

  btn.disabled = true;
  st.textContent = "Searching 20 indexed Lismore & NSW statutory PDFs...";
  try {
    const resp = await fetch("/consulting/api/ai/ask-legislation", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAiHeaders() },
      body: JSON.stringify({
        question,
        category: catSel?.value || "",
        project_summary: projectSummary,
        model,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || data.error || `HTTP ${resp.status}`);
    const ans = data.answer || {};
    const clausesHtml = Array.isArray(ans.key_clauses) && ans.key_clauses.length
      ? `<div style="margin-top:10px;"><strong style="font-size:0.78rem; text-transform:uppercase; color:var(--muted);">Verified Statutory Clauses</strong>${ans.key_clauses
          .map(
            (cl) =>
              `<div class="rag-clause-row"><strong>${escHtml(cl.instrument || "")} ${escHtml(cl.clause || "")}</strong> — ${escHtml(cl.requirement || "")}</div>`,
          )
          .join("")}</div>`
      : "";
    const adviceHtml = ans.practical_advice
      ? `<div style="margin-top:10px; padding-top:8px; border-top:1px solid var(--border);"><strong>Consultant Guidance:</strong> ${escHtml(ans.practical_advice)}</div>`
      : "";
    box.innerHTML = `<div style="white-space:pre-line;">${escHtml(ans.direct_answer || "No answer returned.")}</div>${clausesHtml}${adviceHtml}`;
    box.classList.add("visible");
    renderRagCitations("ragQaCitations", data.rag_citations, data.rag_used, data.rag_fallback_reason);
    st.textContent = data.rag_used ? `Grounded answer via ${data.model_used} + File Search ✓` : `Answered via ${data.model_used}`;
  } catch (err) {
    st.textContent = `Legislation Search Error: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
}

document.getElementById("btnAskLegislation")?.addEventListener("click", runAskLegislationQuery);
document.getElementById("ragQuestionInput")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    runAskLegislationQuery();
  }
});
document.querySelectorAll("[data-rag-q]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const inp = document.getElementById("ragQuestionInput");
    if (inp) inp.value = btn.dataset.ragQ || "";
    runAskLegislationQuery();
  });
});

document.getElementById("btnAiExtract")?.addEventListener("click", async () => {
  const notes = document.getElementById("aiNotesInput").value.trim();
  const fieldTranscript = (document.getElementById("fVoiceTranscript")?.value || "").trim();
  const combinedNotes = [notes, fieldTranscript ? `Field Notes: ${fieldTranscript}` : ""].filter(Boolean).join("\n\n");
  const model = document.getElementById("aiModelInput").value.trim() || "gemini-4-hydrogen";
  const st = document.getElementById("aiExtractStatus");
  const preview = document.getElementById("aiExtractPreview");
  const applyBtn = document.getElementById("btnAiApply");

  if (!vaultFiles.length && !combinedNotes) {
    st.textContent = "Drop at least one PDF/plan/image into the Vault or enter a Project Brief first.";
    return;
  }

  const fd = new FormData();
  for (const f of vaultFiles) fd.append("files", f);
  fd.append("notes", combinedNotes);
  fd.append("model", model);
  if (activeJobId) fd.append("job_id", activeJobId);

  const btn = document.getElementById("btnAiExtract");
  btn.disabled = true;
  st.textContent = `Sending ${vaultFiles.length} vault file(s) + brief to Gemini (${model})...`;
  try {
    const resp = await fetch("/consulting/api/ai/extract", {
      method: "POST",
      headers: getAiHeaders(),
      body: fd,
    });
    const raw = await resp.text();
    let data = {};
    try { data = JSON.parse(raw); } catch (_) { throw new Error(`HTTP ${resp.status}: ${raw.slice(0, 200)}`); }
    if (!resp.ok) throw new Error(data.detail || data.setup_hint || data.error || `HTTP ${resp.status}`);

    pendingAiExtract = data.extracted;
    const ex = pendingAiExtract;
    const sourcesHtml = (ex.wastewater_sources || []).length
      ? `<ul style="margin:4px 0; padding-left:18px;">${ex.wastewater_sources.map((s) => `<li><strong>${s.label}</strong> (${s.source_type}): ${s.units} unit(s)${s.daily_flow_l_override ? `, ${s.daily_flow_l_override} L/d` : `, ${s.bedrooms_per_unit} BR`}${s.requires_grease_trap ? " · <strong style='color:var(--warn-fg);'>Grease Trap Req.</strong>" : ""}</li>`).join("")}</ul>`
      : `Single dwelling (${ex.bedrooms || 3} BR)`;
    const missingHtml = (ex.missing_info_flags || []).length
      ? `<div style="margin-top:6px; color:var(--warn-fg);"><strong>Verify on Site:</strong> ${ex.missing_info_flags.join(" · ")}</div>`
      : "";

    preview.innerHTML = `
      <div><strong>Extracted via ${data.model_used}:</strong> ${ex.development_description || ""}</div>
      <div style="margin-top:4px;"><strong>Property:</strong> ${ex.applicant_name || "—"} · ${ex.site_address || "—"} (Lot ${ex.lot_number || "?"} ${ex.plan_label || "?"}) · Category: <code>${ex.development_category || "single_dwelling"}</code></div>
      <div style="margin-top:4px;"><strong>Wastewater Sources:</strong> ${sourcesHtml}</div>
      ${ex.grease_arrestor_required ? `<div style="margin-top:4px; color:var(--warn-fg);"><strong>Grease Arrestor Flagged:</strong> ${ex.grease_arrestor_capacity_l ? ex.grease_arrestor_capacity_l + " L" : "Auto-sized (>= 1,000 L)"}</div>` : ""}
      ${ex.document_summary ? `<div style="margin-top:6px; color:var(--muted);"><strong>Source Doc Summary:</strong> ${ex.document_summary}</div>` : ""}
      ${missingHtml}
    `;
    preview.style.display = "block";
    applyBtn.style.display = "inline-flex";
    st.textContent = `Extraction complete (${data.files_processed?.length || 0} file(s) read) — review below and click Apply.`;
    if (data.archived_docs?.length && activeJobId) loadJobFiles(activeJobId);
  } catch (err) {
    st.textContent = `AI Extract Error: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btnAiApply")?.addEventListener("click", () => {
  if (!pendingAiExtract) return;
  const ex = pendingAiExtract;
  if (ex.applicant_name) assessment.applicant_name = ex.applicant_name;
  if (ex.site_address) assessment.site_address = ex.site_address;
  if (ex.lot_number) assessment.lot_number = String(ex.lot_number);
  if (ex.plan_label) assessment.plan_label = String(ex.plan_label).replace(/\s+/g, "").toUpperCase();
  if (ex.block_size_m2 && Number(ex.block_size_m2) > 100) assessment.block_size_m2 = Number(ex.block_size_m2);
  if (ex.development_category) assessment.development_category = ex.development_category;
  if (ex.development_description) assessment.development_description = ex.development_description;
  if (ex.bedrooms && Number(ex.bedrooms) >= 1) assessment.bedrooms = Number(ex.bedrooms);
  if (ex.water_supply) assessment.water_supply = ex.water_supply;
  if (ex.treatment_system) assessment.treatment_system = ex.treatment_system;
  if (ex.land_application_type) assessment.land_application_type = ex.land_application_type;
  if (Array.isArray(ex.wastewater_sources)) assessment.wastewater_sources = ex.wastewater_sources;
  assessment.grease_arrestor_required = Boolean(ex.grease_arrestor_required);
  assessment.grease_arrestor_capacity_l = ex.grease_arrestor_capacity_l ? Number(ex.grease_arrestor_capacity_l) : null;
  assessment.surge_balance_tank_l = ex.surge_balance_tank_l ? Number(ex.surge_balance_tank_l) : null;

  const h = ex.site_eval_hints || {};
  if (h.slope_pct != null) assessment.site_eval.slope_pct = Number(h.slope_pct);
  if (h.aspect) assessment.site_eval.aspect = h.aspect;
  if (h.existing_vegetation) assessment.site_eval.existing_vegetation = h.existing_vegetation;
  if (h.existing_system_notes) assessment.site_eval.existing_system_notes = h.existing_system_notes;
  if (h.dist_gully_m != null) assessment.site_eval.dist_gully_m = Number(h.dist_gully_m);
  if (h.dist_perennial_watercourse_m != null) assessment.site_eval.dist_perennial_watercourse_m = Number(h.dist_perennial_watercourse_m);
  if (h.dist_property_boundary_m != null) assessment.site_eval.dist_property_boundary_m = Number(h.dist_property_boundary_m);

  if (ex.document_summary) {
    uploadedDocsSummary = ex.document_summary;
    assessment.custom_narratives = {
      ...(assessment.custom_narratives || {}),
      source_documents_summary: ex.document_summary,
    };
  }

  // Also pre-fill SEE, SECP, VMP & KPoM fields cleanly from the shared extraction!
  const sh = ex.see_hints || {};
  const setIf = (id, v) => { const el = document.getElementById(id); if (el && v != null && v !== "") el.value = v; };
  setIf("seeTitle", sh.proposal_title || ex.development_description);
  setIf("seeSummary", sh.proposal_summary || ex.document_summary);
  setIf("seeCost", sh.estimated_cost_aud);
  setIf("seeGfa", sh.gross_floor_area_m2);
  setIf("seeHeight", sh.building_height_m);
  setIf("seeStoreys", sh.storeys);
  setIf("seeCut", sh.cut_max_m);
  setIf("seeFill", sh.fill_max_m);
  setIf("seeDisturbed", sh.disturbed_area_m2);
  setIf("seeClearingHa", sh.clearing_area_ha);
  setIf("seeTrees", sh.native_trees_removed);
  setIf("seeSetbackFront", sh.front_setback_m);
  setIf("seeSetbackSide", sh.side_setback_m);
  setIf("seeSetbackRear", sh.rear_setback_m);
  setIf("seeParking", sh.proposed_parking_spaces);
  setIf("seeHours", sh.operating_hours);
  setIf("seeStaffGuests", sh.staff_or_guests_max);
  if (sh.adjoining_land_use) setIf("seeAdjoiningAg", sh.adjoining_land_use);
  if (sh.near_legacy_cattle_dip != null && document.getElementById("seeCattleDip")) document.getElementById("seeCattleDip").checked = Boolean(sh.near_legacy_cattle_dip);
  if (sh.works_within_40m_waterfront != null && document.getElementById("seeWaterfront40")) document.getElementById("seeWaterfront40").checked = Boolean(sh.works_within_40m_waterfront);
  if (sh.new_or_upgraded_driveway_crossover != null && document.getElementById("seeNewCrossover")) document.getElementById("seeNewCrossover").checked = Boolean(sh.new_or_upgraded_driveway_crossover);

  const catMap = {
    single_dwelling: "dwelling_house",
    dual_occupancy: "dual_occupancy",
    agritourism_cabins: "agritourism_farm_stay",
    food_processing_commercial: "farm_gate_food_processing",
    mixed_farm_development: "agritourism_farm_stay",
  };
  if (sh.development_type) {
    setIf("seeDevType", sh.development_type);
  } else if (ex.development_category && catMap[ex.development_category]) {
    setIf("seeDevType", catMap[ex.development_category]);
  }

  ensureSpecialistState(assessment);
  if (sh.disturbed_area_m2 != null) assessment.secp_state.disturbed_area_m2 = Number(sh.disturbed_area_m2);
  if (h.slope_pct != null) assessment.secp_state.slope_pct = Number(h.slope_pct);
  if (sh.proposal_title || ex.development_description) {
    assessment.secp_state.proposal_title = `${sh.proposal_title || ex.development_description} — SECP`;
  }
  if (ex.recommended_deliverables && typeof ex.recommended_deliverables === "object") {
    const rec = ex.recommended_deliverables;
    if (Object.values(rec).some(Boolean)) {
      assessment.deliverables = {
        ossm: Boolean(rec.ossm),
        see: Boolean(rec.see),
        secp: Boolean(rec.secp),
        vmp: Boolean(rec.vmp),
        kpom: Boolean(rec.kpom),
        rfi: Boolean(rec.rfi),
      };
    }
  }

  hydrateFormFromState();
  const sc = getScope();
  const firstTab = SCOPE_KEYS.find((k) => sc[k]) || "ossm";
  document.getElementById("aiExtractStatus").textContent = "Applied across Shared Hub + All Active Report Tabs ✓";
  switchTab(`panel-report-${firstTab}`);
});

function getSharedProjectContextSummary(reportKind = null) {
  saveActiveReportFieldNotes();
  const parts = [];
  if (assessment?.project_brief) parts.push(`Project Brief: ${assessment.project_brief}`);
  const scopedNotes = reportKind
    ? (assessment?.report_field_notes?.[reportKind] || "").trim()
    : Object.entries(assessment?.report_field_notes || {})
        .filter(([, v]) => (v || "").trim())
        .map(([k, v]) => `${k.toUpperCase()}: ${v.trim()}`)
        .join("\n");
  if (scopedNotes) parts.push(`Field Inspection Notes: ${scopedNotes}`);
  if (uploadedDocsSummary || assessment?.custom_narratives?.source_documents_summary) {
    parts.push(`Uploaded Client Docs Summary: ${uploadedDocsSummary || assessment.custom_narratives.source_documents_summary}`);
  }
  return parts.join("\n\n");
}

document.getElementById("btnAiDraft")?.addEventListener("click", async () => {
  syncStateFromForm();
  const btn = document.getElementById("btnAiDraft");
  const st = document.getElementById("aiDraftStatus");
  const model = document.getElementById("aiModelInput").value.trim() || "gemini-4-hydrogen";
  const customInstructions = document.getElementById("aiDraftInstructions").value.trim();

  btn.disabled = true;
  try {
    const mapContext = buildMapContextForAi(assessment, computeUnifiedSiteMetrics(assessment, spatial));
    const questionnaire = buildQuestionnairePayloadForAi(assessment, "ossm");
    const docSummary = getSharedProjectContextSummary("ossm");
    const rev = await runAiPreDraftReviewAndConfirm({
      reportKind: "ossm",
      reportInput: assessment,
      spatial,
      modelResult: lastModel,
      auditResult: lastAudit,
      mapContext,
      questionnaire,
      documentSummary: docSummary,
      customInstructions,
      model,
      aiHeaders: getAiHeaders(),
      assessment,
      statusEl: st,
      onPersist: () => {
        markDirty();
        saveOfflineDraft({ draftKey: getDraftKey(activeJobId, assessment), activeJobId, assessment, spatial, dirty: true }).catch(() => {});
      },
      showToast,
    });
    if (!rev.proceed) {
      st.textContent = "Drafting cancelled — edit your inputs or questionnaire anytime.";
      return;
    }

    st.textContent = `Drafting bespoke council report prose with Gemini (${model}) grounded in OSmodel300614 outputs...`;
    const resp = await fetch("/consulting/api/ai/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAiHeaders() },
      body: JSON.stringify({
        assessment,
        spatial,
        model_result: lastModel,
        audit_result: lastAudit,
        document_summary: docSummary,
        custom_instructions: customInstructions,
        map_context: mapContext,
        questionnaire,
        followup_answers: rev.followupAnswers?.length ? rev.followupAnswers : null,
        model,
      }),
    });
    const raw = await resp.text();
    let data = {};
    try { data = JSON.parse(raw); } catch (_) { throw new Error(`HTTP ${resp.status}: ${raw.slice(0, 200)}`); }
    if (!resp.ok) throw new Error(data.detail || data.setup_hint || data.error || `HTTP ${resp.status}`);

    const cn = data.custom_narratives || {};
    assessment.custom_narratives = cn;
    document.getElementById("narExec").value = cn.executive_summary || "";
    document.getElementById("narJust").value = cn.system_selection_justification || "";
    document.getElementById("narCtx").value = cn.development_context || "";
    document.getElementById("narComm").value = cn.commercial_trade_waste_notes || "";
    document.getElementById("narSoil").value = cn.site_soil_interpretation || "";
    document.getElementById("narOm").value = cn.custom_om_notes || "";
    syncStateFromForm();
    st.textContent = `Custom report narrative drafted via ${data.model_used}${data.rag_used ? " + Legislation RAG" : ""} ✓ — Review or edit any paragraph below, then click Compile .DOCX + .DXF Package.`;
    renderRagCitations("ossmRagCitations", data.rag_citations, data.rag_used, data.rag_fallback_reason);
  } catch (err) {
    st.textContent = `AI Draft Error: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btnAiClearNarratives")?.addEventListener("click", () => {
  assessment.custom_narratives = null;
  ["narExec", "narJust", "narCtx", "narComm", "narSoil", "narOm"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  document.getElementById("aiDraftStatus").textContent = "Cleared custom narratives — report will use standard deterministic template prose.";
  syncStateFromForm();
});

// ============================================================================
// PARAMETRIC UNIFIED SITE SCHEDULE & CROSS-REPORT MAP SYNC (SEE / OSSM / ALL)
// ============================================================================
function renderBuildingScheduleCardHtml(metrics, contextMode = "see") {
  const bldgs = metrics.buildings || [];
  const ri = metrics.road_info || {};
  const roadBadge = ri.hasRoad
    ? `<span class="badge badge-pass">🛣 Public Road: ${escHtml(ri.roadName || "Drawn Frontage")}${ri.surface ? ` (${escHtml(ri.surface)})` : ""} · ${ri.roadClass === "regional_rms" ? "Regional 28m" : "Local 15m"}</span>`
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

  const rfsBadge = metrics.rfs_70m_all_covered === true
    ? `<span class="badge badge-pass">✓ RFS 70m Hose Reach OK</span>`
    : metrics.rfs_70m_all_covered === false
      ? `<span class="badge badge-warn" title="Outside 70m of nearest RFS water tank: ${escHtml(metrics.rfs_70m_failures.join(', '))}">⚠ RFS >70m: ${escHtml(metrics.rfs_70m_failures.join(", "))}</span>`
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
      const sbParts = [
        b.front_setback_m != null ? `F:${b.front_setback_m}m` : null,
        b.side_setback_m != null ? `S:${b.side_setback_m}m` : null,
        b.rear_setback_m != null ? `R:${b.rear_setback_m}m` : null,
      ].filter(Boolean).join(" · ") || "—";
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
            ${metrics.driveway_length_m > 0 ? `<span class="badge badge-info">Driveway: ${metrics.driveway_length_m} m (${metrics.driveway_width_m} m wide)</span>` : ""}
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

function renderSiteBuildingSchedules() {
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
        const ll = p ? getPinLatLng(p) : null;
        if (t.mode !== "base") switchTab("panel-setup-base");
        setTimeout(() => {
          if (ll && wbMap) {
            wbMap.invalidateSize();
            wbMap.setView(ll, Math.max(wbMap.getZoom(), 18), { animate: true });
          }
          // Open popup on that pin via its card click handler
          document.querySelector(`[data-edit-pin="${idx}"]`)?.click();
        }, t.mode !== "base" ? 140 : 20);
      });
    });
    el.querySelector("[data-quick-sync-see]")?.addEventListener("click", () => {
      applySiteMetricsToSeeForm(true);
      switchTab("panel-see-plan");
    });
  }
}

function applySiteMetricsToSeeForm(forceOverwrite = false) {
  if (!assessment) return;
  const metrics = computeUnifiedSiteMetrics(assessment, spatial);
  if (!metrics.da_buildings.length) {
    if (forceOverwrite) showToast("Place at least one Proposed or Change-of-Use building on the Shared Site Base Map first.", "warn", 3000);
    return;
  }
  if (!forceOverwrite && assessment.see_map_synced_once) return;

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
    setEl("seeStaffGuests", `Max ${metrics.max_cabin_guests} overnight guests across ${metrics.da_buildings.filter((b) => b.feature_type === "tourist_cabin").length} farm-stay cabin(s)`);
  }
  const wfChk = document.getElementById("seeWaterfront40");
  if (wfChk && metrics.works_within_40m_waterfront) wfChk.checked = true;

  if (metrics.inferred_dev_types.length) {
    const infSet = new Set(metrics.inferred_dev_types);
    document.querySelectorAll(".see-devtype-chk").forEach((chk) => {
      if (forceOverwrite) chk.checked = infSet.has(chk.value);
      else if (infSet.has(chk.value)) chk.checked = true;
    });
    syncSeeDevTypePriorityFromCheckboxes();
  }
  if (metrics.inferred_custom_dev_types) {
    setEl("seeCustomDevTypes", metrics.inferred_custom_dev_types);
  }

  assessment.see_map_synced_once = true;
  syncStateFromForm();
  if (forceOverwrite) {
    showToast(
      `Synced SEE from Base Map: ${metrics.total_da_gfa_m2} m² DA GFA, ${metrics.max_height_m} m max height, ${metrics.required_parking_spaces} parking spaces, ~${metrics.est_vehicle_movements_per_day} veh/day.`,
      "pass",
      3600,
    );
  }
}

function applySiteMetricsToOssmForm() {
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
    else if (types.has("secondary_dwelling") || metrics.ossm_sources_preview.filter((s) => s.source_type === "dwelling").length >= 2) catSel.value = "dual_occupancy";
    else catSel.value = "single_dwelling";
  }

  // Also apply MGA56 wastewater pin setbacks if ETA/Septic pins are placed
  const pinSetbacks = computePinSetbacksMeters(assessment.field_pins || [], spatial);
  if (pinSetbacks?.boundary_m != null) document.getElementById("fDistBound").value = pinSetbacks.boundary_m;
  if (pinSetbacks?.watercourse_m != null) document.getElementById("fDistWater").value = pinSetbacks.watercourse_m;

  renderSourcesEditor();
  syncStateFromForm();
  showToast(
    `Synced ${metrics.ossm_sources_preview.length} wastewater source(s) from Base Map${metrics.ossm_grease_required ? " (+ Grease Arrestor ON)" : ""} — OSmodel recalculated.`,
    "pass",
    3400,
  );
}

document.getElementById("btnSyncSeeFromMap")?.addEventListener("click", () => applySiteMetricsToSeeForm(true));
document.getElementById("btnSyncOssmFromMap")?.addEventListener("click", applySiteMetricsToOssmForm);

// ============================================================================
// STATEMENT OF ENVIRONMENTAL EFFECTS (SEE) BUILDER — LISMORE LEP 2012 & DCP
// ============================================================================
const SEE_DEV_TYPE_PRIORITY = [
  "agritourism_farm_stay",
  "subdivision_rural",
  "rural_landsharing_community",
  "detached_dual_occupancy_ru1",
  "detached_dual_occupancy_r5",
  "dual_occupancy",
  "change_of_use_dwelling",
  "farm_gate_food_processing",
  "commercial_change_of_use",
  "dwelling_house",
  "dwelling_alterations_additions",
  "secondary_dwelling",
  "shed_outbuilding",
  "boundary_adjustment",
  "other",
];

function getSelectedSeeDevTypes() {
  const checked = Array.from(document.querySelectorAll(".see-devtype-chk"))
    .filter((c) => c.checked)
    .map((c) => c.value);
  const primary = document.getElementById("seeDevType")?.value || "dwelling_house";
  if (!checked.includes(primary)) checked.unshift(primary);
  return Array.from(new Set(checked));
}

function syncSeeDevTypePriorityFromCheckboxes() {
  const checked = Array.from(document.querySelectorAll(".see-devtype-chk"))
    .filter((c) => c.checked)
    .map((c) => c.value);
  const sel = document.getElementById("seeDevType");
  if (!sel || !checked.length) return;
  const top = SEE_DEV_TYPE_PRIORITY.find((t) => checked.includes(t)) || checked[0];
  if (sel.value !== top) sel.value = top;
}

function syncSeeCheckboxesFromPrimarySelect() {
  const selVal = document.getElementById("seeDevType")?.value;
  if (!selVal) return;
  const matching = document.querySelector(`.see-devtype-chk[value="${selVal}"]`);
  if (matching && !matching.checked) matching.checked = true;
}

function computeRfsSwsTankSummary(pins, blockM2, devType) {
  const tanks = (pins || []).filter((p) => p && p.feature_type === "rfs_water_tank");
  if (!tanks.length) return { count: 0, summary: null };
  const defaultVolL = computePbpSwsVolumeL(blockM2, devType);
  let totalL = 0;
  const labels = [];
  for (const t of tanks) {
    const lbl = String(t.label || "").trim();
    let volL = defaultVolL;
    const klMatch = lbl.match(/(\d+(?:\.\d+)?)\s*k\s*l/i);
    const lMatch = lbl.match(/(\d{1,3}(?:,\d{3})+|\d{4,6})\s*l\b/i);
    if (klMatch) volL = Math.round(Number(klMatch[1]) * 1000);
    else if (lMatch) volL = Math.round(Number(lMatch[1].replace(/,/g, "")));
    totalL += volL;
    labels.push(lbl || `${Math.round(volL / 1000)} kL RFS SWS Tank`);
  }
  if (tanks.length >= 2) {
    return {
      count: tanks.length,
      summary: `${tanks.length} dedicated metal/concrete RFS SWS tanks totalling ${totalL.toLocaleString("en-AU")} L (${labels.join(" + ")})`,
    };
  }
  return { count: 1, summary: null };
}

function buildSeeInputFromForm() {
  const linkOssm = document.getElementById("seeLinkOssm")?.checked !== false;
  let linkedOssm = null;
  if (linkOssm && lastModel) {
    const tr = lastModel.trench_layout;
    const isComposting = assessment.treatment_system === "composting_toilet_greywater";
    const isAwts = assessment.treatment_system === "secondary_awts";
    const laaType = assessment.land_application_type || "eta_beds";
    const tankCapStr = Number(lastModel.septic_tank_min_l || 0).toLocaleString("en-AU");
    const parts = [
      `Concurrent Section 68 OSSM System (${assessment.project_ref}): ${lastModel.total_flow_ld} L/day ${isComposting ? "greywater " : ""}(${lastModel.design_persons} EP)`,
    ];
    if (lastModel.grease_arrestor_min_l > 0) parts.push(`${Number(lastModel.grease_arrestor_min_l).toLocaleString("en-AU")} L Grease Arrestor (AS/NZS 3500.2)`);
    if (isComposting) {
      parts.push(`Waterless Composting Toilet (AS/NZS 1546.2 — zero blackwater) + ${tankCapStr} L Greywater ${lastModel.tank_construction_label || "Septic Tank"} (LCC Table 10 greywater-only sizing)`);
    } else if (isAwts) {
      parts.push(`${lastModel.awts_model_label || "NSW Health Accredited AWTS"} (AS/NZS 1546.3)`);
    } else {
      parts.push(`${tankCapStr} L ${lastModel.tank_construction_label || "All-Waste Septic Tank"} (AS/NZS 1546.1)`);
    }
    if (lastModel.recommended_reed_bed_count > 0) {
      parts.push(`${lastModel.recommended_reed_bed_count}× ${lastModel.recommended_reed_bed_model} (${lastModel.recommended_reed_bed_provided_m2} m²)`);
    }
    if (laaType === "surface_spray_irrigation") {
      parts.push(`${lastModel.required_laa_m2} m² Surface Spray Irrigation LAA + 100% Reserve LAA (${lastModel.reserve_laa_m2} m²)`);
    } else if (laaType !== "eta_beds") {
      parts.push(`${lastModel.required_laa_m2} m² Subsurface Drip Irrigation (SDI) LAA + 100% Reserve LAA (${lastModel.reserve_laa_m2} m²)`);
    } else {
      parts.push(`${lastModel.required_laa_m2} m² ETA Bed LAA (${tr.number_of_trenches}× ${tr.trench_length_m} m × ${tr.trench_width_m} m) + 100% Reserve LAA (${lastModel.reserve_laa_m2} m²)`);
    }
    linkedOssm = parts.join(" → ");
  }

  const narExec = (document.getElementById("seeNarExec")?.value || "").trim();
  const narSite = (document.getElementById("seeNarSite")?.value || "").trim();
  const narProp = (document.getElementById("seeNarProp")?.value || "").trim();
  const narZone = (document.getElementById("seeNarZone")?.value || "").trim();
  const narImp = (document.getElementById("seeNarImp")?.value || "").trim();
  const narSuit = (document.getElementById("seeNarSuit")?.value || "").trim();
  const hasNar = Boolean(narExec || narSite || narProp || narZone || narImp || narSuit || uploadedDocsSummary);

  const primaryDevType = document.getElementById("seeDevType")?.value || "dwelling_house";
  const allSelectedDevTypes = getSelectedSeeDevTypes();
  const additionalDevTypes = allSelectedDevTypes.filter((t) => t !== primaryDevType);
  const customDevTypes = (document.getElementById("seeCustomDevTypes")?.value || "").trim() || null;
  const rfsTanksInfo = computeRfsSwsTankSummary(assessment?.field_pins, assessment?.block_size_m2, primaryDevType);

  return {
    project_ref: `${assessment.project_ref}-SEE`,
    assessment_date: assessment.site_eval?.assessment_date || new Date().toISOString().slice(0, 10),
    applicant_name: assessment.applicant_name || "Applicant",
    site_address: assessment.site_address || "Lismore NSW 2480",
    lot_number: assessment.lot_number || "1",
    plan_label: assessment.plan_label || "DP000000",
    lga: assessment.lga || "Lismore City Council",
    block_size_m2: Number(assessment.block_size_m2 || 10000),
    development_type: primaryDevType,
    additional_development_types: additionalDevTypes,
    custom_development_types: customDevTypes,
    rfs_sws_tank_count: rfsTanksInfo.count || null,
    rfs_sws_tank_summary: rfsTanksInfo.summary || null,
    include_auto_pin_map: document.getElementById("chkSeeIncludeAutoPinMap")?.checked !== false,
    proposal_title: (document.getElementById("seeTitle")?.value || "").trim() || assessment.development_description,
    proposal_summary: (document.getElementById("seeSummary")?.value || "").trim(),
    estimated_cost_aud: Number(document.getElementById("seeCost")?.value || 350000),
    gross_floor_area_m2: Number(document.getElementById("seeGfa")?.value || 180),
    building_height_m: Number(document.getElementById("seeHeight")?.value || 5.8),
    storeys: Number(document.getElementById("seeStoreys")?.value || 1),
    materials_and_colours: (document.getElementById("seeMaterials")?.value || "").trim(),
    existing_use_and_structures: (document.getElementById("seeExisting")?.value || "").trim(),
    cut_max_m: Number(document.getElementById("seeCut")?.value || 0.8),
    fill_max_m: Number(document.getElementById("seeFill")?.value || 0.6),
    disturbed_area_m2: Number(document.getElementById("seeDisturbed")?.value || 450),
    clearing_area_ha: Number(document.getElementById("seeClearingHa")?.value || 0),
    native_trees_removed: Number(document.getElementById("seeTrees")?.value || 0),
    vegetation_notes: (document.getElementById("seeVeg")?.value || "").trim(),
    front_setback_m: document.getElementById("seeSetbackFront")?.value ? Number(document.getElementById("seeSetbackFront").value) : null,
    side_setback_m: document.getElementById("seeSetbackSide")?.value ? Number(document.getElementById("seeSetbackSide").value) : null,
    rear_setback_m: document.getElementById("seeSetbackRear")?.value ? Number(document.getElementById("seeSetbackRear").value) : null,
    road_classification: document.getElementById("seeRoadClass")?.value || "local",
    adjoining_land_use: document.getElementById("seeAdjoiningAg")?.value || "none_pasture",
    distance_to_adjoining_ag_m: document.getElementById("seeDistAg")?.value ? Number(document.getElementById("seeDistAg").value) : null,
    biological_buffer_width_m: Number(document.getElementById("seeBioBufW")?.value || 0),
    distance_between_dwellings_m: document.getElementById("seeDualDist")?.value ? Number(document.getElementById("seeDualDist").value) : null,
    shared_vehicular_access: document.getElementById("seeSharedAccess")?.checked !== false,
    dwelling_entitlement_confirmed: document.getElementById("seeDwellingEntConfirmed")?.checked ? true : null,
    dwelling_entitlement_basis: (document.getElementById("seeEntBasis")?.value || "").trim() || null,
    proposed_lots_count: Number(document.getElementById("seeSubLots")?.value || 2),
    near_legacy_cattle_dip: Boolean(document.getElementById("seeCattleDip")?.checked),
    distance_to_cattle_dip_m: document.getElementById("seeCattleDipDist")?.value ? Number(document.getElementById("seeCattleDipDist").value) : null,
    works_within_40m_waterfront: Boolean(document.getElementById("seeWaterfront40")?.checked),
    new_or_upgraded_driveway_crossover: Boolean(document.getElementById("seeNewCrossover")?.checked),
    water_supply_method: (document.getElementById("seeWaterSupply")?.value || "").trim() || undefined,
    electricity_and_comms: (document.getElementById("seeElecComms")?.value || "").trim() || undefined,
    heritage_and_aboriginal_check: (document.getElementById("seeHeritageCheck")?.value || "").trim() || undefined,
    swmmp_demolition_waste: (document.getElementById("seeSwmmpDemo")?.value || "").trim() || undefined,
    swmmp_construction_waste: (document.getElementById("seeSwmmpConst")?.value || "").trim() || undefined,
    swmmp_ongoing_waste: (document.getElementById("seeSwmmpOngoing")?.value || "").trim() || undefined,
    existing_access: (document.getElementById("seeAccess")?.value || "").trim(),
    proposed_parking_spaces: Number(document.getElementById("seeParking")?.value || 2),
    vehicle_movements_per_day: Number(document.getElementById("seeTraffic")?.value || 6),
    operating_hours: (document.getElementById("seeHours")?.value || "").trim() || null,
    staff_or_guests_max: (document.getElementById("seeStaffGuests")?.value || "").trim() || null,
    stormwater_management: (document.getElementById("seeStormwater")?.value || "").trim(),
    construction_waste_and_escp: (document.getElementById("seeEscp")?.value || "").trim(),
    neighbour_amenity_notes: (document.getElementById("seeAmenity")?.value || "").trim(),
    contamination_history: (document.getElementById("seeContam")?.value || "").trim(),
    linked_ossm_summary: linkedOssm,
    custom_narratives: hasNar
      ? {
          executive_summary: narExec || null,
          site_and_locality_context: narSite || null,
          proposal_details_narrative: narProp || null,
          statutory_zone_justification: narZone || null,
          environmental_impacts_and_mitigation: narImp || null,
          site_suitability_and_public_interest: narSuit || null,
          source_documents_summary: uploadedDocsSummary || assessment.custom_narratives?.source_documents_summary || null,
          ai_model_used: document.getElementById("aiModelInput")?.value?.trim() || "gemini-4-hydrogen",
        }
      : null,
    consultant: assessment.consultant,
  };
}

function renderSeeTriggerBanner() {
  const box = document.getElementById("seeTriggerBanner");
  if (!box || !assessment) return;
  const zone = spatial?.land_zoning?.length ? spatial.land_zoning.join(", ") : "Run Tab 1 Live NSW GIS to auto-detect Zoning";
  const badges = [
    `<span class="badge badge-info">Zone: ${zone}</span>`,
    `<span class="badge ${spatial?.flood_planning ? "badge-warn" : "badge-pass"}">Flood Cl. 5.21: ${spatial?.flood_planning ? "TRIGGERED" : "Clear"}</span>`,
    `<span class="badge ${spatial?.bushfire_prone_land?.length ? "badge-warn" : "badge-pass"}">Bushfire PBP 2019: ${spatial?.bushfire_prone_land?.length ? spatial.bushfire_prone_land[0] : "Clear"}</span>`,
    `<span class="badge ${spatial?.acid_sulfate_soils?.length ? "badge-warn" : "badge-pass"}">ASS Cl. 6.1: ${spatial?.acid_sulfate_soils?.length ? spatial.acid_sulfate_soils[0] : "Clear"}</span>`,
    `<span class="badge ${spatial?.drinking_water_catchment ? "badge-warn" : "badge-pass"}">Drinking Water Cl. 6.4: ${spatial?.drinking_water_catchment ? "Rous Water" : "Outside"}</span>`,
    `<span class="badge ${spatial?.heritage_items?.length ? "badge-warn" : "badge-pass"}">Heritage Cl. 5.10: ${spatial?.heritage_items?.length ? spatial.heritage_items[0] : "Clear"}</span>`,
    `<span class="badge ${spatial?.in_lismore_ckpom_area ? "badge-warn" : (spatial?.terrestrial_biodiversity ? "badge-warn" : "badge-pass")}">Koala / Bio: ${spatial?.in_lismore_ckpom_area ? "SE Lismore CKPoM" : (spatial?.terrestrial_biodiversity ? "Biodiversity Mapped" : "Clear")}</span>`,
    ...(spatial?.height_of_building?.length ? [`<span class="badge badge-info">HOB Cl. 4.3: ${spatial.height_of_building[0]}</span>`] : []),
    ...(spatial?.dcp_part_b_precinct ? [`<span class="badge badge-info">${spatial.dcp_part_b_precinct}</span>`] : []),
  ];
  box.innerHTML = `<div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;"><strong>Live Lismore LEP 2012 Triggers:</strong> ${badges.join("")}</div>`;
}

document.getElementById("btnAiDraftSee")?.addEventListener("click", async () => {
  syncStateFromForm();
  const seeInput = buildSeeInputFromForm();
  const btn = document.getElementById("btnAiDraftSee");
  const st = document.getElementById("seeAiStatus");
  const model = document.getElementById("aiModelInput")?.value?.trim() || "gemini-4-hydrogen";
  const customInstructions = document.getElementById("seeAiInstructions")?.value?.trim() || "";

  btn.disabled = true;
  try {
    const mapContext = buildMapContextForAi(assessment, computeUnifiedSiteMetrics(assessment, spatial));
    const questionnaire = buildQuestionnairePayloadForAi(assessment, "see");
    const docSummary = getSharedProjectContextSummary("see");
    const rev = await runAiPreDraftReviewAndConfirm({
      reportKind: "see",
      reportInput: seeInput,
      spatial,
      mapContext,
      questionnaire,
      documentSummary: docSummary,
      customInstructions,
      model,
      aiHeaders: getAiHeaders(),
      assessment,
      statusEl: st,
      onPersist: () => {
        markDirty();
        saveOfflineDraft({ draftKey: getDraftKey(activeJobId, assessment), activeJobId, assessment, spatial, dirty: true }).catch(() => {});
      },
      showToast,
    });
    if (!rev.proceed) {
      st.textContent = "SEE drafting cancelled — update your site inputs or questionnaire anytime.";
      return;
    }

    st.textContent = `Drafting Lismore City Council SEE narrative with Gemini (${model})...`;
    const resp = await fetch("/consulting/api/ai/draft-see", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAiHeaders() },
      body: JSON.stringify({
        see_input: seeInput,
        spatial,
        document_summary: docSummary,
        custom_instructions: customInstructions,
        map_context: mapContext,
        questionnaire,
        followup_answers: rev.followupAnswers?.length ? rev.followupAnswers : null,
        model,
      }),
    });
    const raw = await resp.text();
    let data = {};
    try { data = JSON.parse(raw); } catch (_) { throw new Error(`HTTP ${resp.status}: ${raw.slice(0, 200)}`); }
    if (!resp.ok) throw new Error(data.detail || data.setup_hint || data.error || `HTTP ${resp.status}`);

    const cn = data.custom_narratives || {};
    document.getElementById("seeNarExec").value = cn.executive_summary || "";
    document.getElementById("seeNarSite").value = cn.site_and_locality_context || "";
    document.getElementById("seeNarProp").value = cn.proposal_details_narrative || "";
    document.getElementById("seeNarZone").value = cn.statutory_zone_justification || "";
    document.getElementById("seeNarImp").value = cn.environmental_impacts_and_mitigation || "";
    document.getElementById("seeNarSuit").value = cn.site_suitability_and_public_interest || "";
    syncStateFromForm();
    st.textContent = `SEE narrative drafted via ${data.model_used}${data.rag_used ? " + Legislation RAG" : ""} ✓ — Saved locally; review/edit below, then click Compile Lismore SEE (.DOCX).`;
    renderRagCitations("seeRagCitations", data.rag_citations, data.rag_used, data.rag_fallback_reason);
  } catch (err) {
    st.textContent = `Gemini SEE Draft Error: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btnSeeClearNarratives")?.addEventListener("click", () => {
  ["seeNarExec", "seeNarSite", "seeNarProp", "seeNarZone", "seeNarImp", "seeNarSuit"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  const st = document.getElementById("seeAiStatus");
  if (st) st.textContent = "Cleared custom SEE narratives — compiled report will use standard deterministic template prose.";
  syncStateFromForm();
  showToast("Reset SEE narratives to standard template.", "info", 2200);
});

document.getElementById("btnTidySeePinLayers")?.addEventListener("click", () => {
  const n = tidyLegacyPinLayers(true);
  renderMapPins();
  syncStateFromForm();
  showToast(
    n > 0
      ? `Decluttered SEE-GIS-02: moved ${n} pin${n === 1 ? "" : "s"} to clean default report layers (wastewater pins now OSSM-only).`
      : "SEE-GIS-02 layers are already tidy (wastewater pins are OSSM-only).",
    "pass",
    3000,
  );
});

document.getElementById("btnCompileSee")?.addEventListener("click", async () => {
  syncStateFromForm();
  const seeInput = buildSeeInputFromForm();
  const btn = document.getElementById("btnCompileSee");
  const logEl = document.getElementById("seeLog");
  const prog = document.getElementById("seeProgressTrack");
  btn.disabled = true;
  if (prog) prog.classList.add("active");
  try {
    const includeAutoPin = document.getElementById("chkSeeIncludeAutoPinMap")?.checked !== false;
    const hasSeePins = includeAutoPin && Boolean(computePinMapViewport(assessment, spatial, { reportFilter: "see" }));
    const seeCustomCount = (assessment.custom_plan_views || []).filter((pv) => String(pv.report_type || "").toLowerCase() === "see").length;
    logEl.textContent = `[${new Date().toLocaleTimeString()}] Rasterizing SEE-GIS-01${hasSeePins ? ", SEE-GIS-02" : ""}${seeCustomCount ? ` & ${seeCustomCount} custom SEE plan sheet(s)` : ""}...`;
    const [seeWholeSvg, seePinSvg] = await Promise.all([
      buildWholeLotGisSvgWithBackdrop("SEE-GIS-01", "DA SUBMISSION"),
      hasSeePins ? buildPinDetailSvgWithBackdrop("SEE-GIS-02", "DA SUBMISSION") : Promise.resolve(null),
    ]);
    const [gisPngBytes, pinMapPngBytes] = await Promise.all([
      rasterizeSvgToPngArrayBuffer(seeWholeSvg, "SEE GIS Site Map"),
      seePinSvg ? rasterizeSvgToPngArrayBuffer(seePinSvg, "SEE Site Features & GPS Plan") : Promise.resolve(null),
    ]);
    const photosPayload = getPhotosForReport("see");

    const customPlanSheets = await rasterizeCustomPlanSheetsForReport("see");
    logEl.textContent = `[${new Date().toLocaleTimeString()}] Running Lismore LEP 2012 / DCP 2012 audit & compiling SEE .DOCX in Pyodide...`;
    const out = await callPyWorker("generate_see", {
      seeInput,
      spatial,
      gisPngBytes,
      pinMapPngBytes,
      fieldPins: assessment.field_pins || [],
      photos: photosPayload,
      customPlanSheets,
    });

    const slug = `${assessment.project_ref}_Lot${assessment.lot_number}_${assessment.plan_label}`.replace(/\s+/g, "_");
    compiledSeeArtifact = {
      slug,
      docxBlob: new Blob([out.docxBuffer], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }),
    };

    logEl.textContent = `[${new Date().toLocaleTimeString()}] SUCCESS — Compiled ${slug}_Lismore_SEE.docx (${Math.round(compiledSeeArtifact.docxBlob.size / 1024)} KB, ${out.embeddedCount} embedded image(s), ${out.audit?.checks?.length || 0} LEP/DCP/SEPP checks).`;
    document.getElementById("btnDownloadSee").style.display = "inline-flex";
    document.getElementById("btnArchiveSeeR2").disabled = false;
    showToast("Compiled Lismore SEE .DOCX report.", "pass");
  } catch (err) {
    logEl.textContent = `[${new Date().toLocaleTimeString()}] SEE Compile Error: ${err.message}`;
    showToast(`SEE compile failed: ${err.message}`, "error");
  } finally {
    btn.disabled = false;
    if (prog) prog.classList.remove("active");
  }
});

document.getElementById("btnDownloadSee")?.addEventListener("click", () => {
  if (compiledSeeArtifact) {
    downloadBlob(compiledSeeArtifact.docxBlob, `${compiledSeeArtifact.slug}_Lismore_SEE.docx`);
  }
});

document.getElementById("btnArchiveSeeR2")?.addEventListener("click", async () => {
  if (!compiledSeeArtifact) return;
  if (!activeJobId) await saveActiveJobToD1();
  const btn = document.getElementById("btnArchiveSeeR2");
  const logEl = document.getElementById("seeLog");
  btn.disabled = true;
  try {
    const fd = new FormData();
    fd.append("file", compiledSeeArtifact.docxBlob, `${compiledSeeArtifact.slug}_Lismore_SEE.docx`);
    fd.append("kind", "docx");
    fd.append("caption", "Lismore City Council Statement of Environmental Effects (SEE)");
    const r = await fetch(`/consulting/api/jobs/${activeJobId}/files`, { method: "POST", body: fd });
    if (!r.ok) throw new Error("R2 upload failed");
    logEl.textContent = `[${new Date().toLocaleTimeString()}] Archived Lismore SEE .DOCX to Cloudflare R2 & linked to D1 Job ✓`;
    loadJobFiles(activeJobId);
  } catch (err) {
    logEl.textContent = `[${new Date().toLocaleTimeString()}] R2 upload error: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});

// ============================================================================
// BOOTSTRAP
// ============================================================================
async function checkAuthSession() {
  try {
    const r = await fetch("/consulting/api/auth/session");
    if (!r.ok) return;
    const data = await r.json();
    const btn = document.getElementById("btnSignOut");
    if (btn && data.auth_enabled) {
      btn.style.display = "inline-flex";
    }
  } catch (_) {}
}

document.getElementById("btnSignOut")?.addEventListener("click", async () => {
  await fetch("/consulting/api/auth/logout", { method: "POST" });
  window.location.href = "/consulting/admin-login";
});

async function boot() {
  syncThemeButton();
  updateNetBadge();
  checkAuthSession();
  checkAiStatus();
  const ds = await loadLismoreDatasets();
  rules = ds.rules;
  climate = ds.climate;
  populateSelects();

  // Wire all live form fields across Shared Hub, Field, OSSM & SEE panels
  document.querySelectorAll(".ws-main input, .ws-main select, .ws-main textarea").forEach((el) => {
    if ([
      "aiFilesInput", "aiModelInput", "aiSessionKeyInput",
      "photoFileInput", "photoCaptionInput", "pinTypeSelect",
      "aiDraftInstructions", "seeAiInstructions",
      "dashJobSearch", "dashJobStatusFilter",
      "chkLayerCadastre", "chkLayerRoads", "chkLayerContours", "chkLayerWater", "chkLayerFootprints", "chkLayerLabels", "chkShowAllReportItems",
      "drawLineTypeSelect", "drawZoneTypeSelect", "dpAreaOverrideInput",
      "pvReportType", "pvDrawingCode", "pvTitle",
      "ragQuestionInput", "ragCategorySelect", "ragIncludeSiteCtx",
    ].includes(el.id) || el.classList.contains("pv-layer-chk") || el.classList.contains("see-devtype-chk")) return;
    el.addEventListener("input", syncStateFromForm);
    el.addEventListener("change", syncStateFromForm);
  });

  // Multi-select SEE Development Types checkboxes + Primary Select sync
  document.querySelectorAll(".see-devtype-chk").forEach((chk) => {
    chk.addEventListener("change", () => {
      syncSeeDevTypePriorityFromCheckboxes();
      syncStateFromForm();
    });
  });
  document.getElementById("seeDevType")?.addEventListener("change", () => {
    syncSeeCheckboxesFromPrimarySelect();
    syncStateFromForm();
  });

  // Saved AI Follow-Up Q&A Clarifications Editor buttons & modal
  const persistClarifications = () => {
    updateAllClarificationBadges(assessment);
    renderReadinessBars();
    markDirty();
    saveOfflineDraft({ draftKey: getDraftKey(activeJobId, assessment), activeJobId, assessment, spatial, dirty: true }).catch(() => {});
  };
  document.querySelectorAll("[data-open-saved-qa]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.openSavedQa || "see";
      openSavedClarificationsModal(kind, assessment, persistClarifications);
    });
  });
  document.getElementById("btnCloseSavedQaModal")?.addEventListener("click", closeSavedClarificationsModal);
  document.getElementById("btnDoneSavedQaModal")?.addEventListener("click", () => {
    persistClarifications();
    closeSavedClarificationsModal();
    showToast("Saved AI Q&A clarifications updated.", "success");
  });
  document.getElementById("savedQaModal")?.addEventListener("click", (e) => {
    if (e.target?.id === "savedQaModal") closeSavedClarificationsModal();
  });

  // Warn before closing/reloading tab if unsaved changes haven't been pushed to D1
  window.addEventListener("beforeunload", (e) => {
    if (isDirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  // Restore saved IndexedDB multi-job draft (falling back to localStorage) or start cleanly with a blank Lismore project
  const idbDraft = await getLastOfflineDraft().catch(() => null);
  if (idbDraft?.assessment) {
    activeJobId = idbDraft.activeJobId || null;
    assessment = idbDraft.assessment;
    spatial = idbDraft.spatial || null;
    await restoreLocalPhotosFromIdb(idbDraft.draftKey);
  } else {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        activeJobId = parsed.activeJobId || null;
        assessment = parsed.assessment || createBlankAssessment();
        spatial = parsed.spatial || null;
      } catch (_) {
        assessment = createBlankAssessment();
      }
    } else {
      assessment = createBlankAssessment();
    }
  }
  recomputePinLocalCoords();

  initSpecialistReports({
    getAssessment: () => assessment,
    getSpatial: () => spatial,
    renderRagCitations,
    getPhotos: (kind) => (kind ? getPhotosForReport(kind) : localPhotos.map((p) => ({ caption: p.caption, ext: p.ext, bytes: p.bytes.slice(0) }))),
    callPyWorker,
    rasterizeSvg: rasterizeSvgToPngArrayBuffer,
    renderMapPngs: async (prefix = "GIS") => {
      const hasPins = Boolean(computePinMapViewport(assessment, spatial));
      const [wholeSvg, pinSvg, customPlanSheets] = await Promise.all([
        buildWholeLotGisSvgWithBackdrop(`${prefix}-GIS-01`, "DA SUBMISSION"),
        hasPins ? buildPinDetailSvgWithBackdrop(`${prefix}-GIS-02`, "DA SUBMISSION") : Promise.resolve(null),
        rasterizeCustomPlanSheetsForReport(prefix.toLowerCase()),
      ]);
      const [gisPngBytes, pinMapPngBytes] = await Promise.all([
        rasterizeSvgToPngArrayBuffer(wholeSvg, `${prefix} GIS Site Map`),
        pinSvg ? rasterizeSvgToPngArrayBuffer(pinSvg, `${prefix} Site Features Plan`) : Promise.resolve(null),
      ]);
      return { gisPngBytes, pinMapPngBytes, customPlanSheets };
    },
    ensureSavedJobId: async () => {
      if (!activeJobId) await saveActiveJobToD1();
      return activeJobId;
    },
    reloadJobFiles: (jid) => loadJobFiles(jid),
    getAiHeaders,
    getSharedContext: getSharedProjectContextSummary,
    getSiteMetrics: () => computeUnifiedSiteMetrics(assessment, spatial),
    getMapContext: () => buildMapContextForAi(assessment, computeUnifiedSiteMetrics(assessment, spatial)),
    getQuestionnaire: (kind) => buildQuestionnairePayloadForAi(assessment, kind),
    runPreDraftReview: (opts) =>
      runAiPreDraftReviewAndConfirm({
        ...opts,
        assessment,
        aiHeaders: getAiHeaders(),
        onPersist: () => {
          markDirty();
          saveOfflineDraft({ draftKey: getDraftKey(activeJobId, assessment), activeJobId, assessment, spatial, dirty: true }).catch(() => {});
        },
        showToast,
      }),
    showToast,
    markDirty,
  });

  initQuestionnaires({
    getAssessment: () => assessment,
    onChange: () => {
      updateAllQuestionnaireBadges(assessment);
      renderReadinessBars();
      markDirty();
      saveOfflineDraft({ draftKey: getDraftKey(activeJobId, assessment), activeJobId, assessment, spatial, dirty: true }).catch(() => {});
    },
    showToast,
  });

  hydrateFormFromState();
  renderSeeLiveComplianceMatrix(buildSeeInputFromForm(), spatial);
  initWbMap();
  mountMapStudio("base", "mapSlotBase");
  if (spatial) {
    renderSpatialOnMap();
    upgradeLegacySpatialContoursIfNeeded();
  }
  refreshDashboard();
  flushOfflineSyncQueue();
}

boot();
