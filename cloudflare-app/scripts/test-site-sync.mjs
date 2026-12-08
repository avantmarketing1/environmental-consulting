import assert from "node:assert/strict";
import { computeUnifiedSiteMetrics } from "../public/consulting/app/site-sync.js";

// Synthetic 100m x 100m rural lot (south edge = Front along Public Road, north = Rear, east/west = Side)
const parcel = {
  type: "Feature",
  properties: {},
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [153.2000, -28.8010],
        [153.2010, -28.8010],
        [153.2010, -28.8000],
        [153.2000, -28.8000],
        [153.2000, -28.8010],
      ],
    ],
  },
};

const spatial = {
  parcel_geojson: parcel,
  roads_geojson: [
    {
      type: "Feature",
      properties: { road_name: "Sample Rural Rd", road_class: "Local Road", surface: "Sealed" },
      geometry: {
        type: "LineString",
        coordinates: [
          [153.1995, -28.80115],
          [153.2015, -28.80115],
        ],
      },
    },
  ],
  watercourses_geojson: [
    {
      type: "Feature",
      properties: { name: "Sample Creek" },
      geometry: {
        type: "LineString",
        coordinates: [
          [153.1998, -28.79985],
          [153.2012, -28.79985],
        ],
      },
    },
  ],
};

const assessment = {
  block_size_m2: 10000,
  field_pins: [
    {
      label: "EXISTING DWELLING",
      feature_type: "dwelling",
      da_status: "existing_retained",
      bedrooms: 3,
      length_m: 16,
      width_m: 10,
      storeys: 1,
      building_height_m: 5.0,
      latitude: -28.8007,
      longitude: 153.2005,
    },
    {
      label: "CABIN 1",
      feature_type: "tourist_cabin",
      da_status: "proposed",
      bedrooms: 2,
      length_m: 8,
      width_m: 5,
      storeys: 1,
      building_height_m: 4.2,
      materials_colours: "Monument Colorbond roof, spotted gum cladding",
      latitude: -28.8005,
      longitude: 153.2004,
    },
    {
      label: "FOOD SHED",
      feature_type: "commercial_kitchen",
      da_status: "change_of_use",
      change_of_use_type: "shed_to_food_processing",
      bedrooms: 0,
      length_m: 10,
      width_m: 7,
      storeys: 1,
      building_height_m: 4.8,
      materials_colours: "Shale Grey Colorbond",
      latitude: -28.8004,
      longitude: 153.2006,
    },
    {
      label: "RFS SWS TANK",
      feature_type: "rfs_water_tank",
      latitude: -28.80055,
      longitude: 153.2005,
    },
  ],
  map_drawings: [
    {
      kind: "polyline",
      subtype: "driveway",
      label: "Access Driveway",
      width_m: 4,
      length_m: 45,
      coords: [
        [-28.8010, 153.2005],
        [-28.80055, 153.2005],
      ],
    },
  ],
};

const m = computeUnifiedSiteMetrics(assessment, spatial);

// 1. Existing dwelling (160 m²) excluded from DA GFA; Cabin (40) + Food Shed (70) = 110 m²
assert.equal(m.buildings.length, 3, "Expected 3 total building pins");
assert.equal(m.da_buildings.length, 2, "Expected 2 buildings in DA");
assert.equal(m.total_da_gfa_m2, 110, "DA GFA must exclude existing dwelling");
assert.equal(m.existing_excluded_gfa_m2, 160, "Existing GFA should be tracked separately");

// 2. Front / Side / Rear setback classification against public road
assert.equal(m.road_info.hasRoad, true, "Public road should be detected");
assert.equal(m.road_info.roadName, "Sample Rural Rd");
assert.ok(m.min_front_setback_m > 30 && m.min_front_setback_m < 80, `Unexpected front setback: ${m.min_front_setback_m}`);
assert.ok(m.min_side_setback_m > 20 && m.min_side_setback_m < 60, `Unexpected side setback: ${m.min_side_setback_m}`);
assert.ok(m.min_rear_setback_m > 30 && m.min_rear_setback_m < 75, `Unexpected rear setback: ${m.min_rear_setback_m}`);

// 3. Height, parking, traffic & RFS 70m hose reach
assert.equal(m.max_height_m, 4.8);
assert.ok(m.required_parking_spaces >= 2, "Should calculate required parking spaces");
assert.ok(m.est_vehicle_movements_per_day >= 4, "Should calculate TfNSW traffic movements");
assert.equal(m.rfs_70m_all_covered, true, "All DA buildings are within 70m of RFS tank");

// 4. OSSM hydraulic preview includes grease arrestor for food shed
assert.equal(m.ossm_grease_required, true, "Food shed must trigger grease arrestor");
assert.equal(m.ossm_sources_preview.length, 3, "All 3 habitable/commercial buildings map to OSSM sources");

// 5. Inferred dev types include agritourism + food processing
assert.ok(m.inferred_dev_types.includes("agritourism_farm_stay"));
assert.ok(m.inferred_dev_types.includes("farm_gate_food_processing"));

