const { StockInwardBasePage } = require('./StockInwardBasePage');
const { expect } = require('@playwright/test');

/**
 * Barcode Generation — Inventory > Operations > Barcode.
 * Route: /inv/view-barcode-generation. qap "process wise" client (mapped live
 * 11-09-2026).
 *
 * The form generates a tag for lotted metal. Cascade: Item Type -> Source From
 * ("Vendor", the default) -> Stock Identity Type ("Stock") -> Vendor (the lot's
 * source vendor) -> Lot No (e.g. LLL12, created by Lot Generation) -> Lot Serial
 * No. The article cascade (Group Category -> Category -> Style/Subgroup/Model ->
 * Article -> Purity) is filled (Gold) if the lot did not pre-fill it, then the
 * Gross Weight Component and Submit generate the tag number.
 */
class BarcodeGenerationPage extends StockInwardBasePage {
  constructor(page) {
    super(page, 'Barcode Generation');
    this.addBtn = page.locator('button:has(i.ri-add-fill)').locator('visible=true').first();
  }

  async open() {
    await this.goto('/inv/view-barcode-generation');
    await this.waitForIdle();
    await this.waitForSpinner();
  }

  async pickFirst(controlname) {
    const wrap = this.select(controlname);
    if (await this.page.locator('.ng-dropdown-panel').first().isVisible().catch(() => false)) { await this.page.keyboard.press('Escape'); await this.page.waitForTimeout(300); }
    await wrap.locator('.ng-select-container').first().click().catch(() => {});
    await this.page.waitForTimeout(900);
    const opt = this.page.locator('.ng-dropdown-panel .ng-option').filter({ hasNotText: /No items found|Type to search/i }).first();
    let label = '';
    if (await opt.isVisible({ timeout: 4_000 }).catch(() => false)) { label = ((await opt.textContent()) || '').trim(); await opt.click().catch(() => {}); await this.page.waitForTimeout(1_000); }
    else await this.page.keyboard.press('Escape').catch(() => {});
    return label;
  }

  async optionCount(controlname) {
    const wrap = this.select(controlname);
    if (await this.page.locator('.ng-dropdown-panel').first().isVisible().catch(() => false)) { await this.page.keyboard.press('Escape'); await this.page.waitForTimeout(300); }
    await wrap.locator('.ng-select-container').first().click().catch(() => {});
    await this.page.waitForTimeout(1_200);
    const o = (await this.page.locator('.ng-dropdown-panel .ng-option').filter({ hasNotText: /No items found|Type to search/i }).allTextContents().catch(() => [])).map((s) => s.trim());
    await this.page.keyboard.press('Escape').catch(() => {});
    await this.page.waitForTimeout(300);
    return o;
  }

  invalidControls() {
    return this.page.evaluate(() =>
      [...document.querySelectorAll('sioniq-ng-select')]
        .filter((n) => n.querySelector('ng-select')?.classList.contains('ng-invalid') && n.offsetParent)
        .map((n) => n.getAttribute('controlname')));
  }

