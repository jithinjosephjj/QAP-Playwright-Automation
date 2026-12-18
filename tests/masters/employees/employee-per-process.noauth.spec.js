const { test, expect } = require('../../../fixtures/test-fixtures');
const env = require('../../../utils/env');
const { RUN_ID } = require('../../../utils/unique');
const { DEMO_FILES } = require('../../../utils/demo-files');
const { DEPARTMENTS } = require('./employee-process-data');

/**
 * Masters > Employee per process - HRMS > Setup > Employee (/hrm/employee-setup).
 *
 * For each department (Procurement, Production) creates ONE employee per
 * process, each as its own independent workflow (own test: login -> open
 * Employee -> Add -> fill -> Submit -> verify in list), so one failing process
 * never blocks the others.
 *
 * Naming (unique per run, so re-runs never collide):
 *   First Name   : department (Procurement / Production)
 *   Last Name    : process name, letters/digits only (e.g. TransferIN)
 *   Display Name : "<Process> Emp <RUN>"  e.g. "Transfer IN Emp 7Q2K"
 *   Sales Code   : <dept code><RUN><nn>   e.g. PRC7Q2K03 (Manual generation)
 *
 * Data per client in employee-process-data.js. Save endpoint
 * POST Employee/CreateEmployee -> { code: 1001, "Saved successfully!" }.
 *
 * MUST run headed - see README (Device Radar gate + Local Network Access).
 */

const SFX = RUN_ID.slice(-4);
const depts = DEPARTMENTS[env.CLIENT] || [];

async function login(loginPage, page) {
  await loginPage.open();
  await loginPage.login();
  await loginPage.throwIfGated();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 60_000 });
}

test.describe('Masters - Employee per department process', () => {
  test.skip(!depts.length, `no employee-per-process data for client "${env.CLIENT}"`);

  for (const d of depts) {
    test.describe(`${d.department} department`, () => {
      for (const [i, p] of d.processes.entries()) {
        const nn = String(i + 1).padStart(2, '0');
        const tcId = `TC-EMP-${d.code}-${nn}`;

        test(`${tcId} create employee for process "${p.process}"`, async ({ loginPage, employeePage, page }) => {
          test.setTimeout(300_000);
          const u = {
            firstName: d.department,
            lastName: p.process.replace(/[^A-Za-z0-9]/g, ''),
            displayName: `${p.process} Emp ${SFX}`,
            salesCode: `${d.code}${SFX}${nn}`,
          };
          console.log(`${tcId}: ${d.department} / ${d.designation} / ${d.level} / ${p.process} -> "${u.displayName}" (sales code ${u.salesCode})`);

          await login(loginPage, page);
          await employeePage.open();
          await employeePage.openAddWizard();

          await employeePage.setProfilePhoto(DEMO_FILES.profile)
            .catch((e) => console.log('employee profile photo skipped:', String(e).split(/\r?\n/)[0]));
          await employeePage.fillEmployee(u, {
            department: d.department,
            designation: d.designation,
            level: d.level,
            process: p.process,
            subprocess: p.subprocess,
            strict: true, // a missing process must fail, not silently pick another
          });
          // the chosen process really is the one on the form
          expect(await employeePage.selectValue('process')).toContain(p.process);

          const response = await employeePage.submit();
          expect(response).toBeTruthy();
          expect(JSON.stringify(response)).toMatch(/success/i);
          console.log(`Employee saved: ${u.displayName} (code ${response.data && response.data.employeeCode})`);

          await employeePage.verifyRowInList(u.displayName);
        });
      }
    });
  }
});
