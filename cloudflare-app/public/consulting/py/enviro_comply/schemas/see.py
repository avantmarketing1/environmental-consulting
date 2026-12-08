"""Pydantic schemas for Lismore City Council Statement of Environmental Effects (SEE) reports.

Aligned with Environmental Planning and Assessment Act 1979 (s4.15), Lismore Local Environmental Plan (LEP) 2012,
Lismore Development Control Plan (DCP) 2012 (Part A), and relevant NSW SEPPs.
"""

from __future__ import annotations

from datetime import date
from enum import Enum
from typing import Literal, Optional

from pydantic import BaseModel, Field

from enviro_comply.schemas.ossm import ConsultantDetails


class SEEDevelopmentType(str, Enum):
    DWELLING_HOUSE = "dwelling_house"
    CHANGE_OF_USE_DWELLING = "change_of_use_dwelling"
    DWELLING_ALTERATIONS_ADDITIONS = "dwelling_alterations_additions"
    SECONDARY_DWELLING = "secondary_dwelling"
    DUAL_OCCUPANCY = "dual_occupancy"
    DETACHED_DUAL_OCCUPANCY_RU1 = "detached_dual_occupancy_ru1"
    DETACHED_DUAL_OCCUPANCY_R5 = "detached_dual_occupancy_r5"
    SHED_OUTBUILDING = "shed_outbuilding"
    AGRITOURISM_FARM_STAY = "agritourism_farm_stay"
    FARM_GATE_FOOD_PROCESSING = "farm_gate_food_processing"
    SUBDIVISION_RURAL = "subdivision_rural"
    BOUNDARY_ADJUSTMENT = "boundary_adjustment"
    RURAL_LANDSHARING_COMMUNITY = "rural_landsharing_community"
    COMMERCIAL_CHANGE_OF_USE = "commercial_change_of_use"
    OTHER = "other"


class SEECustomNarratives(BaseModel):
    executive_summary: Optional[str] = None
    site_and_locality_context: Optional[str] = None
    proposal_details_narrative: Optional[str] = None
    statutory_zone_justification: Optional[str] = None
    environmental_impacts_and_mitigation: Optional[str] = None
    site_suitability_and_public_interest: Optional[str] = None
    source_documents_summary: Optional[str] = None
    ai_model_used: Optional[str] = None


