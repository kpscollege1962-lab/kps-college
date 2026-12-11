const { sequelize, FeeHead, FeeStructure, ClassGroup } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

// ── Fetch fee heads grouped by category, with any existing class-level ────────
// fee structure amount pre-filled (null if not yet set for this class/session)
const getClassFeeSetup = async ({ campusId, sessionId, classGroupId }) => {
  const feeHeads = await FeeHead.findAll({
    where: { campus_id: campusId, is_active: true },
    order: [['category', 'ASC'], ['name', 'ASC']],
  });

  const existingStructures = await FeeStructure.findAll({
    where: { campus_id: campusId, session_id: sessionId, class_group_id: classGroupId, section_id: null },
  });
  const byFeeHead = new Map(existingStructures.map((s) => [s.fee_head_id, s]));

  const grouped = { fees: [], facilities: [], fines: [] };
  for (const fh of feeHeads) {
    const existing = byFeeHead.get(fh.id);
    grouped[fh.category].push({
      feeHeadId: fh.id,
      name: fh.name,
      amount: existing ? parseFloat(existing.amount) : null,
      dueDay: existing ? existing.due_day : null,
    });
  }
  return grouped;
};

// Every class of the campus at once (Fee setup → "Set fees for classes"): the fee heads (grouped
// like getClassFeeSetup, without amounts) and the saved class amounts (section_id NULL).
// amounts: { [classGroupId]: { [feeHeadId]: amount } }, dueDays: { [classGroupId]: day | null }
const getCampusFeeSetup = async ({ campusId, sessionId }) => {
  const [feeHeads, rows] = await Promise.all([
    FeeHead.findAll({ where: { campus_id: campusId, is_active: true }, order: [['category', 'ASC'], ['name', 'ASC']] }),
    FeeStructure.findAll({ where: { campus_id: campusId, session_id: sessionId, section_id: null } }),
  ]);
  const setup = { fees: [], facilities: [], fines: [] };
  for (const fh of feeHeads) setup[fh.category]?.push({ feeHeadId: fh.id, name: fh.name, amount: null, dueDay: null });
  const amounts = {};
  const dueDays = {};
  for (const r of rows) {
    (amounts[r.class_group_id] ??= {})[r.fee_head_id] = parseFloat(r.amount);
    if (r.due_day && !dueDays[r.class_group_id]) dueDays[r.class_group_id] = r.due_day;
  }
  return { setup, amounts, dueDays };
};

// ── Save class-level fee amounts for one or many classes ─────────────────────
// Only the amounts that are sent change; every other fee head keeps its amount (exam, sports
// etc. are set once and stay). amount 0 = that head is no longer charged to the class. Nothing is
// generated here: monthly challans are generated from the Challans tab with these amounts.
const assignClassFees = async ({ campusId, sessionId, classGroupIds, dueDay, items }) => {
  if (!items?.length && !dueDay) throw new ApiError(422, 'Enter at least one amount');
  if (!classGroupIds?.length) throw new ApiError(422, 'Choose at least one class');
  let saved = 0;
  let removed = 0;
  await sequelize.transaction(async (transaction) => {
    for (const classGroupId of [...new Set(classGroupIds)]) {
      const cls = await ClassGroup.findOne({ where: { id: classGroupId, campus_id: campusId, session_id: sessionId }, transaction });
      if (!cls) throw new ApiError(404, 'A class was not found in this campus and session');
      for (const item of items ?? []) {
        const head = await FeeHead.findOne({ where: { id: item.feeHeadId, campus_id: campusId }, transaction });
        if (!head) throw new ApiError(404, 'Fee head not found for this campus');
        const where = { session_id: sessionId, class_group_id: classGroupId, section_id: null, fee_head_id: item.feeHeadId };
        const existing = await FeeStructure.findOne({ where, transaction });
        if (!(Number(item.amount) > 0)) {
          if (existing) { await existing.destroy({ transaction }); removed += 1; }
          continue;
        }
        if (existing) await existing.update({ amount: item.amount, ...(dueDay ? { due_day: dueDay } : {}) }, { transaction });
        else await FeeStructure.create({ ...where, campus_id: campusId, amount: item.amount, due_day: dueDay ?? 10 }, { transaction });
        saved += 1;
      }
      // The due day is the class's, for every head.
      if (dueDay) await FeeStructure.update({ due_day: dueDay }, { where: { session_id: sessionId, class_group_id: classGroupId, section_id: null }, transaction });
    }
  });
  return { classes: new Set(classGroupIds).size, saved, removed };
};

module.exports = { getClassFeeSetup, getCampusFeeSetup, assignClassFees };
