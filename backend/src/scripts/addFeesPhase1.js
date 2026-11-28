/**
 * Fees, phase 1 (concessions, arrears, late fine, receipts, challan numbers).
 *
 *   node src/scripts/addFeesPhase1.js            -> DRY RUN (changes nothing at all)
 *   node src/scripts/addFeesPhase1.js --apply    -> full backup, then the changes
 *
 * Adds columns (existing rows keep their data):
 *   fee_heads          frequency ENUM('monthly','yearly') DEFAULT 'monthly'
 *   fee_challan_items  fee_head_id becomes NULL-able; kind ENUM('fee','concession','arrears','fine') DEFAULT 'fee'; label
 *   fee_challans       challan_no (unique, filled as CH-000123 for existing rows); status gains 'carried';
 *                      carried_to_challan_id (FK fee_challans, SET NULL); fine_waived
 *   fee_payments       receipt_no (unique, filled as RC-000123); voided_at; voided_by (FK users, SET NULL); void_reason
 * Creates tables: campus_fee_settings, student_concessions.
 *
 * Run it BEFORE starting the backend that has these fee changes. Safe to re-run: done steps are skipped.
 */
require('dotenv').config();
const { sequelize, CampusFeeSettings, StudentConcession } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const columnInfo = async (table, column) => {
  const [[row]] = await sequelize.query(
    `SELECT COLUMN_TYPE AS type, IS_NULLABLE AS nullable FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = :table AND column_name = :column`,
    { replacements: { table, column } }
  );
  return row ?? null;
};
const hasIndex = async (table, index) => {
  const [[row]] = await sequelize.query(
    `SELECT COUNT(*) AS n FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = :table AND index_name = :index`,
    { replacements: { table, index } }
  );
  return Number(row.n) > 0;
};
const hasConstraint = async (table, name) => {
  const [[row]] = await sequelize.query(
    `SELECT COUNT(*) AS n FROM information_schema.table_constraints
     WHERE table_schema = DATABASE() AND table_name = :table AND constraint_name = :name`,
    { replacements: { table, name } }
  );
  return Number(row.n) > 0;
};
const hasTable = async (table) => {
  const [[row]] = await sequelize.query(
    'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :table',
    { replacements: { table } }
  );
  return Number(row.n) > 0;
};