  /**
   * Generate a barcode tag from a lot. Returns the generated tag number.
   * @param {string} [lotNo] specific Lot No to consume; falls back to the latest.
   */
  async generate({ itemType = 'Metal', vendor = 'Celestia Jewels P', lotNo, groupCategory = 'Gold', brand, amount, grossWeight = 10, pieces = 1, stone, multiBarcode } = {}) {
    this.lastSave = null;
    this.lastTags = [];
    await this.open();
    await this.addBtn.click({ timeout: 30_000 });
    await this.select('masterDataValueID_JewelleryItemType').waitFor({ state: 'visible', timeout: 30_000 });

    await this.pick('masterDataValueID_JewelleryItemType', itemType, { exact: true });
    // Source From stays "Vendor" (the default). Cascade: Item Type -> Stock
    // Identity Type -> Vendor -> Lot No -> Lot Serial No.
    await this.pick('masterDataValueID_StockIdentityType', 'Stock', { exact: true });
    await this.pick('vendorID', vendor, { search: true });
    await this.page.waitForTimeout(2_500);

    // Lot No list loads async - retry until options appear, then pick ours/first
    let lots = [];
    for (let i = 0; i < 6 && lots.length === 0; i++) { lots = await this.optionCount('lotGenerationID'); if (!lots.length) await this.page.waitForTimeout(1_500); }
    if (!lots.length) throw new Error('Barcode: no Lot No options (vendor has no un-barcoded lot stock)');
    const target = (lotNo && lots.find((l) => l.replace(/\s+/g, '') === String(lotNo).replace(/\s+/g, ''))) || lots[0];
    await this.pick('lotGenerationID', target, { exact: true });
    await this.page.waitForTimeout(1_200);
    const serial = await this.pickFirst('lotGenerationMetalID');
    console.log(`barcode: lot=${target} serial=${serial}`);

    const emptyOf = async (cn) => !(await this.select(cn).locator('.ng-value').first().isVisible({ timeout: 800 }).catch(() => false));

    if (stone) {
      // Stone barcode: stone hierarchy (stoneID / stoneCategoryID /
      // stoneSubCategoryID / Shape-Style-Size 'value' / stoneArticleID),
      // Weight Entry Mode + UOM, then Stone Gross Weight With Tare + Rate. The
      // lot may pre-fill the hierarchy - fill only what's still empty.
      if (await emptyOf('stoneID')) await this.pick('stoneID', stone.group || 'Diamond', { exact: true }).catch(() => {});
      for (const cn of ['stoneCategoryID', 'stoneSubCategoryID']) { if (await emptyOf(cn)) await this.pickFirst(cn).catch(() => {}); }
      // 'value' (Shape / Style / Size) repeats - fill each empty occurrence
      const values = this.page.locator('sioniq-ng-select[controlname="value"] ng-select').locator('visible=true');
      const vcount = await values.count().catch(() => 0);
      for (let i = 0; i < vcount; i++) {
        const w = values.nth(i);
        if (await w.locator('.ng-value').first().isVisible({ timeout: 500 }).catch(() => false)) continue;
        await w.locator('.ng-select-container').first().click().catch(() => {});
        await this.page.waitForTimeout(700);
        const opt = this.page.locator('.ng-dropdown-panel .ng-option').filter({ hasNotText: /No items found|Type to search/i }).first();
        if (await opt.isVisible({ timeout: 2_500 }).catch(() => false)) await opt.click().catch(() => {});
        else await this.page.keyboard.press('Escape').catch(() => {});
        await this.page.waitForTimeout(500);
      }
      if (await emptyOf('stoneArticleID')) await this.pick('stoneArticleID', stone.article || 'DND-Drop', { search: true }).catch(() => this.pickFirst('stoneArticleID').catch(() => {}));
      await this.pick('masterDataValueID_WeightEntryMode', 'Without Tare Weight', { exact: true }).catch(() => {});
      if (await emptyOf('weightUOMID')) await this.pick('weightUOMID', stone.uom || 'Gram', { exact: true }).catch(() => {});
      // weight + rate drive the amount (and tax)
      await this.fillByLabel('Stone Gross Weight With Tare', grossWeight).catch(() => this.fillByLabel('Gross Weight', grossWeight).catch(() => {}));
      if (stone.rate !== undefined) await this.fillByLabel('Rate', stone.rate).catch(() => {});
    } else {
      // Brand tags carry a mandatory Brand Name (productBrandID)
      if (brand) await this.pick('productBrandID', brand, { search: true }).catch(() => this.pick('productBrandID', brand, { exact: true }).catch(() => {}));
      // The lot serial back-fills Model/Article/Style/Subgroup ASYNCHRONOUSLY.
      // Running the "fill what's empty" cascade before that lands picks the
      // first Style (BANGALORE) and leaves Article empty, and the barcode's
      // Wastage/Making lookup (keyed by article) then fails ("Please configure
      // Wastage/Making", seen 19-09-2026). Wait for the back-fill first.
      for (let i = 0; i < 24 && (await emptyOf('productArticleID')); i++) await this.page.waitForTimeout(500);
      if (await emptyOf('productArticleID')) console.log('barcode: lot did not back-fill the Article within 12s - running the cascade');
      // article cascade - fill only what's still empty (lot may pre-fill some)
      if (await emptyOf('metalID')) await this.pick('metalID', groupCategory, { exact: true }).catch(() => {});
      for (const cn of ['productCategoryID', 'productSubCategoryID', 'productArticleID', 'purityID']) {
        if (await emptyOf(cn)) await this.pickFirst(cn).catch(() => {});
      }
      if (await emptyOf('productArticleID')) {
        throw new Error('Barcode: Article is still empty after the lot back-fill and the cascade - Submit would fail the Wastage/Making lookup');
      }
      await this.pickFirst('masterDataValueID_VendorMakingType').catch(() => {});
      await this.pickFirst('masterDataValueID_VendorMakingOn').catch(() => {});

      // gross weight - Metal uses a "Gross Weight Component" decimal cell; Brand
      // uses a plain "Gross Weight" input and additionally a mandatory Amount.
      if (brand) {
        await this.fillByLabel('Gross Weight', grossWeight).catch(() => {});
        if (amount !== undefined) await this.fillByLabel('Amount', amount).catch(() => {});
      } else {
        const gw = this.page.locator('form').filter({ hasText: /Gross Weight Component/i }).locator('input[type="decimal"]').first();
        if (await gw.isVisible({ timeout: 4_000 }).catch(() => false)) { await gw.click(); await gw.fill(String(grossWeight)); await this.page.keyboard.press('Tab'); }
      }
    }
    // Pieces: seen pre-filled with the per-gram MAKING RATE (150) on qap
    // 19-09-2026 after the Wastage/Making config - "Pcs exceeds Lot Pcs"
    // blocks Submit. Always set it to the tag's piece count explicitly.
    const piecesInput = this.page.locator('xpath=//*[normalize-space(text())="Pieces"]/following::input[1]').locator('visible=true').first();
    if (await piecesInput.isVisible({ timeout: 2_000 }).catch(() => false)) {
      const cur = (await piecesInput.inputValue().catch(() => '')).trim();
      if (cur !== String(pieces)) {
        await piecesInput.click();
        await piecesInput.fill(String(pieces));
        await this.page.keyboard.press('Tab');
        console.log(`barcode: Pieces was "${cur}" - set to ${pieces}`);
      }
    }
    // Multi Barcode (qap, probed 18-12-2026): checkbox #isMultiBarcode + count
    // input #multiBarcodeCount - one save creates `multiBarcode` tags of
    // Pieces / Gross Weight each.
    if (multiBarcode) {
      const box = this.page.locator('#isMultiBarcode').locator('visible=true').first();
      await box.scrollIntoViewIfNeeded().catch(() => {});
      // The count input ("Count (>= 2)") is disabled until the box is ticked.
      // A forced coordinate click lands on the bottom-right toast ("Pcs exceeds
      // Lot Pcs") that overlaps the checkbox, so tick it with a DOM click.
      for (let i = 0; i < 3 && !(await box.isChecked().catch(() => false)); i++) {
        await box.evaluate((el) => el.click()).catch(() => {});
        await this.page.waitForTimeout(700);
      }
      const ticked = await box.isChecked().catch(() => false);
      const count = this.page.locator('#multiBarcodeCount').locator('visible=true').first();
      if (ticked) {
        await expect(count).toBeEnabled({ timeout: 10_000 });
        await count.fill(String(multiBarcode));
        await count.press('Tab');
        await this.page.waitForTimeout(500);
      }
      const cnt = await count.inputValue().catch(() => '?');
      console.log(`barcode: Multi Barcode ticked=${ticked}, count "${cnt}"`);
      if (!ticked || cnt !== String(multiBarcode)) {
        const toast = (await this.page.locator('.toast-container, #toast-container, .toast, [role="alert"]').locator('visible=true').allInnerTexts().catch(() => [])).join(' | ');
        throw new Error(`Barcode: Multi Barcode checkbox will not stay ticked (count "${cnt}"); app says: "${toast || 'no toast'}"`);
      }
    }
    await this.page.waitForTimeout(1_000);
    const taxTwoStep = !!(brand || stone); // both compute tax before saving

    // Match the barcode SAVE (CreateBarcodeGeneration), never the pre-submit tax
    // preview (GenerateTax, which for Brand fires first and returns 200).
    const resp = this.page.waitForResponse(
      (r) => r.request().method() === 'POST' && /Barcode|CreateTag|GenerateTag/i.test(r.url()) && !/Tax|GetAll|Pagination|KeepAlive|List|Search|Master|Template|Translation|GetLocation/i.test(r.url()),
      { timeout: 60_000 },
    ).catch(() => null);
    const submit = this.page.locator('button').filter({ hasText: /^\s*Submit\s*$/ }).locator('visible=true').last();
    await submit.scrollIntoViewIfNeeded().catch(() => {});
    await submit.click({ timeout: 15_000, force: true });
    // Brand/Stone: the first Submit only computes tax (GenerateTax); once the
    // tax fields populate, a second Submit actually saves the tag.
    if (taxTwoStep) {
      await this.page.waitForResponse((r) => /GenerateTax/i.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 }).catch(() => {});
      await this.page.waitForTimeout(1_500);
      await submit.click({ timeout: 15_000, force: true }).catch(() => {});
    }
    await this.page.waitForTimeout(1_500);
    const confirm = this.page.locator('[role="dialog"], .modal, ngb-modal-window').filter({ hasText: /Are you sure|Confirm|proceed|generate/i }).getByRole('button', { name: /Yes|Ok|Confirm|Submit|Proceed|Generate/i }).locator('visible=true').last();
    if (await confirm.isVisible({ timeout: 3_000 }).catch(() => false)) { await confirm.click().catch(() => {}); console.log('barcode: confirmed dialog'); }
    const r = await resp;
    if (!r) {
      // surface the app's own reason (e.g. 17-09-2026: "Please configure
      // Wastage/Making before generating the barcode." - a vendor setup gap)
      const toast = (await this.page.locator('.toast-container, #toast-container, .toast, [role="alert"]').locator('visible=true').allInnerTexts().catch(() => []))
        .map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ');
      throw new Error(`Barcode Submit fired no save - app says: "${toast || 'no toast'}"; invalid: ${JSON.stringify(await this.invalidControls())}`);
    }
    const body = await r.json().catch(() => null);
    console.log('barcode save:', r.status(), r.url().split('/').slice(-1)[0], JSON.stringify(body).slice(0, 400));
    if (r.status() >= 400 || (body && body.errorCode)) throw new Error(`Barcode save rejected (HTTP ${r.status()}): ${body ? body.error || body.message || '' : ''}`);
    this.lastSave = body;
    // Multi Barcode saves list every tag (data.tagReferences[].tagNo); keep
    // them all, plus any dd/mm/nnnnnnn numbers in the body as a fallback.
    const refs = (body && body.data && Array.isArray(body.data.tagReferences)) ? body.data.tagReferences : [];
    this.lastTags = refs.map((x) => x && (x.tagNo || x.receiptNo || x.barcodeNo)).filter(Boolean);
    if (!this.lastTags.length) this.lastTags = [...new Set(JSON.stringify(body || {}).match(/\d{2}\/\d{2}\/\d{6,7}/g) || [])];

