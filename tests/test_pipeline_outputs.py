import io
import json
from pathlib import Path

import docx
import ezdxf
from PIL import Image

from enviro_comply.cad.dxf_builder import build_ossm_dxf_bytes
from enviro_comply.engine.compliance_rules import audit_lismore_compliance
from enviro_comply.engine.lismore_model import run_lismore_wastewater_model
from enviro_comply.report.docx_builder import build_multi_system_ossm_docx_report, build_ossm_docx_report
from enviro_comply.schemas.ossm import SiteAssessmentInput, SpatialPreCheckResult


def _write_dummy_png(path: Path, width: int = 120, height: int = 80, rgb: tuple[int, int, int] = (46, 125, 50)) -> Path:
    Image.new("RGB", (width, height), rgb).save(path, format="PNG")
    return path


def _offline_spatial(inp: SiteAssessmentInput) -> SpatialPreCheckResult:
    return SpatialPreCheckResult(
        lot_id_string=f"{inp.lot_number}//{inp.plan_label}",
        fetched_live=False,
        parcel_area_m2=inp.block_size_m2,
        parcel_area_ha=round(inp.block_size_m2 / 10000.0, 3),
        lga_name=inp.lga,
        land_zoning=["RU1 Primary Production"],
    )


def _sample_diagrams(tmp_path: Path, include_grease: bool = False) -> dict[str, Path]:
    d = {
        "treatment_train": _write_dummy_png(tmp_path / "tt.png", rgb=(21, 101, 192)),
        "borehole_profile": _write_dummy_png(tmp_path / "bh.png", rgb=(121, 85, 72)),
        "sizing_chart": _write_dummy_png(tmp_path / "sz.png", rgb=(46, 125, 50)),
        "septic_xsec": _write_dummy_png(tmp_path / "sep.png", rgb=(230, 81, 0)),
        "reed_bed_xsec": _write_dummy_png(tmp_path / "rb.png", rgb=(56, 142, 60)),
        "laa_xsec": _write_dummy_png(tmp_path / "eta.png", rgb=(25, 118, 210)),
    }
    if include_grease:
        d["grease_xsec"] = _write_dummy_png(tmp_path / "grease.png", rgb=(180, 83, 9))
    return d


def test_full_ossm_engine_generates_valid_docx_and_dxf(tmp_path: Path):
    raw = json.loads(Path("examples/stony_chute_lot5_dp625836.json").read_text(encoding="utf-8"))
    inp = SiteAssessmentInput.model_validate(raw)
    spatial = _offline_spatial(inp)

    model = run_lismore_wastewater_model(inp)
    audit = audit_lismore_compliance(inp=inp, spatial=spatial, model=model)

    dxf_bytes = build_ossm_dxf_bytes(inp, model)
    dxf_path = tmp_path / "ossm_plan.dxf"
    dxf_path.write_bytes(dxf_bytes)

    docx_path = tmp_path / "ossm_report.docx"
    build_ossm_docx_report(
        inp=inp,
        spatial=spatial,
        model=model,
        audit=audit,
        out_docx=docx_path,
        gis_map_png=_write_dummy_png(tmp_path / "gis.png", rgb=(30, 64, 175)),
        cad_plan_png=_write_dummy_png(tmp_path / "cad.png", rgb=(15, 23, 42)),
        diagrams=_sample_diagrams(tmp_path, include_grease=False),
    )

    assert docx_path.exists() and docx_path.stat().st_size > 20_000
    assert dxf_path.exists() and dxf_path.stat().st_size > 5_000

    # Verify DXF opens cleanly with expected layers
    dwg = ezdxf.readfile(str(dxf_path))
    layer_names = {l.dxf.name for l in dwg.layers}
    assert {"1_DWELLING", "2_SEPTIC_TANK", "3_REED_BED", "4_ETA_BED", "5_RESERVE_LAA", "8_DIVERSION_SWALE"}.issubset(
        layer_names
    )

    # Verify DOCX opens cleanly and contains consistent, single-source-of-truth values (no 480L copy-paste drift!)
    d = docx.Document(str(docx_path))
    full_text = "\n".join(p.text for p in d.paragraphs) + "\n" + "\n".join(
        cell.text for tbl in d.tables for row in tbl.rows for cell in row.cells
    )
    assert "Mrs Eva Jeray" in full_text
    assert "240 L/day" in full_text
    assert "22.5 m²" in full_text
    assert "480L" not in full_text
    assert "VERA JRRAY" not in full_text

    # Verify full LCC Strategy Part B s1.1 completeness + report polish
    assert "Table of Contents" in full_text
    assert "Document Control & Revision History" in full_text
    assert "OSmodel300614 Council Officer Verification Summary" in full_text
    assert "System Selection Justification" in full_text
    assert "Overall Site & Soil Limitation Determination" in full_text
    assert "Daily Loading Rate (DLR / LTR) Verification" in full_text
    assert "Site Inspection Photographs" in full_text
    assert "Homeowner Guide & Component Operation / Maintenance Manuals" in full_text
    assert "Statutory Installation Steps for NSW Licensed Plumber" in full_text
    assert "Owner's Acknowledgement" in full_text
    assert "Workbench" not in full_text  # Never leak internal UI instructions into council reports

    # Verify true Word Heading 1 styles, repeating table headers (tblHeader), and cover-page header/footer isolation
    assert any(p.style.name == "Heading 1" for p in d.paragraphs)
    assert d.sections[0].different_first_page_header_footer is True
    doc_xml = d.element.xml
    assert "w:tblHeader" in doc_xml
    assert "w:cantSplit" in doc_xml
    assert "TOC \\o" in doc_xml

    # Verify embedded figures: Treatment Train + GIS Site Map + Borehole Profile + Sizing Chart + CAD Plan + Septic XSec + Reed Bed XSec + ETA XSec = 8
    assert len(d.inline_shapes) >= 8, f"Expected >= 8 embedded drawings in DOCX, found {len(d.inline_shapes)}"


