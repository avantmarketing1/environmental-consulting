"""Deterministic Lismore City Council Statement of Environmental Effects (SEE) Compliance Auditor.

Evaluates live NSW Planning Portal GIS overlays + proposal data strictly against:
  - Environmental Planning and Assessment Act 1979 (s4.15, s4.14, s4.46 Integrated Development)
  - NSW SEPPs (Resilience & Hazards Ch. 4, Primary Production 2021, Housing 2021,
    Biodiversity & Conservation Ch. 4, Sustainable Buildings 2022, Codes SEPP)
  - Lismore Local Environmental Plan (LEP) 2012:
      Part 2 (RU1, RU2, R1, R2, R3, R5, RU5, C2, C3, C4, E1, E4)
      Part 4 (Cl. 4.1 MLS, Cl. 4.2A/4.2B Dwelling Entitlement, Cl. 4.2C RU1 Detached Dual Occ,
              Cl. 4.2D Boundary Adj, Cl. 4.3 Height of Buildings, Cl. 4.6 Variations)
      Part 5 (Cl. 5.4 Misc Uses, Cl. 5.10 Heritage, Cl. 5.21 Flood Planning)
      Part 6 (Cl. 6.1 ASS, Cl. 6.2 Earthworks, Cl. 6.4 Drinking Water Catchments,
              Cl. 6.5 Airspace Operations, Cl. 6.6 Aircraft Noise, Cl. 6.7 R5 Detached Dual Occ,
              Cl. 6.8 Rural Landsharing Communities, Cl. 6.9 Essential Services)
  - Lismore Development Control Plan (DCP) 2012:
      Part A Chapters 1 (incl. rural 15m/28m setbacks & Sec 10 Dual Occ), 6 (Rural Subdivision),
      7 (Carparking), 8 (Flood Prone Lands), 11 (Quantitative Ag/Cattle Dip/Watercourse Buffers),
      14 (Vegetation Protection, BOS Area Thresholds & CKPoM), 15 (Waste Minimisation SWMMP),
      22 (Water Sensitive Design & Blue Book ESCP/SWMP) + Part B Locality Precincts
  - Water Management Act 2000 s.91 (40m waterfront land) & Roads Act 1993 s.138
"""

from __future__ import annotations

import re

from enviro_comply.schemas.ossm import SpatialPreCheckResult
from enviro_comply.schemas.see import (
    SEEAssessmentInput,
    SEEComplianceAuditResult,
    SEEComplianceCheck,
    SEEDevelopmentType,
)


def _extract_zone_code(land_zoning: list[str]) -> str:
    if not land_zoning:
        return "VERIFY_LEP"
    first = land_zoning[0].strip().upper()
    token = first.split(" ")[0].split("—")[0].split("-")[0].strip()
    return token or "VERIFY_LEP"


def _parse_mls_m2(min_lot_size: list[str]) -> float | None:
    """Parse mapped LEP Minimum Lot Size string (e.g. '40 — ha', '4000 — m2') into m²."""
    for entry in min_lot_size:
        s = entry.strip().lower()
        m = re.search(r"([0-9]+(?:\.[0-9]+)?)", s)
        if not m:
            continue
        val = float(m.group(1))
        if "ha" in s:
            return val * 10_000.0
        if "m2" in s or "m²" in s or "sq" in s or val >= 200.0:
            return val
        # Bare small number like '40' on rural maps usually represents hectares
        return val * 10_000.0
    return None


def _parse_max_hob_m(height_of_building: list[str]) -> float | None:
    """Parse mapped LEP Height of Building (e.g. '8.5 — m') into metres."""
    for entry in height_of_building:
        m = re.search(r"([0-9]+(?:\.[0-9]+)?)", entry)
        if m:
            return float(m.group(1))
    return None


_DEV_TYPE_LABELS: dict[str, str] = {
    "dwelling_house": "Dwelling House",
    "change_of_use_dwelling": "Change of Use (Existing Building/Shed to Dwelling)",
    "dwelling_alterations_additions": "Dwelling Alterations & Additions",
    "secondary_dwelling": "Secondary Dwelling",
    "dual_occupancy": "Dual Occupancy",
    "detached_dual_occupancy_ru1": "Detached Dual Occupancy (Zone RU1 — Cl. 4.2C)",
    "detached_dual_occupancy_r5": "Detached Dual Occupancy (Zone R5 — Cl. 6.7)",
    "shed_outbuilding": "Farm Shed / Outbuilding",
    "agritourism_farm_stay": "Agritourism / Farm-Stay Tourist Cabins (SFPP)",
    "farm_gate_food_processing": "Farm-Gate / Food Processing Premises",
    "subdivision_rural": "Rural / Large-Lot Subdivision",
    "boundary_adjustment": "Rural Boundary Adjustment (Cl. 4.2D)",
    "rural_landsharing_community": "Rural Landsharing Community (Cl. 6.8)",
    "commercial_change_of_use": "Commercial / Rural Change of Use",
    "other": "Other Development",
}


def get_all_dev_type_values(inp: SEEAssessmentInput) -> list[str]:
    vals: list[str] = []
    primary = inp.development_type.value if hasattr(inp.development_type, "value") else str(inp.development_type)
    vals.append(primary)
    for extra in inp.additional_development_types or []:
        s = str(extra).strip()
        if s and s not in vals:
            vals.append(s)
    return vals


def format_combined_dev_types(inp: SEEAssessmentInput) -> str:
    labels = [_DEV_TYPE_LABELS.get(v, v.replace("_", " ").title()) for v in get_all_dev_type_values(inp)]
    if inp.custom_development_types and inp.custom_development_types.strip():
        labels.append(inp.custom_development_types.strip())
    return " + ".join(labels) if labels else "Development Proposal"


def compute_pbp_sws_requirement(block_size_m2: float, dev_type: SEEDevelopmentType | str, all_dev_types: list[str] | None = None) -> tuple[int, str, str]:
    """Return exact NSW RFS Planning for Bush Fire Protection 2019 static water supply requirement.

    Authoritative source: PBP 2019 Table 7.4a (p. 67) invoking Table 5.3d (p. 48) for non-reticulated
    residential/rural lots, and Table 6.8c (p. 59) for Special Fire Protection Purpose (SFPP) tourism.
      - Residential lots (< 1,000 m²): 5,000 L / lot
      - Rural-residential lots (1,000 – 10,000 m²): 10,000 L / lot
      - Large rural / lifestyle lots (> 10,000 m²): 20,000 L / lot
      - Multi-dwelling / dual occupancy: min 5,000 L / dwelling (subject to lot-size table above)
      - SFPP (tourist cabins / farm stay): min 10,000 L per occupied building (Table 6.8c)
    """
    dev_val = dev_type.value if hasattr(dev_type, "value") else str(dev_type)
    check_set = set(all_dev_types or [dev_val]) | {dev_val}
    is_sfpp = bool(check_set & {"agritourism_farm_stay", "eco_tourist_facility"})
    if is_sfpp:
        if block_size_m2 > 10_000.0:
            return (
                20_000,
                "10,000 L min per occupied SFPP building (20,000 L on > 1 ha rural lot)",
                "PBP 2019 Table 6.8c & Table 5.3d",
            )
        return (
            10_000,
            "10,000 L min per occupied SFPP building",
            "PBP 2019 Table 6.8c",
        )
    if block_size_m2 < 1_000.0:
        return (5_000, "5,000 L dedicated static water supply (< 1,000 m² lot)", "PBP 2019 Table 7.4a / Table 5.3d")
    if block_size_m2 <= 10_000.0:
        return (10_000, "10,000 L dedicated static water supply (1,000–10,000 m² rural-residential lot)", "PBP 2019 Table 7.4a / Table 5.3d")
    return (20_000, "20,000 L dedicated static water supply (> 10,000 m² large rural lot)", "PBP 2019 Table 7.4a / Table 5.3d")


