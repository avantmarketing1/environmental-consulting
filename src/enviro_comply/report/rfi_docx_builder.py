"""Council-ready Microsoft Word (.docx) Request for Information (RFI) Response Letter Builder
for Lismore City Council Development Applications & Section 68 Applications.
"""

from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.shared import Inches, Pt

from enviro_comply.report.docx_styles import (
    ACCENT_BLUE,
    MUTED,
    NAVY,
    add_grid_table as _add_grid_table,
    add_heading as _add_heading,
    add_kv_table as _add_kv_table,
    configure_document_styles,
    configure_header_footer,
)
from enviro_comply.schemas.rfi import RFIResponseInput


def build_rfi_docx_report(
    inp: RFIResponseInput,
    out_docx: Path,
) -> Path:
    out_docx.parent.mkdir(parents=True, exist_ok=True)
    doc = Document()

    configure_document_styles(doc)
    section = doc.sections[0]
    section.top_margin = Inches(0.68)
    section.bottom_margin = Inches(0.68)
    section.left_margin = Inches(0.75)
    section.right_margin = Inches(0.75)

    configure_header_footer(
        section,
        header_left=f"{inp.consultant.company or inp.consultant.name} — Council RFI Response",
        header_right=f"{inp.council_da_ref} | {inp.project_ref}",
        footer_left=f"RFI Response — {inp.council_da_ref} — Lot {inp.lot_number} {inp.plan_label}",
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
    p_title.paragraph_format.space_before = Pt(10)
    rt = p_title.add_run("RESPONSE TO COUNCIL REQUEST FOR INFORMATION (RFI)\n")
    rt.bold = True
    rt.font.size = Pt(17)
    rt.font.color.rgb = NAVY
    rs = p_title.add_run(f"{inp.proposal_title}")
    rs.bold = True
    rs.font.size = Pt(11.5)
    rs.font.color.rgb = ACCENT_BLUE

    _add_kv_table(
        doc,
        [
            ("Date", inp.assessment_date.strftime("%d %B %Y")),
            ("Attention", inp.council_officer or f"Development Assessment Team, {inp.lga}"),
            ("Council Application Ref", inp.council_da_ref),
            ("Council RFI Date", inp.rfi_date or "As dated on NSW Planning Portal"),
            ("Applicant / Owner", inp.applicant_name),
            ("Subject Land", f"{inp.site_address} (Lot {inp.lot_number} {inp.plan_label})"),
            ("Consultant Reference", inp.project_ref),
        ],
    )

    doc.add_paragraph()
    for para in [p.strip() for p in inp.cover_summary.split("\n\n") if p.strip()]:
        doc.add_paragraph(para)

    _add_heading(doc, "1. Item-by-Item Response to Council RFI", level=1)
    if inp.items:
        _add_grid_table(
            doc,
            ["Item", "Topic & Clause", "Council RFI Query", "Consultant Response & Resolution", "Attachment", "Status"],
            [
                [
                    it.item_number,
                    f"{it.council_topic}\n({it.statutory_clause})",
                    it.council_request,
                    it.consultant_response,
                    it.supporting_attachment,
                    it.status,
                ]
                for it in inp.items
            ],
            status_col=5,
        )
    else:
        doc.add_paragraph("No RFI items recorded.")

    if inp.attached_documents:
        _add_heading(doc, "2. Schedule of Revised / Accompanying Portal Attachments", level=1)
        _add_grid_table(
            doc,
            ["#", "Document / Plan Submitted on NSW Planning Portal"],
            [[str(i + 1), d] for i, d in enumerate(inp.attached_documents)],
        )

    p_cert = doc.add_paragraph()
    p_cert.paragraph_format.space_before = Pt(14)
    rc = p_cert.add_run(
        f"Yours faithfully,\n{inp.consultant.name} ({inp.consultant.qualification})\n"
        f"{inp.consultant.company or 'Field To Forest Environmental Consulting'}  |  {inp.consultant.email or 'consulting@fieldtoforestfarm.com.au'}"
    )
    rc.bold = True
    rc.font.color.rgb = NAVY

    doc.save(str(out_docx))
    return out_docx
