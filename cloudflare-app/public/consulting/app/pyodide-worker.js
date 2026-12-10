/**
 * Browser-Side Pyodide Web Worker (Zero Cloudflare Server CPU!).
 * Loads our exact Python compliance engines (OSSM, SEE, SECP, VMP, KPoM & RFI) + ezdxf + python-docx
 * inside WebAssembly to compile Council-ready .docx reports and 12-layer AutoCAD .dxf drawings locally or offline.
 */

let pyodide = null;
let readyPromise = null;

const PY_FILES = [
  "enviro_comply/__init__.py",
  "enviro_comply/data/alstonville_climate.json",
  "enviro_comply/data/lismore_rules.json",
  "enviro_comply/schemas/__init__.py",
  "enviro_comply/schemas/ossm.py",
  "enviro_comply/schemas/see.py",
  "enviro_comply/schemas/secp.py",
  "enviro_comply/schemas/vmp.py",
  "enviro_comply/schemas/kpom.py",
  "enviro_comply/schemas/rfi.py",
  "enviro_comply/engine/__init__.py",
  "enviro_comply/engine/lismore_model.py",
  "enviro_comply/engine/compliance_rules.py",
  "enviro_comply/engine/see_rules.py",
  "enviro_comply/engine/secp_rules.py",
  "enviro_comply/engine/vmp_rules.py",
  "enviro_comply/engine/kpom_rules.py",
  "enviro_comply/cad/__init__.py",
  "enviro_comply/cad/dxf_builder.py",
  "enviro_comply/report/__init__.py",
  "enviro_comply/report/docx_styles.py",
  "enviro_comply/report/docx_builder.py",
  "enviro_comply/report/see_docx_builder.py",
  "enviro_comply/report/secp_docx_builder.py",
  "enviro_comply/report/vmp_docx_builder.py",
  "enviro_comply/report/kpom_docx_builder.py",
  "enviro_comply/report/rfi_docx_builder.py",
];

