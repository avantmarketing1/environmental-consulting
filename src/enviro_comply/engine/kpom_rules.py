"""Deterministic Koala Plan of Management (KPoM) Engine — Lismore CKPoM (2013) & Koala SEPP 2021 Ch. 4.

Determines:
  - Statutory pathway (South-East Lismore CKPoM 2013 vs SEPP Biodiversity & Conservation 2021 Ch. 4)
  - Preferred Koala Food Tree (PKFT) survey counts & mature tree (> 200 mm DBH) removal flagging
  - Tiered CKPoM s4.5 replacement ratio calculation by DBH size class
  - Koala-safe site design conditions (fencing, domestic dogs, pools, driveway speed, spotter-catcher)
"""

from __future__ import annotations

from enviro_comply.schemas.kpom import (
    KPoMAssessmentInput,
    KPoMAuditResult,
    KPoMOffsetRow,
)
from enviro_comply.schemas.ossm import SpatialPreCheckResult


def _ckpom_replacement_tier(dbh_mm: int) -> tuple[str, int]:
    """Lismore CKPoM Section 4.5 tiered replacement ratios accounting for maturity lag & survival."""
    if dbh_mm < 200:
        return ("Small / Juvenile (< 200 mm DBH)", 2)
    if dbh_mm < 400:
        return ("Medium / Mature (200–399 mm DBH)", 4)
    if dbh_mm < 600:
        return ("Large Mature (400–599 mm DBH)", 6)
    return ("Significant / Hollow-Bearing (>= 600 mm DBH)", 10)


def audit_lismore_kpom(
    inp: KPoMAssessmentInput,
    spatial: SpatialPreCheckResult | None = None,
) -> KPoMAuditResult:
    in_ckpom = (
        bool(inp.in_se_lismore_ckpom_override)
        if inp.in_se_lismore_ckpom_override is not None
        else bool(spatial and spatial.in_lismore_ckpom_area)
    )

    if in_ckpom:
        pathway = "Lismore Comprehensive Koala Plan of Management (CKPoM 2013 — South-East Lismore)"
    elif inp.block_size_m2 >= 10_000.0 or inp.contiguous_native_veg_ha >= 1.0:
        pathway = "SEPP (Biodiversity and Conservation) 2021 — Chapter 4 (Koala Habitat Protection 2021)"
    else:
        pathway = "Lismore DCP Part A Ch. 14 & Precautionary Koala Habitat Assessment (Lot < 1 ha outside CKPoM)"

    pkfts = [t for t in inp.trees if t.is_preferred_food_tree]
    retained = [t for t in pkfts if t.action == "Retain"]
    removed = [t for t in pkfts if t.action == "Remove"]
    mature_removed = [t for t in removed if t.dbh_mm >= 200]
    evidence_detected = any(t.koala_evidence != "None" for t in inp.trees)

    offset_rows: list[KPoMOffsetRow] = []
    total_replacements = 0
    for t in removed:
        size_lbl, ratio = _ckpom_replacement_tier(t.dbh_mm)
        offset_rows.append(
            KPoMOffsetRow(
                tree_id=t.tree_id,
                species=t.species,
                dbh_mm=t.dbh_mm,
                size_class=size_lbl,
                replacement_ratio=ratio,
                replacement_trees_required=ratio,
            )
        )
        total_replacements += ratio

    # Standard PKFT offset planting spacing ~4 m x 4 m (16 m²/tree) for open koala woodland canopy
    offset_area_m2 = round(total_replacements * 16.0, 1)

    if len(removed) == 0:
        impact_class = "Zero PKFT Removal (Avoidance Achieved)"
    elif len(removed) <= 5 and len(mature_removed) <= 3:
        impact_class = "Small Impact Development (CKPoM s4.5 Offsets)"
    else:
        impact_class = "Major Impact / Tier 2 KPoM Required"

    mitigations: list[dict[str, str]] = [
        {
            "measure": "Koala-Friendly Boundary & Internal Fencing",
            "status": "COMMITTED" if inp.koala_friendly_fencing else "ACTION REQUIRED",
            "detail": "All new rural/residential fencing must maintain a >= 300 mm bottom clearance (or use plain wire / post-and-rail with climbable timber posts); NO barbed wire on bottom strands.",
        },
        {
            "measure": "Domestic Dog Exclusion & Night Containment",
            "status": "COMMITTED" if inp.dog_containment_committed else "ACTION REQUIRED",
            "detail": "Domestic dogs restricted to a designated koala-exclusion house yard and securely contained indoors/kennelled between dusk and dawn.",
        },
        {
            "measure": "Driveway Traffic Calming & Koala Signage",
            "status": "COMMITTED" if inp.driveway_speed_limit_20kph else "RECOMMENDED",
            "detail": "Enforce <= 20 km/h internal rural driveway speed limit with high-visibility koala awareness signage at entry.",
        },
        {
            "measure": "Pre-Clearing Fauna Spotter-Catcher Protocol",
            "status": "COMMITTED" if inp.spotter_catcher_committed else "MANDATORY IF CLEARING",
            "detail": "Immediately prior to any tree felling or pruning, a qualified fauna spotter-catcher must inspect all canopy trees; cease works if a koala is within 50 m until it moves voluntarily.",
        },
    ]
    if inp.swimming_pool_proposed:
        mitigations.append(
            {
                "measure": "Swimming Pool Koala Escape Device",
                "status": "MANDATORY",
                "detail": "Install a permanent thick natural-fibre escape rope (>= 50 mm diameter) or floating koala ramp anchored to the poolside decking.",
            }
        )

    flags: list[str] = []
    if in_ckpom:
        flags.append("Property lies inside South-East Lismore CKPoM Study Area — strict PKFT retention & Section 4.5 offset guidelines apply.")
    if mature_removed:
        flags.append(
            f"{len(mature_removed)} mature Preferred Koala Food Tree(s) (>= 200 mm DBH) nominated for removal — demonstrate avoidance/redesign before Council will accept compensation offsets."
        )
    if evidence_detected:
        flags.append("Active koala presence evidence (scats/scratches/sighting) recorded on site — core habitat safeguards & spotter-catcher mandatory.")
    if total_replacements > 0:
        flags.append(
            f"Compensatory offset requires {total_replacements} local-provenance PKFTs (~{offset_area_m2:.0f} m² planting zone) — sync directly with VMP revegetation schedule."
        )
    if impact_class == "Major Impact / Tier 2 KPoM Required":
        flags.append("Removal exceeds Small Impact threshold — full Tier 2 Individual KPoM & formal Council ecological concurrence required.")

    return KPoMAuditResult(
        statutory_pathway=pathway,
        in_se_lismore_ckpom=in_ckpom,
        impact_classification=impact_class,
        total_pkfts_surveyed=len(pkfts),
        pkfts_retained=len(retained),
        pkfts_removed=len(removed),
        mature_pkfts_removed_gt200mm=len(mature_removed),
        koala_evidence_detected=evidence_detected,
        total_replacement_trees_required=total_replacements,
        offset_planting_area_m2=offset_area_m2,
        offset_breakdown=offset_rows,
        mitigation_conditions=mitigations,
        flags=flags,
    )
