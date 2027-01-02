const { Op } = require('sequelize');
const {
  Staff, StaffPosting, StaffSalaryStructure, StaffAdvance, PayrollRun, Payslip, FinanceAccount, User, sequelize,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { tell } = require('../../../utils/messageEvents');
const { money, periodLabel } = require('../../fees/utils/feeMath');
const { localToday } = require('../../rota/utils/localDate');
const { findAccount, postTxn, voidBySource, userName } = require('./ledger.service');

// ── Payroll ──────────────────────────────────────────────────────────────────────
// Salary structure per staff member (history by effective date), advances recovered in
// instalments, and a monthly run per campus: draft (payslips editable) -> approved -> paid.
// Payslip: gross = basic + allowances + bonus; deductions = fixed deductions + unpaid leave
// (basic + allowances) / days in month × unpaid days) + advance instalment; net = gross - deductions.

const sumLines = (lines) => money((lines ?? []).reduce((s, l) => s + money(l.amount), 0));
const cleanLines = (lines) => (lines ?? [])
  .map((l) => ({ name: String(l.name ?? '').trim(), amount: money(l.amount) }))
  .filter((l) => l.name && l.amount > 0);
const monthEnd = (month, year) => `${year}-${String(month).padStart(2, '0')}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;

const structureDto = (s) => s && ({
  id: s.id, staffId: s.staff_id, effectiveFrom: s.effective_from, basic: money(s.basic),
  allowances: s.allowances ?? [], deductions: s.deductions ?? [], note: s.note,
  gross: money(money(s.basic) + sumLines(s.allowances)),
  net: money(money(s.basic) + sumLines(s.allowances) - sumLines(s.deductions)),
  createdAt: s.createdAt,
});

const campusStaff = async (campusId) => {
  const postings = await StaffPosting.findAll({
    where: { campus_id: campusId, is_active: 1 },
    include: [{ model: Staff, as: 'staff', required: true, attributes: ['id', 'full_name', 'gender', 'user_id', 'photo_url'] }],
  });
  return postings.map((p) => ({ staffId: p.staff.id, fullName: p.staff.full_name, employeeNo: p.employee_no ?? null }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
};

const currentStructures = async (campusId, staffIds, onDate) => {
  if (!staffIds.length) return new Map();
  const rows = await StaffSalaryStructure.findAll({
    where: { campus_id: campusId, staff_id: { [Op.in]: staffIds }, effective_from: { [Op.lte]: onDate } },
    order: [['effective_from', 'DESC'], ['id', 'DESC']],
  });
  const map = new Map();
  for (const r of rows) if (!map.has(r.staff_id)) map.set(r.staff_id, r);
  return map;
};

// Staff of the campus with their current pay and open advances.
const listStaffPay = async ({ campusId }) => {
  const staff = await campusStaff(campusId);
  const ids = staff.map((s) => s.staffId);
  const [current, advances] = await Promise.all([
    currentStructures(campusId, ids, localToday()),
    ids.length ? StaffAdvance.findAll({ where: { campus_id: campusId, staff_id: { [Op.in]: ids }, status: 'open' } }) : [],
  ]);
  return staff.map((s) => ({
    ...s,
    salary: structureDto(current.get(s.staffId)) ?? null,
    advanceOwed: money(advances.filter((a) => a.staff_id === s.staffId).reduce((t, a) => t + money(a.amount) - money(a.recovered), 0)),
  }));
};

const assertCampusStaff = async (campusId, staffId) => {
  const p = await StaffPosting.findOne({ where: { campus_id: campusId, staff_id: staffId } });
  if (!p) throw new ApiError(422, 'This person is not staff of this campus');
};

const salaryHistory = async ({ campusId, staffId }) => {
  await assertCampusStaff(campusId, staffId);
  const rows = await StaffSalaryStructure.findAll({ where: { campus_id: campusId, staff_id: staffId }, order: [['effective_from', 'DESC'], ['id', 'DESC']] });
  return rows.map(structureDto);
};

const setSalary = async ({ campusId, staffId, effectiveFrom, basic, allowances, deductions, note, userId }) => {
  await assertCampusStaff(campusId, staffId);
  if (money(basic) <= 0) throw new ApiError(422, 'Enter the basic pay');
  const row = await StaffSalaryStructure.create({
    campus_id: campusId, staff_id: staffId, effective_from: effectiveFrom, basic: money(basic),
    allowances: cleanLines(allowances), deductions: cleanLines(deductions), note: note?.trim() || null, created_by: userId,
  });
  return structureDto(row);
};

// ── Advances ─────────────────────────────────────────────────────────────────────
const advanceDto = (a) => ({
  id: a.id, staffId: a.staff_id, staffName: a.staff?.full_name ?? null, accountId: a.account_id, accountName: a.account?.name ?? null,
  givenDate: a.given_date, amount: money(a.amount), installment: money(a.installment), recovered: money(a.recovered),
  remaining: money(money(a.amount) - money(a.recovered)), status: a.status, note: a.note, createdAt: a.createdAt,
});

const listAdvances = async ({ campusId, status }) => {
  const rows = await StaffAdvance.findAll({
    where: { campus_id: campusId, ...(status ? { status } : {}) },
    include: [{ model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender', 'photo_url'] }, { model: FinanceAccount, as: 'account', attributes: ['id', 'name'] }],
    order: [['status', 'ASC'], ['given_date', 'DESC']],
  });
  return rows.map(advanceDto);
};

const giveAdvance = async ({ campusId, staffId, accountId, givenDate, amount, installment, note, userId, actor = null }) => {
  await assertCampusStaff(campusId, staffId);
  if (money(installment) <= 0 || money(installment) > money(amount)) throw new ApiError(422, 'The monthly instalment must be more than 0 and not more than the advance');
  const id = await sequelize.transaction(async (transaction) => {
    await findAccount(campusId, accountId, transaction);
    const staff = await Staff.findByPk(staffId, { attributes: ['id', 'full_name', 'gender'], transaction });
    const a = await StaffAdvance.create({
      campus_id: campusId, staff_id: staffId, account_id: accountId, given_date: givenDate || localToday(),
      amount: money(amount), installment: money(installment), recovered: 0, status: 'open', note: note?.trim() || null, created_by: userId,
    }, { transaction });
    await postTxn({
      campusId, accountId, date: a.given_date, direction: 'out', amount, sourceType: 'advance', sourceId: a.id,
      description: `Advance to ${staff.full_name}`, userId, actor,
    }, transaction);
    return a.id;
  });
  return advanceDto(await StaffAdvance.findByPk(id, { include: [{ model: Staff, as: 'staff' }, { model: FinanceAccount, as: 'account' }] }));
};

// Only an advance nothing has been recovered from (and not on an unpaid payslip) can be cancelled.
const cancelAdvance = async ({ campusId, id, userId, reason }) => sequelize.transaction(async (transaction) => {
  const a = await StaffAdvance.findOne({ where: { id, campus_id: campusId }, transaction, lock: transaction.LOCK.UPDATE });
  if (!a) throw new ApiError(404, 'Advance not found');
  if (a.status !== 'open' || money(a.recovered) > 0) throw new ApiError(409, 'Only an advance with nothing recovered yet can be cancelled');
  const onSlip = await Payslip.findOne({
    where: { advance_id: a.id }, include: [{ model: PayrollRun, as: 'run', where: { status: { [Op.in]: ['draft', 'approved'] } } }], transaction,
  });
  if (onSlip) throw new ApiError(409, 'This advance is on a payroll that is not paid yet: remove it from that payslip first');
  await voidBySource('advance', a.id, { userId, reason }, transaction);
  await a.update({ status: 'cancelled', note: [a.note, `Cancelled: ${reason}`].filter(Boolean).join(' · ') }, { transaction });
});

// ── Payroll runs ─────────────────────────────────────────────────────────────────
const computeSlip = (slip, month, year) => {
  const allowances = sumLines(slip.allowances);
  const days = new Date(year, month, 0).getDate();
  const unpaid = money((money(slip.basic) + allowances) / days * Number(slip.unpaid_days || 0));
  const gross = money(money(slip.basic) + allowances + money(slip.bonus));
  const totalDeductions = money(sumLines(slip.deductions) + unpaid + money(slip.advance_recovery));
  return { unpaid_deduction: unpaid, gross, total_deductions: totalDeductions, net: money(gross - totalDeductions) };
};

const slipDto = (p) => ({
  id: p.id, runId: p.payroll_run_id, staffId: p.staff_id, staffName: p.staff?.full_name ?? null, staffPhotoUrl: p.staff?.photo_url ?? null,
  basic: money(p.basic), allowances: p.allowances ?? [], deductions: p.deductions ?? [], bonus: money(p.bonus),
  unpaidDays: Number(p.unpaid_days), unpaidDeduction: money(p.unpaid_deduction),
  advanceId: p.advance_id, advanceRecovery: money(p.advance_recovery),
  gross: money(p.gross), totalDeductions: money(p.total_deductions), net: money(p.net), note: p.note,
});

const runDto = (r, slips) => ({
  id: r.id, campusId: r.campus_id, month: r.month, year: r.year, period: periodLabel(r.month, r.year), status: r.status,
  accountId: r.account_id, accountName: r.account?.name ?? null, paidDate: r.paid_date,
  approvedByName: userName(r.approvedByUser), approvedAt: r.approved_at, createdAt: r.createdAt,
  ...(slips ? {
    payslips: slips.map(slipDto).sort((a, b) => String(a.staffName).localeCompare(String(b.staffName))),
    totals: {
      staff: slips.length,
      gross: money(slips.reduce((s, p) => s + money(p.gross), 0)),
      deductions: money(slips.reduce((s, p) => s + money(p.total_deductions), 0)),
      advanceRecovery: money(slips.reduce((s, p) => s + money(p.advance_recovery), 0)),
      net: money(slips.reduce((s, p) => s + money(p.net), 0)),
    },
  } : {}),
});

const runIncludes = [
  { model: FinanceAccount, as: 'account', attributes: ['id', 'name'] },
  { model: User, as: 'approvedByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
];

const listRuns = async ({ campusId }) => {
  const runs = await PayrollRun.findAll({
    where: { campus_id: campusId }, include: [...runIncludes, { model: Payslip, as: 'payslips', attributes: ['gross', 'net', 'total_deductions', 'advance_recovery'] }],
    order: [['year', 'DESC'], ['month', 'DESC'], ['id', 'DESC']],
  });
  return runs.map((r) => { const d = runDto(r, r.payslips); delete d.payslips; return d; });
};

const getRun = async ({ campusId, id }) => {
  const r = await PayrollRun.findOne({
    where: { id, campus_id: campusId },
    include: [...runIncludes, { model: Payslip, as: 'payslips', include: [{ model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender', 'photo_url'] }] }],
  });
  if (!r) throw new ApiError(404, 'Payroll not found');
  return runDto(r, r.payslips);
};

// New draft run: a payslip for every active staff member with a salary effective by month end;
// the oldest open advance's instalment is put on their payslip.
const createRun = async ({ campusId, month, year, userId }) => {
  const clash = await PayrollRun.findOne({ where: { campus_id: campusId, month, year, status: { [Op.ne]: 'cancelled' } } });
  if (clash) throw new ApiError(409, `The payroll for ${periodLabel(month, year)} already exists`);
  const staff = await campusStaff(campusId);
  const structures = await currentStructures(campusId, staff.map((s) => s.staffId), monthEnd(month, year));
  const withPay = staff.filter((s) => structures.has(s.staffId));
  if (!withPay.length) throw new ApiError(422, 'No staff of this campus has a salary set yet: set salaries first');
  const advances = await StaffAdvance.findAll({
    where: { campus_id: campusId, status: 'open', staff_id: { [Op.in]: withPay.map((s) => s.staffId) } },
    order: [['given_date', 'ASC'], ['id', 'ASC']],
  });

  const id = await sequelize.transaction(async (transaction) => {
    const run = await PayrollRun.create({ campus_id: campusId, month, year, status: 'draft', created_by: userId }, { transaction });
    for (const s of withPay) {
      const st = structures.get(s.staffId);
      const adv = advances.find((a) => a.staff_id === s.staffId);
      const recovery = adv ? Math.min(money(adv.installment), money(money(adv.amount) - money(adv.recovered))) : 0;
      const slip = {
        payroll_run_id: run.id, staff_id: s.staffId, basic: money(st.basic), allowances: st.allowances ?? [], deductions: st.deductions ?? [],
        bonus: 0, unpaid_days: 0, advance_id: adv?.id ?? null, advance_recovery: recovery,
      };
      await Payslip.create({ ...slip, ...computeSlip(slip, month, year) }, { transaction });
    }
    return run.id;
  });
  return getRun({ campusId, id });
};

const updatePayslip = async ({ campusId, id, data }) => {
  const runId = await sequelize.transaction(async (transaction) => {
    const p = await Payslip.findByPk(id, { include: [{ model: PayrollRun, as: 'run' }], transaction, lock: transaction.LOCK.UPDATE });
    if (!p || p.run.campus_id !== campusId) throw new ApiError(404, 'Payslip not found');
    if (p.run.status !== 'draft') throw new ApiError(409, 'Only a draft payroll can be changed');
    const next = {
      bonus: data.bonus !== undefined ? money(data.bonus) : money(p.bonus),
      unpaid_days: data.unpaidDays !== undefined ? Number(data.unpaidDays) : Number(p.unpaid_days),
      advance_recovery: data.advanceRecovery !== undefined ? money(data.advanceRecovery) : money(p.advance_recovery),
      allowances: data.allowances !== undefined ? cleanLines(data.allowances) : p.allowances,
      deductions: data.deductions !== undefined ? cleanLines(data.deductions) : p.deductions,
      note: data.note !== undefined ? (data.note?.trim() || null) : p.note,
    };
    const days = new Date(p.run.year, p.run.month, 0).getDate();
    if (next.unpaid_days < 0 || next.unpaid_days > days) throw new ApiError(422, `Unpaid days must be between 0 and ${days}`);
    if (next.advance_recovery > 0) {
      const adv = p.advance_id && await StaffAdvance.findByPk(p.advance_id, { transaction });
      if (!adv) throw new ApiError(422, 'This staff member has no open advance to recover');
      const left = money(money(adv.amount) - money(adv.recovered));
      if (next.advance_recovery > left) throw new ApiError(422, `Only Rs ${left} of the advance is left to recover`);
    }
    const calc = computeSlip({ ...next, basic: p.basic }, p.run.month, p.run.year);
    if (calc.net < 0) throw new ApiError(422, 'Deductions are more than the pay');
    await p.update({ ...next, ...calc }, { transaction });
    return p.payroll_run_id;
  });
  return getRun({ campusId, id: runId });
};

const setRunStatus = async ({ campusId, id, action, userId, accountId, paidDate, actor = null }) => {
  await sequelize.transaction(async (transaction) => {
    const run = await PayrollRun.findOne({ where: { id, campus_id: campusId }, transaction, lock: transaction.LOCK.UPDATE });
    if (!run) throw new ApiError(404, 'Payroll not found');
    if (action === 'approve') {
      if (run.status !== 'draft') throw new ApiError(409, 'Only a draft payroll can be approved');
      await run.update({ status: 'approved', approved_by: userId, approved_at: new Date() }, { transaction });
    } else if (action === 'reopen') {
      if (run.status !== 'approved') throw new ApiError(409, 'Only an approved (unpaid) payroll can go back to draft');
      await run.update({ status: 'draft', approved_by: null, approved_at: null }, { transaction });
    } else if (action === 'cancel') {
      if (!['draft', 'approved'].includes(run.status)) throw new ApiError(409, 'A paid payroll cannot be cancelled');
      await run.update({ status: 'cancelled' }, { transaction });
    } else if (action === 'pay') {
      if (run.status !== 'approved') throw new ApiError(409, 'Approve the payroll before paying it');
      await findAccount(campusId, accountId, transaction);
      const date = paidDate || localToday();
      const slips = await Payslip.findAll({ where: { payroll_run_id: run.id }, include: [{ model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender', 'photo_url'] }], transaction });
      for (const p of slips) {
        if (money(p.net) > 0) {
          await postTxn({
            campusId, accountId, date, direction: 'out', amount: p.net, sourceType: 'salary', sourceId: p.id,
            description: `Salary ${periodLabel(run.month, run.year)} · ${p.staff?.full_name ?? ''}`, userId, actor,
          }, transaction);
        }
        if (p.advance_id && money(p.advance_recovery) > 0) {
          const adv = await StaffAdvance.findByPk(p.advance_id, { transaction, lock: transaction.LOCK.UPDATE });
          const recovered = money(money(adv.recovered) + money(p.advance_recovery));
          await adv.update({ recovered, status: recovered >= money(adv.amount) ? 'closed' : 'open' }, { transaction });
        }
      }
      await run.update({ status: 'paid', account_id: accountId, paid_date: date, paid_by: userId }, { transaction });
    }
  });
  if (action === 'pay') tell('salaryPaid', id);
  return getRun({ campusId, id });
};

// ── Own payslips (staff) ─────────────────────────────────────────────────────────
const myPayslips = async (userId) => {
  const staff = await Staff.findOne({ where: { user_id: userId }, attributes: ['id', 'full_name', 'gender', 'photo_url'] });
  if (!staff) return { staffName: null, payslips: [] };
  const slips = await Payslip.findAll({
    where: { staff_id: staff.id },
    include: [{ model: PayrollRun, as: 'run', where: { status: { [Op.in]: ['approved', 'paid'] } } }],
  });
  return {
    staffName: staff.full_name,
    payslips: slips
      .sort((a, b) => (b.run.year * 12 + b.run.month) - (a.run.year * 12 + a.run.month))
      .map((p) => ({ ...slipDto(p), staffPhotoUrl: staff.photo_url ?? null, period: periodLabel(p.run.month, p.run.year), month: p.run.month, year: p.run.year, status: p.run.status, paidDate: p.run.paid_date, campusId: p.run.campus_id })),
  };
};

module.exports = {
  listStaffPay, salaryHistory, setSalary, listAdvances, giveAdvance, cancelAdvance,
  listRuns, getRun, createRun, updatePayslip, setRunStatus, myPayslips,
};
