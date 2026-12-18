const { test, expect } = require('../../fixtures/test-fixtures');
const { makeState } = require('../../utils/e2e-state');
const { uniqueInvoiceNo } = require('../../utils/unique');

/**
 * E2E WORKFLOW (qap) - MULTI BARCODE from a 100 pc metal lot, at Kakkanad HO.
 * Adapted from the qa spec (e2e-multi-barcode-metal) for the process-wise qap
 * client, 18-12-2026:
 *
 *   TC-MBC-01  Metal Inward 100 pcs / 1000 g (Direct, Stock, Tendulkar 91.60,
 *              vendor Celestia Jewels P, purchaser Sioniquser1)
 *   TC-MBC-02  qap lots come from process stock: Internal Stock Transfer
 *              Department -> Process "Lot FVHK" + Accept (accept logged in as
 *              Sio / 123 at Kakkanad), then Lot Generation
 *              from that process stock (employee Sioniquser1)
 *   TC-MBC-03  Barcode Generation as Sioniquser1: Pieces 10, Gross Weight 100,
 *              "Multi Barcode" ticked with 10 -> one save, 10 distinct tags
 *              (10 x 10 pcs / 100 g = the whole lot)
 *
 * qa -> qap differences: no barcode printing in qap (no print assertions; the
 * post-save dialog is just closed), qap master data, and the process leg.
 * Run in order with one worker, headed: npm run test:multi-barcode
 */

const state = makeState('e2e-qap-multi-barcode-metal-state.json');

const KAKKANAD = { bu: 'Kakkanad' };
const KAKKANAD_BARCODE = { user: 'Sioniquser1', bu: 'Kakkanad' };
const KAKKANAD_ACCEPT = { user: 'Sio', pwd: '123', bu: 'Kakkanad' }; // transfer accept user
const LOT_PROCESS = 'Lot FVHK';
const VENDOR = process.env.VENDOR || 'Celestia Jewels P';

const DATA = {
  inward: {
    subTransactionType: 'Invoice', inwardType: 'Stock', purchaseType: 'Direct', vendor: VENDOR, purchaser: 'Sioniquser1',
    item: { entryMode: 'SINGLE TAG', referenceType: 'Combination', article: 'Tendulkar', purity: '91.60', noOfPcs: 100, grossWeightWithTare: 1000, rate: 6000 },
  },
  lot: { employee: 'Sioniquser1', businessUnit: 'Kakkanad' },
  barcode: {
    pieces: 10,
    grossWeight: 100,
    multiBarcode: Number(process.env.MULTI_BARCODE || 10),
  },
};

async function loginAs(loginPage, page, creds) {
  await loginPage.open();
  await loginPage.login(creds);
  await loginPage.throwIfGated();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 60_000 });
}

const okSave = (body) => expect(JSON.stringify(body)).toMatch(/success|saved|1001/i);
const receiptOf = (body) => (body && body.data && (body.data.receiptNo || body.data.voucherNo)) || '';

