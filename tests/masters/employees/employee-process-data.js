/**
 * Employee-per-process master data, per client and department.
 *
 * Probed live on qap (Kakkanad, legal entity "Gold & Diamonds") 18-12-2026
 * with tests/probe/employee-dept-process-probe.noauth.spec.js. The Employee
 * form filters Process by department + designation + level, and these are the
 * only designation/level combinations that offer any process:
 *
 *   Procurement / Procurement Supervisor / L2 -> 7 processes (some with sub-processes)
 *   Production  / QA Level Desig S1KL   / L1 -> 1 process (Stone Setting XM2N)
 *     (designations "QA Designation PENL" and "QA Level Desig Q92D" have no
 *      level, and "Barcode" under Procurement has none either)
 *
 * One employee is created per process. When a new process is added to a
 * department, add it here (re-run the probe to see the exact option text).
 * subprocess omitted -> the first Sub Process offered is picked (the field is
 * required when the process has sub-processes, e.g. Lot FVHK, Set Tag Process)
 * and left empty when the process has none.
 */
const DEPARTMENTS = {
  qap: [
    {
      department: 'Procurement',
      code: 'PRC',
      designation: 'Procurement Supervisor',
      level: 'L2',
      processes: [
        { process: 'BARCODE' },
        { process: 'Lot FVHK' },
        { process: 'Purchase Return FVHK' },
        { process: 'Remodel FVHK' },
        { process: 'Set Tag Process' },
        { process: 'Transfer IN' },
        { process: 'Transfer Out' },
      ],
    },
    {
      department: 'Production',
      code: 'PRD',
      designation: 'QA Level Desig S1KL',
      level: 'L1',
      processes: [
        { process: 'Stone Setting XM2N', subprocess: 'Stone Setting Inspection XM2N' },
      ],
    },
  ],
};

module.exports = { DEPARTMENTS };