async function initPyodide() {
  if (pyodide) return pyodide;
  postMessage({ type: "status", message: "Loading Pyodide WebAssembly runtime..." });

  importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.5/full/pyodide.js");
  pyodide = await loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/" });

  postMessage({ type: "status", message: "Loading NumPy, Pydantic, lxml & micropip..." });
  await pyodide.loadPackage(["numpy", "pydantic", "lxml", "pyparsing", "typing-extensions", "micropip"]);

  const micropip = pyodide.pyimport("micropip");
  postMessage({ type: "status", message: "Installing ezdxf & python-docx wheels in browser..." });
  await micropip.install(["ezdxf", "python-docx"]);

  postMessage({ type: "status", message: "Mounting Field To Forest Python engines (OSSM, SEE, SECP, VMP, KPoM, RFI)..." });
  let pyList = PY_FILES;
  let pyVer = "31";
  try {
    const mfResp = await fetch("/consulting/py/manifest.json", { credentials: "same-origin" });
    if (mfResp.ok) {
      const mf = await mfResp.json();
      if (Array.isArray(mf.files) && mf.files.length) pyList = mf.files;
      if (mf.version) pyVer = String(mf.version);
    }
  } catch (_) {
    // Offline fallback uses embedded PY_FILES list
  }

  const fetchedFiles = await Promise.all(
    pyList.map(async (rel) => {
      const resp = await fetch(`/consulting/py/${rel}?v=${encodeURIComponent(pyVer)}`, { credentials: "same-origin" });
      if (!resp.ok) throw new Error(`Failed to fetch /consulting/py/${rel}`);
      return { rel, content: await resp.text() };
    }),
  );

  for (const { rel, content } of fetchedFiles) {
    const parts = rel.split("/");
    let dir = "/home/pyodide";
    for (let i = 0; i < parts.length - 1; i++) {
      dir += "/" + parts[i];
      try { pyodide.FS.mkdir(dir); } catch (_) {}
    }
    pyodide.FS.writeFile(`/home/pyodide/${rel}`, content);
  }

  await pyodide.runPythonAsync(`
import sys, json
from pathlib import Path
sys.path.insert(0, "/home/pyodide")

from enviro_comply.schemas.ossm import SiteAssessmentInput, SpatialPreCheckResult
from enviro_comply.schemas.see import SEEAssessmentInput
from enviro_comply.schemas.secp import SECPAssessmentInput
from enviro_comply.schemas.vmp import VMPAssessmentInput
from enviro_comply.schemas.kpom import KPoMAssessmentInput
from enviro_comply.schemas.rfi import RFIResponseInput

from enviro_comply.engine.lismore_model import run_lismore_wastewater_model
from enviro_comply.engine.compliance_rules import audit_lismore_compliance
from enviro_comply.engine.see_rules import audit_lismore_see
from enviro_comply.engine.secp_rules import audit_lismore_secp
from enviro_comply.engine.vmp_rules import audit_lismore_vmp
from enviro_comply.engine.kpom_rules import audit_lismore_kpom

from enviro_comply.cad.dxf_builder import build_ossm_dxf_bytes
from enviro_comply.report.docx_builder import build_multi_system_ossm_docx_report, build_ossm_docx_report
from enviro_comply.report.see_docx_builder import build_see_docx_report
from enviro_comply.report.secp_docx_builder import build_secp_docx_report
from enviro_comply.report.vmp_docx_builder import build_vmp_docx_report
from enviro_comply.report.kpom_docx_builder import build_kpom_docx_report
from enviro_comply.report.rfi_docx_builder import build_rfi_docx_report

def _to_bytes(val):
    if val is None:
        return None
    if isinstance(val, (bytes, bytearray)):
        return bytes(val)
    if hasattr(val, "to_bytes"):
        return val.to_bytes()
    return bytes(val)

def _parse_spatial(spatial_json_str, fallback_lot_id):
    if not spatial_json_str:
        return SpatialPreCheckResult(lot_id_string=fallback_lot_id), None
    sp_raw = json.loads(spatial_json_str)
    sp = SpatialPreCheckResult(
        lot_id_string=sp_raw.get("lot_id_string") or fallback_lot_id,
        fetched_live=bool(sp_raw.get("fetched_live")),
        parcel_area_m2=sp_raw.get("parcel_area_m2"),
        parcel_area_ha=sp_raw.get("parcel_area_ha"),
        centroid_lat=sp_raw.get("centroid_lat"),
        centroid_lon=sp_raw.get("centroid_lon"),
        centroid_easting_mga56=sp_raw.get("centroid_easting_mga56"),
        centroid_northing_mga56=sp_raw.get("centroid_northing_mga56"),
        lga_name=sp_raw.get("lga_name"),
        locality_suburb=sp_raw.get("locality_suburb"),
        dcp_part_b_precinct=sp_raw.get("dcp_part_b_precinct"),
        land_zoning=sp_raw.get("land_zoning") or [],
        min_lot_size=sp_raw.get("min_lot_size") or [],
        height_of_building=sp_raw.get("height_of_building") or [],
        floor_space_ratio=sp_raw.get("floor_space_ratio") or [],
        heritage_items=sp_raw.get("heritage_items") or [],
        flood_planning=bool(sp_raw.get("flood_planning")),
        flood_details=sp_raw.get("flood_details") or [],
        landslide_risk=bool(sp_raw.get("landslide_risk")),
        acid_sulfate_soils=sp_raw.get("acid_sulfate_soils") or [],
        drinking_water_catchment=bool(sp_raw.get("drinking_water_catchment")),
        groundwater_vulnerability=bool(sp_raw.get("groundwater_vulnerability")),
        riparian_land=bool(sp_raw.get("riparian_land")),
        wetlands=bool(sp_raw.get("wetlands")),
        terrestrial_biodiversity=bool(sp_raw.get("terrestrial_biodiversity")),
        airport_noise_anef=sp_raw.get("airport_noise_anef") or [],
        obstacle_limitation_surface=bool(sp_raw.get("obstacle_limitation_surface")),
        scenic_protection=bool(sp_raw.get("scenic_protection")),
        koala_management_area=sp_raw.get("koala_management_area") or [],
        in_lismore_ckpom_area=bool(sp_raw.get("in_lismore_ckpom_area")),
        bushfire_prone_land=sp_raw.get("bushfire_prone_land") or [],
        nearest_watercourse_m=sp_raw.get("nearest_watercourse_m"),
        pre_site_flags=sp_raw.get("pre_site_flags") or [],
    )
    return sp, sp_raw

def _write_photos(photos_js, prefix):
    items = []
    if photos_js is not None:
        ph_list = photos_js.to_py() if hasattr(photos_js, "to_py") else list(photos_js)
        for idx, item in enumerate(ph_list):
            b_p = _to_bytes(item.get("bytes"))
            if b_p:
                ext = str(item.get("ext") or "jpg").lstrip(".").lower()
                if ext not in ("jpg", "jpeg", "png", "bmp", "gif", "tiff"):
                    ext = "jpg"
                p = Path(f"/tmp/{prefix}_photo_{idx}.{ext}")
                p.write_bytes(b_p)
                items.append((p, str(item.get("caption") or f"Site Photo {idx + 1}")))
    return items

def _write_png(raw_bytes, name):
    b = _to_bytes(raw_bytes)
    if not b:
        return None
    p = Path(f"/tmp/{name}.png")
    p.write_bytes(b)
    return p

def _write_custom_sheets(sheets_js, prefix):
    items = []
    if sheets_js is not None:
        s_list = sheets_js.to_py() if hasattr(sheets_js, "to_py") else list(sheets_js)
        for idx, item in enumerate(s_list):
            b_s = _to_bytes(item.get("bytes"))
            if b_s:
                p = Path(f"/tmp/{prefix}_custom_sheet_{idx}.png")
                p.write_bytes(b_s)
                code = str(item.get("code") or f"{prefix.upper()}-CUSTOM-{idx + 1}")
                title = str(item.get("title") or f"Custom Site Plan {idx + 1}")
                items.append((code, title, p))
    return items

def generate_council_package(assessment_json_str, spatial_json_str, cad_png_bytes=None, gis_png_bytes=None, diagrams_js=None, photos_js=None, custom_sheets_js=None):
    inp = SiteAssessmentInput.model_validate_json(assessment_json_str)
    spatial, sp_raw = _parse_spatial(spatial_json_str, f"{inp.lot_number}//{inp.plan_label}")
    model = run_lismore_wastewater_model(inp)
    audit = audit_lismore_compliance(inp, spatial, model)
    dxf_bytes = build_ossm_dxf_bytes(inp, model, spatial_data=sp_raw)
    cad_png_path = _write_png(cad_png_bytes, "cad_preview")
    gis_png_path = _write_png(gis_png_bytes, "gis_site_map")
    diag_paths = {}
    if diagrams_js is not None:
        diag_dict = diagrams_js.to_py() if hasattr(diagrams_js, "to_py") else dict(diagrams_js)
        for k, raw_b in diag_dict.items():
            p = _write_png(raw_b, f"diag_{k}")
            if p:
                diag_paths[k] = p
    photo_items = _write_photos(photos_js, "ossm")
    custom_sheets = _write_custom_sheets(custom_sheets_js, "ossm")
    docx_path = Path("/tmp/ossm_report.docx")
    build_ossm_docx_report(inp, spatial, model, audit, docx_path, gis_map_png=gis_png_path, cad_plan_png=cad_png_path, diagrams=diag_paths, photo_items=photo_items, custom_sheets=custom_sheets)
    return {
        "model_json": model.model_dump_json(),
        "audit_json": audit.model_dump_json(),
        "docx_bytes": docx_path.read_bytes(),
        "dxf_bytes": dxf_bytes,
        "embedded_count": int(bool(cad_png_path)) + int(bool(gis_png_path)) + len(diag_paths) + len(photo_items) + len(custom_sheets),
    }

def generate_multi_ossm_package(systems_js, spatial_json_str, gis_png_bytes=None, cad_png_bytes=None, pin_detail_png_bytes=None, photos_js=None, custom_sheets_js=None, min_laa_sep_m=None):
    sys_raw_list = systems_js.to_py() if hasattr(systems_js, "to_py") else list(systems_js)
    built_systems = []
    first_lot_id = "1//DP000000"
    total_images = 0
    for idx, entry in enumerate(sys_raw_list):
        inp = SiteAssessmentInput.model_validate_json(entry["assessment_json"])
        if idx == 0:
            first_lot_id = f"{inp.lot_number}//{inp.plan_label}"
        spatial_tmp, _ = _parse_spatial(spatial_json_str, first_lot_id)
        model = run_lismore_wastewater_model(inp)
        audit = audit_lismore_compliance(inp, spatial_tmp, model)
        diag_paths = {}
        raw_diags = entry.get("diagrams") or {}
        for k, raw_b in raw_diags.items():
            p = _write_png(raw_b, f"msys{idx}_diag_{k}")
            if p:
                diag_paths[k] = p
                total_images += 1
        built_systems.append({"inp": inp, "model": model, "audit": audit, "diagrams": diag_paths})

    spatial, _ = _parse_spatial(spatial_json_str, first_lot_id)
    gis_png_path = _write_png(gis_png_bytes, "msys_gis_site_map")
    cad_png_path = _write_png(cad_png_bytes, "msys_cad_preview")
    pin_detail_path = _write_png(pin_detail_png_bytes, "msys_pin_detail")
    photo_items = _write_photos(photos_js, "msys_ossm")
    custom_sheets = _write_custom_sheets(custom_sheets_js, "msys_ossm")
    docx_path = Path("/tmp/multi_system_ossm_report.docx")
    build_multi_system_ossm_docx_report(
        systems=built_systems,
        spatial=spatial,
        out_docx=docx_path,
        gis_map_png=gis_png_path,
        cad_plan_png=cad_png_path,
        pin_detail_png=pin_detail_path,
        photo_items=photo_items,
        custom_sheets=custom_sheets,
        min_laa_separation_m=float(min_laa_sep_m) if min_laa_sep_m is not None else None,
    )
    return {
        "docx_bytes": docx_path.read_bytes(),
        "system_count": len(built_systems),
        "embedded_count": total_images + int(bool(gis_png_path)) + int(bool(cad_png_path)) + int(bool(pin_detail_path)) + len(photo_items) + len(custom_sheets),
    }

def generate_see_package(see_json_str, spatial_json_str, gis_png_bytes=None, pin_map_png_bytes=None, field_pins_json_str="", photos_js=None, custom_sheets_js=None):
    inp = SEEAssessmentInput.model_validate_json(see_json_str)
    spatial, _ = _parse_spatial(spatial_json_str, f"{inp.lot_number}//{inp.plan_label}")
    audit = audit_lismore_see(inp, spatial)
    gis_png_path = _write_png(gis_png_bytes, "see_gis_map")
    pin_map_path = _write_png(pin_map_png_bytes, "see_pin_map")
    field_pins = json.loads(field_pins_json_str) if field_pins_json_str else []
    photo_items = _write_photos(photos_js, "see")
    custom_sheets = _write_custom_sheets(custom_sheets_js, "see")
    docx_path = Path("/tmp/lismore_see_report.docx")
    build_see_docx_report(inp, spatial, audit, docx_path, gis_map_png=gis_png_path, pin_map_png=pin_map_path, field_pins=field_pins, photo_items=photo_items, custom_sheets=custom_sheets)
    return {
        "audit_json": audit.model_dump_json(),
        "docx_bytes": docx_path.read_bytes(),
        "embedded_count": int(bool(gis_png_path)) + int(bool(pin_map_path)) + len(photo_items) + len(custom_sheets),
    }

def generate_secp_package(secp_json_str, spatial_json_str, gis_png_bytes=None, pin_map_png_bytes=None, detail_png_bytes=None, chart_png_bytes=None, photos_js=None, custom_sheets_js=None):
    inp = SECPAssessmentInput.model_validate_json(secp_json_str)
    spatial, _ = _parse_spatial(spatial_json_str, f"{inp.lot_number}//{inp.plan_label}")
    audit = audit_lismore_secp(inp, spatial)
    gis_png_path = _write_png(gis_png_bytes, "secp_gis_map")
    pin_map_path = _write_png(pin_map_png_bytes, "secp_pin_map")
    detail_path = _write_png(detail_png_bytes, "secp_detail")
    chart_path = _write_png(chart_png_bytes, "secp_chart")
    photo_items = _write_photos(photos_js, "secp")
    custom_sheets = _write_custom_sheets(custom_sheets_js, "secp")
    docx_path = Path("/tmp/lismore_secp_report.docx")
    build_secp_docx_report(inp, spatial, audit, docx_path, gis_map_png=gis_png_path, pin_map_png=pin_map_path, detail_png=detail_path, chart_png=chart_path, photo_items=photo_items, custom_sheets=custom_sheets)
    return {
        "audit_json": audit.model_dump_json(),
        "docx_bytes": docx_path.read_bytes(),
        "embedded_count": int(bool(gis_png_path)) + int(bool(pin_map_path)) + int(bool(detail_path)) + int(bool(chart_path)) + len(photo_items) + len(custom_sheets),
    }

def generate_vmp_package(vmp_json_str, spatial_json_str, gis_png_bytes=None, pin_map_png_bytes=None, detail_png_bytes=None, chart_png_bytes=None, photos_js=None, custom_sheets_js=None):
    inp = VMPAssessmentInput.model_validate_json(vmp_json_str)
    spatial, _ = _parse_spatial(spatial_json_str, f"{inp.lot_number}//{inp.plan_label}")
    audit = audit_lismore_vmp(inp, spatial)
    gis_png_path = _write_png(gis_png_bytes, "vmp_gis_map")
    pin_map_path = _write_png(pin_map_png_bytes, "vmp_pin_map")
    detail_path = _write_png(detail_png_bytes, "vmp_detail")
    chart_path = _write_png(chart_png_bytes, "vmp_chart")
    photo_items = _write_photos(photos_js, "vmp")
    custom_sheets = _write_custom_sheets(custom_sheets_js, "vmp")
    docx_path = Path("/tmp/lismore_vmp_report.docx")
    build_vmp_docx_report(inp, spatial, audit, docx_path, gis_map_png=gis_png_path, pin_map_png=pin_map_path, detail_png=detail_path, chart_png=chart_path, photo_items=photo_items, custom_sheets=custom_sheets)
    return {
        "audit_json": audit.model_dump_json(),
        "docx_bytes": docx_path.read_bytes(),
        "embedded_count": int(bool(gis_png_path)) + int(bool(pin_map_path)) + int(bool(detail_path)) + int(bool(chart_path)) + len(photo_items) + len(custom_sheets),
    }

def generate_kpom_package(kpom_json_str, spatial_json_str, gis_png_bytes=None, pin_map_png_bytes=None, detail_png_bytes=None, chart_png_bytes=None, photos_js=None, custom_sheets_js=None):
    inp = KPoMAssessmentInput.model_validate_json(kpom_json_str)
    spatial, _ = _parse_spatial(spatial_json_str, f"{inp.lot_number}//{inp.plan_label}")
    audit = audit_lismore_kpom(inp, spatial)
    gis_png_path = _write_png(gis_png_bytes, "kpom_gis_map")
    pin_map_path = _write_png(pin_map_png_bytes, "kpom_pin_map")
    detail_path = _write_png(detail_png_bytes, "kpom_detail")
    chart_path = _write_png(chart_png_bytes, "kpom_chart")
    photo_items = _write_photos(photos_js, "kpom")
    custom_sheets = _write_custom_sheets(custom_sheets_js, "kpom")
    docx_path = Path("/tmp/lismore_kpom_report.docx")
    build_kpom_docx_report(inp, spatial, audit, docx_path, gis_map_png=gis_png_path, pin_map_png=pin_map_path, detail_png=detail_path, chart_png=chart_path, photo_items=photo_items, custom_sheets=custom_sheets)
    return {
        "audit_json": audit.model_dump_json(),
        "docx_bytes": docx_path.read_bytes(),
        "embedded_count": int(bool(gis_png_path)) + int(bool(pin_map_path)) + int(bool(detail_path)) + int(bool(chart_path)) + len(photo_items) + len(custom_sheets),
    }

def generate_rfi_package(rfi_json_str):
    inp = RFIResponseInput.model_validate_json(rfi_json_str)
    docx_path = Path("/tmp/lismore_rfi_response.docx")
    build_rfi_docx_report(inp, docx_path)
    return {
        "docx_bytes": docx_path.read_bytes(),
        "embedded_count": len(inp.items),
    }
`);

  postMessage({ type: "ready" });
  return pyodide;
}

