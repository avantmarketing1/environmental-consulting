"""Pydantic schemas for Koala Plans of Management (KPoM) — Lismore CKPoM (2013) & SEPP Biodiversity Ch. 4."""

from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field

from enviro_comply.schemas.ossm import ConsultantDetails


class KoalaTreeRecord(BaseModel):
    tree_id: str = Field(default="T1")
    species: str = Field(default="Eucalyptus tereticornis (Forest Red Gum)")
    is_preferred_food_tree: bool = True
    dbh_mm: int = Field(default=320, ge=20, le=3000)
    height_m: float = Field(default=16.0, ge=1.0, le=70.0)
    health: Literal["Good", "Fair", "Declining", "Dead/Stag"] = "Good"
    koala_evidence: Literal["None", "Scratches", "Scats", "Visual Sighting"] = "None"
    action: Literal["Retain", "Remove"] = "Retain"
    notes: str = ""


class KPoMCustomNarratives(BaseModel):
    executive_summary: Optional[str] = None
    site_habitat_and_pkft_assessment: Optional[str] = None
    impact_minimisation_and_offset_strategy: Optional[str] = None
    koala_safe_site_management: Optional[str] = None
    source_documents_summary: Optional[str] = None
    ai_model_used: Optional[str] = None


class KPoMAssessmentInput(BaseModel):
    project_ref: str = "FTF-KPOM-001"
    assessment_date: date = Field(default_factory=date.today)
    applicant_name: str
    site_address: str
    lot_number: str
    plan_label: str
    lga: str = "Lismore City Council"
    block_size_m2: float = Field(default=10000.0, gt=0.0)
    proposal_title: str = "Koala Plan of Management & Preferred Food Tree Assessment"

    # Statutory pathway & survey data
    in_se_lismore_ckpom_override: Optional[bool] = None
    contiguous_native_veg_ha: float = Field(default=0.5, ge=0.0)
    habitat_quality_class: Literal["Primary Koala Habitat", "Secondary Koala Habitat", "Scattered Paddock Trees", "Cleared / Non-Habitat"] = "Secondary Koala Habitat"
    historic_koala_records_within_2_5km: bool = True
    trees: list[KoalaTreeRecord] = Field(
        default_factory=lambda: [
            KoalaTreeRecord(tree_id="T1", species="Eucalyptus tereticornis (Forest Red Gum)", dbh_mm=450, action="Retain"),
            KoalaTreeRecord(tree_id="T2", species="Eucalyptus microcorys (Tallowwood)", dbh_mm=280, action="Retain"),
        ]
    )

    # Koala-safe site design commitments
    koala_friendly_fencing: bool = True
    dog_containment_committed: bool = True
    swimming_pool_proposed: bool = False
    driveway_speed_limit_20kph: bool = True
    spotter_catcher_committed: bool = True
    alternative_habitat_enhancement_m2: float = Field(default=0.0, ge=0.0)

    custom_narratives: Optional[KPoMCustomNarratives] = None
    consultant: ConsultantDetails = Field(
        default_factory=lambda: ConsultantDetails(
            name="Field To Forest Environmental Consulting",
            qualification="B.App.Sci. (Natural Resource Management)",
            company="Field To Forest",
            email="consulting@fieldtoforestfarm.com.au",
            postal_address="Lismore NSW 2480",
        )
    )


class KPoMOffsetRow(BaseModel):
    tree_id: str
    species: str
    dbh_mm: int
    size_class: str
    replacement_ratio: int
    replacement_trees_required: int


class KPoMAuditResult(BaseModel):
    statutory_pathway: str
    in_se_lismore_ckpom: bool
    impact_classification: Literal["Zero PKFT Removal (Avoidance Achieved)", "Small Impact Development (CKPoM s4.5 Offsets)", "Major Impact / Tier 2 KPoM Required"]
    total_pkfts_surveyed: int
    pkfts_retained: int
    pkfts_removed: int
    mature_pkfts_removed_gt200mm: int
    koala_evidence_detected: bool
    total_replacement_trees_required: int
    offset_planting_area_m2: float
    offset_breakdown: list[KPoMOffsetRow] = Field(default_factory=list)
    mitigation_conditions: list[dict[str, str]] = Field(default_factory=list)
    flags: list[str] = Field(default_factory=list)
