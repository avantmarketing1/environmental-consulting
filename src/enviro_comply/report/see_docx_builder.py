"""Council-ready Microsoft Word (.docx) Statement of Environmental Effects (SEE) Generator
for Lismore City Council Development Applications (EP&A Act 1979 s4.15, Lismore LEP 2012 & DCP 2012).

Pure python-docx (no matplotlib dependency) so it runs identically in Python CLI and Browser Pyodide.
"""

from __future__ import annotations

from pathlib import Path
import re

from docx import Document
from docx.shared import Inches, Pt

from enviro_comply.report.docx_styles import (
    ACCENT_BLUE,
    MUTED,
    NAVY,
    add_bullet as _add_bullet,
    add_callout as _add_callout,
    add_document_control_table,
    add_dynamic_toc_field,
    add_figure as _add_figure,
    add_grid_table as _add_grid_table,
    add_heading as _add_heading,
    add_kv_table as _add_kv_table,
    add_photo_grid,
    configure_document_styles,
    configure_header_footer,
)
from enviro_comply.engine.see_rules import (
    compute_pbp_sws_requirement,
    format_combined_dev_types,
    get_all_dev_type_values,
)
from enviro_comply.schemas.ossm import SpatialPreCheckResult
from enviro_comply.schemas.see import SEEAssessmentInput, SEEComplianceAuditResult


def _clean_mls_str(items: list[str] | None) -> str:
    if not items:
        return "Verify LEP MLS"
    cleaned = [re.sub(r"\s+[—–-]\s+(ha|m2|m²|sq\s*m)\b", r" \1", s, flags=re.IGNORECASE).strip() for s in items if s]
    return ", ".join(cleaned) if cleaned else "Verify LEP MLS"


def _infer_locality_suburb(spatial: SpatialPreCheckResult, site_address: str) -> str:
    sub = (spatial.locality_suburb or "").strip()
    if sub and sub.lower() not in ("lismore shire", "nsw"):
        return sub
    m = re.search(r",\s*([A-Za-z][A-Za-z\s'-]{1,35}?)(?:\s+NSW\b|\s+\d{4}\b|$)", site_address or "", flags=re.IGNORECASE)
    if m:
        return m.group(1).strip().title()
    return sub or "Lismore Shire"


def _clean_see_prose(text: str) -> str:
    """Sanitise any raw enum tokens or formatting artefacts from AI-drafted SEE narratives."""
    t = re.sub(r"\s*\(none_pasture\)", "", text)
    t = t.replace("none_pasture", "rural grazing pasture")
    t = t.replace("macadamia_horticulture", "macadamia horticulture")
    t = t.replace("macadamia_dehusking", "macadamia de-husking")
    t = t.replace("cattle_yards", "cattle yards")
    t = t.replace("rural_industry", "rural industry")
    t = re.sub(r"\b(\d+(?:\.\d+)?)\s+[—–-]\s+(ha|m2|m²)\b", r"\1 \2", t, flags=re.IGNORECASE)
    t = re.sub(r"\bthe proposed Proposed\b", "the proposed", t)
    return t