test.describe('Multi Barcode - Metal Inward (100 pcs) - Lot - 10 tags - Workflow (Kakkanad) [qap]', () => {
  test('TC-MBC-01 Kakkanad: metal inward 100 pcs / 1000 g (Direct, Stock)', async ({ loginPage, metalInward, page }) => {
    test.setTimeout(600_000);
    state.reset();
    await loginAs(loginPage, page, KAKKANAD);
    await metalInward.open();
    await metalInward.selectTab();
    await metalInward.openAddWizard();
    const invoiceNo = uniqueInvoiceNo();
    await metalInward.fillBasicDetails({
      subTransactionType: DATA.inward.subTransactionType, businessUnit: 'Kakkanad', inwardType: DATA.inward.inwardType,
      purchaseType: DATA.inward.purchaseType, vendor: DATA.inward.vendor, purchaser: DATA.inward.purchaser, invoiceNo,
    });
    await metalInward.nextBtn.click();
    await metalInward.waitForIdle();
    await metalInward.fillItem(DATA.inward.item);
    await metalInward.addItem();
    await metalInward.waitForIdle();
    // the qap Metal wizard is sometimes 2-step (no Review) - Next only if shown
    if (await metalInward.nextBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await metalInward.nextBtn.click();
      await metalInward.waitForIdle();
    }
    await expect(metalInward.gridRows.filter({ hasText: DATA.inward.item.article })).toHaveCount(1, { timeout: 30_000 });
    const saved = await metalInward.submit();
    expect(JSON.stringify(saved)).toMatch(/success/i);
    const inwardVoucherNo = receiptOf(saved) || await metalInward.voucherNumber().catch(() => '');
    expect(inwardVoucherNo, 'generated inward voucher number').toBeTruthy();
    state.writeState({ inwardVoucherNo, invoiceNo, lotNo: null, tags: [] });
    await page.locator('.btn-close').locator('visible=true').last().click({ timeout: 3_000 }).catch(() => {});
    console.log(`Metal inward (100 pcs / 1000 g) created at Kakkanad: ${inwardVoucherNo}`);
  });

  test('TC-MBC-02 Kakkanad: inward stock -> Lot process + accept, then generate a lot', async ({ loginPage, internalTransfer, lotGeneration, page }) => {
    test.setTimeout(900_000);
    const { inwardVoucherNo, lotAcceptNo } = state.readState();
    expect(inwardVoucherNo, 'run TC-MBC-01 first').toBeTruthy();
    await loginAs(loginPage, page, KAKKANAD);

    if (!lotAcceptNo) { // resume: a transfer+accept that already landed is not repeated
      let { lotTransferNo } = state.readState();
      const resumedTransfer = !!lotTransferNo;
      if (!lotTransferNo) {
        const tx = await internalTransfer.transferToProcess({
          issueFrom: 'Department', toProcess: LOT_PROCESS, stockEntity: 'Material',
          transactionType: 'Metal Inward', rowText: inwardVoucherNo,
        });
        okSave(tx);
        lotTransferNo = receiptOf(tx);
        expect(lotTransferNo, 'department -> Lot process transfer no').toBeTruthy();
        state.writeState({ lotTransferNo });
      }
      // the transfer ACCEPT runs as user Sio (user's instruction, 18-12-2026)
      await loginAs(loginPage, page, KAKKANAD_ACCEPT);
      const acc = await internalTransfer.acceptTransfer({
        toProcess: LOT_PROCESS, receivedFrom: 'Department', stockEntity: 'Material',
        stockIdentity: 'Stock', rowText: lotTransferNo, confirmIfDone: resumedTransfer,
      });
      expect(acc, 'transfer accepted (not skipped)').not.toBe('skipped');
      okSave(acc);
      state.writeState({ lotAcceptNo: receiptOf(acc) || 'accepted' });
      console.log(`Inward ${inwardVoucherNo} moved to ${LOT_PROCESS} (${lotTransferNo}) and accepted by Sio`);
      await loginAs(loginPage, page, KAKKANAD); // lot generation back as Admin
    }

    const lotNo = await lotGeneration.generateLotFromProcess({
      // the Pending Non-Barcoded Stock grid shows the TRANSFER no as Reference Number
      itemType: 'Metal', rowText: process.env.LOT_ROW_TEXT || state.readState().lotTransferNo || inwardVoucherNo,
      employee: DATA.lot.employee, businessUnit: DATA.lot.businessUnit,
    });
    expect(lotNo, 'generated lot number').toBeTruthy();
    state.writeState({ lotNo });
    console.log(`Lot generated at Kakkanad: ${lotNo}`);
  });

  test('TC-MBC-03 Kakkanad: multi barcode - 10 tags of 10 pcs / 100 g from the lot (as Sioniquser1)', async ({ loginPage, barcodeGeneration, page }) => {
    test.setTimeout(600_000);
    const { lotNo } = state.readState();
    expect(lotNo, 'run TC-MBC-02 first').toBeTruthy();
    await loginAs(loginPage, page, KAKKANAD_BARCODE);
    const b = DATA.barcode;
    const saved = await barcodeGeneration.generateTag({
      itemType: 'Metal', vendor: DATA.inward.vendor, lotNo, groupCategory: 'Gold',
      pieces: b.pieces, grossWeight: b.grossWeight, multiBarcode: b.multiBarcode,
    });
    expect(JSON.stringify(saved)).toMatch(/success/i);
    const tags = barcodeGeneration.lastTags || [];
    console.log(`Multi barcode tags (${tags.length}): ${tags.join(', ')}`);
    state.writeState({ tags });
    expect(tags.length, 'tags created by one multi-barcode save').toBe(b.multiBarcode);
    expect(new Set(tags).size, 'distinct tag numbers').toBe(b.multiBarcode);
    // qap: no barcode printing - nothing to assert about a print dialog
  });
});