function packPhotos(photos) {
  return (photos || []).map((ph) => ({
    caption: ph.caption || "Site photo",
    ext: ph.ext || "jpg",
    bytes: ph.bytes ? new Uint8Array(ph.bytes) : null,
  }));
}

function packCustomSheets(sheets) {
  return (sheets || []).map((sh) => ({
    code: sh.code || "CUSTOM-GIS",
    title: sh.title || "Custom Site Plan",
    bytes: sh.bytes ? new Uint8Array(sh.bytes) : null,
  }));
}

self.onmessage = async (event) => {
  const { id, action, payload } = event.data;
  try {
    if (!readyPromise) readyPromise = initPyodide();
    const py = await readyPromise;

    if (action === "warmup") {
      postMessage({ id, ok: true, result: { ready: true } });
      return;
    }

    if (action === "generate") {
      postMessage({ type: "status", message: "Running Python OSmodel300614 + ezdxf + python-docx (OSSM)..." });
      const fn = py.globals.get("generate_council_package");
      const diagMap = {};
      if (payload.diagrams) {
        for (const [k, buf] of Object.entries(payload.diagrams)) {
          if (buf) diagMap[k] = new Uint8Array(buf);
        }
      }
      const resProxy = fn(
        JSON.stringify(payload.assessment),
        payload.spatial ? JSON.stringify(payload.spatial) : "",
        payload.cadPngBytes ? new Uint8Array(payload.cadPngBytes) : null,
        payload.gisPngBytes ? new Uint8Array(payload.gisPngBytes) : null,
        diagMap,
        packPhotos(payload.photos),
        packCustomSheets(payload.customPlanSheets),
      );
      const docxBytes = resProxy.get("docx_bytes").toJs();
      const dxfBytes = resProxy.get("dxf_bytes").toJs();
      const modelJson = resProxy.get("model_json");
      const auditJson = resProxy.get("audit_json");
      const embeddedCount = resProxy.get("embedded_count");
      resProxy.destroy();
      postMessage(
        { id, ok: true, result: { model: JSON.parse(modelJson), audit: JSON.parse(auditJson), docxBuffer: docxBytes.buffer, dxfBuffer: dxfBytes.buffer, embeddedCount } },
        [docxBytes.buffer, dxfBytes.buffer],
      );
      return;
    }

    if (action === "generate_multi_ossm") {
      postMessage({ type: "status", message: `Compiling Combined ${payload.systems?.length || 2}-System OSSM Report (.docx)...` });
      const fn = py.globals.get("generate_multi_ossm_package");
      const packedSystems = (payload.systems || []).map((s) => {
        const dMap = {};
        for (const [k, buf] of Object.entries(s.diagrams || {})) {
          if (buf) dMap[k] = new Uint8Array(buf);
        }
        return {
          assessment_json: JSON.stringify(s.assessment),
          diagrams: dMap,
        };
      });
      const resProxy = fn(
        packedSystems,
        payload.spatial ? JSON.stringify(payload.spatial) : "",
        payload.gisPngBytes ? new Uint8Array(payload.gisPngBytes) : null,
        payload.cadPngBytes ? new Uint8Array(payload.cadPngBytes) : null,
        payload.pinDetailPngBytes ? new Uint8Array(payload.pinDetailPngBytes) : null,
        packPhotos(payload.photos),
        packCustomSheets(payload.customPlanSheets),
        payload.minLaaSeparationM ?? null,
      );
      const docxBytes = resProxy.get("docx_bytes").toJs();
      const systemCount = resProxy.get("system_count");
      const embeddedCount = resProxy.get("embedded_count");
      resProxy.destroy();
      postMessage(
        { id, ok: true, result: { docxBuffer: docxBytes.buffer, systemCount, embeddedCount } },
        [docxBytes.buffer],
      );
      return;
    }

    if (action === "generate_see") {
      postMessage({ type: "status", message: "Compiling Lismore City Council Statement of Environmental Effects (.docx)..." });
      const fn = py.globals.get("generate_see_package");
      const resProxy = fn(
        JSON.stringify(payload.seeInput),
        payload.spatial ? JSON.stringify(payload.spatial) : "",
        payload.gisPngBytes ? new Uint8Array(payload.gisPngBytes) : null,
        payload.pinMapPngBytes ? new Uint8Array(payload.pinMapPngBytes) : null,
        payload.fieldPins ? JSON.stringify(payload.fieldPins) : "",
        packPhotos(payload.photos),
        packCustomSheets(payload.customPlanSheets),
      );
      const docxBytes = resProxy.get("docx_bytes").toJs();
      const auditJson = resProxy.get("audit_json");
      const embeddedCount = resProxy.get("embedded_count");
      resProxy.destroy();
      postMessage({ id, ok: true, result: { audit: JSON.parse(auditJson), docxBuffer: docxBytes.buffer, embeddedCount } }, [docxBytes.buffer]);
      return;
    }

    if (action === "generate_secp" || action === "generate_vmp" || action === "generate_kpom") {
      const pyName = action === "generate_secp" ? "generate_secp_package" : action === "generate_vmp" ? "generate_vmp_package" : "generate_kpom_package";
      postMessage({ type: "status", message: `Compiling ${action.replace("generate_", "").toUpperCase()} Report (.docx)...` });
      const fn = py.globals.get(pyName);
      const resProxy = fn(
        JSON.stringify(payload.reportInput),
        payload.spatial ? JSON.stringify(payload.spatial) : "",
        payload.gisPngBytes ? new Uint8Array(payload.gisPngBytes) : null,
        payload.pinMapPngBytes ? new Uint8Array(payload.pinMapPngBytes) : null,
        payload.detailPngBytes ? new Uint8Array(payload.detailPngBytes) : null,
        payload.chartPngBytes ? new Uint8Array(payload.chartPngBytes) : null,
        packPhotos(payload.photos),
        packCustomSheets(payload.customPlanSheets),
      );
      const docxBytes = resProxy.get("docx_bytes").toJs();
      const auditJson = resProxy.get("audit_json");
      const embeddedCount = resProxy.get("embedded_count");
      resProxy.destroy();
      postMessage({ id, ok: true, result: { audit: JSON.parse(auditJson), docxBuffer: docxBytes.buffer, embeddedCount } }, [docxBytes.buffer]);
      return;
    }

    if (action === "generate_rfi") {
      postMessage({ type: "status", message: "Compiling Council RFI Response Letter (.docx)..." });
      const fn = py.globals.get("generate_rfi_package");
      const resProxy = fn(JSON.stringify(payload.rfiInput));
      const docxBytes = resProxy.get("docx_bytes").toJs();
      const embeddedCount = resProxy.get("embedded_count");
      resProxy.destroy();
      postMessage({ id, ok: true, result: { docxBuffer: docxBytes.buffer, embeddedCount } }, [docxBytes.buffer]);
      return;
    }
  } catch (err) {
    postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
