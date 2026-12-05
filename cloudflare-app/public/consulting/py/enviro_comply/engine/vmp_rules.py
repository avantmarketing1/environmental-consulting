"""Deterministic Vegetation Management Plan (VMP) Engine — Lismore DCP Part A Ch. 14, Ch. 11 & Big Scrub."""

from __future__ import annotations

import math

from enviro_comply.schemas.ossm import SpatialPreCheckResult
from enviro_comply.schemas.vmp import (
    VMPAssessmentInput,
    VMPAuditResult,
    VMPMaintenanceMilestone,
    VMPZonePlan,
)

SPECIES_PALETTES: dict[str, list[str]] = {
    "big_scrub_regen": [
        "Elaeocarpus grandis (Blue Quandong — Canopy)",
        "Flindersia schottiana (Cudgerie — Canopy)",
        "Ficus coronata (Creek Sandpaper Fig — Mid-storey)",
        "Guioa semiglauca (Guioa — Mid-storey)",
        "Syzygium australe (Brush Cherry — Mid-storey)",
        "Lomandra hystrix (Creek Mat-rush — Understorey)",
        "Dianella caerulea (Blue Flax Lily — Understorey)",
    ],
    "riparian_50m_buffer": [
        "Waterhousea floribunda (Weeping Lilly Pilly — Canopy)",
        "Castanospermum australe (Black Bean — Canopy)",
        "Callistemon salignus (Willow Bottlebrush — Mid-storey)",
        "Melaleuca alternifolia (Tea Tree — Mid-storey)",
        "Lomandra hystrix (Creek Mat-rush — Bank Stabiliser)",
        "Carex appressa (Tall Sedge — Bank Stabiliser)",
    ],
    "ch11_agricultural_bio_buffer": [
        "Casuarina cunninghamiana (River She-oak — Rough/Thin Foliage Canopy, >=50% permeability)",
        "Eucalyptus microcorys (Tallowwood — Tall Canopy Filter)",
        "Callistemon viminalis (Weeping Bottlebrush — Dense Mid-storey Spray Capture)",
        "Acacia melanoxylon (Blackwood — Fast Pioneer Screen)",
        "Syzygium luehmannii (Riberry — Mid-storey Screen)",
        "Lomandra longifolia (Spiny-headed Mat-rush — Low Drift Filter)",
    ],
    "koala_offset_planting": [
        "Eucalyptus tereticornis (Forest Red Gum — Primary Koala Food Tree)",
        "Eucalyptus microcorys (Tallowwood — Primary Koala Food Tree)",
        "Eucalyptus robusta (Swamp Mahogany — Primary Koala Food Tree)",
        "Eucalyptus propinqua (Small-fruited Grey Gum — Primary Koala Food Tree)",
        "Lophostemon confertus (Brush Box — Shade/Shelter Tree)",
        "Lomandra longifolia (Mat-rush — Groundcover)",
    ],
    "apz_exclusion": [
        "APZ Exclusion Zone — Maintain mown perennial turf (< 100 mm) and discontinuous canopy per RFS PBP 2019 (NO dense rainforest infill).",
    ],
}