def test_multi_use_agritourism_food_processing_with_grease_trap_and_custom_narratives(tmp_path: Path):
    raw = json.loads(Path("examples/stony_chute_lot5_dp625836.json").read_text(encoding="utf-8"))
    raw["project_ref"] = "FTF-2026-FARM-MIX"
    raw["development_category"] = "mixed_farm_development"
    raw["development_description"] = "Mixed Agritourism (3x Eco-Cabins), Primary Dwelling & On-Farm Food Processing Kitchen"
    raw["grease_arrestor_required"] = True
    raw["wastewater_sources"] = [
        {"label": "Primary Dwelling", "source_type": "dwelling", "units": 1, "bedrooms_per_unit": 3},
        {
            "label": "Agritourism Eco-Cabins",
            "source_type": "agritourism_cabin",
            "units": 3,
            "bedrooms_per_unit": 1,
            "guests_per_unit": 2,
            "peak_surge_factor": 1.2,
        },
        {
            "label": "On-Farm Food Processing Shed",
            "source_type": "food_processing_commercial",
            "units": 1,
            "bedrooms_per_unit": 0,
            "daily_flow_l_override": 450,
            "influent_bod_mgl": 650,
            "requires_grease_trap": True,
        },
    ]
    raw["custom_narratives"] = {
        "executive_summary": "This bespoke Field To Forest report addresses a regenerative mixed farm development combining residence, 3 eco-cabins, and an artisan food processing kitchen.",
        "commercial_trade_waste_notes": "All commercial kitchen washdown lines discharge exclusively via the 1,000 L AS/NZS 3500.2 grease arrestor prior to combining with domestic flows.",
        "custom_om_notes": "Provide laminated eco-cabin guest cards instructing visitors to avoid harsh bleach and wipes.",
        "ai_model_used": "gemini-4-hydrogen",
    }
    inp = SiteAssessmentInput.model_validate(raw)
    spatial = _offline_spatial(inp)

    m = run_lismore_wastewater_model(inp)
    audit = audit_lismore_compliance(inp=inp, spatial=spatial, model=m)
    assert len(m.source_breakdown) == 3
    assert m.grease_arrestor_min_l >= 1000
    assert m.surge_tank_min_l >= 1500
    assert m.weighted_influent_bod_mgl > 300.0
    assert audit.requires_grease_arrestor is True

    docx_path = tmp_path / "ossm_mixed_farm.docx"
    build_ossm_docx_report(
        inp=inp,
        spatial=spatial,
        model=m,
        audit=audit,
        out_docx=docx_path,
        gis_map_png=_write_dummy_png(tmp_path / "gis2.png", rgb=(30, 64, 175)),
        cad_plan_png=_write_dummy_png(tmp_path / "cad2.png", rgb=(15, 23, 42)),
        diagrams=_sample_diagrams(tmp_path, include_grease=True),
    )

    d = docx.Document(str(docx_path))
    full_text = "\n".join(p.text for p in d.paragraphs) + "\n" + "\n".join(
        cell.text for tbl in d.tables for row in tbl.rows for cell in row.cells
    )
    assert "Multi-Use / Commercial Wastewater Source Breakdown" in full_text
    assert "Commercial Grease Arrestor" in full_text
    assert "Appendix C — Commercial / Multi-Use" in full_text
    assert "artisan food processing kitchen" in full_text
    assert "laminated eco-cabin guest cards" in full_text
    # 9 embedded figures: Treatment Train + GIS Map + Borehole Profile + Sizing Chart + CAD Plan + Grease Arrestor XSec + Septic XSec + Reed Bed XSec + ETA XSec
    assert len(d.inline_shapes) >= 9, f"Expected >= 9 embedded drawings incl. Grease Arrestor, Borehole & Sizing charts, found {len(d.inline_shapes)}"


