const { test } = require('../../fixtures/test-fixtures');
const { registerLeg2 } = require('./_metal-tag-journey');

/**
 * E2E WORKFLOW (qap) — HO-to-BRANCH TAG TRANSFER (Aluva HO -> Cochin branch),
 * by Tag Number. LEG 2 of the Metal tag journey (TC-HBT-01..02):
 *   1  Login Aluva HO -> Transfers: Transfer OUT to Cochin (From Process
 *      Transfer FVHK, From Transaction Type InterStockAccept, Tag Number)
 *   2  Login Cochin branch -> Transfers: Transfer IN from Aluva
 * Needs the tag at Aluva (leg 1). Steps live in ./_metal-tag-journey.js.
 * Whole loop: npm run test:tag-transfer-suite. MUST run headed.
 */
// A single leg only makes sense in journey order: it is skipped in full-suite
// runs and enabled by its npm script (cross-env TAG_JOURNEY_LEG=1). Full runs
// cover the journey through metal-tag-journey.noauth.spec.js instead.
test.skip(!process.env.TAG_JOURNEY_LEG, 'journey leg 2: run via npm run test:tag-journey:leg2 (or the ordered metal-tag-journey spec)');
registerLeg2();

