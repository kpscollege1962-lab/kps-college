/**
 * Finance phases 2-4: cash / bank accounts + ledger, expenses, payroll.
 *
 *   node src/scripts/addFinance.js            -> DRY RUN (changes nothing at all)
 *   node src/scripts/addFinance.js --apply    -> full backup, then the changes
 *
 * Creates the missing tables: finance_accounts, finance_transactions (the money ledger),
 * expense_categories, expenses, staff_salary_structures, staff_advances, payroll_runs, payslips.
 * Adds fee_payments.account_id (FK finance_accounts, SET NULL).
 * Data:
 *   - every campus gets a "Cash in hand" account (default cash, opening balance 0) if it has none;
 *   - the usual expense categories are added if missing;
 *   - fee payments already received (not voided) are written into the ledger, into that campus's
 *     default cash account (bank / online payments too: move them later with a transfer if needed).
 *
 * Run it BEFORE starting the backend that has finance. Safe to re-run: done steps are skipped.
 */
require('dotenv').config();
const {
  sequelize, Campus, FinanceAccount, FinanceTransaction, ExpenseCategory, Expense,
  StaffSalaryStructure, StaffAdvance, PayrollRun, Payslip,
} = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const MODELS = [FinanceAccount, FinanceTransaction, ExpenseCategory, Expense, StaffSalaryStructure, StaffAdvance, PayrollRun, Payslip];
const CATEGORIES = [
  'Utilities (electricity, gas, water)', 'Rent', 'Internet & phone', 'Stationery & printing', 'Repairs & maintenance',
  'Cleaning & sanitation', 'Furniture & equipment', 'Transport & fuel', 'Events & functions', 'Books & teaching material',
  'Advertising', 'Bank charges', 'Refreshments', 'Taxes & fees', 'Miscellaneous',
];

const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t })).n) > 0;
const hasColumn = async (t, c) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c })).n) > 0;
const hasConstraint = async (t, n) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.table_constraints WHERE table_schema = DATABASE() AND table_name = :t AND constraint_name = :n', { t, n })).n) > 0;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');

  const tables = [];
  for (const M of MODELS) {
    if (await hasTable(M.getTableName())) console.log(`already there, skipped: table ${M.getTableName()}`);
    else tables.push(M);
  }
  const addColumn = !(await hasColumn('fee_payments', 'account_id'));
  if (!addColumn) console.log('already there, skipped: fee_payments.account_id');
  const addFk = !(await hasConstraint('fee_payments', 'fk_fee_payment_account'));

  const campuses = await Campus.findAll({ attributes: ['id', 'name'] });
  const accountsExist = await hasTable('finance_accounts');
  const needCash = [];
  for (const c of campuses) {
    const n = accountsExist ? Number((await one("SELECT COUNT(*) AS n FROM finance_accounts WHERE campus_id = :id AND type = 'cash'", { id: c.id })).n) : 0;
    if (!n) needCash.push(c);
  }
  const catsExist = await hasTable('expense_categories');
  const existingCats = catsExist ? (await sequelize.query('SELECT name FROM expense_categories'))[0].map((r) => r.name) : [];
  const newCats = CATEGORIES.filter((c) => !existingCats.includes(c));
  const payments = (await sequelize.query(
    `SELECT p.id, p.amount, p.payment_date, p.receipt_no, p.received_by, c.campus_id
       FROM fee_payments p JOIN fee_challans c ON c.id = p.challan_id
      WHERE p.voided_at IS NULL ${addColumn ? '' : 'AND p.account_id IS NULL'}`,
  ))[0];

  console.log('\nWould do:');
  for (const M of tables) console.log(`  - create table ${M.getTableName()}`);
  if (addColumn) console.log('  - add fee_payments.account_id');
  if (addFk) console.log('  - foreign key fee_payments.account_id -> finance_accounts');
  for (const c of needCash) console.log(`  - "Cash in hand" account for ${c.name}`);
  if (newCats.length) console.log(`  - ${newCats.length} expense categories: ${newCats.join(', ')}`);
  if (payments.length) console.log(`  - write ${payments.length} received fee payment(s) into the ledger (default cash account)`);

  if (!tables.length && !addColumn && !addFk && !needCash.length && !newCats.length && !payments.length) {
    console.log('  nothing: finance is already in place.');
    await sequelize.close();
    return;
  }
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }

  const { file, size } = backup('finance');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const M of tables) { await M.sync(); console.log(`done: table ${M.getTableName()}`); }
  if (addColumn) {
    await sequelize.query('ALTER TABLE `fee_payments` ADD COLUMN `account_id` INT UNSIGNED NULL AFTER `challan_id`');
    console.log('done: fee_payments.account_id');
  }
  if (addFk) {
    await sequelize.query('ALTER TABLE `fee_payments` ADD CONSTRAINT `fk_fee_payment_account` FOREIGN KEY (`account_id`) REFERENCES `finance_accounts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE');
    console.log('done: foreign key fee_payments.account_id');
  }
  await sequelize.transaction(async (transaction) => {
    for (const c of needCash) {
      await FinanceAccount.create({
        campus_id: c.id, name: 'Cash in hand', type: 'cash', opening_balance: 0, opening_date: today(), is_default: true,
      }, { transaction });
      console.log(`done: "Cash in hand" for ${c.name}`);
    }
    for (const name of newCats) await ExpenseCategory.create({ name }, { transaction });
    if (newCats.length) console.log(`done: ${newCats.length} expense categories`);
    for (const p of payments) {
      const cash = await FinanceAccount.findOne({ where: { campus_id: p.campus_id, type: 'cash' }, order: [['is_default', 'DESC'], ['id', 'ASC']], transaction });
      await sequelize.query('UPDATE fee_payments SET account_id = :a WHERE id = :id', { replacements: { a: cash.id, id: p.id }, transaction });
      await FinanceTransaction.create({
        campus_id: p.campus_id, account_id: cash.id, txn_date: p.payment_date, direction: 'in', amount: p.amount,
        source_type: 'fee_payment', source_id: p.id, description: `Fee receipt ${p.receipt_no ?? p.id}`, created_by: p.received_by,
      }, { transaction });
    }
    if (payments.length) console.log(`done: ${payments.length} fee payment(s) written into the ledger`);
  });
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were applied; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
