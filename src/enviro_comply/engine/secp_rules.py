"""Deterministic Soil & Erosion Control Plan (ESCP / SWMP) Calculator — NSW Blue Book Vol. 1 & Lismore Spec D7.

Computes:
  - Regulatory tier (< 2,500 m² ESCP vs >= 2,500 m² SWMP)
  - RUSLE soil loss equation A = R × K × LS × P × C (t/ha/yr and m³/yr)
  - Blue Book soil hydrologic/dispersion type (Type C, Type F, Type D from Morand / Emerson class)
  - Sediment retention basin trigger (>= 150 m³/yr) & settling/storage volume sizing
  - Sediment fence max spacing by slope & stabilisation hold-point window
"""

from __future__ import annotations

import math

from enviro_comply.schemas.ossm import SpatialPreCheckResult
from enviro_comply.schemas.secp import (
    SECPAssessmentInput,
    SECPAuditResult,
    SECPControlMeasure,
)

# Representative NSW Blue Book Appendix C soil erodibility K-factors for Lismore Morand (1994) soils
MORAND_K_DEFAULTS: dict[str, float] = {
    "wo": 0.015,  # Wollongbar krasnozem (well-structured red basalt ferrosol — low K)
    "bg": 0.018,  # Bangalow ferrosol
    "al": 0.016,  # Alstonville ferrosol
    "co": 0.022,  # Coopers Shoot / basalt clay loam
    "ge": 0.032,  # Georgica (podzolic / sandstone — higher K)
    "cl": 0.035,  # Clunes / dispersive clay
    "mc": 0.038,  # McKee / alluvial clay
    "li": 0.036,  # Lismore floodplain alluvium
    "wy": 0.042,  # Wyrallah dispersive/sodic
}


def _compute_ls_factor(slope_pct: float, slope_length_m: float) -> float:
    """NSW Blue Book Vol. 1 Appendix A RUSLE LS factor (McCool et al. / Landcom 2004)."""
    theta = math.atan(max(0.005, slope_pct / 100.0))
    sin_t = math.sin(theta)
    beta = (sin_t / 0.0896) / (3.0 * (sin_t ** 0.8) + 0.56)
    m_exp = beta / (1.0 + beta)
    l_factor = (max(5.0, slope_length_m) / 22.13) ** m_exp
    if slope_pct < 9.0:
        s_factor = 10.8 * sin_t + 0.03
    else:
        s_factor = 16.8 * sin_t - 0.50
    return round(max(0.15, l_factor * s_factor), 3)


def _sediment_fence_spacing_m(slope_pct: float) -> float:
    """Blue Book SD 6-8 maximum slope length / spacing between downslope sediment fences."""
    if slope_pct <= 2.0:
        return 60.0
    if slope_pct <= 5.0:
        return 45.0
    if slope_pct <= 10.0:
        return 30.0
    if slope_pct <= 15.0:
        return 20.0
    return 15.0


