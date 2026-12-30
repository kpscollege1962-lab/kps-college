const { CampusFeeSettings } = require('../../../models');
const { localToday } = require('../../rota/utils/localDate');

// Money is DECIMAL(10,2): work in rupees, round to paisa.
const money = (v) => Math.round((parseFloat(v ?? 0) || 0) * 100) / 100;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const periodLabel = (month, year) => `${MONTHS[month - 1]} ${year}`;
const periodIndex = (month, year) => year * 12 + (month - 1);

const pad6 = (id) => String(id).padStart(6, '0');
const challanNoFor = (id) => `CH-${pad6(id)}`;
const receiptNoFor = (id) => `RC-${pad6(id)}`;

const addDays = (isoDate, days) => {
  const [y, m, d] = String(isoDate).slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
};

// Clamps a due day to the month's last day (31 in February -> 28/29).
const buildDueDate = (year, month, dueDay) => {
  const lastDay = new Date(year, month, 0).getDate();
  const day = Math.min(dueDay, lastDay);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const OPEN = ['unpaid', 'partial'];
const statusFor = (total, paid) => {
  if (money(total) <= 0) return 'paid';
  if (money(paid) <= 0) return 'unpaid';
  return money(paid) >= money(total) ? 'paid' : 'partial';
};

const DEFAULT_SETTINGS = {
  late_fine_amount: 0, fine_grace_days: 0, bank_name: null, bank_account_title: null, bank_account_no: null, challan_note: null,
};
const getFeeSettings = async (campusId, transaction) => {
  const row = await CampusFeeSettings.findOne({ where: { campus_id: campusId }, transaction });
  return row ? row.toJSON() : { campus_id: campusId, ...DEFAULT_SETTINGS };
};

// The late fine this open challan would get if paid (or carried forward) on `today`, or 0.
// Once per challan; never when the fine was waived or the campus has no fine.
const fineDueOn = (challan, items, settings, today = localToday()) => {
  const fine = money(settings.late_fine_amount);
  if (fine <= 0 || challan.fine_waived || !OPEN.includes(challan.status)) return 0;
  // the campus's late fine is for the main fee challan; separate challans (transport, exam, fines …,
  // step 67) get none
  if (challan.challan_group) return 0;
  if ((items ?? []).some((i) => i.kind === 'fine')) return 0;
  return today > addDays(challan.due_date, settings.fine_grace_days ?? 0) ? fine : 0;
};

module.exports = {
  money, MONTHS, periodLabel, periodIndex, challanNoFor, receiptNoFor, addDays, buildDueDate,
  OPEN, statusFor, getFeeSettings, fineDueOn, localToday,
};
