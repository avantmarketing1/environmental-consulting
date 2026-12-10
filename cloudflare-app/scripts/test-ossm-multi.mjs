import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createBlankAssessment } from "../public/consulting/app/default-assessment.js";
import {
  addOssmSystem,
  buildAssessmentForSystem,
  computeCumulativeOssmSummary,
  deleteOssmSystem,
  ensureOssmSystemsState,
  switchActiveOssmSystem,
} from "../public/consulting/app/ossm-multi.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../public/consulting/data");
const rules = JSON.parse(fs.readFileSync(path.join(dataDir, "lismore_rules.json"), "utf-8"));
const climate = JSON.parse(fs.readFileSync(path.join(dataDir, "alstonville_climate.json"), "utf-8"));

const assessment = createBlankAssessment();
assessment.bedrooms = 3; // System 1: 4 EP, 480 L/d
assessment.ossm_system_name = "System 1 — Proposed Cabins & Food Shed";
assessment.ossm_served_buildings = "2× Eco-Cabins + Food Shed";
assessment.field_pins = [
  { label: "LAA 1 (Proposed)", feature_type: "eta_bed", latitude: -28.8040, longitude: 153.2005 },
  { label: "LAA 2 (Existing)", feature_type: "eta_bed", latitude: -28.8045, longitude: 153.2005 },
];

const spatial = {
  fetched_live: true,
  lot_id_string: "1//DP100000",
  parcel_area_ha: 5.0,
  drinking_water_catchment: true,
  land_zoning: ["RU1 Primary Production"],
};

// 1. Single-system bootstrap
const list1 = ensureOssmSystemsState(assessment);
assert.equal(list1.length, 1);
assert.equal(assessment.active_ossm_system_idx, 0);

// 2. Add System 2 (Existing Unapproved Audit / Upgrade)
const idx2 = addOssmSystem(assessment, "existing_unapproved_audit");
assert.equal(idx2, 1);
assert.equal(assessment.ossm_systems.length, 2);
assert.equal(assessment.ossm_system_role, "existing_unapproved_audit");
assert.equal(assessment.is_existing_system_upgrade, true);
assessment.bedrooms = 4; // 5 EP
assessment.ossm_served_buildings = "Existing 4-BR Dwelling";

// 3. Switch back to System 1 — verify complete state isolation!
assert.equal(switchActiveOssmSystem(assessment, 0), true);
assert.equal(assessment.bedrooms, 3, "System 1 bedrooms must remain 3 after editing System 2");
assert.equal(assessment.ossm_system_role, "proposed_new");
assert.equal(assessment.is_existing_system_upgrade, false);

// 4. Cumulative whole-of-lot summary across both systems
const sum = computeCumulativeOssmSummary(assessment, spatial, rules, climate);
assert.equal(sum.system_count, 2);
assert.equal(sum.has_unapproved_system, true);
assert.equal(sum.in_drinking_water_catchment, true);
assert.equal(sum.total_lot_ep, sum.systems[0].design_persons + sum.systems[1].design_persons);
assert.equal(sum.total_lot_flow_ld, Math.round(sum.systems[0].total_flow_ld + sum.systems[1].total_flow_ld));
assert.ok(sum.total_lot_laa_m2 > sum.systems[0].required_laa_m2, "Cumulative LAA must sum both systems");
assert.ok(sum.min_laa_separation_m > 45 && sum.min_laa_separation_m < 65, `Expected ~55 m LAA separation, got ${sum.min_laa_separation_m}`);

// 5. Build single-system payload with cumulative context attached
const singleExport = buildAssessmentForSystem(assessment, assessment.ossm_systems[0], sum);
assert.equal(singleExport.cumulative_site_systems.length, 2);
assert.equal(singleExport.ossm_systems, undefined, "Clean SiteAssessmentInput export must omit ossm_systems container");

// 6. Delete System 2 cleanly
assert.equal(deleteOssmSystem(assessment, 1), true);
assert.equal(assessment.ossm_systems.length, 1);
assert.equal(deleteOssmSystem(assessment, 0), false, "Cannot delete the last remaining OSSM system");

console.log("[PASS] Native Multi-System OSSM state isolation, existing unapproved preset, cumulative lot totals & LAA separation verified!");