WEED_CONTROL_LIBRARY: dict[str, dict[str, str]] = {
    "Camphor Laurel": {
        "weed": "Camphor Laurel (Cinnamomum camphora)",
        "priority": "High (Northern Rivers Regional Priority)",
        "method": "Staged drill-and-fill / frill-and-fill (undiluted glyphosate or triclopyr/picloram away from waterways); retain dead stags for wildlife habitat where safe; hand-pull seedlings.",
        "timing": "Year 1 Primary (staged 30% canopy/yr to avoid erosion) + Years 2–5 seedling follow-up",
    },
    "Lantana": {
        "weed": "Lantana (Lantana camara)",
        "priority": "WoNS (Weed of National Significance)",
        "method": "Cut-and-paint basal stems with frog-safe glyphosate (360 g/L) near waterways or splatter-gun in dense infestations away from native seedlings; crown-excavate where practical.",
        "timing": "Year 1 Primary + quarterly follow-up Years 2–3",
    },
    "Privet": {
        "weed": "Small-leaf & Broad-leaf Privet (Ligustrum sinense / lucidum)",
        "priority": "High (Big Scrub / Riparian Invader)",
        "method": "Cut-scrape-paint stems < 50 mm; drill-and-fill mature trunks prior to winter fruiting; hand-pull seedlings after rain.",
        "timing": "Pre-fruiting (Summer–Autumn) Year 1 + annual sweep Years 2–5",
    },
    "Cat's Claw Creeper": {
        "weed": "Cat's Claw Creeper (Dolichandra unguis-cati)",
        "priority": "WoNS (Critical Riparian Vine)",
        "method": "Cut climbing stems at waist height & scrape-paint basal stem; foliar spot-spray ground runners with selective herbicide; NEVER disturb tubers in creek banks.",
        "timing": "Immediate Year 1 + bi-monthly follow-up Years 1–5",
    },
    "Madeira Vine": {
        "weed": "Madeira Vine (Anredera cordifolia)",
        "priority": "WoNS (Critical Rainforest Vine)",
        "method": "Scrape-and-paint stems in-situ without shaking aerial bulbils; bag & solarise fallen bulbils; never mulch or compost.",
        "timing": "Immediate Year 1 + quarterly sweeps Years 1–5",
    },
}