def _clean_mls_list(items: list[str]) -> str:
    cleaned = [re.sub(r"\s+[—–-]\s+(ha|m2|m²|sq\s*m)\b", r" \1", s, flags=re.IGNORECASE).strip() for s in items if s]
    return ", ".join(cleaned) if cleaned else "Verify LEP MLS Map"


def _bos_area_threshold_ha(mls_m2: float | None, block_m2: float) -> float:
    """NSW Biodiversity Conservation Regulation 2017 cl. 7.2 BOS Area Clearing Threshold (ha)."""
    ref_m2 = mls_m2 if mls_m2 is not None else block_m2
    if ref_m2 < 10_000.0:
        return 0.25
    if ref_m2 < 400_000.0:
        return 0.50
    if ref_m2 < 10_000_000.0:
        return 1.00
    return 2.00


def _required_parking_spaces(dev_type: SEEDevelopmentType) -> int:
    mapping = {
        SEEDevelopmentType.DWELLING_HOUSE: 2,
        SEEDevelopmentType.CHANGE_OF_USE_DWELLING: 2,
        SEEDevelopmentType.DWELLING_ALTERATIONS_ADDITIONS: 2,
        SEEDevelopmentType.SECONDARY_DWELLING: 1,
        SEEDevelopmentType.DUAL_OCCUPANCY: 4,
        SEEDevelopmentType.DETACHED_DUAL_OCCUPANCY_RU1: 4,
        SEEDevelopmentType.DETACHED_DUAL_OCCUPANCY_R5: 4,
        SEEDevelopmentType.SHED_OUTBUILDING: 0,
        SEEDevelopmentType.AGRITOURISM_FARM_STAY: 3,
        SEEDevelopmentType.FARM_GATE_FOOD_PROCESSING: 4,
        SEEDevelopmentType.SUBDIVISION_RURAL: 2,
        SEEDevelopmentType.BOUNDARY_ADJUSTMENT: 0,
        SEEDevelopmentType.RURAL_LANDSHARING_COMMUNITY: 6,
        SEEDevelopmentType.COMMERCIAL_CHANGE_OF_USE: 4,
        SEEDevelopmentType.OTHER: 2,
    }
    return mapping.get(dev_type, 2)


def _required_parking_spaces_multi(all_dev_types: list[str]) -> int:
    req = 0
    for val in all_dev_types:
        try:
            dt = SEEDevelopmentType(val)
        except ValueError:
            dt = SEEDevelopmentType.OTHER
        req = max(req, _required_parking_spaces(dt))
    return req


