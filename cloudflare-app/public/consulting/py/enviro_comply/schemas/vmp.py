"""Pydantic schemas for Vegetation Management Plans (VMP) — Lismore DCP Part A Ch. 14, Ch. 11 & Big Scrub."""

from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field

from enviro_comply.schemas.ossm import ConsultantDetails


class VMPZoneInput(BaseModel):
    zone_id: str = Field(default="MZ1")
    zone_name: str = Field(default="Riparian & Subtropical Rainforest Revegetation Zone")
    zone_type: Literal[
        "big_scrub_regen",
        "riparian_50m_buffer",
        "ch11_agricultural_bio_buffer",
        "koala_offset_planting",
        "apz_exclusion",
    ] = "riparian_50m_buffer"
    area_m2: float = Field(default=600.0, gt=0.0)
    planting_spacing_m: float = Field(default=2.0, ge=1.0, le=6.0)
    existing_weed_cover_pct: float = Field(default=35.0, ge=0.0, le=100.0)
    primary_weeds: list[str] = Field(
        default_factory=lambda: ["Camphor Laurel (Cinnamomum camphora)", "Lantana (Lantana camara)", "Small-leaf Privet (Ligustrum sinense)"]
    )
    notes: str = ""


class VMPCustomNarratives(BaseModel):
    executive_summary: Optional[str] = None
    site_vegetation_and_weed_context: Optional[str] = None
    restoration_and_planting_methodology: Optional[str] = None
    maintenance_and_monitoring_framework: Optional[str] = None
    source_documents_summary: Optional[str] = None
    ai_model_used: Optional[str] = None


class VMPAssessmentInput(BaseModel):
    project_ref: str = "FTF-VMP-001"
    assessment_date: date = Field(default_factory=date.today)
    applicant_name: str
    site_address: str
    lot_number: str
    plan_label: str
    lga: str = "Lismore City Council"
    block_size_m2: float = Field(default=10000.0, gt=0.0)
    proposal_title: str = "Vegetation Management Plan — Native Restoration & Weed Control"

    trigger_basis: Literal[
        "dcp_ch14_clearing_offset",
        "dcp_ch11_biological_buffer",
        "riparian_corridor_restoration",
        "lep_6_8_rural_landsharing",
        "kpom_koala_offset",
    ] = "dcp_ch14_clearing_offset"
    maintenance_years: int = Field(default=5, ge=3, le=10)
    linked_kpom_offset_trees: int = Field(default=0, ge=0)
    bushfire_apz_present: bool = False
    apz_distance_m: float = Field(default=0.0, ge=0.0)
    stock_exclusion_fencing_m: float = Field(default=0.0, ge=0.0)
    zones: list[VMPZoneInput] = Field(
        default_factory=lambda: [
            VMPZoneInput(
                zone_id="MZ1",
                zone_name="Assisted Big Scrub / Riparian Revegetation Zone",
                zone_type="riparian_50m_buffer",
                area_m2=600.0,
                planting_spacing_m=2.0,
            )
        ]
    )

    custom_narratives: Optional[VMPCustomNarratives] = None
    consultant: ConsultantDetails = Field(
        default_factory=lambda: ConsultantDetails(
            name="Field To Forest Environmental Consulting",
            qualification="B.App.Sci. (Natural Resource Management)",
            company="Field To Forest",
            email="consulting@fieldtoforestfarm.com.au",
            postal_address="Lismore NSW 2480",
        )
    )


class VMPZonePlan(BaseModel):
    zone_id: str
    zone_name: str
    zone_type: str
    area_m2: float
    planting_spacing_m: float
    total_stems: int
    canopy_stems: int
    midstorey_stems: int
    understorey_stems: int
    mulch_m3: float
    recommended_species: list[str]
    weed_control_prescription: str


class VMPMaintenanceMilestone(BaseModel):
    stage: str
    timeframe: str
    tasks: str
    kpi_target: str


class VMPAuditResult(BaseModel):
    total_managed_area_m2: float
    total_managed_area_ha: float
    total_tubestock_stems: int
    total_mulch_m3: float
    zone_plans: list[VMPZonePlan] = Field(default_factory=list)
    weed_matrix: list[dict[str, str]] = Field(default_factory=list)
    maintenance_schedule: list[VMPMaintenanceMilestone] = Field(default_factory=list)
    apz_compliance_note: str
    flags: list[str] = Field(default_factory=list)
