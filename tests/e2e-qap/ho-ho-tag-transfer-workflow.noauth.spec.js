const { test } = require('../../fixtures/test-fixtures');
const { registerLeg1 } = require('./_metal-tag-journey');

/**
 * E2E WORKFLOW (qap) — HO-to-HO TAG TRANSFER (Kakkanad HO -> Aluva HO), by Tag
 * Number. LEG 1 of the Metal tag journey (creates the tag):
 *   1  Login Kakkanad HO -> Metal Inward
 *   2  Internal Stock Transfer: inward stock -> LOT process + accept
 *   3  Lot Generation
 *   4  Login Sioniquser1 -> Barcode (generate tag)
 *   5  Login Kakkanad HO -> Internal Stock Transfer: barcoded stock -> TRANSFER process + accept (Tagwise)
 *   6  Transfer OUT to Aluva HO (Scan type = Tag Number)
 *   7  Login Aluva HO -> Transfer IN from Kakkanad
 * Steps live in ./_tag-transfer-suite.js via ./_metal-tag-journey.js
 * (TC-HHT-01..07). Whole loop: npm run test:tag-transfer-suite. MUST run headed.
 */
// A single leg only makes sense in journey order: it is skipped in full-suite
// runs and enabled by its npm script (cross-env TAG_JOURNEY_LEG=1). Full runs
// cover the journey through metal-tag-journey.noauth.spec.js instead.
test.skip(!process.env.TAG_JOURNEY_LEG, 'journey leg 1: run via npm run test:tag-journey:leg1 (or the ordered metal-tag-journey spec)');
registerLeg1();