class SEEAssessmentInput(BaseModel):
    project_ref: str = "FTF-SEE-001"
    assessment_date: date = Field(default_factory=date.today)
    applicant_name: str
    site_address: str
    lot_number: str
    plan_label: str
    lga: str = "Lismore City Council"
    block_size_m2: float = Field(default=10000.0, gt=0.0)

    # Proposal specifics
    development_type: SEEDevelopmentType = SEEDevelopmentType.DWELLING_HOUSE
    additional_development_types: list[str] = Field(default_factory=list)
    custom_development_types: Optional[str] = None
    proposal_title: str = "Proposed Rural Residential / Ancillary Development"
    proposal_summary: str = ""
    estimated_cost_aud: float = Field(default=350000.0, ge=0.0)
    gross_floor_area_m2: float = Field(default=180.0, ge=0.0)
    building_height_m: float = Field(default=5.8, ge=0.0)
    storeys: int = Field(default=1, ge=1, le=5)
    materials_and_colours: str = "Colorbond corrugated metal roof (muted woodland tones), timber/fibre-cement cladding, aluminium glazing"
    existing_use_and_structures: str = "Rural allotment with existing farm access track, pasture cover, and scattered native vegetation"

    # Earthworks & Vegetation
    cut_max_m: float = Field(default=0.8, ge=0.0)
    fill_max_m: float = Field(default=0.6, ge=0.0)
    disturbed_area_m2: float = Field(default=450.0, ge=0.0)
    clearing_area_ha: float = Field(default=0.0, ge=0.0)
    native_trees_removed: int = Field(default=0, ge=0)
    vegetation_notes: str = "Sited in cleared pasture area avoiding remnant native vegetation and Koala feed trees"

    # Setbacks, Dual Occupancy & Dwelling Entitlement (Lismore LEP Cl. 4.2B/4.2C/6.7 & DCP Ch. 1)
    front_setback_m: Optional[float] = Field(default=None, ge=0.0)
    side_setback_m: Optional[float] = Field(default=None, ge=0.0)
    rear_setback_m: Optional[float] = Field(default=None, ge=0.0)
    road_classification: Literal["local", "regional_rms"] = "local"
    distance_between_dwellings_m: Optional[float] = Field(default=None, ge=0.0)
    shared_vehicular_access: bool = True
    dwelling_entitlement_confirmed: Optional[bool] = None
    dwelling_entitlement_basis: Optional[str] = None
    proposed_lots_count: int = Field(default=2, ge=1)

    # DCP Ch. 11 Buffer Areas (Agricultural, Cattle Dip & Watercourses) & Integrated Dev Triggers
    adjoining_land_use: Literal[
        "none_pasture",
        "macadamia_horticulture",
        "macadamia_dehusking",
        "cattle_yards",
        "rural_industry",
    ] = "none_pasture"
    distance_to_adjoining_ag_m: Optional[float] = Field(default=None, ge=0.0)
    biological_buffer_width_m: float = Field(default=0.0, ge=0.0)
    near_legacy_cattle_dip: bool = False
    distance_to_cattle_dip_m: Optional[float] = Field(default=None, ge=0.0)
    works_within_40m_waterfront: bool = False
    new_or_upgraded_driveway_crossover: bool = False

    # DCP Ch. 15 Site Waste Minimisation & Management Plan (SWMMP)
    swmmp_demolition_waste: str = "No significant demolition proposed; any minor green waste chipped/mulched on site."
    swmmp_construction_waste: str = "Segregated on-site skip bins for timber offcuts, scrap metal, cardboard, and concrete; lawful disposal at Lismore Recycling & Recovery Centre (Wyrallah Rd)."
    swmmp_ongoing_waste: str = "Lismore City Council 3-bin kerbside/rural collection (or transfer station drop-off) plus on-site organic composting."

    # Access, Parking & Operations
    existing_access: str = "Existing rural vehicular crossover onto sealed/formed public road with compliant sightlines"
    proposed_parking_spaces: int = Field(default=2, ge=0)
    vehicle_movements_per_day: int = Field(default=6, ge=0)
    operating_hours: Optional[str] = None
    staff_or_guests_max: Optional[str] = None

    # Services, Hazards & Amenity
    water_supply_method: str = "On-site rainwater harvesting tanks (minimum 45,000 L domestic + dedicated PBP 2019 static firefighting reserve per Table 5.3d: 10,000 L on 0.1–1.0 ha lots / 20,000 L on > 1.0 ha rural lots, with 65 mm Storz outlet)"
    electricity_and_comms: str = "Connection to existing rural electricity supply / off-grid solar battery system and wireless telecommunications"
    stormwater_management: str = "Roof water captured to rainwater tanks with overflow directed via level spreader to grassed dispersion swale (zero increase in peak runoff)"
    wastewater_management_summary: str = "On-site Sewage Management System (OSSM) subject to concurrent Section 68 Local Government Act 1993 approval"
    construction_waste_and_escp: str = "Silt fences downslope of all earthworks, stabilised site entry, skip bin waste segregation (recyclables/timber/general), and prompt grass stabilisation"
    neighbour_amenity_notes: str = "Generous rural setbacks ensure zero overshadowing, zero acoustic nuisance, and retention of rural visual character"
    heritage_and_aboriginal_check: str = "No mapped heritage items on site; standard unexpected finds protocol adopted for all earthworks"
    contamination_history: str = "No known historical cattle dip sites, underground fuel storage, or contaminating industrial uses observed on site; verify Council cattle dip register"

    # Optional OSSM cross-reference, multi-tank RFS summary & AI narratives
    rfs_sws_tank_count: Optional[int] = None
    rfs_sws_tank_summary: Optional[str] = None
    linked_ossm_summary: Optional[str] = None
    custom_narratives: Optional[SEECustomNarratives] = None
    consultant: ConsultantDetails = Field(
        default_factory=lambda: ConsultantDetails(
            name="Field To Forest Environmental Consulting",
            qualification="B.App.Sci. (Natural Resource Management)",
            licence_number=None,
            company="Field To Forest",
            email="consulting@fieldtoforestfarm.com.au",
            postal_address="Lismore NSW 2480",
        )
    )


class SEEComplianceCheck(BaseModel):
    code: str
    instrument: Literal["EP&A Act 1979", "SEPP", "Lismore LEP 2012", "Lismore DCP 2012", "RFS / Other"]
    clause: str
    topic: str
    site_status: str
    compliance: Literal["COMPLIANT", "CONDITIONAL", "TRIGGERED", "NON-COMPLIANT", "N/A"]
    assessment_note: str


class SEEComplianceAuditResult(BaseModel):
    detected_zone_code: str
    permissibility_note: str
    da_pathway: str
    required_specialist_reports: list[str] = Field(default_factory=list)
    key_triggers: list[str] = Field(default_factory=list)
    checks: list[SEEComplianceCheck] = Field(default_factory=list)
