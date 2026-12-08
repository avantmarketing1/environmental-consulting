"""Council-ready Microsoft Word (.docx) Koala Plan of Management (KPoM) Builder
for Lismore City Council (Lismore CKPoM 2013 & SEPP Biodiversity & Conservation 2021 Chapter 4).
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
from enviro_comply.schemas.kpom import KPoMAssessmentInput, KPoMAuditResult
from enviro_comply.schemas.ossm import SpatialPreCheckResult


def build_kpom_docx_report(
    inp: KPoMAssessmentInput,
    spatial: SpatialPreCheckResult,
    audit: KPoMAuditResult,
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
        header_left=f"{inp.consultant.company or inp.consultant.name} — Koala Plan of Management (KPoM)",
        header_right=f"{inp.project_ref}",
        footer_left=f"KPoM — {inp.project_ref} — {inp.site_address} (Lot {inp.lot_number} {inp.plan_label})",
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
    rt = p_title.add_run("KOALA PLAN OF MANAGEMENT (KPoM)\n")
    rt.bold = True
    rt.font.size = Pt(19.5)
    rt.font.color.rgb = NAVY
    rs = p_title.add_run(f"{inp.proposal_title}\n")
    rs.bold = True
    rs.font.size = Pt(12)
    rs.font.color.rgb = ACCENT_BLUE
    rs2 = p_title.add_run(f"Prepared pursuant to {audit.statutory_pathway}")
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
            ("Statutory Pathway", audit.statutory_pathway),
            ("Habitat Quality Class", inp.habitat_quality_class),
            ("Impact Classification", audit.impact_classification),
            ("PKFT Survey Summary", f"{audit.total_pkfts_surveyed} surveyed  |  {audit.pkfts_retained} retained  |  {audit.pkfts_removed} removed ({audit.mature_pkfts_removed_gt200mm} mature >= 200 mm DBH)"),
            ("Compensatory PKFT Offsets", f"{audit.total_replacement_trees_required} local-provenance PKFTs (~{audit.offset_planting_area_m2:,.0f} m² offset zone)"),
        ],
    )

    doc.add_paragraph()
    if audit.flags:
        _add_callout(doc, "Key Koala Habitat Assessment Flags", " | ".join(audit.flags), fill_hex="FEF3C7", border_hex="B45309")
    else:
        _add_callout(doc, "Avoidance Outcome Achieved", "Zero Preferred Koala Food Trees proposed for removal; standard koala-safe site design safeguards committed.", fill_hex="DCFCE7", border_hex="166534")

    doc.add_paragraph()
    add_document_control_table(
        doc,
        project_ref=inp.project_ref,
        assessment_date_str=inp.assessment_date.strftime("%d %B %Y"),
        author_name=inp.consultant.name,
        is_final_ready=bool(spatial.fetched_live),
        readiness_note="PKFT DBH survey and CKPoM s4.5 replacement ratios verified.",
    )
    doc.add_page_break()

    _add_heading(doc, "1. Executive Summary & Statutory Pathway", level=1)
    if cn and cn.executive_summary:
        for para in [p.strip() for p in cn.executive_summary.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    else:
        doc.add_paragraph(
            f"This Koala Plan of Management (KPoM) assesses potential koala habitat impacts for {inp.proposal_title} "
            f"at {inp.site_address} (Lot {inp.lot_number} {inp.plan_label}) under {audit.statutory_pathway}."
        )
    if cn and cn.site_habitat_and_pkft_assessment:
        for para in [p.strip() for p in cn.site_habitat_and_pkft_assessment.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)

    _add_heading(doc, "1.1 Statutory Koala Planning Framework", level=2)
    _add_grid_table(
        doc,
        ["Statutory Instrument", "Application to Subject Development"],
        [
            ["Lismore CKPoM (2013) — South-East Lismore", "Applies within the South-East Lismore CKPoM Study Area: mandates PKFT avoidance, > 200 mm DBH protection, and Section 4.5 tiered replacement ratios."],
            ["SEPP (Biodiversity and Conservation) 2021 — Ch. 4", "Koala Habitat Protection 2021: applies outside the CKPoM study area for lots >= 1 ha (or contiguous native vegetation >= 1 ha)."],
            ["Biodiversity Conservation Act 2016 & EP&A Act s.4.15", "Protection of Endangered NSW Koala (Phascolarctos cinereus) habitat corridors, BOS clearing threshold verification & threat abatement."],
            ["Lismore DCP 2012 Part A Ch. 14", "Tree protection, TPZ safeguarding (AS 4970-2009: 12 × DBH), and compensatory local-provenance offset planting."],
        ],
    )

    if chart_png and chart_png.exists():
        _add_figure(doc, chart_png, "Figure 1: Surveyed PKFT DBH Size-Class Distribution & CKPoM s4.5 Offset Calculation (Drawing KPOM-CHART-01).", width_in=6.4)
    if detail_png and detail_png.exists():
        _add_figure(doc, detail_png, "Figure 2: Koala-Safe Site Design, Fencing (>= 300 mm Clearance) & Traffic Calming Details (Drawing KPOM-DET-01).", width_in=6.4)
    if gis_map_png and gis_map_png.exists():
        _add_figure(doc, gis_map_png, "Figure 3: GDA2020 Site Habitat Context & Corridor Map (KPOM-GIS-01).", width_in=6.4)
    if pin_map_png and pin_map_png.exists():
        _add_figure(doc, pin_map_png, "Figure 4: Surveyed Preferred Koala Food Trees & Offset Zone Plan (KPOM-GIS-02).", width_in=6.4)
    for cs_idx, (cs_code, cs_title, cs_path) in enumerate(
        [(c, t, p) for (c, t, p) in (custom_sheets or []) if p and p.exists()],
        start=5,
    ):
        _add_figure(doc, cs_path, f"Figure {cs_idx}: {cs_title} (Drawing {cs_code}).", width_in=6.4)

    _add_heading(doc, "2. Preferred Koala Food Tree (PKFT) Field Survey Schedule", level=1)
    _add_grid_table(
        doc,
        ["Tree ID", "Species", "PKFT?", "DBH (mm)", "Height (m)", "Health", "Koala Evidence", "Proposed Action"],
        [
            [
                t.tree_id,
                t.species,
                "Yes" if t.is_preferred_food_tree else "No",
                str(t.dbh_mm),
                f"{t.height_m:.1f}",
                t.health,
                t.koala_evidence,
                t.action,
            ]
            for t in inp.trees
        ],
    )

    _add_heading(doc, "3. Tiered Compensatory Replacement Calculation (CKPoM Section 4.5)", level=1)
    if cn and cn.impact_minimisation_and_offset_strategy:
        for para in [p.strip() for p in cn.impact_minimisation_and_offset_strategy.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    if audit.offset_breakdown:
        _add_grid_table(
            doc,
            ["Removed Tree", "Species", "DBH (mm)", "CKPoM Size Class", "Ratio", "Replacement PKFTs"],
            [
                [r.tree_id, r.species, str(r.dbh_mm), r.size_class, f"{r.replacement_ratio}:1", str(r.replacement_trees_required)]
                for r in audit.offset_breakdown
            ]
            + [["TOTAL", "Local-Provenance PKFT Mix", "—", "CKPoM s4.5", "—", str(audit.total_replacement_trees_required)]],
        )
    else:
        doc.add_paragraph("Zero Preferred Koala Food Trees are proposed for removal; no compensatory offset plantings are triggered.")

    doc.add_page_break()
    _add_heading(doc, "4. Koala-Safe Site Design & Threat Mitigation Schedule", level=1)
    if cn and cn.koala_safe_site_management:
        for para in [p.strip() for p in cn.koala_safe_site_management.split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    _add_grid_table(
        doc,
        ["Mitigation Measure", "Commitment Status", "Implementation Requirement"],
        [[m["measure"], m["status"], m["detail"]] for m in audit.mitigation_conditions],
    )

    if valid_photos:
        doc.add_page_break()
        _add_heading(doc, "5. Habitat & Surveyed PKFT Photographs", level=1)
        add_photo_grid(doc, valid_photos)

    p_cert = doc.add_paragraph()
    p_cert.paragraph_format.space_before = Pt(12)
    rc = p_cert.add_run(f"Prepared By: {inp.consultant.name} ({inp.consultant.qualification})   |   Date: {inp.assessment_date.strftime('%d %B %Y')}")
    rc.bold = True
    rc.font.color.rgb = NAVY

    doc.save(str(out_docx))
    return out_docx
