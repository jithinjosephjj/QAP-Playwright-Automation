const { test, expect } = require('../../fixtures/test-fixtures');
const fs = require('fs');
const env = require('../../utils/env');

/**
 * PROBE - per department (Procurement / Production) dump the Designation,
 * Level, Process and Sub Process options the Employee form offers.
 * Output: probe-emp-dept.txt. Throwaway.
 */
test('PROBE employee dept/process options', async ({ loginPage, employeePage, page }) => {
  test.setTimeout(600_000);
  const out = [];
  const log = (s) => { out.push(s); console.log(s); };

  await loginPage.open();
  await loginPage.login();
  await loginPage.throwIfGated();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 60_000 });

  async function options(name) {
    await employeePage.closeStalePanels();
    await employeePage.select(name).locator('.ng-select-container').click();
    await page.waitForTimeout(2500);
    const all = (await page.locator('.ng-dropdown-panel .ng-option').allTextContents())
      .map((s) => s.trim()).filter((s) => s && !/No items found/i.test(s));
    await page.keyboard.press('Escape');
    return all;
  }

  for (const dept of ['Procurement', 'Production']) {
    await employeePage.open();
    await employeePage.openAddWizard();
    await employeePage.pick('legalEntity', env.MASTER.legalEntity, { exact: true });
    await employeePage.pick('bUnit', env.BU, { search: true, closePanel: true });
    log(`departments: ${JSON.stringify(await options('department'))}`);
    await employeePage.pick('department', dept, { exact: true });
    const desigs = await options('designation');
    log(`[${dept}] designations: ${JSON.stringify(desigs)}`);
    for (const d of desigs) {
      await employeePage.pick('designation', d, { exact: true });
      const levels = await options('designationlevel');
      log(`[${dept}/${d}] levels: ${JSON.stringify(levels)}`);
      for (const l of levels) {
        await employeePage.pick('designationlevel', l, { exact: true });
        const procs = await options('process');
        log(`[${dept}/${d}/${l}] processes (${procs.length}): ${JSON.stringify(procs)}`);
        if (procs[0]) {
          await employeePage.pick('process', procs[0], { exact: true });
          log(`[${dept}/${d}/${l}/${procs[0]}] subprocess: ${JSON.stringify(await options('subprocess'))}`);
        }
      }
    }
  }
  fs.writeFileSync('probe-emp-dept.txt', out.join('\n'));
});