def audit_lismore_vmp(
    inp: VMPAssessmentInput,
    spatial: SpatialPreCheckResult | None = None,
) -> VMPAuditResult:
    zone_plans: list[VMPZonePlan] = []
    total_area_m2 = 0.0
    total_stems = 0
    total_mulch_m3 = 0.0
    seen_weeds: set[str] = set()
    flags: list[str] = []

    for z in inp.zones:
        total_area_m2 += z.area_m2
        for w in z.primary_weeds:
            for key in WEED_CONTROL_LIBRARY:
                if key.lower() in w.lower():
                    seen_weeds.add(key)

        if z.zone_type == "apz_exclusion":
            stems = 0
            canopy = mid = under = 0
            mulch = 0.0
            weed_rx = "Maintain mown grass cover (< 100 mm) and remove woody weeds (Lantana/Camphor seedlings) to preserve RFS PBP 2019 Inner Protection Area."
        else:
            # Deterministic stem density = area / (spacing^2)
            spacing = z.planting_spacing_m
            if z.zone_type == "ch11_agricultural_bio_buffer" and spacing < 3.5:
                flags.append(
                    f"Zone {z.zone_id} (Ch. 11 Bio-Buffer): Lismore DCP Ch. 11 recommends 4–5 m staggered spacing (>=50% permeability) for spray-drift capture rather than dense solid walls."
                )
            stems = max(1, math.ceil(z.area_m2 / (spacing * spacing)))
            if z.zone_type == "koala_offset_planting" and inp.linked_kpom_offset_trees > stems:
                stems = inp.linked_kpom_offset_trees
            canopy = round(stems * 0.30)
            mid = round(stems * 0.40)
            under = max(0, stems - canopy - mid)
            # Mulch allowance: 100 mm depth over 0.8 m² ring per tubestock (~0.08 m³/stem)
            mulch = round(stems * 0.08, 1)
            weed_rx = (
                f"Existing weed cover ~{z.existing_weed_cover_pct:.0f}%. Apply staged Bradley-method bush regeneration "
                f"(primary woody weed control prior to tubestock planting; frog-safe glyphosate within 40 m of waterways; "
                f"mulch 100 mm deep around planted rings)."
            )

        total_stems += stems
        total_mulch_m3 += mulch
        zone_plans.append(
            VMPZonePlan(
                zone_id=z.zone_id,
                zone_name=z.zone_name,
                zone_type=z.zone_type,
                area_m2=round(z.area_m2, 1),
                planting_spacing_m=z.planting_spacing_m,
                total_stems=stems,
                canopy_stems=canopy,
                midstorey_stems=mid,
                understorey_stems=under,
                mulch_m3=mulch,
                recommended_species=SPECIES_PALETTES.get(z.zone_type, SPECIES_PALETTES["big_scrub_regen"]),
                weed_control_prescription=weed_rx,
            )
        )

    if not seen_weeds:
        seen_weeds = {"Camphor Laurel", "Lantana", "Privet"}
    weed_matrix = [WEED_CONTROL_LIBRARY[k] for k in sorted(seen_weeds)]

    if inp.linked_kpom_offset_trees > 0 and total_stems < inp.linked_kpom_offset_trees:
        flags.append(
            f"Total VMP stems ({total_stems}) is below linked KPoM replacement requirement ({inp.linked_kpom_offset_trees} PKFTs) — increase planting area or add a Koala Offset Zone."
        )

    apz_note = (
        f"Bushfire APZ ({inp.apz_distance_m:.0f} m) identified — all VMP infill and canopy plantings are strictly excluded from the Asset Protection Zone to maintain RFS PBP 2019 IPA/OPA compliance."
        if (inp.bushfire_apz_present or (spatial and spatial.bushfire_prone_land))
        else "No mapped bushfire APZ conflict with proposed revegetation zones; maintain clear 5 m maintenance access track around dwellings/structures."
    )

    if spatial and spatial.drinking_water_catchment:
        flags.append("Inside Drinking Water Catchment (Rous Water) — strictly use frog-safe aquatic glyphosate formulations only; zero residual soil herbicides.")

    schedule = [
        VMPMaintenanceMilestone(
            stage="Stage 1 — Site Prep & Primary Weed Control",
            timeframe="Months 0–3 (Prior to CC / Occupation)",
            tasks="Install stock exclusion fencing & zone boundary markers; undertake staged primary control of woody weeds & vines; establish fixed GPS photopoints.",
            kpi_target=">= 90% primary knockdown of woody weeds; zero herbicide spray drift into waterways.",
        ),
        VMPMaintenanceMilestone(
            stage="Stage 2 — Local Provenance Tubestock Planting",
            timeframe="Months 3–6 (Autumn / Wet Season Optimal)",
            tasks=f"Plant {total_stems:,} local-provenance Northern Rivers tubestock with water crystals, 100 mm hardwood mulch rings ({round(total_mulch_m3, 1)} m³), and tree guards.",
            kpi_target="100% of nominated stems planted across management zones; initial establishment watering completed.",
        ),
        VMPMaintenanceMilestone(
            stage="Stage 3 — Intensive Establishment Maintenance",
            timeframe="Months 6–24 (Years 1–2 — Quarterly Visits)",
            tasks="Hand-weed planting rings, follow-up spot spray herbaceous/woody regrowth, replace failed tubestock (infill planting), inspect fencing/guards.",
            kpi_target=">= 85% tubestock survival rate; < 10% exotic weed cover across all zones.",
        ),
        VMPMaintenanceMilestone(
            stage="Stage 4 — Canopy Closure & Consolidation",
            timeframe=f"Years 3–{inp.maintenance_years} (Bi-Annual Visits)",
            tasks="Targeted sweep for bird-dispersed Camphor/Privet seedlings; remove tree guards once stems > 1.5 m; submit annual photopoint compliance report to Lismore City Council.",
            kpi_target=">= 80% native survival; < 5% exotic weed cover; self-sustaining native canopy & natural regeneration.",
        ),
    ]

    return VMPAuditResult(
        total_managed_area_m2=round(total_area_m2, 1),
        total_managed_area_ha=round(total_area_m2 / 10_000.0, 3),
        total_tubestock_stems=total_stems,
        total_mulch_m3=round(total_mulch_m3, 1),
        zone_plans=zone_plans,
        weed_matrix=weed_matrix,
        maintenance_schedule=schedule,
        apz_compliance_note=apz_note,
        flags=flags,
    )
