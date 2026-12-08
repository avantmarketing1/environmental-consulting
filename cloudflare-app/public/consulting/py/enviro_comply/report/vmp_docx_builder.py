"""Council-ready Microsoft Word (.docx) Vegetation Management Plan (VMP) Builder
for Lismore City Council (Lismore DCP Part A Ch. 14, Ch. 11 Biological Buffers & Big Scrub Best Practice).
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
from enviro_comply.schemas.vmp import VMPAssessmentInput, VMPAuditResult


def build_vmp_docx_report(
    inp: VMPAssessmentInput,
    spatial: SpatialPreCheckResult,
    audit: VMPAuditResult,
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

    configure_header_footer(
        section,
        header_left=f"{inp.consultant.company or inp.consultant.name} — Vegetation Management Plan (VMP)",
        header_right=f"{inp.project_ref}",
        footer_left=f"VMP — {inp.project_ref} — {inp.site_address} (Lot {inp.lot_number} {inp.plan_label})",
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
    rt = p_title.add_run("VEGETATION MANAGEMENT PLAN (VMP)\n")
    rt.bold = True
    rt.font.size = Pt(19.5)
    rt.font.color.rgb = NAVY
    rs = p_title.add_run(f"{inp.proposal_title}\n")
    rs.bold = True
    rs.font.size = Pt(12)
    rs.font.color.rgb = ACCENT_BLUE
    rs2 = p_title.add_run(
        "Prepared in accordance with Lismore Development Control Plan Part A Chapter 14 (Vegetation Protection), "
        "Chapter 11 (Biological Buffers) & Big Scrub Rainforest Restoration Standards"
    )
    rs2.font.size = Pt(9.2)
    rs2.font.color.rgb = MUTED

    _add_kv_table(
        doc,
        [
            ("Project Reference", inp.project_ref),
            ("Assessment Date", inp.assessment_date.strftime("%d %B %Y")),
            ("Consent Authority", inp.lga),
            ("Applicant / Landholder", inp.applicant_name),
            ("Site Address & Lot/DP", f"{inp.site_address} (Lot {inp.lot_number} {inp.plan_label})"),
            ("Statutory Trigger", inp.trigger_basis.replace("_", " ").title()),
            ("Total VMP Managed Area", f"{audit.total_managed_area_m2:,.0f} m² ({audit.total_managed_area_ha:.3f} ha) across {len(audit.zone_plans)} Management Zone(s)"),
            ("Total Local-Provenance Tubestock", f"{audit.total_tubestock_stems:,} stems  |  Est. Hardwood Mulch: {audit.total_mulch_m3:.1f} m³"),
            ("Linked KPoM Offset Trees", f"{inp.linked_kpom_offset_trees} PKFTs integrated" if inp.linked_kpom_offset_trees else "None linked"),
            ("Maintenance & Reporting Term", f"{inp.maintenance_years} Years (with annual photopoint compliance sign-off)"),
        ],
    )

    doc.add_paragraph()
    _add_callout(doc, "Bushfire APZ & Ecological Guardrail", audit.apz_compliance_note, fill_hex="E6F2EC", border_hex="1F3A2E")
    if audit.flags:
        doc.add_paragraph()
        _add_callout(doc, "VMP Compliance Flags", " | ".join(audit.flags), fill_hex="FEF3C7", border_hex="B45309")

    doc.add_paragraph()
    add_document_control_table(
        doc,
        project_ref=inp.project_ref,
        assessment_date_str=inp.assessment_date.strftime("%d %B %Y"),
        author_name=inp.consultant.name,
        is_final_ready=bool(spatial.fetched_live),
        readiness_note="Deterministic stem counts, species strata, and 5-year KPI schedule verified.",
    )
    doc.add_page_break()

    _add_heading(doc, "1. Executive Summary & Site Vegetation Context", level=1)
    if cn and cn.executive_summary:
        for para in [p.strip() for p in cn.executive_summary.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    else:
        doc.add_paragraph(
            f"This Vegetation Management Plan (VMP) sets out a structured {inp.maintenance_years}-year ecological "
            f"restoration, weed management, and local-provenance revegetation programme covering "
            f"{audit.total_managed_area_m2:,.0f} m² at {inp.site_address} (Lot {inp.lot_number} {inp.plan_label})."
        )
    if cn and cn.site_vegetation_and_weed_context:
        for para in [p.strip() for p in cn.site_vegetation_and_weed_context.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)

    _add_heading(doc, "1.1 Statutory & Ecological Compliance Framework", level=2)
    _add_grid_table(
        doc,
        ["Legislation / Instrument", "Applicable Provisions Addressed in This VMP"],
        [
            ["Lismore DCP 2012 Part A Ch. 14", "Vegetation Protection — native vegetation retention, replacement plantings, local provenance tubestock & 5-year maintenance KPIs."],
            ["Lismore DCP 2012 Part A Ch. 11", "Buffer Areas — 30 m biological agricultural buffers (staggered 4–5 m spacing, >=50% permeability) & 50 m watercourse buffers."],
            ["Lismore LEP 2012 Cl. 6.4 & Cl. 6.8", "Drinking Water Catchment NorBE vegetation protection & Rural Landsharing Community ecological enhancement."],
            ["Biodiversity Conservation Act 2016 & Biosecurity Act 2015", "Protection of native flora/fauna habitat and General Biosecurity Duty control of Northern Rivers regional priority weeds."],
            ["Water Management Act 2000 s.91 & PBP 2019", "40 m waterfront land riparian restoration standards & strict Bushfire Asset Protection Zone (APZ) infill exclusion."],
        ],
    )

    if detail_png and detail_png.exists():
        _add_figure(doc, detail_png, "Figure 1: Revegetation Stratum, Planting Spacing & APZ Exclusion Cross-Section (Drawing VMP-DET-01).", width_in=6.4)
    if chart_png and chart_png.exists():
        _add_figure(doc, chart_png, "Figure 2: Multi-Year Weed Reduction & Native Survival KPI Trajectory (Drawing VMP-CHART-01).", width_in=6.4)
    if gis_map_png and gis_map_png.exists():
        _add_figure(doc, gis_map_png, "Figure 3: GDA2020 Whole-Parcel Context & Riparian / Vegetation Corridor Map (VMP-GIS-01).", width_in=6.4)
    if pin_map_png and pin_map_png.exists():
        _add_figure(doc, pin_map_png, "Figure 4: VMP Management Zones & Photopoint Reference Plan (VMP-GIS-02).", width_in=6.4)
    for cs_idx, (cs_code, cs_title, cs_path) in enumerate(
        [(c, t, p) for (c, t, p) in (custom_sheets or []) if p and p.exists()],
        start=5,
    ):
        _add_figure(doc, cs_path, f"Figure {cs_idx}: {cs_title} (Drawing {cs_code}).", width_in=6.4)

    _add_heading(doc, "2. Management Zones & Deterministic Revegetation Schedule", level=1)
    if cn and cn.restoration_and_planting_methodology:
        for para in [p.strip() for p in cn.restoration_and_planting_methodology.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    _add_grid_table(
        doc,
        ["Zone", "Management Zone Name", "Area (m²)", "Spacing", "Total Stems", "Canopy / Mid / Under", "Mulch (m³)"],
        [
            [
                z.zone_id,
                z.zone_name,
                f"{z.area_m2:,.0f}",
                f"{z.planting_spacing_m:.1f} m",
                f"{z.total_stems:,}",
                f"{z.canopy_stems} / {z.midstorey_stems} / {z.understorey_stems}",
                f"{z.mulch_m3:.1f}",
            ]
            for z in audit.zone_plans
        ],
    )

    for z in audit.zone_plans:
        _add_heading(doc, f"2.{z.zone_id} {z.zone_name} — Recommended Local Provenance Species", level=2)
        doc.add_paragraph(z.weed_control_prescription)
        _add_grid_table(
            doc,
            ["Recommended Northern Rivers Local-Provenance Species (Lismore / Big Scrub)"],
            [[sp] for sp in z.recommended_species],
        )

    doc.add_page_break()
    _add_heading(doc, "3. Northern Rivers Priority Environmental Weed Control Matrix", level=1)
    _add_grid_table(
        doc,
        ["Target Weed Species", "Status / Priority", "Approved Bush Regeneration Method (Bradley Method)", "Control Timing"],
        [[w["weed"], w["priority"], w["method"], w["timing"]] for w in audit.weed_matrix],
    )

    _add_heading(doc, f"4. {inp.maintenance_years}-Year Maintenance, Monitoring & KPI Schedule", level=1)
    if cn and cn.maintenance_and_monitoring_framework:
        for para in [p.strip() for p in cn.maintenance_and_monitoring_framework.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    _add_grid_table(
        doc,
        ["Stage", "Timeframe", "Prescribed Ecological Works", "Council KPI & Sign-Off Target"],
        [[m.stage, m.timeframe, m.tasks, m.kpi_target] for m in audit.maintenance_schedule],
    )

    if valid_photos:
        doc.add_page_break()
        _add_heading(doc, "5. Baseline Photopoint & Site Inspection Photographs", level=1)
        add_photo_grid(doc, valid_photos)

    p_cert = doc.add_paragraph()
    p_cert.paragraph_format.space_before = Pt(12)
    rc = p_cert.add_run(f"Prepared By: {inp.consultant.name} ({inp.consultant.qualification})   |   Date: {inp.assessment_date.strftime('%d %B %Y')}")
    rc.bold = True
    rc.font.color.rgb = NAVY

    doc.save(str(out_docx))
    return out_docx