// 6. Real-world rural lot regression:
//    - 500 m x 500 m parcel with short 60 m drawn public_road near the west end of the south (front) boundary
//    - PLUS a stray NSW Transport track along the west (side) boundary (must NOT hijack side edge into front!)
//    - Building sits ~50 m from the west side boundary, ~35 m from south front boundary, ~465 m from north rear boundary
//    - Side setback MUST be ~50 m (NOT ~450 m across the property!) and Rear MUST NOT be null!
const ruralParcel = {
  type: "Feature",
  properties: {},
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [153.2000, -28.8050],
        [153.2051, -28.8050], // ~500 m south (front) boundary
        [153.2051, -28.8005], // ~500 m east (side) boundary
        [153.2000, -28.8005], // ~500 m north (rear) boundary
        [153.2000, -28.8050], // ~500 m west (side) boundary
      ],
    ],
  },
};
const ruralSpatial = {
  parcel_geojson: ruralParcel,
  // Stray NSW road running along the west SIDE boundary — must be ignored because user explicitly drew public_road!
  roads_geojson: [
    {
      type: "Feature",
      properties: { road_name: "Unformed Crown Side Track", road_class: "local" },
      geometry: {
        type: "LineString",
        coordinates: [
          [153.1999, -28.8050],
          [153.1999, -28.8005],
        ],
      },
    },
  ],
};
const ruralAssessment = {
  block_size_m2: 250000,
  field_pins: [
    {
      label: "PROPOSED CABIN",
      feature_type: "tourist_cabin",
      da_status: "proposed",
      bedrooms: 2,
      length_m: 10,
      width_m: 6,
      latitude: -28.80465, // ~38 m north of south front boundary
      longitude: 153.20055, // ~53 m east of west side boundary (~445 m from east side)
    },
  ],
  map_drawings: [
    {
      kind: "polyline",
      subtype: "public_road",
      label: "Public Road Frontage",
      // Short 60 m drawn road near west end of the 500 m south frontage (midpoint of 500 m edge is > 180 m away!)
      coords: [
        [-28.80505, 153.2001],
        [-28.80505, 153.2007],
      ],
    },
  ],
};
const rm = computeUnifiedSiteMetrics(ruralAssessment, ruralSpatial);
assert.equal(rm.road_info.roadSource, "drawn", "Drawn public_road must take priority over stray NSW side track");
assert.ok(rm.min_front_setback_m > 25 && rm.min_front_setback_m < 45, `Expected ~35 m front setback, got ${rm.min_front_setback_m}`);
assert.ok(rm.min_side_setback_m > 40 && rm.min_side_setback_m < 60, `Expected ~50 m side setback (not ~450 m!), got ${rm.min_side_setback_m}`);
assert.ok(rm.min_rear_setback_m > 430 && rm.min_rear_setback_m < 480, `Expected ~460 m rear setback (not blank!), got ${rm.min_rear_setback_m}`);

// 7. MultiPolygon rural parcel split by road: building inside Polygon[1] must measure setbacks to Polygon[1] (not Polygon[0] 500 m away!)
const splitMultiParcel = {
  type: "Feature",
  properties: {},
  geometry: {
    type: "MultiPolygon",
    coordinates: [
      [[[153.1900, -28.8050], [153.1920, -28.8050], [153.1920, -28.8030], [153.1900, -28.8030], [153.1900, -28.8050]]],
      ruralParcel.geometry.coordinates,
    ],
  },
};
const mm = computeUnifiedSiteMetrics(ruralAssessment, { parcel_geojson: splitMultiParcel, roads_geojson: [] });
assert.ok(mm.min_front_setback_m > 25 && mm.min_front_setback_m < 45, `MultiPolygon front setback wrong: ${mm.min_front_setback_m}`);
assert.ok(mm.min_side_setback_m > 40 && mm.min_side_setback_m < 60, `MultiPolygon side setback wrong: ${mm.min_side_setback_m}`);
assert.ok(mm.min_rear_setback_m > 430 && mm.min_rear_setback_m < 480, `MultiPolygon rear setback wrong: ${mm.min_rear_setback_m}`);

// 8. Two separate driveways (115 m + 98 m = 213 m combined) must NOT trigger RFS >200 m passing bay!
const dualDwAssessment = {
  ...ruralAssessment,
  map_drawings: [
    ...ruralAssessment.map_drawings,
    { kind: "polyline", subtype: "driveway", label: "Dwelling Entrance", width_m: 4, length_m: 115, coords: [[-28.8050, 153.2002], [-28.8040, 153.2002]] },
    { kind: "polyline", subtype: "driveway", label: "Cabin / Farm-Gate Entrance", width_m: 4, length_m: 98, coords: [[-28.8050, 153.2006], [-28.8042, 153.2006]] },
  ],
};
const dm = computeUnifiedSiteMetrics(dualDwAssessment, ruralSpatial);
assert.equal(dm.driveway_count, 2);
assert.equal(dm.has_multiple_driveways, true);
assert.equal(dm.driveway_total_length_m, 213);
assert.equal(dm.max_single_driveway_length_m, 115);
assert.equal(dm.any_driveway_exceeds_200m, false, "Two separate driveways <200 m each must NOT trigger >200 m passing bay!");

console.log("[PASS] Parametric Unified Site-Sync metrics, setbacks, rural road frontage, MultiPolygon, multi-driveway PBP check, DA GFA, RFS 70m & OSSM hydraulic sync verified!");
