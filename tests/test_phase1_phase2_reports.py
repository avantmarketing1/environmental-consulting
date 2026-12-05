"""Comprehensive tests covering Phase 1 statutory fixes & Phase 2 specialist report engines (SECP, VMP, KPoM, RFI)."""

from datetime import date
from pathlib import Path

import docx

from enviro_comply.engine.compliance_rules import audit_lismore_compliance
from enviro_comply.engine.kpom_rules import audit_lismore_kpom
from enviro_comply.engine.lismore_model import run_lismore_wastewater_model
from enviro_comply.engine.secp_rules import audit_lismore_secp
from enviro_comply.engine.see_rules import audit_lismore_see
from enviro_comply.engine.vmp_rules import audit_lismore_vmp
from enviro_comply.report.kpom_docx_builder import build_kpom_docx_report
from enviro_comply.report.rfi_docx_builder import build_rfi_docx_report
from enviro_comply.report.secp_docx_builder import build_secp_docx_report
from enviro_comply.report.vmp_docx_builder import build_vmp_docx_report
from enviro_comply.schemas.kpom import KPoMAssessmentInput, KoalaTreeRecord
from enviro_comply.schemas.ossm import (
    BoreholeHorizon,
    BoreholeLog,
    ConsultantDetails,
    SiteAssessmentInput,
    SiteEvaluationFieldData,
    SpatialPreCheckResult,
    TreatmentSystemType,
)
from enviro_comply.schemas.rfi import RFIResponseInput, RFIResponseItem
from enviro_comply.schemas.secp import SECPAssessmentInput
from enviro_comply.schemas.see import SEEAssessmentInput, SEEDevelopmentType
from enviro_comply.schemas.vmp import VMPAssessmentInput, VMPZoneInput


def _full_text(docx_path: Path) -> str:
    d = docx.Document(str(docx_path))
    return "\n".join(p.text for p in d.paragraphs) + "\n" + "\n".join(
        cell.text for tbl in d.tables for row in tbl.rows for cell in row.cells
    )


def test_see_statutory_fixes_no_clause_6_6_riparian_bug():
    spatial = SpatialPreCheckResult(
        lot_id_string="12//DP755712",
        fetched_live=True,
        parcel_area_m2=80_000.0,  # 8 ha < 40 ha MLS -> triggers Cl. 4.2B!
        parcel_area_ha=8.0,
        locality_suburb="Tregeagle",
        in_lismore_ckpom_area=True,
        dcp_part_b_precinct="Part B — Dunoon Village",
        land_zoning=["RU1 — Primary Production"],
        min_lot_size=["40 — ha"],
        height_of_building=["8.5 — m"],
        heritage_items=["I104 — Local Heritage Item"],
        nearest_watercourse_m=25.0,
    )
    inp = SEEAssessmentInput(
        applicant_name="Jane Citizen",
        site_address="55 Sample Rd, Tregeagle NSW 2480",
        lot_number="12",
        plan_label="DP755712",
        block_size_m2=80_000.0,
        development_type=SEEDevelopmentType.SECONDARY_DWELLING,
        building_height_m=9.2,  # Exceeds 8.5 m mapped HOB!
        front_setback_m=10.0,  # Below 15 m rural road setback!
        adjoining_land_use="macadamia_horticulture",
        distance_to_adjoining_ag_m=100.0,  # Below 150m without 30m bio-buffer!
        near_legacy_cattle_dip=True,
        works_within_40m_waterfront=True,
        new_or_upgraded_driveway_crossover=True,
        disturbed_area_m2=3000.0,  # >= 2,500 m² triggers SWMP!
    )
    audit = audit_lismore_see(inp, spatial)

    # Confirm Cl. 6.6 is NEVER cited for Riparian Land!
    assert not any("Riparian" in c.clause and "6.6" in c.clause for c in audit.checks)
    assert any(c.code == "WMA-91" and c.compliance == "TRIGGERED" for c in audit.checks)
    assert any(c.code == "LEP-4.2B" and c.compliance == "CONDITIONAL" for c in audit.checks)
    assert any(c.code == "LEP-4.3" and c.compliance == "NON-COMPLIANT" for c in audit.checks)
    assert any(c.code == "LEP-5.10" and c.compliance == "TRIGGERED" for c in audit.checks)
    assert any(c.code == "SEPP-RH4" and c.compliance == "TRIGGERED" for c in audit.checks)
    assert any(c.code == "DCP-CH1" and c.compliance == "CONDITIONAL" for c in audit.checks)
    assert any(c.code == "DCP-CH11" and c.compliance == "CONDITIONAL" for c in audit.checks)
    assert any(c.code == "DCP-CH15" for c in audit.checks)
    assert any(c.code == "DCP-PARTB" for c in audit.checks)
    assert "Integrated Development" in audit.da_pathway
    assert "RU1 Secondary Dwelling trap" in " ".join(audit.key_triggers)