def test_multi_system_ossm_combined_docx_report(tmp_path: Path):
    base_raw = json.loads(Path("examples/stony_chute_lot5_dp625836.json").read_text(encoding="utf-8"))

    # System 1: Existing unapproved 3-BR dwelling septic system audit/upgrade
    raw1 = json.loads(json.dumps(base_raw))
    raw1["ossm_system_name"] = "System 1 — Existing Unapproved Dwelling System"
    raw1["ossm_system_role"] = "existing_unapproved_audit"
    raw1["ossm_served_buildings"] = "Existing 3-BR Primary Dwelling"
    raw1["is_existing_system_upgrade"] = True
    raw1["existing_s68_approval_ref"] = "Unapproved — Retrospective Audit"
    raw1["existing_tank_capacity_l"] = 3000
    raw1["existing_laa_area_m2"] = 25.0
    raw1["bedrooms"] = 3
    inp1 = SiteAssessmentInput.model_validate(raw1)

    # System 2: Proposed secondary reed bed + ETA for 2x eco-cabins
    raw2 = json.loads(json.dumps(base_raw))
    raw2["ossm_system_name"] = "System 2 — Proposed Eco-Cabins System"
    raw2["ossm_system_role"] = "proposed_new"
    raw2["ossm_served_buildings"] = "2x Proposed Farm-Stay Cabins"
    raw2["bedrooms"] = 2
    inp2 = SiteAssessmentInput.model_validate(raw2)

    spatial = _offline_spatial(inp1)
    m1 = run_lismore_wastewater_model(inp1)
    a1 = audit_lismore_compliance(inp=inp1, spatial=spatial, model=m1)
    m2 = run_lismore_wastewater_model(inp2)
    a2 = audit_lismore_compliance(inp=inp2, spatial=spatial, model=m2)

    out_docx = tmp_path / "multi_system_ossm.docx"
    build_multi_system_ossm_docx_report(
        systems=[
            {"inp": inp1, "model": m1, "audit": a1, "diagrams": _sample_diagrams(tmp_path / "s1" if False else tmp_path, include_grease=False)},
            {"inp": inp2, "model": m2, "audit": a2, "diagrams": _sample_diagrams(tmp_path, include_grease=False)},
        ],
        spatial=spatial,
        out_docx=out_docx,
        gis_map_png=_write_dummy_png(tmp_path / "ms_gis.png", rgb=(30, 64, 175)),
        pin_detail_png=_write_dummy_png(tmp_path / "ms_pin.png", rgb=(15, 23, 42)),
        min_laa_separation_m=58.5,
    )

    assert out_docx.exists() and out_docx.stat().st_size > 25_000
    d = docx.Document(str(out_docx))
    full_text = "\n".join(p.text for p in d.paragraphs) + "\n" + "\n".join(
        cell.text for tbl in d.tables for row in tbl.rows for cell in row.cells
    )
    assert "MULTI-SYSTEM ON-SITE SEWAGE MANAGEMENT (OSSM) REPORT (2 SYSTEMS)" in full_text
    assert "System 1 — Existing Unapproved Dwelling System" in full_text
    assert "System 2 — Proposed Eco-Cabins System" in full_text
    assert "CUMULATIVE LOT TOTAL (2 Systems)" in full_text
    assert "LG Act 1993 s.68 Part C Items 5 & 6" in full_text
    assert "58.5 m" in full_text
    assert len(d.inline_shapes) >= 12, f"Expected >= 12 embedded figures across both systems + shared maps, found {len(d.inline_shapes)}"
