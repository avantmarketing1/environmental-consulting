"""Pydantic schemas for Soil & Erosion Control Plans (ESCP / SWMP) — NSW Blue Book Vol. 1 & Lismore Spec D7."""

from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field

from enviro_comply.schemas.ossm import ConsultantDetails


class SECPCustomNarratives(BaseModel):
    executive_summary: Optional[str] = None
    site_soils_and_drainage_context: Optional[str] = None
    erosion_and_sediment_strategy: Optional[str] = None
    inspection_and_stabilisation_notes: Optional[str] = None
    source_documents_summary: Optional[str] = None
    ai_model_used: Optional[str] = None


class SECPAssessmentInput(BaseModel):
    project_ref: str = "FTF-SECP-001"
    assessment_date: date = Field(default_factory=date.today)
    applicant_name: str
    site_address: str
    lot_number: str
    plan_label: str
    lga: str = "Lismore City Council"
    block_size_m2: float = Field(default=10000.0, gt=0.0)
    proposal_title: str = "Proposed Rural Residential Works — Soil & Erosion Control Plan"

    # Disturbance & Topographic / Soil Parameters (Synced from SEE & OSSM!)
    disturbed_area_m2: float = Field(default=600.0, gt=0.0)
    slope_pct: float = Field(default=7.0, ge=0.0, le=60.0)
    slope_length_m: float = Field(default=40.0, ge=5.0, le=500.0)
    cut_max_m: float = Field(default=0.8, ge=0.0)
    fill_max_m: float = Field(default=0.6, ge=0.0)
    construction_duration_months: int = Field(default=6, ge=1, le=36)
    morand_code: str = Field(default="co")
    soil_texture_label: str = Field(default="Red Ferrosol / Strongly Structured Clay Loam")
    emerson_dispersive_class: int = Field(default=2, ge=1, le=4)
    rainfall_erosivity_r: float = Field(
        default=5200.0,
        ge=1000.0,
        le=9000.0,
        description="Blue Book Appendix B Rainfall Erosivity R-factor (Lismore/Alstonville typically 4,500–6,000)",
    )
    soil_erodibility_k: Optional[float] = Field(default=None, ge=0.005, le=0.08)
    cover_factor_c: float = Field(default=1.0, ge=0.05, le=1.0)
    practice_factor_p: float = Field(default=1.3, ge=0.5, le=1.5)
    receiving_waterway: str = Field(default="Local unnamed ephemeral drainage line / Wilsons River catchment")
    distance_to_waterway_m: Optional[float] = Field(default=60.0, ge=0.0)

    # Site Controls Selected
    include_stabilised_access: bool = True
    include_sediment_fence: bool = True
    include_diversion_bund: bool = True
    include_stockpile_bunding: bool = True
    include_concrete_washout: bool = True
    include_dust_suppression: bool = True
    notes: str = ""

    custom_narratives: Optional[SECPCustomNarratives] = None
    consultant: ConsultantDetails = Field(
        default_factory=lambda: ConsultantDetails(
            name="Field To Forest Environmental Consulting",
            qualification="B.App.Sci. (Natural Resource Management)",
            company="Field To Forest",
            email="consulting@fieldtoforestfarm.com.au",
            postal_address="Lismore NSW 2480",
        )
    )


class SECPControlMeasure(BaseModel):
    code: str
    control_name: str
    blue_book_ref: str
    timing: str
    specification: str
    maintenance_trigger: str


class SECPAuditResult(BaseModel):
    plan_tier: Literal["ESCP (< 2,500 m²)", "SWMP (>= 2,500 m² — RUSLE Required)"]
    soil_hydrologic_type: Literal["Type C (Coarse)", "Type F (Fine)", "Type D (Dispersive)"]
    rusle_r: float
    rusle_k: float
    rusle_ls: float
    rusle_p: float
    rusle_c: float
    soil_loss_t_ha_yr: float
    soil_loss_m3_yr: float
    erosion_hazard_class: Literal["Very Low", "Low", "Moderate", "High", "Very High"]
    requires_sediment_basin: bool
    basin_settling_zone_m3: float = 0.0
    basin_storage_zone_m3: float = 0.0
    basin_total_volume_m3: float = 0.0
    gypsum_flocculation_required: bool = False
    sediment_fence_max_spacing_m: float
    stabilisation_window_days: int
    controls: list[SECPControlMeasure] = Field(default_factory=list)
    flags: list[str] = Field(default_factory=list)