def build_see_docx_report(
    inp: SEEAssessmentInput,
    spatial: SpatialPreCheckResult,
    audit: SEEComplianceAuditResult,
    out_docx: Path,
    gis_map_png: Path | None = None,
    pin_map_png: Path | None = None,
    field_pins: list[dict] | None = None,
    photo_items: list[tuple[Path, str]] | None = None,
    custom_sheets: list[tuple[str, str, Path]] | None = None,
) -> Path:
    """Assemble a complete Lismore City Council Statement of Environmental Effects (.docx)."""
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

    has_non_compliant = any(c.compliance == "NON-COMPLIANT" for c in audit.checks)
    is_final_ready = bool(spatial.fetched_live) and bool(valid_photos) and not has_non_compliant
    readiness_bits = []
    if not spatial.fetched_live:
        readiness_bits.append("Live NSW GIS overlays pending")
    if not valid_photos:
        readiness_bits.append("Site photos pending")
    if has_non_compliant:
        readiness_bits.append("Non-compliant planning control(s) require resolution")
    readiness_note = (
        "All LEP 2012, DCP 2012, SEPP, GIS, and photographic checks verified for NSW Planning Portal DA lodgement."
        if is_final_ready
        else "Pre-lodgement review copy (" + "; ".join(readiness_bits) + ")."
    )
    status_tag = "DA FINAL" if is_final_ready else "DRAFT"

    configure_header_footer(
        section,
        header_left=f"{inp.consultant.company or inp.consultant.name} — Statement of Environmental Effects",
        header_right=f"{inp.project_ref} [{status_tag}]",
        footer_left=f"SEE — {inp.project_ref} — {inp.site_address} (Lot {inp.lot_number} {inp.plan_label})",
    )

    zone_str = ", ".join(spatial.land_zoning) if spatial.land_zoning else "Verify Lismore LEP 2012"
    mls_str = _clean_mls_str(spatial.min_lot_size)
    locality_str = _infer_locality_suburb(spatial, inp.site_address)
    dev_type_label = format_combined_dev_types(inp)
    all_dev_types = get_all_dev_type_values(inp)
    consultant_email = (inp.consultant.email or "consulting@fieldtoforestfarm.com.au").strip()
    if consultant_email.lower() == "consulting@fieldtoforestfarm.com":
        consultant_email = "consulting@fieldtoforestfarm.com.au"

    # =========================================================================
    # PAGE 1: COVER SHEET & DA SUMMARY
    # =========================================================================
    p_hdr = doc.add_paragraph()
    p_hdr.paragraph_format.space_after = Pt(2)
    r_co = p_hdr.add_run(f"{inp.consultant.company or inp.consultant.name}\n")
    r_co.bold = True
    r_co.font.size = Pt(13.5)
    r_co.font.color.rgb = NAVY
    raw_lic = (inp.consultant.licence_number or "").strip()
    valid_lic = raw_lic if raw_lic and raw_lic.upper() != "FTF-NSW" else None
    bits = [inp.consultant.qualification, f"Lic: {valid_lic}" if valid_lic else None, consultant_email, inp.consultant.postal_address]
    r_sub = p_hdr.add_run("  |  ".join([b for b in bits if b]))
    r_sub.font.size = Pt(8.5)
    r_sub.font.color.rgb = MUTED

    p_title = doc.add_paragraph()
    p_title.paragraph_format.space_before = Pt(14)
    p_title.paragraph_format.space_after = Pt(6)
    rt = p_title.add_run("STATEMENT OF ENVIRONMENTAL EFFECTS (SEE)\n")
    rt.bold = True
    rt.font.size = Pt(19.5)
    rt.font.color.rgb = NAVY
    rs = p_title.add_run(f"{inp.proposal_title}\n")
    rs.bold = True
    rs.font.size = Pt(12)
    rs.font.color.rgb = ACCENT_BLUE
    rs2 = p_title.add_run(
        "Prepared pursuant to Section 4.12 & Section 4.15 of the Environmental Planning and Assessment Act 1979 (NSW) "
        "for Lodgement with Lismore City Council"
    )
    rs2.font.size = Pt(9.3)
    rs2.font.color.rgb = MUTED

    _add_kv_table(
        doc,
        [
            ("Project Reference", inp.project_ref),
            ("Assessment Date", inp.assessment_date.strftime("%d %B %Y")),
            ("Consent Authority", f"{inp.lga} (NSW Planning Portal DA Lodgement)"),
            ("Applicant / Owner", inp.applicant_name),
            ("Site Street Address", inp.site_address),
            ("Real Property Description", f"Lot {inp.lot_number} {inp.plan_label}"),
            ("Allotment Area", f"{inp.block_size_m2:,.0f} m² ({inp.block_size_m2 / 10000:.2f} ha)"),
            ("Land Zoning (Lismore LEP 2012)", f"{zone_str}  |  Minimum Lot Size: {mls_str}"),
            ("Development Category", dev_type_label),
            ("DA Approval Pathway", audit.da_pathway),
            ("Estimated Cost of Works", f"AUD ${inp.estimated_cost_aud:,.0f} (excl. GST — confirm via Cost Summary Report)"),
            ("Proposed Built Form", f"{inp.storeys} storey(s) · {inp.gross_floor_area_m2:.0f} m² GFA · Max Height {inp.building_height_m:.1f} m"),
        ],
    )

    doc.add_paragraph()
    if audit.key_triggers:
        _add_callout(
            doc,
            "Key Statutory Overlays & Specialist Triggers Identified (Live NSW GIS)",
            " | ".join(audit.key_triggers),
            fill_hex="FEF3C7",
            border_hex="B45309",
        )
    else:
        _add_callout(
            doc,
            "Statutory Overlay Pre-Check Summary",
            "No major mapped hazard overlays (Flood, Bushfire, ASS, Drinking Water Catchment, or Biodiversity) intersected across the subject parcel boundary. Standard Lismore LEP 2012 & DCP 2012 controls apply.",
            fill_hex="DCFCE7",
            border_hex="166534",
        )

    p_sig = doc.add_paragraph()
    p_sig.paragraph_format.space_before = Pt(12)
    rsig = p_sig.add_run("Applicant / Owner Endorsement for DA Lodgement:  ")
    rsig.bold = True
    rsig.font.size = Pt(9.2)
    rsig.font.color.rgb = NAVY
    p_sig.add_run("Signature: _____________________________   Date: ____ / ____ / 20____").font.size = Pt(9.2)

    doc.add_page_break()

    # =========================================================================
    # PAGE 2: DOCUMENT CONTROL & TABLE OF CONTENTS
    # =========================================================================
    _add_heading(doc, "Table of Contents", level=1)
    p_toc_sub = doc.add_paragraph()
    p_toc_sub.paragraph_format.space_before = Pt(0)
    p_toc_sub.paragraph_format.space_after = Pt(6)
    r_tsub = p_toc_sub.add_run("Report Structure & Statutory Assessment Mapping (EP&A Act 1979 s4.15, Lismore LEP 2012 & DCP 2012)")
    r_tsub.italic = True
    r_tsub.font.size = Pt(8.8)
    r_tsub.font.color.rgb = MUTED
    _add_grid_table(
        doc,
        ["Section", "Statement of Environmental Effects Contents", "Statutory Reference"],
        [
            ["Section 1", "Executive Summary", "EP&A Act 1979 s4.12 & s4.15"],
            ["Section 2", "Site Context, Property Description & GDA2020 GIS Site Location Map", "NSW Spatial Services / Planning Portal"],
            ["Section 3", "Description of Proposed Development & Operations", "Lismore DA Guide Appendix 1"],
            ["Section 4", "Statutory Assessment — EP&A Act 1979 s4.15 Scorecard & NSW SEPPs", "Resilience & Hazards, Housing, Primary Production, Biodiversity, BASIX"],
            ["Section 5", "Lismore Local Environmental Plan (LEP) 2012 Assessment", "Zone Objectives & Parts 4, 5 & 6"],
            ["Section 6", "Lismore Development Control Plan (DCP) 2012 Assessment", "Part A Chapters 1, 6, 7, 8, 11, 14, 15, 22 & Part B"],
            ["Section 7", "Environmental, Amenity & Natural Hazard Impact Assessment", "EP&A Act s4.15(1)(b)"],
            ["Section 8", "Site Suitability, Public Interest & Environmental Mitigation Schedule", "EP&A Act s4.15(1)(c) & (e)"],
            ["Section 9", "Site Inspection Photographs", "Field Verification"],
            ["Section 10", "Conclusion, NSW Planning Portal DA Checklist & Certification", "Lodgement Verification"],
        ],
    )
    doc.add_paragraph()
    add_document_control_table(
        doc,
        project_ref=inp.project_ref,
        assessment_date_str=inp.assessment_date.strftime("%d %B %Y"),
        author_name=inp.consultant.name,
        is_final_ready=is_final_ready,
        readiness_note=readiness_note,
    )

    doc.add_page_break()

    # =========================================================================
    # SECTION 1: EXECUTIVE SUMMARY
    # =========================================================================
    _add_heading(doc, "1. Executive Summary", level=1)
    if cn and cn.executive_summary:
        for para in [p.strip() for p in _clean_see_prose(cn.executive_summary).split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    else:
        doc.add_paragraph(
            f"This Statement of Environmental Effects (SEE) has been prepared by {inp.consultant.company or inp.consultant.name} "
            f"on behalf of {inp.applicant_name} to accompany a Development Application (DA) to {inp.lga} for "
            f"'{inp.proposal_title}' at {inp.site_address} (Lot {inp.lot_number} {inp.plan_label}). "
            f"The site is zoned {zone_str} under the Lismore Local Environmental Plan (LEP) 2012 and comprises "
            f"{inp.block_size_m2:,.0f} m² ({inp.block_size_m2 / 10000:.2f} ha)."
        )
        doc.add_paragraph(
            f"An assessment of the proposal against Section 4.15 of the Environmental Planning and Assessment Act 1979, "
            f"applicable State Environmental Planning Policies (SEPPs), Lismore LEP 2012, and Lismore DCP 2012 confirms "
            f"that the development is compatible with the surrounding rural/local character, satisfies essential service "
            f"requirements (including on-site stormwater and wastewater management), and will not give rise to unreasonable "
            f"environmental, hazard, or neighbour amenity impacts when executed in accordance with the safeguards in Section 8."
        )

    # =========================================================================
    # SECTION 2: SITE CONTEXT & GIS LOCATION MAP
    # =========================================================================
    _add_heading(doc, "2. Site Context, Property Description & GIS Location Map", level=1)
    if cn and cn.site_and_locality_context:
        for para in [p.strip() for p in _clean_see_prose(cn.site_and_locality_context).split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    else:
        doc.add_paragraph(
            f"The subject property is legally described as Lot {inp.lot_number} {inp.plan_label}, located at "
            f"{inp.site_address} within the {inp.lga} Local Government Area. Existing site character comprises: "
            f"{inp.existing_use_and_structures}."
        )

    wc_display = (
        "Intersects broader parcel (confirm works > 40 m from top of bank)"
        if (spatial.nearest_watercourse_m is not None and spatial.nearest_watercourse_m <= 1.0)
        else (f"{spatial.nearest_watercourse_m:.1f} m from parcel boundary" if spatial.nearest_watercourse_m is not None else "None within 300 m")
    )
    _add_kv_table(
        doc,
        [
            ("Cadastre Parcel ID", spatial.lot_id_string),
            ("Parcel Centroid (GDA2020 MGA56)", f"E {spatial.centroid_easting_mga56:.1f}, N {spatial.centroid_northing_mga56:.1f} (Lat {spatial.centroid_lat}, Lon {spatial.centroid_lon})" if spatial.centroid_easting_mga56 else "Verify on site"),
            ("Locality / LGA", f"{locality_str}  |  {spatial.lga_name or inp.lga}"),
            ("Land Zoning & Minimum Lot Size", f"{zone_str}  |  MLS: {mls_str}" + (f"  |  HOB: {', '.join(spatial.height_of_building)}" if spatial.height_of_building else "")),
            ("Heritage Conservation (Cl. 5.10)", ", ".join(spatial.heritage_items) if spatial.heritage_items else "No mapped EPI heritage item"),
            ("Flood Planning / Landslide", f"Flood Planning: {'YES' if spatial.flood_planning else 'No'}  |  Landslide Risk: {'YES' if spatial.landslide_risk else 'No'}"),
            ("Bushfire Prone Land (BFPL)", ", ".join(spatial.bushfire_prone_land) if spatial.bushfire_prone_land else "None mapped"),
            ("Acid Sulfate Soils (ASS)", ", ".join(spatial.acid_sulfate_soils) if spatial.acid_sulfate_soils else "None mapped"),
            ("Drinking Water Catchment (Cl. 6.4)", "YES — Rous Water Guidelines Apply" if spatial.drinking_water_catchment else "No"),
            ("Biodiversity / Koala CKPoM / Riparian", f"Biodiversity: {'Yes' if spatial.terrestrial_biodiversity else 'No'} | SE Lismore CKPoM: {'YES' if spatial.in_lismore_ckpom_area else 'No'} | Riparian/Wetlands: {'Yes' if (spatial.riparian_land or spatial.wetlands) else 'No'}"),
            ("Nearest Mapped Watercourse", wc_display),
        ],
        compact=True,
    )

    _add_figure(
        doc,
        gis_map_png,
        "Figure 1: GDA2020 / MGA Zone 56 Whole-Parcel Site Location, Cadastre, Contours & Watercourse Buffer Map (Drawing SEE-GIS-01).",
        width_in=6.4,
    )

    if (pin_map_png and pin_map_png.exists()) or field_pins:
        _add_heading(doc, "2.1 Site Features & Proposed Works Plan (Drawing SEE-GIS-02)", level=2)
        _add_figure(
            doc,
            pin_map_png,
            "Figure 2: GDA2020 / MGA Zone 56 To-Scale CAD Site Infrastructure & Works Plan (Drawing SEE-GIS-02). Features are identified by the symbol legend and coordinate schedule below.",
            width_in=6.0,
        )
        if field_pins:
            _PIN_TYPE_LABELS = {
                "dwelling": "Primary Dwelling",
                "secondary_dwelling": "Secondary Dwelling",
                "tourist_cabin": "Tourist / Eco Cabin",
                "farm_shed": "Farm Shed / Barn",
                "commercial_kitchen": "Commercial / Food Shed",
                "septic_tank": "Septic Tank",
                "awts": "AWTS Unit",
                "composting_toilet": "Composting Toilet",
                "distribution_box": "Distribution Box",
                "grease_arrestor": "Grease Arrestor",
                "reed_bed": "Reed Bed",
                "pump_well": "Pump Well",
                "eta_bed": "ETA Bed / LAA",
                "reserve_laa": "Reserve LAA",
                "borehole": "Soil Borehole",
                "water_tank": "Rainwater Tank",
                "rfs_water_tank": "RFS Static Water Tank (SWS)",
                "rfs_turning_circle": "RFS 12 m Turning Area",
                "swale": "Diversion Swale",
                "gully": "Gully / Drainage",
                "boundary": "Property Boundary",
                "custom_label": "Map Annotation",
                "custom": "Custom Feature",
            }
            pin_rows = []
            for fp in field_pins:
                raw_ft = str(fp.get("feature_type") or "feature")
                if raw_ft == "custom_label":
                    continue
                ft_label = _PIN_TYPE_LABELS.get(raw_ft, raw_ft.replace("_", " ").title())
                e_val = fp.get("easting_mga56")
                n_val = fp.get("northing_mga56")
                lat_val = fp.get("latitude")
                lon_val = fp.get("longitude")
                e_str = f"{float(e_val):,.1f}" if e_val is not None else "—"
                n_str = f"{float(n_val):,.1f}" if n_val is not None else "—"
                ll_str = f"{float(lat_val):.5f}, {float(lon_val):.5f}" if (lat_val is not None and lon_val is not None) else "—"
                pin_rows.append([str(fp.get("label") or ft_label), ft_label, e_str, n_str, ll_str])
            _add_grid_table(
                doc,
                ["Feature Label", "Type", "MGA56 Easting (E)", "MGA56 Northing (N)", "WGS84 Lat / Lon"],
                pin_rows,
                compact=True,
            )

    valid_custom_sheets = [(code, title, p) for (code, title, p) in (custom_sheets or []) if p and p.exists()]
    for cs_idx, (cs_code, cs_title, cs_path) in enumerate(valid_custom_sheets, start=1):
        _add_heading(doc, f"2.{1 + cs_idx} {cs_title} (Drawing {cs_code})", level=2)
        _add_figure(
            doc,
            cs_path,
            f"Figure {2 + cs_idx}: {cs_title} (Drawing {cs_code} — Custom Focused CAD Site Plan).",
            width_in=6.2,
        )

    doc.add_page_break()

    # =========================================================================
    # SECTION 3: DESCRIPTION OF PROPOSED DEVELOPMENT
    # =========================================================================
    _add_heading(doc, "3. Description of Proposed Development", level=1)
    if cn and cn.proposal_details_narrative:
        for para in [p.strip() for p in _clean_see_prose(cn.proposal_details_narrative).split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
        if cn.source_documents_summary:
            _add_callout(doc, "Supporting Plans & Documents Reviewed", cn.source_documents_summary, fill_hex="F8FAFC", border_hex="475569")
    else:
        doc.add_paragraph(
            inp.proposal_summary
            or f"Development consent is sought for {inp.proposal_title} ({dev_type_label}) comprising {inp.storeys} storey(s) "
               f"with a Gross Floor Area of {inp.gross_floor_area_m2:.0f} m² and maximum building height of {inp.building_height_m:.1f} m."
        )

    prop_rows = [
        ("Development Type & Scope", f"{dev_type_label} — {inp.proposal_title}"),
        ("Gross Floor Area / Height / Storeys", f"{inp.gross_floor_area_m2:.0f} m² GFA  |  Max Height {inp.building_height_m:.1f} m  |  {inp.storeys} storey(s)"),
        ("External Materials & Finishes", inp.materials_and_colours),
        ("Earthworks (Cut / Fill / Footprint)", f"Max Cut: {inp.cut_max_m:.2f} m  |  Max Fill: {inp.fill_max_m:.2f} m  |  Disturbed Area: {inp.disturbed_area_m2:.0f} m²"),
        ("Vegetation & Tree Management", f"Native trees proposed for removal: {inp.native_trees_removed}. {inp.vegetation_notes}"),
        ("Vehicular Access & Parking", f"{inp.existing_access}. On-site parking: {inp.proposed_parking_spaces} space(s) (~{inp.vehicle_movements_per_day} veh/day)."),
        ("Water Supply & Firefighting Reserve", inp.water_supply_method),
        ("Electricity & Telecommunications", inp.electricity_and_comms),
        ("Stormwater Management (WSD)", inp.stormwater_management),
        ("On-Site Sewage Management (s68)", inp.linked_ossm_summary or inp.wastewater_management_summary),
    ]
    if inp.operating_hours:
        prop_rows.append(("Proposed Operating Hours", inp.operating_hours))
    if inp.staff_or_guests_max:
        prop_rows.append(("Maximum Staff / Guests / Capacity", inp.staff_or_guests_max))
    _add_kv_table(doc, prop_rows)

    # =========================================================================
    # SECTION 4: STATUTORY ASSESSMENT (EP&A ACT s4.15 & SEPPs)
    # =========================================================================
    _add_heading(doc, "4. Statutory Planning Assessment (EP&A Act 1979 s4.15 & NSW SEPPs)", level=1)
    doc.add_paragraph(
        "Section 4.15(1) of the Environmental Planning and Assessment Act 1979 requires Lismore City Council to evaluate "
        "relevant environmental planning instruments (SEPPs & Lismore LEP 2012), development control plans (Lismore DCP 2012), "
        "likely natural/built/social/economic impacts, site suitability, and the public interest."
    )
    _add_heading(doc, "4.1 EP&A Act 1979 Section 4.15(1) Matters for Consideration Scorecard", level=2)
    dcp_checks_all = [c for c in audit.checks if c.instrument == "Lismore DCP 2012"]
    dcp_has_fail = any(c.compliance == "NON-COMPLIANT" for c in dcp_checks_all)
    dcp_has_cond = any(c.compliance in ("CONDITIONAL", "TRIGGERED") for c in dcp_checks_all)
    dcp_score_status = "NON-COMPLIANT" if dcp_has_fail else ("CONDITIONAL" if dcp_has_cond else "COMPLIANT")
    _add_grid_table(
        doc,
        ["EP&A Act Subsection", "Statutory Matter", "Report Reference & Finding", "Status"],
        [
            ["s4.15(1)(a)(i)", "Environmental Planning Instruments (SEPPs & LEP 2012)", f"Sections 4 & 5 — Zone {zone_str}; {audit.da_pathway}", "COMPLIANT" if not has_non_compliant else "NON-COMPLIANT"],
            ["s4.15(1)(a)(iii)", "Development Control Plan (Lismore DCP 2012)", f"Section 6 — {len(dcp_checks_all)} Part A & Part B DCP chapters assessed", dcp_score_status],
            ["s4.15(1)(b)", "Likely Impacts (Natural, Built, Social & Economic)", f"Section 7 — {'Specialist hazard reports triggered: ' + ', '.join(audit.key_triggers) if audit.key_triggers else 'Acceptable with standard safeguards'}", "CONDITIONAL" if audit.key_triggers else "COMPLIANT"],
            ["s4.15(1)(c)", "Suitability of the Site for Development", f"Section 8 — {inp.block_size_m2 / 10000:.2f} ha allotment with compliant access, stormwater & OSSM", "COMPLIANT"],
            ["s4.15(1)(d)", "Public Submissions", "To be considered by Lismore City Council following exhibition (if required)", "INFO"],
            ["s4.15(1)(e)", "The Public Interest", "Section 8 — Consistent with zone objectives and sustainable regional outcomes", "COMPLIANT"],
        ],
        status_col=3,
    )
    doc.add_paragraph()
    _add_heading(doc, "4.2 Applicable NSW SEPPs & Specialist Referrals", level=2)
    sepp_checks = [c for c in audit.checks if c.instrument in ("SEPP", "RFS / Other", "EP&A Act 1979")]
    _add_grid_table(
        doc,
        ["Code", "Instrument / Clause", "Planning Topic", "Site Status", "Status", "Compliance Assessment"],
        [[c.code, c.clause, c.topic, c.site_status, c.compliance, c.assessment_note] for c in sepp_checks],
        status_col=4,
    )

    # =========================================================================
    # SECTION 5: LISMORE LEP 2012 ASSESSMENT
    # =========================================================================
    _add_heading(doc, "5. Lismore Local Environmental Plan (LEP) 2012 Assessment", level=1)
    if cn and cn.statutory_zone_justification:
        for para in [p.strip() for p in _clean_see_prose(cn.statutory_zone_justification).split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    else:
        doc.add_paragraph(
            f"Zoning & Permissibility ({zone_str}): {audit.permissibility_note}"
        )
    lep_checks = [c for c in audit.checks if c.instrument == "Lismore LEP 2012"]
    _add_grid_table(
        doc,
        ["Code", "LEP Clause", "Control", "Site Value", "Status", "Assessment"],
        [[c.code, c.clause, c.topic, c.site_status, c.compliance, c.assessment_note] for c in lep_checks],
        status_col=4,
    )

    # =========================================================================
    # SECTION 6: LISMORE DCP 2012 (PART A) COMPLIANCE MATRIX
    # =========================================================================
    _add_heading(doc, "6. Lismore Development Control Plan (DCP) 2012 — Part A Assessment", level=1)
    dcp_checks = [c for c in audit.checks if c.instrument == "Lismore DCP 2012"]
    _add_grid_table(
        doc,
        ["Code", "DCP Chapter", "Control Topic", "Site Value", "Status", "Compliance Response"],
        [[c.code, c.clause, c.topic, c.site_status, c.compliance, c.assessment_note] for c in dcp_checks],
        status_col=4,
    )

    doc.add_page_break()

    # =========================================================================
    # SECTION 7: ENVIRONMENTAL, AMENITY & NATURAL HAZARD IMPACTS (s4.15(1)(b))
    # =========================================================================
    _add_heading(doc, "7. Environmental, Amenity & Natural Hazard Impact Assessment (s4.15(1)(b))", level=1)
    sws_l, sws_label, sws_clause = compute_pbp_sws_requirement(inp.block_size_m2, inp.development_type, all_dev_types)
    effective_sws_desc = (inp.rfs_sws_tank_summary or "").strip() or sws_label
    if cn and cn.environmental_impacts_and_mitigation:
        for para in [p.strip() for p in _clean_see_prose(cn.environmental_impacts_and_mitigation).split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    else:
        _add_bullet(doc, f"{'Site is mapped Bushfire Prone Land (' + ', '.join(spatial.bushfire_prone_land) + '); compliance with Planning for Bush Fire Protection 2019 (BAL rating, APZ, ' + effective_sws_desc + ' with 65 mm Storz outlet & 4 m hardened truck access per ' + sws_clause + ', plus compliant PBP access/turning) will be demonstrated.' if spatial.bushfire_prone_land else 'Site is not mapped as Bushfire Prone Land on NSW Planning Portal overlays.'}", "Bushfire Risk: ")
        _add_bullet(doc, f"{'Site intersects mapped Flood Planning Area; design incorporates habitable floor freeboard, flood-compatible construction materials, and safe evacuation in accordance with Lismore LEP Cl. 5.21 and DCP Part A Ch. 8.' if spatial.flood_planning else 'Site sits outside mapped Flood Planning Areas; overland stormwater is diverted cleanly around structures.'}", "Flooding & Overland Flow: ")
        _add_bullet(doc, f"{inp.vegetation_notes} (Native trees removed: {inp.native_trees_removed}).", "Ecology, Vegetation & Koala Habitat: ")
        _add_bullet(doc, f"{inp.stormwater_management}", "Stormwater & Water Sensitive Design: ")
        _add_bullet(doc, f"{inp.linked_ossm_summary or inp.wastewater_management_summary}", "On-Site Sewage Management (s68): ")
        _add_bullet(doc, f"{inp.construction_waste_and_escp}", "Earthworks, Erosion, Sediment & Waste Control: ")
        _add_bullet(doc, f"{inp.neighbour_amenity_notes}", "Visual Bulk, Overshadowing, Noise & Neighbour Privacy: ")
        _add_bullet(doc, f"{inp.existing_access} ({inp.proposed_parking_spaces} spaces; ~{inp.vehicle_movements_per_day} movements/day).", "Traffic, Parking & Access: ")

    _add_heading(doc, "7.1 Site Waste Minimisation & Management Plan (Lismore DCP Part A Ch. 15)", level=2)
    _add_grid_table(
        doc,
        ["Development Stage", "Waste Stream & Management Pathway (Lismore Recycling & Recovery Centre)"],
        [
            ["Demolition / Clearing", inp.swmmp_demolition_waste],
            ["Construction Works", inp.swmmp_construction_waste],
            ["Ongoing Operation", inp.swmmp_ongoing_waste],
        ],
    )

    # =========================================================================
    # SECTION 8: SITE SUITABILITY, PUBLIC INTEREST & MITIGATION SCHEDULE
    # =========================================================================
    _add_heading(doc, "8. Site Suitability (s4.15(1)(c)), Public Interest (s4.15(1)(e)) & Mitigation Schedule", level=1)
    if cn and cn.site_suitability_and_public_interest:
        for para in [p.strip() for p in _clean_see_prose(cn.site_suitability_and_public_interest).split("\n\n") if p.strip()]:
            doc.add_paragraph(para)
    else:
        doc.add_paragraph(
            f"Site Suitability: The allotment ({inp.block_size_m2 / 10000:.2f} ha, Zone {zone_str}) has legal vehicular access, "
            f"adequate cleared building envelope, essential servicing capability, and sufficient area for sustainable "
            f"stormwater and on-site wastewater management. The site is demonstrably suitable for the proposed {dev_type_label.lower()}."
        )
        doc.add_paragraph(
            "Public Interest: The proposal aligns with Lismore LEP 2012 zone objectives, supports sustainable Northern Rivers "
            "housing/rural enterprise without environmental degradation or adverse neighbour impact, and is therefore in the public interest."
        )

    _add_heading(doc, "8.1 Environmental Safeguards & Mitigation Schedule", level=2)
    mit_rows = [
        ["Erosion & Sediment Control", "Pre-construction & Construction", inp.construction_waste_and_escp],
        ["Construction Hours & Noise", "Construction", "Restrict noisy works to NSW EPA standard hours (Mon–Fri 7am–6pm, Sat 8am–1pm; no Sunday/public holiday works)."],
        ["Stormwater Dispersion", "Post-construction / Ongoing", inp.stormwater_management],
        ["On-Site Wastewater (s68)", "Prior to Occupation / Ongoing", inp.linked_ossm_summary or inp.wastewater_management_summary],
        ["Aboriginal & Cultural Heritage", "All Earthworks", "Implement unexpected finds protocol; cease works immediately and notify Heritage NSW & Local Aboriginal Land Council if relics encountered."],
    ]
    if spatial.bushfire_prone_land:
        mit_rows.append(["Bushfire Protection (PBP 2019)", "Design & Ongoing", f"Maintain Asset Protection Zones (APZs), ember-resistant BAL construction, and {effective_sws_desc} with 65 mm Storz outlet, metal external pipework & 4 m truck access ({sws_clause})."])
    if spatial.flood_planning:
        mit_rows.append(["Flood Resilience (Cl. 5.21)", "Design & Construction", "Construct habitable floors above Flood Planning Level using flood-compatible materials below FPL; maintain flood emergency plan."])
    _add_grid_table(doc, ["Environmental Aspect", "Timing / Stage", "Committed Safeguard / Mitigation Control"], mit_rows)

    doc.add_page_break()

    # =========================================================================
    # SECTION 9: SITE INSPECTION PHOTOGRAPHS
    # =========================================================================
    _add_heading(doc, "9. Site Inspection Photographs", level=1)
    if valid_photos:
        doc.add_paragraph(
            f"The following field inspection photographs were captured on {inp.assessment_date.strftime('%d %B %Y')} "
            f"to document existing site character, access sightlines, building envelope, and surrounding land uses."
        )
        add_photo_grid(doc, valid_photos)
    else:
        doc.add_paragraph(
            "Geotagged site photographs documenting the proposed building envelope, driveway access, surrounding "
            "character, and mapped constraint interfaces are to be appended prior to final NSW Planning Portal DA lodgement."
        )

    # =========================================================================
    # SECTION 10: CONCLUSION, DA LODGEMENT CHECKLIST & CERTIFICATION
    # =========================================================================
    _add_heading(doc, "10. Conclusion, NSW Planning Portal DA Checklist & Certification", level=1)
    title_clean = inp.proposal_title.strip()
    prop_phrase = title_clean if title_clean.lower().startswith("proposed ") else f"proposed {title_clean}"
    doc.add_paragraph(
        f"Having regard to Section 4.15 of the Environmental Planning and Assessment Act 1979, Lismore LEP 2012, "
        f"and Lismore DCP 2012, the {prop_phrase} at {inp.site_address} (Lot {inp.lot_number} {inp.plan_label}) "
        f"is permissible, environmentally sustainable, and warrants favourable determination by {inp.lga} subject to standard conditions of consent."
    )

    _add_heading(doc, "10.1 Recommended NSW Planning Portal DA Lodgement Attachments", level=2)
    attach_rows = [
        ["Statement of Environmental Effects (this report)", "Mandatory (EP&A Regs)", "Attached"],
        ["Architectural Site Plan, Floor Plans, Elevations & Sections (1:100 / 1:200)", "Mandatory", "Attach with DA"],
        ["Owner's Consent Form & Estimated Development Cost Summary", "Mandatory", "Attach with DA"],
    ]
    for rep in audit.required_specialist_reports:
        attach_rows.append([rep, "Triggered by Site / Proposal", "Required with DA"])
    _add_grid_table(doc, ["Document / Specialist Report", "Trigger Basis", "Status"], attach_rows)

    p_cert = doc.add_paragraph()
    p_cert.paragraph_format.space_before = Pt(12)
    rc = p_cert.add_run(
        f"Prepared By: {inp.consultant.name} ({inp.consultant.qualification}"
        + (f", Lic. {valid_lic}" if valid_lic else "")
        + f")   |   Date: {inp.assessment_date.strftime('%d %B %Y')}"
    )
    rc.bold = True
    rc.font.color.rgb = NAVY

    doc.save(str(out_docx))
    return out_docx
