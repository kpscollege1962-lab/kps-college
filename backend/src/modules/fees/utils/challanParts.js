// A challan printed "individually" (31 Dec 2026, client): one slip per fee head CATEGORY, all on the
// same challan (one number, one total):
//   Fees        = fee lines of category "fees" (tuition, annual, exam …) + arrears / previous dues +
//                 the late fine + concessions (a concession on a facility goes to Facilities)
//   Facilities  = fee lines of category "facilities" (transport, tour …)
//   Fines       = fee lines of category "fines"
// A slip is paid on its own: the payment is saved with that part (fee_payments.challan_part). A
// payment of the whole challan (no part) is shared over the slips, Fees first, then Facilities, then
// Fines, after the payments of a slip have been counted on it. The browser has the same rule
// (frontend fees/utils/challanParts.js): change both together.
const money = (v) => Math.round((Number(v) || 0) * 100) / 100;

const PARTS = [
  { key: 'fees', label: 'Fees' },
  { key: 'facilities', label: 'Facilities' },
  { key: 'fines', label: 'Fines' },
];
const PART_KEYS = PARTS.map((p) => p.key);

// item: { kind, category } (category = the fee head's category; none = fees)
const partOfItem = (item) => {
  const kind = item.kind ?? 'fee';
  if (kind === 'fee') return item.category === 'facilities' ? 'facilities' : item.category === 'fines' ? 'fines' : 'fees';
  if (kind === 'concession') return item.category === 'facilities' ? 'facilities' : 'fees';
  return 'fees'; // arrears, previous dues, late fine
};

// items [{ kind, category, amount }], payments [{ id, amount, part, voided }]
// -> the slips that have lines or money: [{ key, label, items, total, paid, balance, payments [{ payment, amount }] }]
const challanParts = (items, payments = []) => {
  const parts = PARTS.map((p) => ({ ...p, items: [], total: 0, paid: 0, payments: [] }));
  const by = Object.fromEntries(parts.map((p) => [p.key, p]));
  for (const i of items ?? []) {
    const p = by[partOfItem(i)];
    p.items.push(i);
    p.total = money(p.total + money(i.amount));
  }
  const live = (payments ?? []).filter((p) => !p.voided).sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
  for (const pay of live.filter((p) => by[p.part])) {
    const p = by[pay.part];
    p.paid = money(p.paid + money(pay.amount));
    p.payments.push({ payment: pay, amount: money(pay.amount) });
  }
  for (const pay of live.filter((p) => !by[p.part])) {
    let rest = money(pay.amount);
    for (const p of parts) {
      const take = Math.min(rest, Math.max(0, money(p.total - p.paid)));
      if (take > 0) {
        p.paid = money(p.paid + take);
        p.payments.push({ payment: pay, amount: money(take) });
        rest = money(rest - take);
      }
    }
    if (rest > 0) { by.fees.paid = money(by.fees.paid + rest); by.fees.payments.push({ payment: pay, amount: rest }); }
  }
  return parts
    .filter((p) => p.items.length || p.paid)
    .map((p) => ({ ...p, balance: money(p.total - p.paid) }));
};

module.exports = { PARTS, PART_KEYS, partOfItem, challanParts };