def test_ossm_composting_toilet_upgrade_and_rous_water():
    spatial = SpatialPreCheckResult(
        lot_id_string="5//DP123456",
        fetched_live=True,
        drinking_water_catchment=True,
    )
    inp = SiteAssessmentInput(
        applicant_name="Eco Farm Owner",
        site_address="88 Ridge Rd, Dunoon NSW 2480",
        lot_number="5",
        plan_label="DP123456",
        block_size_m2=20_000.0,
        bedrooms=3,
        treatment_system=TreatmentSystemType.COMPOSTING_TOILET_GREYWATER,
        composting_toilet_model="Clivus Multrum CM14",
        composting_accreditation_ref="NSW Health Accredited #CT-102",
        composting_humus_burial_setback_m=55.0,
        is_existing_system_upgrade=True,
        existing_s68_approval_ref="OSSM-2012/044",
        existing_tank_capacity_l=1800,
        existing_laa_area_m2=15.0,
        morand_code="wo",
        soil_texture_id=6,
        site_eval=SiteEvaluationFieldData(
            assessment_date=date(2026, 6, 1),
            slope_pct=6.0,
            aspect="North",
            dist_perennial_watercourse_m=120.0,
            dist_gully_m=45.0,
            dist_property_boundary_m=20.0,
            septic_to_dwelling_m=5.0,
        ),
        boreholes=[
            BoreholeLog(borehole_id="BH1", horizons=[BoreholeHorizon(horizon="B", depth_top_mm=0, depth_bottom_mm=1050, classification="Clay loam", structure_moist="strong", colour="Red", dispersive_class=2, ph=6.2)]),
            BoreholeLog(borehole_id="BH2", horizons=[BoreholeHorizon(horizon="B", depth_top_mm=0, depth_bottom_mm=1050, classification="Clay loam", structure_moist="strong", colour="Red", dispersive_class=2, ph=6.2)]),
        ],
        consultant=ConsultantDetails(name="Luke Coyle", email="hello@fieldtoforestfarm.com.au"),
    )
    model = run_lismore_wastewater_model(inp)
    # Greywater only (toilet excluded automatically!) => significantly lower daily flow than 4 * 120 = 480 L/d
    assert model.total_flow_ld < 400.0
    assert model.reed_bed_required_m2 > 0.0
    audit = audit_lismore_compliance(inp, spatial, model)
    assert any(c.code == "COMP-ACCRED" and c.status == "PASS" for c in audit.checks)
    assert any(c.code == "COMP-BURIAL" and c.status == "PASS" for c in audit.checks)
    assert any(c.code == "ROUS-TRT" and c.status == "PASS" for c in audit.checks)
    assert any(c.code == "UPG-LAA" for c in audit.checks)


