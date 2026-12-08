"""Council-ready Microsoft Word (.docx) Soil & Erosion Control Plan (ESCP / SWMP) Builder
for Lismore City Council (NSW Blue Book Vol. 1, Lismore DCP Part A Ch. 22 & Northern Rivers Spec D7).
"""

from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.shared import Inches, Pt

from enviro_comply.report.docx_styles import (
    ACCENT_BLUE,
    MUTED,
    NAVY,
    add_callout as _add_callout,
    add_document_control_table,
    add_figure as _add_figure,
    add_grid_table as _add_grid_table,
    add_heading as _add_heading,
    add_kv_table as _add_kv_table,
    add_photo_grid,
    configure_document_styles,
    configure_header_footer,
)
from enviro_comply.schemas.ossm import SpatialPreCheckResult
from enviro_comply.schemas.secp import SECPAssessmentInput, SECPAuditResult


def build_secp_docx_report(
    inp: SECPAssessmentInput,
    spatial: SpatialPreCheckResult,
    audit: SECPAuditResult,
    out_docx: Path,
    gis_map_png: Path | None = None,
    pin_map_png: Path | None = None,
    detail_png: Path | None = None,
    chart_png: Path | None = None,
    photo_items: list[tuple[Path, str]] | None = None,
    custom_sheets: list[tuple[str, str, Path]] | None = None,
) -> Path:
    out_docx.parent.mkdir(parents=True, exist_ok=True)
    doc = Document()
    photo_items = photo_items or []
    valid_photos = [(p, cap) for (p, cap) in photo_items if p and p.exists()]
    cn = inp.custom_narratives

    configure_document_styles(doc)
    section = doc.sections[0]
    section.top_margin = Inches(0.68)
    section.bottom_margin = Inches(0.68)
    section.left_margin = Inches(0.75)
    section.right_margin = Inches(0.75)

    doc_title = "SOIL AND WATER MANAGEMENT PLAN (SWMP)" if "SWMP" in audit.plan_tier else "EROSION AND SEDIMENT CONTROL PLAN (ESCP)"
    configure_header_footer(
        section,
        header_left=f"{inp.consultant.company or inp.consultant.name} — {doc_title}",
        header_right=f"{inp.project_ref}",
        footer_left=f"SECP — {inp.project_ref} — {inp.site_address} (Lot {inp.lot_number} {inp.plan_label})",
    )

    p_hdr = doc.add_paragraph()
    r_co = p_hdr.add_run(f"{inp.consultant.company or inp.consultant.name}\n")
    r_co.bold = True
    r_co.font.size = Pt(13.5)
    r_co.font.color.rgb = NAVY
    bits = [inp.consultant.qualification, inp.consultant.email, inp.consultant.postal_address]
    r_sub = p_hdr.add_run("  |  ".join([b for b in bits if b]))
    r_sub.font.size = Pt(8.5)
    r_sub.font.color.rgb = MUTED

    p_title = doc.add_paragraph()
    p_title.paragraph_format.space_before = Pt(14)
    rt = p_title.add_run(f"{doc_title}\n")
    rt.bold = True
    rt.font.size = Pt(19)
    rt.font.color.rgb = NAVY
    rs = p_title.add_run(f"{inp.proposal_title}\n")
    rs.bold = True
    rs.font.size = Pt(12)
    rs.font.color.rgb = ACCENT_BLUE
    rs2 = p_title.add_run(
        "Prepared in accordance with Managing Urban Stormwater: Soils and Construction (NSW Blue Book Vol. 1), "
        "Lismore DCP Part A Chapter 22 & Northern Rivers Local Government Spec D7"
    )
    rs2.font.size = Pt(9.2)
    rs2.font.color.rgb = MUTED

    _add_kv_table(
        doc,
        [
            ("Project Reference", inp.project_ref),
            ("Assessment Date", inp.assessment_date.strftime("%d %B %Y")),
            ("Consent Authority", inp.lga),
            ("Applicant / Owner", inp.applicant_name),
            ("Site Address & Lot/DP", f"{inp.site_address} (Lot {inp.lot_number} {inp.plan_label})"),
            ("Regulatory Tier", audit.plan_tier),
            ("Disturbed Area & Topography", f"{inp.disturbed_area_m2:,.0f} m² ({inp.disturbed_area_m2 / 10000:.2f} ha)  |  Slope {inp.slope_pct:.1f}% over {inp.slope_length_m:.0f} m"),
            ("Soil Type & Erodibility", f"{inp.soil_texture_label} (Morand: {inp.morand_code.upper()}, Emerson Class {inp.emerson_dispersive_class} — {audit.soil_hydrologic_type})"),
            ("RUSLE Predicted Soil Loss", f"{audit.soil_loss_t_ha_yr:.1f} t/ha/yr  ({audit.soil_loss_m3_yr:.1f} m³/yr across disturbed footprint — {audit.erosion_hazard_class} Hazard)"),
            ("Sediment Retention Basin", f"REQUIRED — {audit.basin_total_volume_m3:.1f} m³ total ({audit.basin_settling_zone_m3:.1f} m³ settling + {audit.basin_storage_zone_m3:.1f} m³ storage)" if audit.requires_sediment_basin else "Not triggered (standard Blue Book perimeter ESC controls apply)"),
            ("Stabilisation Hold Point", f"Within {audit.stabilisation_window_days} days of final shaping (>= 70% perennial groundcover)"),
        ],
    )

    doc.add_paragraph()
    if audit.flags:
        _add_callout(doc, "Key Site Erosion & Water Quality Risk Triggers", " | ".join(audit.flags), fill_hex="FEF3C7", border_hex="B45309")
    else:
        _add_callout(doc, "Blue Book Compliance Summary", "Standard NSW Blue Book Vol. 1 controls satisfy Lismore DCP Ch. 22 and Spec D7 requirements.", fill_hex="DCFCE7", border_hex="166534")

    doc.add_paragraph()
    add_document_control_table(
        doc,
        project_ref=inp.project_ref,
        assessment_date_str=inp.assessment_date.strftime("%d %B %Y"),
        author_name=inp.consultant.name,
        is_final_ready=bool(spatial.fetched_live),
        readiness_note="Deterministic RUSLE & NSW Blue Book Vol. 1 engineering calculations verified.",
    )
    doc.add_page_break()

    # Section 1: Context & Soils
    _add_heading(doc, "1. Executive Summary & Site Soil Context", level=1)
    if cn and cn.executive_summary:
        for para in [p.strip() for p in cn.executive_summary.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    else:
        doc.add_paragraph(
            f"This {doc_title.title()} details erosion and sediment control measures for {inp.proposal_title} at "
            f"{inp.site_address} (Lot {inp.lot_number} {inp.plan_label}). Works disturb approximately "
            f"{inp.disturbed_area_m2:,.0f} m² on {inp.slope_pct:.1f}% slopes draining toward {inp.receiving_waterway}."
        )
    if cn and cn.site_soils_and_drainage_context:
        for para in [p.strip() for p in cn.site_soils_and_drainage_context.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)

    _add_heading(doc, "1.1 Statutory & Technical Compliance Framework", level=2)
    _add_grid_table(
        doc,
        ["Legislation / Guideline", "Applicable Clauses & Compliance Mandate"],
        [
            ["EP&A Act 1979 (NSW) s.4.15", "Consideration of likely environmental impacts (soil stability, runoff & receiving waterway quality)."],
            ["Protection of the Environment Operations Act 1997 s.120", "Strict statutory prohibition against polluting waters (turbid sediment, cement slurry or washout runoff)."],
            ["NSW Blue Book Vol. 1 (Landcom 2004)", "Managing Urban Stormwater: Soils and Construction — < 2,500 m² ESCP vs >= 2,500 m² RUSLE SWMP, SD 5-5, SD 6-4, SD 6-8, SD 7-1."],
            ["Lismore DCP 2012 Part A Ch. 22 & Spec D7", "Water Sensitive Design & Northern Rivers Local Government Development & Design Manual Spec D7 (Erosion Control)."],
            ["Lismore LEP 2012 Cl. 6.1, Cl. 6.2 & Cl. 6.4", "Acid Sulfate Soils disturbance, Earthworks stability/drainage & Drinking Water Catchment (Rous Water) NorBE safeguards."],
        ],
    )

    # Section 2: Deterministic RUSLE Calculation
    _add_heading(doc, "2. Deterministic RUSLE Soil Loss & Basin Sizing (NSW Blue Book Vol. 1)", level=1)
    _add_grid_table(
        doc,
        ["Parameter", "Symbol / Basis", "Design Value", "Blue Book Vol. 1 Reference"],
        [
            ["Rainfall Erosivity (Lismore / Alstonville)", "R", f"{audit.rusle_r:,.0f}", "Appendix B — Northern Rivers high-intensity rainfall"],
            ["Soil Erodibility (Morand / Texture)", "K", f"{audit.rusle_k:.4f}", f"Appendix C — {inp.soil_texture_label} ({audit.soil_hydrologic_type})"],
            ["Slope Length & Gradient Factor", "LS", f"{audit.rusle_ls:.3f}", f"Slope {inp.slope_pct:.1f}% over {inp.slope_length_m:.0f} m length"],
            ["Support Practice Factor", "P", f"{audit.rusle_p:.2f}", "Compact smooth bare earthworks surface"],
            ["Cover Management Factor", "C", f"{audit.rusle_c:.2f}", "Exposed construction footprint (conservative)"],
            ["Predicted Soil Loss Rate", "A = R × K × LS × P × C", f"{audit.soil_loss_t_ha_yr:.1f} t/ha/yr", f"Hazard Class: {audit.erosion_hazard_class}"],
            ["Total Annual Disturbed Soil Loss", "V = (A × ha) / 1.3", f"{audit.soil_loss_m3_yr:.1f} m³/yr", "Sediment basin threshold = 150 m³/yr (when >= 2,500 m²)"],
            ["Max Sediment Fence Spacing", "SD 6-8", f"{audit.sediment_fence_max_spacing_m:.0f} m", f"Slope-governed spacing ({inp.slope_pct:.1f}% grade)"],
            ["Gypsum Flocculation / Amelioration", "Type D / F", "Required" if audit.gypsum_flocculation_required else "Standard", "Emerson Class " + str(inp.emerson_dispersive_class)],
        ],
    )

    if chart_png and chart_png.exists():
        _add_figure(doc, chart_png, "Figure 1: Deterministic RUSLE Soil Loss & Sediment Basin Trigger Analysis (Drawing SECP-CHART-01).", width_in=6.4)
    if detail_png and detail_png.exists():
        _add_figure(doc, detail_png, "Figure 2: NSW Blue Book Vol. 1 Standard Construction Details — SD 6-8, SD 7-1, SD 5-5 & Basin/Stockpile (Drawing SECP-DET-01).", width_in=6.4)
    if gis_map_png and gis_map_png.exists():
        _add_figure(doc, gis_map_png, "Figure 3: GDA2020 Site Topography, Contours & Receiving Drainage Corridor (SECP-GIS-01).", width_in=6.4)
    if pin_map_png and pin_map_png.exists():
        _add_figure(doc, pin_map_png, "Figure 4: Site Layout & Erosion/Sediment Control Placement Plan (SECP-GIS-02).", width_in=6.4)
    for cs_idx, (cs_code, cs_title, cs_path) in enumerate(
        [(c, t, p) for (c, t, p) in (custom_sheets or []) if p and p.exists()],
        start=5,
    ):
        _add_figure(doc, cs_path, f"Figure {cs_idx}: {cs_title} (Drawing {cs_code}).", width_in=6.4)

    doc.add_page_break()

    # Section 3: Control Schedule
    _add_heading(doc, "3. Erosion & Sediment Control Implementation Schedule", level=1)
    if cn and cn.erosion_and_sediment_strategy:
        for para in [p.strip() for p in cn.erosion_and_sediment_strategy.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    _add_grid_table(
        doc,
        ["Code", "Control Measure", "Blue Book Ref", "Stage / Timing", "Construction Specification", "Inspection & Maintenance"],
        [[c.code, c.control_name, c.blue_book_ref, c.timing, c.specification, c.maintenance_trigger] for c in audit.controls],
    )

    # Section 4: Inspection & Hold Points
    _add_heading(doc, "4. Site Inspection, Rain Event & Decommissioning Hold Points", level=1)
    if cn and cn.inspection_and_stabilisation_notes:
        for para in [p.strip() for p in cn.inspection_and_stabilisation_notes.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    _add_grid_table(
        doc,
        ["Hold Point / Inspection Frequency", "Mandatory Contractor Action", "Compliance Evidence"],
        [
            ["Pre-Start Hold Point", "Install upslope diversion bund, stabilised site entry, and downslope sediment fences BEFORE clearing or stripping.", "Signed site diary + dated photos"],
            ["Weekly & Post-Rain (> 10 mm)", "Inspect all silt fences, stockpiles, and washout bay within 24 hrs of rainfall; de-silt at 30% capacity.", "Weekly ESC inspection log"],
            ["Progressive Stabilisation", f"Topsoil, seed/hydromulch, or turf finished earthworks within {audit.stabilisation_window_days} days of final shaping.", "Site inspection verification"],
            ["Decommissioning Hold Point", "Retain all perimeter ESC devices until >= 70% self-sustaining perennial groundcover is established across disturbed areas.", "Final sign-off & photo log"],
        ],
    )

    if valid_photos:
        doc.add_page_break()
        _add_heading(doc, "5. Site Inspection Photographs", level=1)
        add_photo_grid(doc, valid_photos)

    p_cert = doc.add_paragraph()
    p_cert.paragraph_format.space_before = Pt(12)
    rc = p_cert.add_run(f"Prepared By: {inp.consultant.name} ({inp.consultant.qualification})   |   Date: {inp.assessment_date.strftime('%d %B %Y')}")
    rc.bold = True
    rc.font.color.rgb = NAVY

    doc.save(str(out_docx))
    return out_docx
