import assert from "node:assert/strict";
import { strategyChecks, studyChecks } from "../src/components/qualityChecks";
import type { PlaybookLiftStudy } from "../src/services/api";
assert.equal(strategyChecks({})[0].verified, false);
assert.equal(
  strategyChecks({ qualifying: -1, excluded: 0 })[0].verified,
  false,
);
const p = {
  qualifying: 3,
  excluded: 202,
  added: 0,
  retained: 3,
  dropped: 1,
  platforms: ["Meta"],
};
assert.deepEqual(
  strategyChecks(p).map((c) => c.verified),
  [true, true, false, false],
);
assert.match(strategyChecks(p)[2].detail, /read-only/);
assert.equal(strategyChecks({ ...p, added: 1 })[1].verified, false);
assert.equal(
  strategyChecks({ qualifying: 3, excluded: 0, contacts: 0 })[1].verified,
  false,
);
const arm = {
  assigned: 110,
  mature: 100,
  opportunities: 8,
  opt_outs: 0,
  rate: 0.08,
};
const study: PlaybookLiftStudy = {
  mode: "pilot",
  id: "test",
  label: "test",
  as_of: "",
  recommendation: "",
  horizon_days: 30,
  arms: { control: arm, treatment: { ...arm, opportunities: 12, rate: 0.12 } },
  lift_pp: 4,
  ci_low_pp: 1,
  ci_high_pp: 7,
  status: "increase",
};
assert.equal(studyChecks(study)[1].verified, true);
assert.equal(studyChecks({ ...study, ci_low_pp: 0 })[1].verified, false);
assert.equal(studyChecks({ ...study, mode: "simulated" })[1].verified, false);
assert.equal(studyChecks({ ...study, mode: "imported" })[1].verified, false);
assert.equal(
  studyChecks({
    ...study,
    arms: { control: { ...arm, mature: 99 }, treatment: arm },
  })[1].verified,
  false,
);
assert.equal(studyChecks({ ...study, ci_high_pp: null })[1].verified, false);
console.log("Strategy and Lift checks passed");