def test_secp_vmp_kpom_rfi_engines_and_docx_builds(tmp_path: Path):
    spatial = SpatialPreCheckResult(
        lot_id_string="15//DP747641",
        fetched_live=True,
        locality_suburb="Tregeagle",
        in_lismore_ckpom_area=True,
        drinking_water_catchment=True,
        bushfire_prone_land=["Category 1"],
    )

    # 1. SECP (SWMP >= 2,500 m² + RUSLE + Sediment Basin)
    secp_in = SECPAssessmentInput(
        applicant_name="Luke Coyle",
        site_address="273 Koonorigan Rd, Koonorigan NSW 2480",
        lot_number="15",
        plan_label="DP747641",
        disturbed_area_m2=4000.0,
        slope_pct=12.0,
        slope_length_m=60.0,
        morand_code="ge",
        emerson_dispersive_class=3,
    )
    secp_audit = audit_lismore_secp(secp_in, spatial)
    assert "SWMP" in secp_audit.plan_tier
    assert secp_audit.soil_hydrologic_type == "Type D (Dispersive)"
    assert secp_audit.requires_sediment_basin is True
    assert secp_audit.basin_total_volume_m3 > 0.0
    secp_docx = build_secp_docx_report(secp_in, spatial, secp_audit, tmp_path / "secp.docx")
    assert secp_docx.exists() and "SOIL AND WATER MANAGEMENT PLAN" in _full_text(secp_docx)

    # 2. KPoM (South-East Lismore CKPoM + tiered DBH offsets)
    kpom_in = KPoMAssessmentInput(
        applicant_name="Luke Coyle",
        site_address="10 Tregeagle Rd, Tregeagle NSW 2480",
        lot_number="15",
        plan_label="DP747641",
        trees=[
            KoalaTreeRecord(tree_id="T1", species="Eucalyptus tereticornis (Forest Red Gum)", dbh_mm=450, action="Remove", koala_evidence="Scratches"),
            KoalaTreeRecord(tree_id="T2", species="Eucalyptus microcorys (Tallowwood)", dbh_mm=240, action="Remove"),
            KoalaTreeRecord(tree_id="T3", species="Eucalyptus robusta (Swamp Mahogany)", dbh_mm=510, action="Retain"),
        ],
    )
    kpom_audit = audit_lismore_kpom(kpom_in, spatial)
    assert kpom_audit.in_se_lismore_ckpom is True
    assert kpom_audit.total_replacement_trees_required == 10  # 6 (450mm) + 4 (240mm)
    kpom_docx = build_kpom_docx_report(kpom_in, spatial, kpom_audit, tmp_path / "kpom.docx")
    assert kpom_docx.exists() and "KOALA PLAN OF MANAGEMENT" in _full_text(kpom_docx)

    # 3. VMP (with linked KPoM offsets & Ch. 11 Bio-Buffer)
    vmp_in = VMPAssessmentInput(
        applicant_name="Luke Coyle",
        site_address="10 Tregeagle Rd, Tregeagle NSW 2480",
        lot_number="15",
        plan_label="DP747641",
        linked_kpom_offset_trees=kpom_audit.total_replacement_trees_required,
        bushfire_apz_present=True,
        apz_distance_m=25.0,
        zones=[
            VMPZoneInput(zone_id="MZ1", zone_name="Ch. 11 Ag Bio-Buffer", zone_type="ch11_agricultural_bio_buffer", area_m2=900.0, planting_spacing_m=4.0),
            VMPZoneInput(zone_id="MZ2", zone_name="Koala Offset Zone", zone_type="koala_offset_planting", area_m2=200.0, planting_spacing_m=4.0),
        ],
    )
    vmp_audit = audit_lismore_vmp(vmp_in, spatial)
    assert vmp_audit.total_tubestock_stems >= 60
    vmp_docx = build_vmp_docx_report(vmp_in, spatial, vmp_audit, tmp_path / "vmp.docx")
    assert vmp_docx.exists() and "VEGETATION MANAGEMENT PLAN" in _full_text(vmp_docx)

    # 4. Council RFI Response Letter
    rfi_in = RFIResponseInput(
        applicant_name="Luke Coyle",
        site_address="10 Tregeagle Rd, Tregeagle NSW 2480",
        lot_number="15",
        plan_label="DP747641",
        council_da_ref="DA2026/0182",
        items=[
            RFIResponseItem(
                item_number="1",
                council_topic="Dwelling Entitlement (Cl. 4.2B)",
                statutory_clause="Lismore LEP 2012 Cl. 4.2B",
                council_request="Provide evidence of existing holding / dwelling entitlement.",
                consultant_response="Historical Parish/DP search attached confirming lawful creation prior to 1969.",
                supporting_attachment="Appendix A — Historical Title Search",
            )
        ],
        attached_documents=["Revised SEE (Rev B)", "Blue Book SWMP (Rev A)"],
    )
    rfi_docx = build_rfi_docx_report(rfi_in, tmp_path / "rfi.docx")
    assert rfi_docx.exists() and "RESPONSE TO COUNCIL REQUEST FOR INFORMATION" in _full_text(rfi_docx)