def audit_lismore_secp(
    inp: SECPAssessmentInput,
    spatial: SpatialPreCheckResult | None = None,
) -> SECPAuditResult:
    area_ha = inp.disturbed_area_m2 / 10_000.0
    is_swmp = inp.disturbed_area_m2 >= 2500.0
    plan_tier = "SWMP (>= 2,500 m² — RUSLE Required)" if is_swmp else "ESCP (< 2,500 m²)"

    # Soil hydrologic type (Blue Book Ch. 6.3)
    if inp.emerson_dispersive_class >= 3:
        soil_type = "Type D (Dispersive)"
    elif "sand" in inp.soil_texture_label.lower() and "clay" not in inp.soil_texture_label.lower():
        soil_type = "Type C (Coarse)"
    else:
        soil_type = "Type F (Fine)"

    k_val = (
        float(inp.soil_erodibility_k)
        if inp.soil_erodibility_k is not None
        else MORAND_K_DEFAULTS.get(inp.morand_code.lower().strip(), 0.028 if inp.emerson_dispersive_class <= 2 else 0.040)
    )
    ls_val = _compute_ls_factor(inp.slope_pct, inp.slope_length_m)
    r_val = float(inp.rainfall_erosivity_r)
    p_val = float(inp.practice_factor_p)
    c_val = float(inp.cover_factor_c)

    # RUSLE A = R * K * LS * P * C (tonnes/ha/yr)
    soil_loss_t_ha_yr = round(r_val * k_val * ls_val * p_val * c_val, 1)
    # Convert to m³/yr across disturbed footprint (Blue Book bulk density factor 1.3 t/m³)
    soil_loss_m3_yr = round((soil_loss_t_ha_yr * area_ha) / 1.3, 1)

    if soil_loss_t_ha_yr <= 150.0:
        hazard = "Very Low"
    elif soil_loss_t_ha_yr <= 225.0:
        hazard = "Low"
    elif soil_loss_t_ha_yr <= 350.0:
        hazard = "Moderate"
    elif soil_loss_t_ha_yr <= 500.0:
        hazard = "High"
    else:
        hazard = "Very High"

    # Blue Book s.6.3.2: Sediment basin required if disturbed >= 2,500 m² AND soil loss > 150 m³/yr (or high sensitivity)
    requires_basin = is_swmp and (soil_loss_m3_yr > 150.0 or (spatial is not None and spatial.drinking_water_catchment))
    settling_m3 = 0.0
    storage_m3 = 0.0
    total_basin_m3 = 0.0
    if requires_basin:
        # Blue Book Type F/D 5-day 85th percentile Lismore design rainfall (~48 mm), Cv = 0.55
        rain_85_m = 0.048
        cv = 0.55 if soil_type != "Type C (Coarse)" else 0.45
        settling_m3 = round(10_000.0 * area_ha * cv * rain_85_m, 1)
        # 2-month sediment storage zone = (soil_loss_m3_yr / 6) minimum 50% of settling zone
        storage_m3 = round(max(soil_loss_m3_yr / 6.0, settling_m3 * 0.5), 1)
        total_basin_m3 = round(settling_m3 + storage_m3, 1)

    gypsum_floc = soil_type == "Type D (Dispersive)" or (requires_basin and soil_type == "Type F (Fine)")
    max_fence_spacing = _sediment_fence_spacing_m(inp.slope_pct)
    stab_days = 5 if (inp.slope_pct >= 10.0 or (spatial and spatial.drinking_water_catchment)) else 10

    controls: list[SECPControlMeasure] = []
    if inp.include_diversion_bund:
        controls.append(
            SECPControlMeasure(
                code="ESC-01",
                control_name="Upslope Clean-Water Diversion Bund / Catch Drain",
                blue_book_ref="Blue Book SD 5-5",
                timing="Prior to bulk earthworks",
                specification="Construct stabilised earth bund/swale upslope of all disturbed footprints to divert clean catchment runoff around works to stable vegetated discharge.",
                maintenance_trigger="Inspect after every rain event > 10 mm; repair scouring within 24 hours.",
            )
        )
    if inp.include_stabilised_access:
        controls.append(
            SECPControlMeasure(
                code="ESC-02",
                control_name="Stabilised Site Access & Shaker Pad",
                blue_book_ref="Blue Book SD 7-1",
                timing="Day 1 — before plant entry",
                specification="Single entry/exit with minimum 15 m × 3 m pad of 50–75 mm washed aggregate (min 200 mm thick) over geotextile fabric to prevent mud tracking onto public roads.",
                maintenance_trigger="Top up aggregate immediately if voids clog or mud tracks onto road pavement.",
            )
        )
    if inp.include_sediment_fence:
        controls.append(
            SECPControlMeasure(
                code="ESC-03",
                control_name="Downslope Geotextile Sediment Fencing",
                blue_book_ref="Blue Book SD 6-8",
                timing="Prior to topsoil stripping",
                specification=f"Install woven geotextile silt fence along contours downslope of all works (trenched 150 mm, stakes <= 2.0 m centres, returns upslope every 20 m; max slope spacing {max_fence_spacing:.0f} m).",
                maintenance_trigger="De-silt when trapped sediment reaches 30% of fence height; never remove until >= 70% perennial groundcover achieved.",
            )
        )
    if inp.include_stockpile_bunding:
        controls.append(
            SECPControlMeasure(
                code="ESC-04",
                control_name="Topsoil & Spoil Stockpile Management",
                blue_book_ref="Blue Book SD 4-1",
                timing="Throughout earthworks",
                specification="Locate stockpiles >= 10 m clear of drainage lines, max 2.0 m height, surrounded by downslope sediment fence and upslope diversion; cover/hydromulch if inactive > 14 days.",
                maintenance_trigger="Inspect weekly & pre-storm; repair covers immediately.",
            )
        )
    if inp.include_concrete_washout:
        controls.append(
            SECPControlMeasure(
                code="ESC-05",
                control_name="Dedicated Bunded Concrete & Paint Washout Bay",
                blue_book_ref="Lismore Spec D7 / POEO Act s.120",
                timing="Prior to slab / footing pours",
                specification="Impermeable lined bunded washout pit located >= 20 m from drainage paths; evaporate water and dispose hardened slurry to licensed landfill.",
                maintenance_trigger="Empty before reaching 75% capacity; zero alkaline washout discharge to land or creeks.",
            )
        )
    if requires_basin:
        controls.append(
            SECPControlMeasure(
                code="ESC-06",
                control_name=f"Temporary Sediment Retention Basin ({soil_type})",
                blue_book_ref="Blue Book Ch. 6.3 & SD 6-4",
                timing="Prior to bulk earthworks",
                specification=f"Construct sediment basin sized to {total_basin_m3:.1f} m³ total ({settling_m3:.1f} m³ settling + {storage_m3:.1f} m³ storage) with rock-lined emergency spillway and gypsum flocculation dosing.",
                maintenance_trigger="Flocculate & pump clear supernatant (< 50 mg/L TSS, pH 6.5–8.5) within 5 days of storm event; de-silt at 30% storage capacity.",
            )
        )
    controls.append(
        SECPControlMeasure(
            code="ESC-07",
            control_name="Progressive Stabilisation & Groundcover Hold Point",
            blue_book_ref="Blue Book Ch. 7 & Lismore DCP Ch. 22",
            timing=f"Within {stab_days} days of final shaping",
            specification=f"Topsoil, seed/turf, or install jute matting/hydromulch on all completed batters within {stab_days} days; achieve >= 70% living perennial groundcover before decommissioning ESC devices.",
            maintenance_trigger="Hold point verification & photographic log prior to removing downslope silt fences.",
        )
    )

    flags: list[str] = []
    if is_swmp:
        flags.append(f"Disturbed area ({inp.disturbed_area_m2:,.0f} m²) >= 2,500 m² — Full Blue Book SWMP with RUSLE assessment applies.")
    if soil_type == "Type D (Dispersive)":
        flags.append("Dispersive soil (Emerson Class >= 3) — apply gypsum amelioration / flocculation and minimise bare trench exposure.")
    if requires_basin:
        flags.append(f"Predicted soil loss ({soil_loss_m3_yr:.1f} m³/yr) triggers Temporary Sediment Basin ({total_basin_m3:.1f} m³ total volume).")
    if spatial and spatial.drinking_water_catchment:
        flags.append("Inside Public Drinking Water Catchment (Rous Water / LEP Cl. 6.4) — strict zero-turbidity discharge and 5-day stabilisation hold point apply.")
    if spatial and spatial.acid_sulfate_soils:
        flags.append(f"Acid Sulfate Soils mapped ({', '.join(spatial.acid_sulfate_soils)}) — manage excavation spoil & dewatering pH per LEP Cl. 6.1.")
    if inp.distance_to_waterway_m is not None and inp.distance_to_waterway_m <= 50.0:
        flags.append(f"Works within {inp.distance_to_waterway_m:.0f} m of receiving waterway — double-row sediment fencing and no-stockpile exclusion zone required.")

    return SECPAuditResult(
        plan_tier=plan_tier,
        soil_hydrologic_type=soil_type,
        rusle_r=r_val,
        rusle_k=round(k_val, 4),
        rusle_ls=ls_val,
        rusle_p=p_val,
        rusle_c=c_val,
        soil_loss_t_ha_yr=soil_loss_t_ha_yr,
        soil_loss_m3_yr=soil_loss_m3_yr,
        erosion_hazard_class=hazard,
        requires_sediment_basin=requires_basin,
        basin_settling_zone_m3=settling_m3,
        basin_storage_zone_m3=storage_m3,
        basin_total_volume_m3=total_basin_m3,
        gypsum_flocculation_required=gypsum_floc,
        sediment_fence_max_spacing_m=max_fence_spacing,
        stabilisation_window_days=stab_days,
        controls=controls,
        flags=flags,
    )
