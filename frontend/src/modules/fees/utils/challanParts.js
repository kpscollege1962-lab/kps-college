// A challan printed "individually": one slip per fee head CATEGORY, all on the same challan (same
// number). Same rule as the server (backend fees/utils/challanParts.js): change both together.
//   Fees        = "fees" lines + arrears / previous dues + late fine + concessions (a concession on a
//                 facility goes to Facilities)
//   Facilities  = "facilities" lines (transport, tour …)
//   Fines       = "fines" lines
// A payment made for one slip (payment.part) counts on it; a payment of the whole challan is shared
// Fees first, then Facilities, then Fines.
const money = (v) => Math.round((Number(v) || 0) * 100) / 100

export const PARTS = [
  { key: 'fees', label: 'Fees' },
  { key: 'facilities', label: 'Facilities' },
  { key: 'fines', label: 'Fines' },
]

export const partOfItem = (item) => {
  const kind = item.kind ?? 'fee'
  if (kind === 'fee') return item.category === 'facilities' ? 'facilities' : item.category === 'fines' ? 'fines' : 'fees'
  if (kind === 'concession') return item.category === 'facilities' ? 'facilities' : 'fees'
  return 'fees'
}

// -> the slips that have lines or money: [{ key, label, name, items, total, paid, balance, payments }]
// name = what the slip is called on the print: the one fee head it holds ("Transport Charges"), else
// the category ("Facilities"); the Fees slip has none (it prints as the normal fee challan)
export const challanParts = (challan) => {
  const parts = PARTS.map((p) => ({ ...p, items: [], total: 0, paid: 0, payments: [] }))
  const by = Object.fromEntries(parts.map((p) => [p.key, p]))
  for (const i of challan?.items ?? []) {
    const p = by[partOfItem(i)]
    p.items.push(i)
    p.total = money(p.total + money(i.amount))
  }
  const live = (challan?.payments ?? []).filter((p) => !p.voided).sort((a, b) => (a.id ?? 0) - (b.id ?? 0))
  for (const pay of live.filter((p) => by[p.part])) {
    const p = by[pay.part]
    p.paid = money(p.paid + money(pay.amount))
    p.payments.push({ ...pay, amount: money(pay.amount) })
  }
  for (const pay of live.filter((p) => !by[p.part])) {
    let rest = money(pay.amount)
    for (const p of parts) {
      const take = Math.min(rest, Math.max(0, money(p.total - p.paid)))
      if (take > 0) {
        p.paid = money(p.paid + take)
        p.payments.push({ ...pay, amount: money(take) })
        rest = money(rest - take)
      }
    }
    if (rest > 0) { by.fees.paid = money(by.fees.paid + rest); by.fees.payments.push({ ...pay, amount: rest }) }
  }
  return parts
    .filter((p) => p.items.length || p.paid)
    .map((p) => {
      const heads = [...new Set(p.items.filter((i) => (i.kind ?? 'fee') === 'fee').map((i) => i.label))]
      return { ...p, balance: money(p.total - p.paid), name: p.key === 'fees' ? '' : heads.length === 1 ? heads[0] : p.label }
    })
}

const OPEN = ['unpaid', 'partial']

// One challan as one slip: looks like a challan to every print (built-in sheets, designs, family
// sheet, fee card): only that slip's lines, its total / paid / balance and payments; the late fine
// only on the Fees slip; `group` = the slip's name (titles "TRANSPORT CHARGES CHALLAN", periods
// "Dec 2026 · Transport Charges").
export const sliceChallan = (c, part) => {
  const open = OPEN.includes(c.status)
  const balance = open ? part.balance : 0
  const status = ['carried', 'cancelled'].includes(c.status) ? c.status
    : balance <= 0 && part.total > 0 ? 'paid' : part.paid > 0 ? 'partial' : 'unpaid'
  return {
    ...c,
    items: part.items,
    payments: part.payments,
    total: part.total,
    paid: part.paid,
    balance,
    status,
    pendingFine: part.key === 'fees' ? c.pendingFine || 0 : 0,
    group: part.key === 'fees' ? c.group || '' : c.group ? `${c.group} · ${part.name}` : part.name,
    part: part.key,
    sliceKey: `${c.id}-${part.key}`,
  }
}

// Individual print: a challan holding lines of several categories -> one slip each; otherwise as it is
export const challanSlices = (c) => {
  const parts = challanParts(c)
  return parts.length > 1 ? parts.map((p) => sliceChallan(c, p)) : [c]
}

// print menu variant: 'bank' | 'cash', then ':split' = Individual (a slip per fee category) else
// Combined, and ':split:<part>' = only that slip (fees | facilities | fines)
export const variantKind = (variant) => String(variant ?? '').split(':')[0] || undefined
export const isSplit = (variant) => String(variant ?? '').split(':')[1] === 'split'
export const onlyPart = (variant) => (isSplit(variant) && PARTS.some((p) => p.key === String(variant).split(':')[2]) ? String(variant).split(':')[2] : null)

// only one slip: the challans that have it, as that slip (a challan with nothing else prints as it is)
const onlySlip = (c, key) => {
  const parts = challanParts(c)
  const part = parts.find((p) => p.key === key && p.items.length)
  if (!part) return []
  return parts.length > 1 ? [sliceChallan(c, part)] : [c]
}

// Individual print: each challan as its category slips (Fees / Facilities / Fines), or only the
// chosen slip; Combined: as it is
export const slicesFor = (list, variant) => {
  if (!isSplit(variant)) return list
  const only = onlyPart(variant)
  return only ? list.flatMap((c) => onlySlip(c, only)) : list.flatMap(challanSlices)
}

// "Transport Charges slip", "Fines slip": what an only-one-slip print is called in messages
export const partLabel = (key) => PARTS.find((p) => p.key === key)?.label ?? key

// A receipt of a payment made for one slip prints that slip (its name, total and balance after);
// a payment of the whole challan prints the whole challan
export const receiptChallan = (c, payment) => {
  if (!payment?.part || payment.part === 'fees' && !c.items?.some((i) => partOfItem(i) !== 'fees')) return c
  const part = challanParts(c).find((p) => p.key === payment.part)
  return part ? sliceChallan(c, part) : c
}