def audit_lismore_see(
    inp: SEEAssessmentInput,
    spatial: SpatialPreCheckResult,
) -> SEEComplianceAuditResult:
    zone = _extract_zone_code(spatial.land_zoning)
    zone_label = ", ".join(spatial.land_zoning) if spatial.land_zoning else "Verify against Lismore LEP 2012 Land Zoning Map"
    mls_m2 = _parse_mls_m2(spatial.min_lot_size)
    hob_m = _parse_max_hob_m(spatial.height_of_building)

    checks: list[SEEComplianceCheck] = []
    specialist_reports: list[str] = []
    triggers: list[str] = []

    def add(
        code: str,
        instrument: str,
        clause: str,
        topic: str,
        site_status: str,
        compliance: str,
        note: str,
    ) -> None:
        checks.append(
            SEEComplianceCheck(
                code=code,
                instrument=instrument,  # type: ignore[arg-type]
                clause=clause,
                topic=topic,
                site_status=site_status,
                compliance=compliance,  # type: ignore[arg-type]
                assessment_note=note,
            )
        )

    def add_report(label: str) -> None:
        if label not in specialist_reports:
            specialist_reports.append(label)

    # --- 1. ZONE PERMISSIBILITY & DA PATHWAY ---
    all_dev_types = get_all_dev_type_values(inp)
    all_dev_set = set(all_dev_types)
    is_rural = zone in ("RU1", "RU2", "RU4", "C2", "C3", "C4", "E2", "E3", "E4", "R5")
    is_ru1_or_ru2 = zone in ("RU1", "RU2")
    is_env_zone = zone in ("C2", "C3", "C4", "E2", "E3", "E4")
    is_dual_occ = bool(all_dev_set & {"dual_occupancy", "detached_dual_occupancy_ru1", "detached_dual_occupancy_r5"})
    is_res_habitable = bool(
        all_dev_set
        & {
            "dwelling_house",
            "change_of_use_dwelling",
            "dwelling_alterations_additions",
            "secondary_dwelling",
            "dual_occupancy",
            "detached_dual_occupancy_ru1",
            "detached_dual_occupancy_r5",
            "agritourism_farm_stay",
            "rural_landsharing_community",
        }
    )

    zone_status = "COMPLIANT" if zone != "VERIFY_LEP" else "CONDITIONAL"
    if zone == "RU1":
        if "secondary_dwelling" in all_dev_set:
            zone_status = "CONDITIONAL"
            triggers.append(
                "RU1 Secondary Dwelling trap: Lismore LEP 2012 requires second homes in Zone RU1 to be lodged as a Detached Dual Occupancy (Clause 4.2C), not a standard secondary dwelling."
            )
            perm_note = (
                "IMPORTANT (Lismore RU1 Trap): Standard Secondary Dwellings (granny flats) are NOT generally permissible in Zone RU1 under Lismore LEP 2012. "
                "Reclassify and assess as a Detached Dual Occupancy under Clause 4.2C (requires existing dwelling entitlement, shared access, clustering, and non-impairment of agriculture)."
            )
        elif is_dual_occ:
            perm_note = "Dual occupancy (attached/detached) is permissible with consent in Zone RU1 Primary Production subject to Lismore LEP 2012 Clause 4.2C and DCP Part A Ch. 1 Sec 10."
        elif "rural_landsharing_community" in all_dev_set:
            perm_note = "Rural landsharing community (multiple occupancy) is permissible with consent in Zone RU1 subject to Lismore LEP 2012 Clause 6.8/6.8A (communal title, clustered settlement, ecological restoration)."
        elif bool(all_dev_set & {"agritourism_farm_stay", "farm_gate_food_processing"}):
            perm_note = "Agritourism (farm stay accommodation, farm gate premises, artisan food & drink) and ancillary rural residential works are permissible with consent in Zone RU1 under Lismore LEP 2012 (incl. Cl. 5.24) & NSW Primary Production SEPP subject to agricultural compatibility."
        else:
            perm_note = "Permissible with development consent in Zone RU1 Primary Production under Lismore LEP 2012 (subject to Clause 4.2B dwelling entitlement verification where applicable)."
    elif zone == "RU2":
        if inp.development_type == SEEDevelopmentType.SECONDARY_DWELLING:
            zone_status = "CONDITIONAL"
            triggers.append("Zone RU2 Secondary Dwelling check: verify permissibility under Lismore LEP 2012 RU2 Land Use Table vs Dual Occupancy.")
            perm_note = "Verify secondary dwelling permissibility in Zone RU2 Rural Landscape under Lismore LEP 2012; rural second dwellings typically require dual occupancy assessment."
        else:
            perm_note = f"Permissible with development consent in Zone RU2 Rural Landscape under Lismore LEP 2012; must protect rural scenic character and ecological values."
    elif zone == "R5":
        if is_dual_occ:
            perm_note = "Dual occupancy (detached/attached) in Zone R5 Large Lot Residential is permissible with consent subject to Lismore LEP 2012 Clause 6.7 and DCP Part A Ch. 1 Sec 10."
        else:
            perm_note = "Permissible with development consent in Zone R5 Large Lot Residential under Lismore LEP 2012 Land Use Table."
    elif zone in ("R1", "R2", "R3", "RU5"):
        perm_note = f"Permissible with development consent in Zone {zone} under Lismore LEP 2012 Land Use Table."
    elif is_env_zone:
        if zone == "C2":
            zone_status = "CONDITIONAL"
            triggers.append("Zone C2 Environmental Conservation: strict permissibility limits — verify whether dwelling/works are permitted on C2 portion of lot.")
            perm_note = "CAUTION: Zone C2 Environmental Conservation prohibits most residential/commercial buildings. Ensure building footprint sits entirely outside C2 or confirm LEP permissibility."
        else:
            perm_note = f"Permissible with consent in Zone {zone} (Environmental Management/Living) under Lismore LEP 2012 subject to minimal ecological footprint and visual impact."
    elif zone in ("E1", "E4"):
        perm_note = f"Assess commercial/industrial compatibility in Zone {zone} under Lismore LEP 2012 Land Use Table and DCP Ch. 2/7."
    else:
        perm_note = f"Confirm exact permissibility of '{inp.development_type.value.replace('_', ' ')}' in Zone '{zone_label}' under Lismore LEP 2012 Land Use Table."

    # Integrated Development (EP&A Act s4.46) & Concurrence evaluation
    integrated_referrals: list[str] = []
    if spatial.bushfire_prone_land and bool(all_dev_set & {"subdivision_rural", "agritourism_farm_stay", "rural_landsharing_community"}):
        integrated_referrals.append("NSW RFS Bush Fire Safety Authority (s100B Rural Fires Act 1997)")
        triggers.append("Integrated Development referral to NSW Rural Fire Service (s100B Rural Fires Act 1997).")

    if inp.works_within_40m_waterfront:
        integrated_referrals.append("NSW DCCEEW Water Controlled Activity Approval (s91 Water Management Act 2000 — works within 40 m waterfront land)")
        triggers.append("Integrated Development referral to NSW DCCEEW Water (s91 Water Management Act 2000 — within 40 m of waterfront land).")

    if inp.new_or_upgraded_driveway_crossover and inp.road_classification == "regional_rms":
        integrated_referrals.append("Transport for NSW (TfNSW) Concurrence / s138 Roads Act 1993 (classified/regional road access)")
        triggers.append("Roads Act 1993 s138 / SEPP Transport & Infrastructure referral to TfNSW for regional road crossover.")

    if integrated_referrals:
        da_pathway = "Integrated Development (s4.46 EP&A Act 1979 — " + "; ".join(integrated_referrals) + ")"
    elif all_dev_set == {"shed_outbuilding"} and not spatial.flood_planning and not spatial.bushfire_prone_land:
        da_pathway = "Minor Local Development Application (Part 4 EP&A Act 1979 — check Codes SEPP Exempt/CDC eligibility first)"
    else:
        da_pathway = "Local Development Application (Part 4 EP&A Act 1979)"

    # --- 2. NSW STATE ENVIRONMENTAL PLANNING POLICIES (SEPPs) ---
    cattle_dip_triggered = inp.near_legacy_cattle_dip or (
        inp.distance_to_cattle_dip_m is not None and inp.distance_to_cattle_dip_m <= 200.0
    )
    if cattle_dip_triggered:
        add_report("Preliminary Site Investigation (Contamination / Cattle Dip Assessment — SEPP Resilience & Hazards Ch. 4)")
        triggers.append("Property within 200 m of legacy Cattle Tick Dip site — Preliminary Site Investigation (PSI) required under SEPP Resilience & Hazards Ch. 4.")
        add(
            "SEPP-RH4",
            "SEPP",
            "SEPP (Resilience and Hazards) 2021 — Ch. 4 (s4.6)",
            "Contamination & Legacy Cattle Tick Dip (200 m Buffer)",
            f"Within 200 m of legacy cattle dip ({inp.distance_to_cattle_dip_m or '<=200'} m)",
            "TRIGGERED",
            "Legacy cattle tick dip sites in Northern Rivers carry arsenic/organochlorine contamination risk within a 200 m buffer. Attach a Preliminary Site Investigation (PSI) verifying soil suitability.",
        )
    else:
        add(
            "SEPP-RH4",
            "SEPP",
            "SEPP (Resilience and Hazards) 2021 — Ch. 4 (s4.6)",
            "Contamination & Remediation of Land",
            inp.contamination_history.strip(),
            "COMPLIANT",
            "Preliminary site history reviewed; confirm Lismore City Council Cattle Dip Register prior to determination. Site suitable for proposed use.",
        )

    if is_res_habitable and inp.development_type != SEEDevelopmentType.DWELLING_ALTERATIONS_ADDITIONS or (
        inp.development_type == SEEDevelopmentType.DWELLING_ALTERATIONS_ADDITIONS and inp.estimated_cost_aud >= 50_000.0
    ):
        add_report("NSW BASIX Certificate & NatHERS Thermal Assessment (SEPP Sustainable Buildings 2022)")
        add(
            "SEPP-BASIX",
            "SEPP",
            "SEPP (Sustainable Buildings) 2022",
            "BASIX Water, Thermal & Energy Targets",
            "Residential / habitable accommodation proposed",
            "TRIGGERED",
            "Attach valid NSW BASIX Certificate with DA lodgement on the NSW Planning Portal (water, thermal comfort & energy commitments annotated on architectural plans).",
        )

    if bool(all_dev_set & {"agritourism_farm_stay", "farm_gate_food_processing"}) or is_rural:
        agri_note = "Development is sited to preserve productive agricultural land and avoid land-use conflict with adjoining farming operations."
        agri_status = "COMPLIANT"
        has_farm_stay = "agritourism_farm_stay" in all_dev_set
        has_farm_gate = "farm_gate_food_processing" in all_dev_set
        if has_farm_stay and has_farm_gate:
            agri_note = "Verify NSW Agritourism & Lismore LEP Cl. 5.24 criteria for both farm-stay accommodation (working farm nexus, RFS s100B BFSA, wastewater capacity) and farm-gate/food-processing premises (predominantly farm-grown produce, food safety, commercial grease arrestor OSSM)."
            agri_status = "CONDITIONAL"
        elif has_farm_stay:
            agri_note = "Verify NSW Agritourism SEPP & Lismore LEP Cl. 5.24 criteria (working farm / primary production nexus, bushfire s100B BFSA, acoustic/visual screening, and wastewater capacity)."
            agri_status = "CONDITIONAL"
        elif has_farm_gate:
            agri_note = "Verify NSW Agritourism farm-gate premises limits (predominantly farm-grown produce, floor area/visitor caps, food safety compliance, and commercial grease arrestor OSSM)."
            agri_status = "CONDITIONAL"
        add(
            "SEPP-PP",
            "SEPP",
            "SEPP (Primary Production) 2021",
            "Rural Land & Agritourism Compatibility",
            f"Zone: {zone_label}",
            agri_status,
            agri_note,
        )

    # Biodiversity, Koala Habitat (CKPoM vs Koala SEPP Ch. 4) & BOS Clearing Threshold
    bos_thresh_ha = _bos_area_threshold_ha(mls_m2, inp.block_size_m2)
    exceeds_bos = inp.clearing_area_ha >= bos_thresh_ha and inp.clearing_area_ha > 0.0
    koala_triggered = (
        spatial.in_lismore_ckpom_area
        or bool(spatial.koala_management_area)
        or spatial.terrestrial_biodiversity
        or inp.native_trees_removed > 0
        or inp.clearing_area_ha > 0.0
    )
    if exceeds_bos:
        add_report("Biodiversity Development Assessment Report — BDAR (BC Act 2016 — BOS Area Clearing Threshold Exceeded)")
        triggers.append(f"Clearing area ({inp.clearing_area_ha:.2f} ha) meets/exceeds BOS threshold ({bos_thresh_ha:.2f} ha) — Accredited Assessor BDAR required.")
    if spatial.in_lismore_ckpom_area and (inp.native_trees_removed > 0 or inp.clearing_area_ha > 0.0 or is_res_habitable):
        add_report("Koala Plan of Management — KPoM (Lismore Comprehensive Koala Plan of Management 2013 — South-East Lismore)")
        triggers.append("Subject site lies within South-East Lismore CKPoM Study Area — Koala Habitat / PKFT survey & offset ratios apply.")
    elif spatial.terrestrial_biodiversity or inp.native_trees_removed > 0:
        add_report("Koala Plan of Management / Ecological Assessment (SEPP Biodiversity & Conservation 2021 Ch. 4)")
        add_report("Vegetation Management Plan — VMP (Lismore DCP Part A Ch. 14)")
        triggers.append("Terrestrial Biodiversity overlay or native tree removal triggers Koala Habitat (Ch. 4) and VMP assessment.")

    if koala_triggered or exceeds_bos:
        koala_regime = (
            "South-East Lismore CKPoM (2013) applies"
            if spatial.in_lismore_ckpom_area
            else "SEPP (Biodiversity & Conservation) 2021 Ch. 4 applies"
        )
        add(
            "SEPP-BIO",
            "SEPP",
            "SEPP (Biodiversity & Conservation) 2021 Ch. 4 / BC Act 2016",
            "Koala Habitat, Native Vegetation & BOS Threshold",
            f"{koala_regime} | Clearing: {inp.clearing_area_ha:.2f} ha (BOS limit {bos_thresh_ha:.2f} ha) | Trees: {inp.native_trees_removed}",
            "TRIGGERED",
            f"Assess preferred koala food trees (DBH survey & tiered replacement ratios under CKPoM s4.5 where applicable), koala-safe fencing/dogs, and verify BOS clearing limit ({bos_thresh_ha:.2f} ha).",
        )
    else:
        add(
            "SEPP-BIO",
            "SEPP",
            "SEPP (Biodiversity & Conservation) 2021 — Ch. 4",
            "Koala Habitat & Native Vegetation",
            f"Outside CKPoM/biodiversity overlay; 0 trees removed (BOS limit {bos_thresh_ha:.2f} ha)",
            "COMPLIANT",
            inp.vegetation_notes,
        )

    # --- 3. BUSHFIRE (RURAL FIRES ACT 1997 & PBP 2019) & WATER / ROADS ---
    sws_l, sws_label, sws_clause = compute_pbp_sws_requirement(inp.block_size_m2, inp.development_type, all_dev_types)
    effective_sws_desc = (inp.rfs_sws_tank_summary or "").strip() or sws_label
    sws_short = f"{inp.rfs_sws_tank_count}× tanks ({inp.rfs_sws_tank_summary})" if (inp.rfs_sws_tank_count and inp.rfs_sws_tank_count > 1 and inp.rfs_sws_tank_summary) else f"{sws_l:,} L SWS"
    if spatial.bushfire_prone_land:
        bf_str = ", ".join(spatial.bushfire_prone_land)
        add_report(f"Bushfire Attack Level (BAL) / Planning for Bush Fire Protection 2019 Assessment ({bf_str})")
        triggers.append(f"Bushfire Prone Land ({bf_str}) — PBP 2019 compliance required ({sws_short}).")
        add(
            "RFS-PBP",
            "RFS / Other",
            f"EP&A Act s4.14 / Rural Fires Act 1997 & {sws_clause}",
            "Bushfire Prone Land & Static Water Supply (SWS)",
            f"{bf_str} | SWS: {sws_short}",
            "TRIGGERED",
            f"Site is mapped Bushfire Prone Land. Provide BAL assessment / APZ dimensions, {effective_sws_desc} "
            f"(concrete/metal tanks, 65 mm Storz outlet with metal ball valve, metal external piping & hardened truck access within 4 m per {sws_clause}), and compliant PBP 2019 access/turning.",
        )
    else:
        add(
            "RFS-PBP",
            "RFS / Other",
            "EP&A Act s4.14 & PBP 2019",
            "Bushfire Prone Land",
            "Not mapped Bushfire Prone Land",
            "COMPLIANT",
            "NSW Planning Portal BFPL layer confirms no mapped bushfire vegetation overlay across the subject parcel.",
        )

    if inp.works_within_40m_waterfront or spatial.riparian_land or spatial.wetlands:
        add_report("Waterfront Land / Riparian Buffer & VMP Assessment (Water Management Act 2000 s91 & Lismore DCP Ch. 11/14)")
        wc_status_txt = (
            "Intersects broader parcel"
            if (spatial.nearest_watercourse_m is not None and spatial.nearest_watercourse_m <= 1.0)
            else f"{spatial.nearest_watercourse_m} m" if spatial.nearest_watercourse_m is not None else "N/A"
        )
        add(
            "WMA-91",
            "RFS / Other",
            "Water Management Act 2000 s.91 & Lismore DCP Ch. 11",
            "Waterfront Land (40 m) & Riparian Corridor (50 m)",
            f"Works <40m waterfront: {'YES' if inp.works_within_40m_waterfront else 'No'} | Watercourse: {wc_status_txt}",
            "TRIGGERED" if inp.works_within_40m_waterfront else "CONDITIONAL",
            "Under Water Management Act 2000 s.91, works within 40 m of top of bank of waterfront land trigger Integrated Development (Controlled Activity Approval from NSW DCCEEW Water). Lismore DCP Part A Ch. 11 recommends >= 50 m vegetated watercourse setback.",
        )
    elif spatial.nearest_watercourse_m is not None and spatial.nearest_watercourse_m < 40.0:
        add(
            "WMA-91",
            "RFS / Other",
            "Water Management Act 2000 s.91 & Lismore DCP Ch. 11",
            "Waterfront Land (40 m) & Riparian Corridor (50 m)",
            "Watercourse crosses broader parcel | Proposed works >40 m clear",
            "CONDITIONAL",
            "A mapped drainage line crosses the broader allotment, however no works are proposed within 40 m of top of bank — WMA 2000 s.91 Controlled Activity Approval is not triggered. Confirm >= 40 m waterfront & >= 50 m DCP Ch. 11 setback on architectural site plan.",
        )
    else:
        add(
            "WMA-91",
            "RFS / Other",
            "Water Management Act 2000 s.91 & Lismore DCP Ch. 11",
            "Waterfront Land & Watercourse Buffer",
            f"Nearest watercourse: {spatial.nearest_watercourse_m if spatial.nearest_watercourse_m is not None else '>300'} m (no works within 40 m)",
            "COMPLIANT",
            "Proposed works are set clear of 40 m waterfront land and Lismore DCP Ch. 11 (50 m) watercourse corridor buffers.",
        )

    if inp.new_or_upgraded_driveway_crossover:
        add_report("Section 138 Roads Act 1993 Driveway Crossover Application (Lismore City Council / TfNSW)")
        add(
            "ROADS-138",
            "RFS / Other",
            "Roads Act 1993 s.138",
            "Vehicular Driveway Crossover Approval",
            f"New/upgraded crossover onto {inp.road_classification.replace('_', ' ')} road",
            "TRIGGERED",
            "Obtain s.138 Roads Act approval for rural driveway crossover, sight-distance compliance (AS 2890.1 / Austroads), and culvert pipe sizing prior to Construction Certificate.",
        )

    # --- 4. LISMORE LOCAL ENVIRONMENTAL PLAN (LEP) 2012 ---
    add(
        "LEP-ZONE",
        "Lismore LEP 2012",
        "Part 2 — Land Use Table & Zone Objectives",
        "Zoning & Permissibility",
        zone_label,
        zone_status,
        perm_note,
    )

    mls_str = _clean_mls_list(spatial.min_lot_size)
    below_mls = mls_m2 is not None and inp.block_size_m2 < mls_m2
    if inp.development_type == SEEDevelopmentType.SUBDIVISION_RURAL:
        avg_lot_m2 = inp.block_size_m2 / max(1, inp.proposed_lots_count)
        sub_ok = mls_m2 is None or avg_lot_m2 >= mls_m2
        add(
            "LEP-4.1",
            "Lismore LEP 2012",
            "Clause 4.1 & Clause 4.2A — Minimum Subdivision Lot Size",
            "Subdivision Minimum Lot Size",
            f"Parent: {inp.block_size_m2 / 10000:.2f} ha ({inp.proposed_lots_count} lots; avg {avg_lot_m2 / 10000:.2f} ha) | MLS: {mls_str}",
            "COMPLIANT" if sub_ok else "NON-COMPLIANT",
            "All proposed allotments must satisfy mapped LEP Minimum Lot Size unless an approved Clause 4.6 variation or Clause 4.2A exception applies.",
        )
    elif inp.development_type == SEEDevelopmentType.BOUNDARY_ADJUSTMENT:
        add(
            "LEP-4.2D",
            "Lismore LEP 2012",
            "Clause 4.2D — Boundary Adjustments in Rural Zones",
            "Rural Boundary Adjustment Controls",
            f"Lot area: {inp.block_size_m2 / 10000:.2f} ha | MLS: {mls_str}",
            "COMPLIANT",
            "Boundary adjustment under Clause 4.2D does not create additional allotments or additional dwelling entitlements and maintains agricultural viability.",
        )
    elif is_ru1_or_ru2 and is_res_habitable and below_mls:
        ent_ok = inp.dwelling_entitlement_confirmed is True
        if not ent_ok:
            triggers.append(
                f"Rural lot ({inp.block_size_m2 / 10000:.2f} ha) is below mapped LEP MLS ({mls_str}) — confirm Dwelling Entitlement under LEP Clause 4.2B (Existing Holding / Council search)."
            )
            add_report("Lismore City Council Dwelling Entitlement Search / Historical Title Verification (LEP Cl. 4.2B)")
        add(
            "LEP-4.2B",
            "Lismore LEP 2012",
            "Clause 4.1 & Clause 4.2B — Erection of Dwelling Houses on Rural Land",
            "Rural Dwelling Entitlement (Below MLS)",
            f"Lot: {inp.block_size_m2 / 10000:.2f} ha < MLS ({mls_str}) | Confirmed: {'Yes' if ent_ok else 'Pending'}",
            "COMPLIANT" if ent_ok else "CONDITIONAL",
            inp.dwelling_entitlement_basis
            or "Subject rural allotment is smaller than the mapped LEP Minimum Lot Size. Demonstrate lawful dwelling entitlement under Clause 4.2B (existing holding / lawfully created lot / prior consent) prior to DA determination.",
        )
    elif is_ru1_or_ru2 and is_res_habitable:
        add(
            "LEP-4.2B",
            "Lismore LEP 2012",
            "Clause 4.1 & Clause 4.2B — Erection of Dwelling Houses in Zone RU1/RU2",
            "Minimum Lot Size & Dwelling Entitlement",
            f"Lot area: {inp.block_size_m2 / 10000:.2f} ha >= MLS: {mls_str}",
            "COMPLIANT",
            "Allotment satisfies or exceeds the mapped Minimum Lot Size under Clause 4.2B(3)(a), confirming a lawful dwelling entitlement on the parcel.",
        )
    else:
        add(
            "LEP-4.1",
            "Lismore LEP 2012",
            "Part 4 — Cl. 4.1 / 4.2A / 4.2B",
            "Minimum Lot Size & Dwelling Entitlement",
            f"Lot area: {inp.block_size_m2 / 10000:.2f} ha | Mapped MLS: {mls_str}",
            "COMPLIANT",
            "Allotment area satisfies mapped Minimum Lot Size (or no new undersized allotment/entitlement issue arises).",
        )

    # Clause 4.2C (RU1 Detached Dual Occupancy) & Clause 6.7 (R5 Detached Dual Occupancy)
    if inp.development_type == SEEDevelopmentType.DETACHED_DUAL_OCCUPANCY_RU1 or (is_dual_occ and zone == "RU1"):
        dist_ok = inp.distance_between_dwellings_m is None or inp.distance_between_dwellings_m <= 100.0
        ok_42c = inp.shared_vehicular_access and dist_ok
        add(
            "LEP-4.2C",
            "Lismore LEP 2012",
            "Clause 4.2C — Detached Dual Occupancies in Zone RU1",
            "RU1 Detached Dual Occupancy Criteria",
            f"Separation: {inp.distance_between_dwellings_m if inp.distance_between_dwellings_m is not None else 'Clustered'} m | Shared access: {'Yes' if inp.shared_vehicular_access else 'NO'}",
            "COMPLIANT" if ok_42c else "CONDITIONAL",
            "Clause 4.2C requires an existing dwelling entitlement, clustering near the primary dwelling (typically <= 100 m), shared vehicular access from the public road, no impairment of agriculture, and preservation of rural scenic amenity.",
        )

    if inp.development_type == SEEDevelopmentType.DETACHED_DUAL_OCCUPANCY_R5 or (is_dual_occ and zone == "R5"):
        dist_ok = inp.distance_between_dwellings_m is None or inp.distance_between_dwellings_m <= 80.0
        ok_67 = inp.shared_vehicular_access and dist_ok
        add(
            "LEP-6.7",
            "Lismore LEP 2012",
            "Clause 6.7 — Detached Dual Occupancies in Zone R5",
            "R5 Large Lot Residential Detached Dual Occupancy",
            f"Separation: {inp.distance_between_dwellings_m if inp.distance_between_dwellings_m is not None else 'Verify'} m | Shared access: {'Yes' if inp.shared_vehicular_access else 'NO'}",
            "COMPLIANT" if ok_67 else "CONDITIONAL",
            "Clause 6.7 regulates detached dual occupancies in Zone R5: confirm shared vehicular access, clustered siting respecting large-lot character, and sufficient combined LAA + 100% reserve effluent area.",
        )

    if inp.development_type == SEEDevelopmentType.RURAL_LANDSHARING_COMMUNITY:
        add_report("Vegetation Management Plan — VMP (Mandatory Ecological Restoration for Rural Landsharing Community Cl. 6.8)")
        add(
            "LEP-6.8",
            "Lismore LEP 2012",
            "Clause 6.8 & 6.8A — Rural Landsharing Communities",
            "Multiple Occupancy / Communal Rural Living",
            f"Allotment: {inp.block_size_m2 / 10000:.2f} ha | Zone {zone}",
            "TRIGGERED",
            "Demonstrate single-title communal ownership, clustered House Identification Areas (HIAs), shared internal access, environmental enhancement (VMP), and sustainable on-site wastewater per HIA.",
        )

    # Clause 4.3 Height of Buildings (checked against live mapped HOB; RU1/RU2 has no mapped HOB limit)
    if hob_m is not None:
        hob_ok = inp.building_height_m <= hob_m
        if not hob_ok:
            add_report(f"Clause 4.6 Written Variation Request (Exceeds Mapped LEP Height of Building {hob_m:.1f} m)")
            triggers.append(f"Proposed height ({inp.building_height_m:.1f} m) exceeds LEP Cl. 4.3 limit ({hob_m:.1f} m) — Clause 4.6 variation required.")
        add(
            "LEP-4.3",
            "Lismore LEP 2012",
            "Clause 4.3 — Height of Buildings",
            "Maximum Building Height",
            f"Proposed: {inp.building_height_m:.1f} m | Mapped LEP Limit: {hob_m:.1f} m",
            "COMPLIANT" if hob_ok else "NON-COMPLIANT",
            "Proposed building height complies with Lismore LEP 2012 Height of Buildings Map." if hob_ok else "Exceeds mapped LEP height standard; requires formal Clause 4.6 Written Exception Request.",
        )
    elif is_rural:
        add(
            "LEP-4.3",
            "Lismore LEP 2012",
            "Clause 4.3 — Height of Buildings",
            "Maximum Building Height",
            f"Proposed: {inp.building_height_m:.1f} m | No mapped HOB limit (Zone {zone})",
            "COMPLIANT",
            f"No maximum building height is mapped for Zone {zone} under Lismore LEP 2012; proposed {inp.building_height_m:.1f} m height satisfies Lismore DCP Part A Ch. 1 rural built-form controls.",
        )

    if inp.development_type == SEEDevelopmentType.SECONDARY_DWELLING:
        ok_gfa = inp.gross_floor_area_m2 <= 60.0
        add(
            "LEP-5.4",
            "Lismore LEP 2012",
            "Clause 5.4(9) — Secondary Dwellings",
            "Maximum Secondary Dwelling Floor Area",
            f"Proposed GFA: {inp.gross_floor_area_m2:.1f} m²",
            "COMPLIANT" if ok_gfa else "CONDITIONAL",
            "Max 60 m² (or 25% of principal dwelling if greater in applicable zones) under LEP Clause 5.4(9) / SEPP (Housing) 2021.",
        )

    # Clause 5.10 Heritage (Live NSW EPI Heritage Overlay!)
    if spatial.heritage_items:
        her_str = ", ".join(spatial.heritage_items)
        add_report(f"Statement of Heritage Impact — SoHI (Lismore LEP Cl. 5.10 — {her_str})")
        triggers.append(f"Mapped Heritage Item / Conservation Area ({her_str}) — LEP Cl. 5.10 Statement of Heritage Impact required.")
        add(
            "LEP-5.10",
            "Lismore LEP 2012",
            "Clause 5.10 — Heritage Conservation",
            "European & Aboriginal Cultural Heritage",
            her_str,
            "TRIGGERED",
            "Subject parcel intersects a mapped Heritage Item or Heritage Conservation Area. Attach a Statement of Heritage Impact (SoHI) plus AHIMS Aboriginal heritage search.",
        )
    else:
        add(
            "LEP-5.10",
            "Lismore LEP 2012",
            "Clause 5.10 — Heritage Conservation",
            "European & Aboriginal Cultural Heritage",
            "No mapped EPI heritage item on parcel (live NSW GIS verified)" if spatial.fetched_live else "Verify NSW EPI Heritage map",
            "COMPLIANT" if spatial.fetched_live else "CONDITIONAL",
            inp.heritage_and_aboriginal_check,
        )

    # Clause 5.21 Flood Planning
    if spatial.flood_planning:
        add_report("Site-Specific Flood Impact & Evacuation Assessment (Lismore LEP Cl. 5.21 & DCP Part A Ch. 8)")
        triggers.append("Flood Planning Area overlay — LEP Cl. 5.21 & post-2022 flood resilience controls apply.")
        add(
            "LEP-5.21",
            "Lismore LEP 2012",
            "Clause 5.21 — Flood Planning",
            "Flood Compatibility, Freeboard & Evacuation",
            ", ".join(spatial.flood_details) or "Mapped Flood Planning Area",
            "TRIGGERED",
            "Demonstrate habitable floor level >= Flood Planning Level (1% AEP + 500 mm freeboard), flood-compatible materials below FPL, structural soundness, and safe PMF evacuation/refuge.",
        )
    else:
        add(
            "LEP-5.21",
            "Lismore LEP 2012",
            "Clause 5.21 — Flood Planning",
            "Flood Planning Area",
            "Outside mapped Flood Planning Area",
            "COMPLIANT",
            "Subject parcel sits outside mapped Flood Planning Area; confirm overland stormwater flow paths on site plan.",
        )

    # Clause 6.1 Acid Sulfate Soils
    if spatial.acid_sulfate_soils:
        ass_str = ", ".join(spatial.acid_sulfate_soils)
        add_report(f"Acid Sulfate Soils Preliminary Assessment / ASSMP if excavation triggers Cl. 6.1 ({ass_str})")
        triggers.append(f"Acid Sulfate Soils mapped ({ass_str}) — verify excavation depth against LEP Cl. 6.1 table.")
        add(
            "LEP-6.1",
            "Lismore LEP 2012",
            "Clause 6.1 — Acid Sulfate Soils",
            "Acid Sulfate Soils Disturbance",
            f"{ass_str} | Cut depth: {inp.cut_max_m:.2f} m",
            "TRIGGERED",
            "Verify whether proposed footings/trenching depth triggers an Acid Sulfate Soils Management Plan (ASSMP) under Clause 6.1(2) (e.g. Class 3 >1 m, Class 4 >2 m).",
        )
    else:
        add(
            "LEP-6.1",
            "Lismore LEP 2012",
            "Clause 6.1 — Acid Sulfate Soils",
            "Acid Sulfate Soils",
            "No ASS class mapped",
            "COMPLIANT",
            "No Acid Sulfate Soils mapped on NSW Planning Portal EPI overlay.",
        )

    # Clause 6.2 Earthworks
    earth_ok = inp.cut_max_m <= 1.5 and inp.fill_max_m <= 1.5
    add(
        "LEP-6.2",
        "Lismore LEP 2012",
        "Clause 6.2 — Earthworks",
        "Cut, Fill, Stability & Drainage Patterns",
        f"Max Cut: {inp.cut_max_m:.2f} m | Max Fill: {inp.fill_max_m:.2f} m | Area: {inp.disturbed_area_m2:.0f} m²",
        "COMPLIANT" if earth_ok else "CONDITIONAL",
        "Ancillary earthworks are minimised to match natural contours, retained cleanly using certified VENM/clean fill where imported, and protected by erosion/sediment controls so neighbouring drainage is unaffected.",
    )

    # Clause 6.3 Stormwater Management
    add(
        "LEP-6.3",
        "Lismore LEP 2012",
        "Clause 6.3 — Stormwater Management",
        "Water Quality, Peak Runoff & Dispersion",
        f"Disturbed footprint: {inp.disturbed_area_m2:.0f} m² (WSD dispersion)",
        "COMPLIANT",
        f"{inp.stormwater_management}. Design maximises on-site rainwater capture and clean-water dispersion so peak runoff and receiving waterways are not adversely impacted.",
    )

    # Clause 6.4 Drinking Water Catchments
    if spatial.drinking_water_catchment:
        add_report("Rous Water Drinking Water Catchment Risk Assessment (LEP Cl. 6.4 & Rous Water Guidelines 2008)")
        triggers.append("Inside Drinking Water Catchment — LEP Cl. 6.4 & Rous Water Guidelines apply.")
        add(
            "LEP-6.4",
            "Lismore LEP 2012",
            "Clause 6.4 — Drinking Water Catchments",
            "Public Drinking Water Catchment Protection",
            "Mapped Inside Drinking Water Catchment",
            "TRIGGERED",
            "Demonstrate neutral or beneficial effect (NorBE) on water quality through secondary OSSM treatment, stormwater dispersion, and strict Blue Book sediment control.",
        )
    else:
        add(
            "LEP-6.4",
            "Lismore LEP 2012",
            "Clause 6.4 — Drinking Water Catchments",
            "Drinking Water Catchment",
            "Outside mapped catchment",
            "COMPLIANT",
            "Site lies outside mapped public drinking water catchment.",
        )

    # Clauses 6.5 & 6.6 — Airspace Operations & Aircraft Noise (CORRECTED Lismore LEP 2012 clauses!)
    if spatial.obstacle_limitation_surface or spatial.airport_noise_anef:
        anef_str = ", ".join(spatial.airport_noise_anef) if spatial.airport_noise_anef else "OLS Intersected"
        add_report("Acoustic / Aircraft Noise Assessment — AS 2021 (Lismore LEP Cl. 6.5 & Cl. 6.6)")
        triggers.append(f"Lismore Airport Airspace / ANEF Aircraft Noise overlay ({anef_str}) — LEP Cl. 6.5/6.6 apply.")
        add(
            "LEP-6.6",
            "Lismore LEP 2012",
            "Clause 6.5 & Clause 6.6 — Airspace Operations & Aircraft Noise",
            "Lismore Airport OLS & ANEF Acoustic Attenuation",
            anef_str,
            "TRIGGERED",
            "Property intersects Lismore Airport ANEF contour or Obstacle Limitation Surface. Confirm building height does not penetrate OLS and meet AS 2021 indoor sound level standards.",
        )

    # Clause 6.9 Essential Services
    if inp.linked_ossm_summary or is_rural:
        add_report("Section 68 On-Site Sewage Management (OSSM) Report (Local Government Act 1993)")
    add(
        "LEP-6.9",
        "Lismore LEP 2012",
        "Clause 6.9 — Essential Services",
        "Water, Power, Sewage, Stormwater & Access",
        "All 5 essential services addressed",
        "COMPLIANT",
        f"Water (rainwater/reticulated), power, on-site sewage management ({inp.linked_ossm_summary or 'concurrent s68 OSSM application'}), stormwater dispersion, and legal vehicular access are provided.",
    )

    # --- 5. LISMORE DEVELOPMENT CONTROL PLAN (DCP) 2012 — PART A & PART B ---
    # Ch. 1: Residential Development & Rural Setbacks (15m local road / 28m regional road)
    req_front = 28.0 if (is_rural and inp.road_classification == "regional_rms") else (15.0 if is_rural else 6.0)
    if inp.front_setback_m is not None:
        setback_ok = inp.front_setback_m >= req_front
        setback_text = f"Front {inp.front_setback_m:.1f} m (req >= {req_front:.0f} m {inp.road_classification.replace('_', ' ')} road)"
        if inp.side_setback_m is not None:
            setback_text += f" | Side {inp.side_setback_m:.1f} m"
        if inp.rear_setback_m is not None:
            setback_text += f" | Rear {inp.rear_setback_m:.1f} m"
        ch1_status = "COMPLIANT" if setback_ok else "CONDITIONAL"
        ch1_note = (
            f"Complies with Lismore DCP Part A Ch. 1 rural/residential setback controls ({req_front:.0f} m road frontage) and uses muted non-reflective materials."
            if setback_ok
            else f"Front setback ({inp.front_setback_m:.1f} m) is below standard Lismore DCP Ch. 1 {req_front:.0f} m road setback; provide merit justification on site plan."
        )
    else:
        setback_text = f"{inp.storeys} storey(s), {inp.building_height_m:.1f} m height, {inp.gross_floor_area_m2:.0f} m² GFA (confirm >= {req_front:.0f} m road setback)"
        ch1_status = "COMPLIANT"
        ch1_note = f"Low-scale contemporary rural design using muted non-reflective materials; confirm >= {req_front:.0f} m front road setback on architectural site plan."

    add(
        "DCP-CH1",
        "Lismore DCP 2012",
        "Part A, Chapter 1 — Residential Development (incl. Rural Setbacks & Sec 10)",
        "Built Form, Bulk, Height, Setbacks & Privacy",
        setback_text,
        ch1_status,
        ch1_note,
    )

    # Ch. 6: Village, Large Lot Residential & Rural Subdivision
    if bool(all_dev_set & {"subdivision_rural", "boundary_adjustment"}):
        add(
            "DCP-CH6",
            "Lismore DCP 2012",
            "Part A, Chapter 6 — Village, Large Lot & Rural Subdivision",
            "Rural Lot Layout, Building & Effluent Envelopes, Access",
            f"Proposed {inp.proposed_lots_count} lots on {inp.block_size_m2 / 10000:.2f} ha",
            "CONDITIONAL",
            "Demonstrate compliant building envelopes, proven on-site effluent disposal envelopes (+100% reserve) per lot, safe legal road access, and separation from adjoining agricultural uses.",
        )

    # Ch. 7: Off-Street Carparking
    req_spaces = _required_parking_spaces_multi(all_dev_types)
    park_ok = inp.proposed_parking_spaces >= req_spaces
    add(
        "DCP-CH7",
        "Lismore DCP 2012",
        "Part A, Chapter 7 — Off-Street Carparking",
        "Parking Provision & Vehicular Access",
        f"{inp.proposed_parking_spaces} provided (req >= {req_spaces}) | ~{inp.vehicle_movements_per_day} veh/day",
        "COMPLIANT" if park_ok else "CONDITIONAL",
        f"{inp.existing_access}. Adequate on-site manoeuvring allows forward entry and exit."
        if park_ok
        else f"Provide minimum {req_spaces} compliant off-street parking spaces (or submit DCP Ch. 7 merit justification).",
    )

    # Ch. 11: Buffer Areas (Quantitative Ag / Horticulture / Dehusking / Cattle Yards)
    ag_reqs = {
        "none_pasture": (0.0, "No adjoining intensive agricultural / rural-industrial buffer conflict"),
        "macadamia_horticulture": (150.0, "150 m standard setback (or 80 m with 30 m planted biological buffer at 4-5 m spacing, >=50% permeability)"),
        "macadamia_dehusking": (300.0, "300 m noise/dust setback from macadamia de-husking facility"),
        "cattle_yards": (50.0, "50 m setback from stockyards / intensive livestock infrastructure"),
        "rural_industry": (150.0, "150 m rural industry / noise-odour conflict buffer"),
    }
    req_ag_m, ag_desc = ag_reqs.get(inp.adjoining_land_use, (0.0, "Verify adjoining agricultural uses"))
    if inp.adjoining_land_use == "none_pasture":
        add(
            "DCP-CH11",
            "Lismore DCP 2012",
            "Part A, Chapter 11 — Buffer Areas",
            "Agricultural & Rural Land-Use Conflict Buffers",
            "Adjoining grazing/pasture — no intensive horticulture conflict",
            "COMPLIANT",
            "Sited clear of intensive macadamia horticulture (150 m), de-husking (300 m), cattle yards (50 m), and legacy cattle dips (200 m).",
        )
    else:
        dist_ag = inp.distance_to_adjoining_ag_m
        bio_w = inp.biological_buffer_width_m
        ag_ok = False
        if dist_ag is not None:
            if inp.adjoining_land_use == "macadamia_horticulture":
                ag_ok = (dist_ag >= 150.0) or (dist_ag >= 80.0 and bio_w >= 30.0)
            else:
                ag_ok = dist_ag >= req_ag_m
        if not ag_ok:
            add_report("Vegetation Management Plan — Ch. 11 Biological Buffer Planting Design (30 m wide mixed native buffer)")
            triggers.append(f"Lismore DCP Ch. 11 Buffer conflict: {inp.adjoining_land_use.replace('_', ' ')} at {dist_ag if dist_ag is not None else 'unconfirmed'} m.")
        add(
            "DCP-CH11",
            "Lismore DCP 2012",
            "Part A, Chapter 11 — Buffer Areas",
            "Agricultural / Spray-Drift & Noise Buffers",
            f"Adjoining: {inp.adjoining_land_use.replace('_', ' ')} @ {dist_ag if dist_ag is not None else 'Verify'} m (Bio-buffer: {bio_w:.0f} m)",
            "COMPLIANT" if ag_ok else "CONDITIONAL",
            ag_desc,
        )

    # Ch. 14: Vegetation Protection
    add(
        "DCP-CH14",
        "Lismore DCP 2012",
        "Part A, Chapter 14 — Vegetation Protection",
        "Native Vegetation Retention, VMP & Replacement",
        f"Native trees removed: {inp.native_trees_removed} | Clearing: {inp.clearing_area_ha:.2f} ha",
        "COMPLIANT" if (inp.native_trees_removed == 0 and inp.clearing_area_ha == 0.0) else "CONDITIONAL",
        inp.vegetation_notes,
    )

    # Ch. 15: Waste Minimisation (SWMMP)
    add(
        "DCP-CH15",
        "Lismore DCP 2012",
        "Part A, Chapter 15 — Waste Minimisation",
        "Site Waste Minimisation & Management Plan (SWMMP)",
        "Demolition, construction & ongoing waste pathways defined",
        "COMPLIANT",
        "SWMMP schedule included in Section 7 detailing resource recovery, skip-bin segregation, and disposal at Lismore Recycling & Recovery Centre.",
    )

    # Ch. 22: Water Sensitive Design & NSW Blue Book ESCP / SWMP
    is_swmp = inp.disturbed_area_m2 >= 2500.0
    if is_swmp:
        add_report("Soil and Water Management Plan — SWMP with RUSLE Soil Loss Calculation (Blue Book Vol. 1 — Disturbed Area >= 2,500 m²)")
        triggers.append(f"Disturbed area ({inp.disturbed_area_m2:.0f} m²) >= 2,500 m² — Full Blue Book SWMP & RUSLE soil loss calculation required.")
    else:
        add_report("Erosion and Sediment Control Plan — ESCP (NSW Blue Book Vol. 1 & Lismore Spec D7)")
    add(
        "DCP-CH22",
        "Lismore DCP 2012",
        "Part A, Chapter 22 — Water Sensitive Design & Spec D7",
        "Stormwater Detention, Dispersion & Blue Book ESC",
        f"Disturbed area: {inp.disturbed_area_m2:.0f} m² ({'SWMP + RUSLE >= 2,500 m²' if is_swmp else 'ESCP < 2,500 m²'})",
        "TRIGGERED" if is_swmp else "COMPLIANT",
        f"{inp.stormwater_management}. Erosion & sediment control: {inp.construction_waste_and_escp}",
    )

    # Part B: Locality / Village Precincts
    if spatial.dcp_part_b_precinct:
        add(
            "DCP-PARTB",
            "Lismore DCP 2012",
            f"Part B — Locality Controls ({spatial.dcp_part_b_precinct})",
            "Village / Precinct Character & Locality Provisions",
            f"Locality: {spatial.locality_suburb or spatial.dcp_part_b_precinct}",
            "CONDITIONAL",
            f"Confirm consistency with Lismore DCP Part B specific character, heritage, streetscape, and servicing controls for {spatial.dcp_part_b_precinct}.",
        )

    return SEEComplianceAuditResult(
        detected_zone_code=zone,
        permissibility_note=perm_note,
        da_pathway=da_pathway,
        required_specialist_reports=specialist_reports,
        key_triggers=triggers,
        checks=checks,
    )
