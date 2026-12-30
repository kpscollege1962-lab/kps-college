const { money } = require('./feeMath');

const KIND_LABELS = {
  sibling: 'Sibling', staff_child: 'Staff child', merit: 'Merit', need: 'Need-based', medical: 'Medical leave', other: 'Concession',
};
const SIBLING_LABEL = `Concession: ${KIND_LABELS.sibling} (`;

// ── Concession lines for one student's fee lines ─────────────────────────────────
// Several concessions together (a permanent sibling one + a temporary one) never take more off a
// fee than the fee itself: each takes its share from what is still left of its fees.
// Used by Generate challans and by concessionSync (challans that already exist). A fee line may
// carry `owner` (the challan it is on); the concession lines then carry it too, one per challan.
const concessionLines = (feeLines, concessions, headById) => {
  const lines = [];
  const left = feeLines.map((l) => money(l.amount));
  for (const c of concessions) {
    // One head, or "all": every MONTHLY head of the "fees" category (tuition etc.; not facilities or fines).
    const targets = feeLines.map((l, i) => i).filter((i) => {
      const l = feeLines[i];
      if (c.fee_head_id) return l.fee_head_id === c.fee_head_id;
      const head = headById.get(l.fee_head_id);
      return head?.frequency === 'monthly' && head?.category === 'fees';
    });
    const base = money(targets.reduce((sum, i) => sum + money(feeLines[i].amount), 0));
    const room = money(targets.reduce((sum, i) => sum + left[i], 0));
    if (base <= 0 || room <= 0) continue;
    const wanted = c.mode === 'percent'
      ? money(base * Math.min(money(c.value), 100) / 100)
      : money(c.value);
    const off = Math.min(wanted, room);
    if (off <= 0) continue;
    let rest = off;
    // what it takes from each challan (step 67: the fee lines of one month may sit on separate
    // challans, `owner`; one concession is taken ONCE and split over them)
    const byOwner = new Map();
    for (const i of targets) {
      const take = Math.min(left[i], rest);
      left[i] = money(left[i] - take);
      rest = money(rest - take);
      if (take > 0) byOwner.set(feeLines[i].owner, money((byOwner.get(feeLines[i].owner) ?? 0) + take));
    }
    const what = c.mode === 'percent' ? `${money(c.value)}%` : `Rs ${money(c.value)}`;
    const head = c.fee_head_id ? ` on ${headById.get(c.fee_head_id)?.name ?? 'fee'}` : '';
    for (const [owner, amount] of byOwner) {
      lines.push({
        fee_head_id: c.fee_head_id ?? null,
        kind: 'concession',
        label: c.label ?? `Concession: ${KIND_LABELS[c.kind] ?? 'Concession'} (${what}${head})`,
        amount: -amount,
        ...(owner !== undefined ? { owner } : {}),
      });
    }
  }
  return lines;
};

module.exports = { concessionLines, SIBLING_LABEL };