    // the generated tag IS the save receiptNo (Metal: "26/01/0100012";
    // Brand: alphanumeric like "CBJ00002SB"). Fall back to a page scan.
    let tag = (body && body.data && (body.data.receiptNo || body.data.tagNo || body.data.barcodeNo)) || '';
    if (!tag) { const m = JSON.stringify(body || {}).match(/\d{2}\/\d{2}\/\d{6,7}/); if (m) tag = m[0]; }
    if (!tag) { await this.page.waitForTimeout(1_500); tag = await this.page.evaluate(() => { const mm = document.body.innerText.match(/\d{2}\/\d{2}\/\d{6,7}/); return mm ? mm[0] : ''; }); }
    await this.page.locator('.btn-close').last().click({ timeout: 8_000 }).catch(() => {});
    return tag;
  }

  /**
   * qa-shaped entry point: runs generate() and returns the SAVE BODY (tags in
   * this.lastTags). qap prints no barcodes - any `print` option is ignored and
   * the post-save dialog (if any) is closed by generate().
   */
  // eslint-disable-next-line no-unused-vars
  async generateTag({ print, stockIdentityType, additionalCharges, descriptions, counter, ...opts } = {}) {
    await this.generate(opts);
    return this.lastSave;
  }
}

module.exports = { BarcodeGenerationPage };