// Each step: a label, a check (true = still to do) and the SQL.
const STEPS = [
  { label: 'fee_heads.frequency',
    todo: async () => !(await columnInfo('fee_heads', 'frequency')),
    sql: "ALTER TABLE `fee_heads` ADD COLUMN `frequency` ENUM('monthly','yearly') NOT NULL DEFAULT 'monthly' AFTER `category`" },
  { label: 'fee_challan_items.fee_head_id may be empty (arrears / fine lines)',
    todo: async () => (await columnInfo('fee_challan_items', 'fee_head_id'))?.nullable === 'NO',
    sql: 'ALTER TABLE `fee_challan_items` MODIFY COLUMN `fee_head_id` INT UNSIGNED NULL' },
  { label: 'fee_challan_items.kind',
    todo: async () => !(await columnInfo('fee_challan_items', 'kind')),
    sql: "ALTER TABLE `fee_challan_items` ADD COLUMN `kind` ENUM('fee','concession','arrears','fine') NOT NULL DEFAULT 'fee' AFTER `fee_head_id`" },
  { label: 'fee_challan_items.label',
    todo: async () => !(await columnInfo('fee_challan_items', 'label')),
    sql: 'ALTER TABLE `fee_challan_items` ADD COLUMN `label` VARCHAR(150) NULL AFTER `kind`' },
  { label: 'fee_challans.challan_no',
    todo: async () => !(await columnInfo('fee_challans', 'challan_no')),
    sql: 'ALTER TABLE `fee_challans` ADD COLUMN `challan_no` VARCHAR(30) NULL AFTER `session_id`' },
  { label: 'fill challan numbers of existing challans (CH-000123)',
    todo: async () => true,
    count: "SELECT COUNT(*) AS n FROM `fee_challans` WHERE `challan_no` IS NULL",
    sql: "UPDATE `fee_challans` SET `challan_no` = CONCAT('CH-', LPAD(`id`, 6, '0')) WHERE `challan_no` IS NULL" },
  { label: 'unique index on fee_challans.challan_no',
    todo: async () => !(await hasIndex('fee_challans', 'uq_challan_no')),
    sql: 'ALTER TABLE `fee_challans` ADD UNIQUE INDEX `uq_challan_no` (`challan_no`)' },
  { label: "fee_challans.status gains 'carried'",
    todo: async () => !String((await columnInfo('fee_challans', 'status'))?.type ?? '').includes('carried'),
    sql: "ALTER TABLE `fee_challans` MODIFY COLUMN `status` ENUM('unpaid','partial','paid','overdue','cancelled','carried') NOT NULL DEFAULT 'unpaid'" },
  { label: 'fee_challans.carried_to_challan_id',
    todo: async () => !(await columnInfo('fee_challans', 'carried_to_challan_id')),
    sql: 'ALTER TABLE `fee_challans` ADD COLUMN `carried_to_challan_id` INT UNSIGNED NULL AFTER `status`' },
  { label: 'foreign key fee_challans.carried_to_challan_id',
    todo: async () => !(await hasConstraint('fee_challans', 'fk_challan_carried_to')),
    sql: 'ALTER TABLE `fee_challans` ADD CONSTRAINT `fk_challan_carried_to` FOREIGN KEY (`carried_to_challan_id`) REFERENCES `fee_challans` (`id`) ON DELETE SET NULL ON UPDATE CASCADE' },
  { label: 'fee_challans.fine_waived',
    todo: async () => !(await columnInfo('fee_challans', 'fine_waived')),
    sql: 'ALTER TABLE `fee_challans` ADD COLUMN `fine_waived` TINYINT(1) NOT NULL DEFAULT 0 AFTER `carried_to_challan_id`' },
  { label: 'fee_payments.receipt_no',
    todo: async () => !(await columnInfo('fee_payments', 'receipt_no')),
    sql: 'ALTER TABLE `fee_payments` ADD COLUMN `receipt_no` VARCHAR(30) NULL AFTER `challan_id`' },
  { label: 'fill receipt numbers of existing payments (RC-000123)',
    todo: async () => true,
    count: "SELECT COUNT(*) AS n FROM `fee_payments` WHERE `receipt_no` IS NULL",
    sql: "UPDATE `fee_payments` SET `receipt_no` = CONCAT('RC-', LPAD(`id`, 6, '0')) WHERE `receipt_no` IS NULL" },
  { label: 'unique index on fee_payments.receipt_no',
    todo: async () => !(await hasIndex('fee_payments', 'uq_fee_payment_receipt_no')),
    sql: 'ALTER TABLE `fee_payments` ADD UNIQUE INDEX `uq_fee_payment_receipt_no` (`receipt_no`)' },
  { label: 'fee_payments.voided_at / voided_by / void_reason',
    todo: async () => !(await columnInfo('fee_payments', 'voided_at')),
    sql: 'ALTER TABLE `fee_payments` ADD COLUMN `voided_at` DATETIME NULL, ADD COLUMN `voided_by` INT UNSIGNED NULL, ADD COLUMN `void_reason` VARCHAR(255) NULL' },
  { label: 'foreign key fee_payments.voided_by',
    todo: async () => !(await hasConstraint('fee_payments', 'fk_fee_payment_voided_by')),
    sql: 'ALTER TABLE `fee_payments` ADD CONSTRAINT `fk_fee_payment_voided_by` FOREIGN KEY (`voided_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE' },
];

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');

  const todo = [];
  for (const step of STEPS) {
    if (step.count) {
      const exists = await columnInfo(step.count.includes('fee_challans') ? 'fee_challans' : 'fee_payments',
        step.count.includes('fee_challans') ? 'challan_no' : 'receipt_no');
      // The column is added by an earlier step: in a dry run it may not exist yet.
      const n = exists ? Number((await sequelize.query(step.count))[0][0].n)
        : Number((await sequelize.query(`SELECT COUNT(*) AS n FROM \`${step.count.includes('fee_challans') ? 'fee_challans' : 'fee_payments'}\``))[0][0].n);
      if (n === 0) { console.log(`already done, skipped: ${step.label}`); continue; }
      todo.push({ ...step, label: `${step.label} (${n} row(s))` });
    } else if (await step.todo()) {
      todo.push(step);
    } else {
      console.log(`already done, skipped: ${step.label}`);
    }
  }
  const tables = [];
  for (const Model of [CampusFeeSettings, StudentConcession]) {
    if (await hasTable(Model.getTableName())) console.log(`already there, skipped: table ${Model.getTableName()}`);
    else tables.push(Model);
  }

  if (!todo.length && !tables.length) {
    console.log('\nNothing to do: fees phase 1 is already in place.');
    await sequelize.close();
    return;
  }

  console.log('\nWould run:');
  for (const s of todo) console.log(`  - ${s.label}\n      ${s.sql};`);
  for (const M of tables) console.log(`  - create table ${M.getTableName()}`);

  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }

  const { file, size } = backup('fees-phase1');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const s of todo) {
    await sequelize.query(s.sql);
    console.log(`done: ${s.label}`);
  }
  for (const M of tables) {
    await M.sync();
    console.log(`done: table ${M.getTableName()}`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were applied; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
