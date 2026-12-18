const { test, expect } = require('../../fixtures/test-fixtures');

/**
 * READ-ONLY probe (qap, 18-12-2026): Barcode Generation > Add as Sioniquser1
 * at Kakkanad, pick Metal / Stock / Celestia Jewels P and lot PROBE_LOT (or
 * the first), then try ticking "Multi Barcode" (#isMultiBarcode) several ways
 * and log checked / count-enabled / toasts after each. Nothing is submitted.
 */
test('PROBE qap multi barcode form', async ({ loginPage, barcodeGeneration: bg, page }) => {
  test.setTimeout(600_000);
  await loginPage.open();
  await loginPage.login({ user: 'Sioniquser1', bu: 'Kakkanad' });
  await loginPage.throwIfGated();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 60_000 });
  await bg.open();
  await bg.addBtn.click({ timeout: 30_000 });
  await bg.select('masterDataValueID_JewelleryItemType').waitFor({ state: 'visible', timeout: 30_000 });
  await bg.pick('masterDataValueID_JewelleryItemType', 'Metal', { exact: true });
  await bg.pick('masterDataValueID_StockIdentityType', 'Stock', { exact: true });
  await bg.pick('vendorID', 'Celestia Jewels P', { search: true });
  await page.waitForTimeout(2_500);
  const lots = await bg.optionCount('lotGenerationID');
  const lot = lots.find((l) => l === process.env.PROBE_LOT) || lots[0];
  await bg.pick('lotGenerationID', lot, { exact: true });
  await page.waitForTimeout(1_200);
  await bg.pickFirst('lotGenerationMetalID');
  await page.waitForTimeout(4_000);

  const box = page.locator('#isMultiBarcode');
  const count = page.locator('input[placeholder*="Count"]').first();
  const report = async (tag) => {
    await page.waitForTimeout(1_000);
    const st = await page.evaluate(() => {
      const b = document.querySelector('#isMultiBarcode');
      const c = document.querySelector('input[placeholder*="Count"]');
      return { checked: b.checked, bDisabled: b.disabled, cls: b.className, cDisabled: c && c.disabled, cId: c && c.id, cName: c && c.getAttribute('formcontrolname') };
    });
    const toast = (await page.locator('.toast-container, #toast-container, .toast, [role="alert"], .swal2-popup').locator('visible=true').allInnerTexts().catch(() => [])).map((s) => s.replace(/\s+/g, ' ')).join(' | ');
    console.log(tag, JSON.stringify(st), 'toast:', toast);
  };
  await report('INITIAL');
  await box.click().catch((e) => console.log('plain click err', String(e).split('\n')[0]));
  await report('AFTER-plain-click');
  await page.keyboard.press('Space');
  await report('AFTER-space');
  await page.locator('#isMultiBarcode').locator('xpath=..').click({ force: true }).catch(() => {});
  await report('AFTER-wrapper-click');
  await page.screenshot({ path: 'test-results/screens/qap-multi-barcode-probe.png', fullPage: true }).catch(() => {});
});
