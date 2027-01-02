const { Op } = require('sequelize');
const { TimetableSlot, TimetablePeriod, Subject, Staff, StaffPosting } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { findPeriodOrFail, assertTeachingPeriod } = require('./period.service');
const { clashScope } = require('../../../utils/runningClasses');
const { posKey, loadRows, twinMap } = require('../utils/twinClasses');
const { isConcurrentExemptLabel, complementary, placesOf, isClash } = require('../utils/teacherClash');

// The classes whose lessons run at the same hour as these classes' (runningClasses.js): an emptied
// class of an older session or a finished session's class never blocks a teacher.
const scopeOf = async (campusId, classGroupIds, transaction) => {
  const out = new Set();
  for (const id of new Set(classGroupIds)) for (const x of await clashScope(campusId, id, { transaction })) out.add(x);
  return [...out];
};

// ── Shared slot includes (exported — also used by timetable.service read queries) ─

const slotIncludes = [
  { model: Subject, as: 'subject1', attributes: ['id', 'name', 'name_initials'] },
  { model: Subject, as: 'subject2', attributes: ['id', 'name', 'name_initials'] },
  { model: Staff,   as: 'staff1',   attributes: ['id', 'full_name', 'name_initials', 'gender'] },
  { model: Staff,   as: 'staff2',   attributes: ['id', 'full_name', 'name_initials', 'gender'] },
];

// ── Staff period conflict check (one cell) ─────────────────────────────────────
// The rule (one class per period; PT / DRILL, split halves, the same class of two sessions) is in
// utils/teacherClash.js. `content` = what the cell will hold after this write.
const checkStaffPeriodConflict = async ({ staffId, periodId, campusId, classGroupId, sectionId, content }) => {
  if (isConcurrentExemptLabel(content.label)) return; // PT/DRILL — exempt regardless of staff

  const posting = await StaffPosting.findOne({
    where: { staff_id: staffId, campus_id: campusId },
  });
  if (posting?.allow_concurrent_periods) return; // exempt — no conflict check at all

  const scope = await scopeOf(campusId, [classGroupId]);
  const slots = await TimetableSlot.findAll({
    where: { [Op.or]: [{ staff_id_1: staffId }, { staff_id_2: staffId }], period_id: periodId, class_group_id: scope },
  });
  const key = posKey(classGroupId, sectionId);
  const others = slots.filter((s) => posKey(s.class_group_id, s.section_id) !== key);
  if (!others.length) return;

  const rows = await loadRows(scope);
  const rowOf = new Map(rows.map((r) => [r.key, r]));
  // this session's classes first: a class running in both sessions is named by this one
  const mySession = rowOf.get(key)?.sessionId;
  const here = (s) => (rowOf.get(posKey(s.class_group_id, s.section_id))?.sessionId === mySession ? 0 : 1);
  const state = new Map(others.sort((a, b) => here(a) - here(b)).map((s) => [posKey(s.class_group_id, s.section_id), { content: contentOf(s) }]));
  state.set(key, { content });
  const places = placesOf(state, staffId, twinMap(rows), { countDrill: true });
  const mine = places.find((p) => p.keys.includes(key));
  const clash = mine && places.find((p) => p !== mine && !complementary(mine.role, p.role));
  if (!clash) return;
  throw new ApiError(409, `This Staff is already assigned to period (${placeName(rowOf.get(clash.keys[0]), mySession)})`);
};

// ── Upsert slot ────────────────────────────────────────────────────────────────

const upsertSlot = async ({ campusId, classGroupId, sectionId, periodId, label, subjectId1, subjectId2, staffId1, staffId2, breakPosition }) => {
  const period = assertTeachingPeriod(await findPeriodOrFail({ periodId, campusId }));
  // "Exams only" subjects (Subjects page: English Grammar, General Viva…) are never taught in the timetable
  const ids = [subjectId1, subjectId2].filter((x) => x != null);
  const examOnly = ids.length ? await Subject.findOne({ where: { id: ids, used_for: 'exam' }, attributes: ['name'] }) : null;
  if (examOnly) {
    throw new ApiError(422, `${examOnly.name} is an exam paper only (Subjects page): it cannot go in the timetable`);
  }

  // Resolve the label and staff fields this slot will actually carry after this
  // write — the incoming value if one was given, otherwise whatever the slot
  // already has — since both the exemption-by-label check and the split-role
  // check must reflect the slot's real resulting content, not just what
  // happens to be in this particular request payload.
  const existingSlot = await TimetableSlot.findOne({
    where: { period_id: periodId, class_group_id: classGroupId, section_id: sectionId },
  });
  const effectiveLabel    = label     !== undefined ? label     : (existingSlot?.label      ?? null);
  const effectiveStaffId1 = staffId1  !== undefined ? staffId1  : (existingSlot?.staff_id_1  ?? null);
  const effectiveStaffId2 = staffId2  !== undefined ? staffId2  : (existingSlot?.staff_id_2  ?? null);
  const content = { label: effectiveLabel, staff_id_1: effectiveStaffId1, staff_id_2: effectiveStaffId2 };

  for (const staffId of new Set([staffId1, staffId2].filter((x) => x != null))) {
    await checkStaffPeriodConflict({ staffId, periodId, campusId, classGroupId, sectionId, content });
  }

  const [slot, created] = await TimetableSlot.findOrCreate({
    where:    { period_id: periodId, class_group_id: classGroupId, section_id: sectionId },
    defaults: {
      temp_id:        period.temp_id, // the slot belongs to the same timetable as its period
      label,
      subject_id_1:   subjectId1,
      subject_id_2:   subjectId2,
      staff_id_1:     staffId1,
      staff_id_2:     staffId2,
      break_position: breakPosition,
    },
  });

  if (!created) {
    const updates = {};
    if (label         !== undefined) updates.label          = label;
    if (subjectId1    !== undefined) updates.subject_id_1   = subjectId1;
    if (subjectId2    !== undefined) updates.subject_id_2   = subjectId2;
    if (staffId1      !== undefined) updates.staff_id_1     = staffId1;
    if (staffId2      !== undefined) updates.staff_id_2     = staffId2;
    if (breakPosition !== undefined) updates.break_position  = breakPosition;
    await slot.update(updates);
  }

  return slot.reload({ include: slotIncludes });
};

// ── Clear slot ─────────────────────────────────────────────────────────────────
// Empties the subject / teacher / label. The row also carries WHEN this class takes its break
// (break_position), which belongs to the class, not to what is taught: if a break is set, the
// row stays with only the break; otherwise it is deleted.
// Returns the slot that remains (break only), or null when the row was deleted.

const clearSlot = async ({ campusId, classGroupId, sectionId, periodId }) => {
  await findPeriodOrFail({ periodId, campusId });

  const slot = await TimetableSlot.findOne({
    where: { period_id: periodId, class_group_id: classGroupId, section_id: sectionId },
  });
  if (!slot) throw new ApiError(404, 'Slot not found');

  if (slot.break_position) {
    await slot.update({ label: null, subject_id_1: null, subject_id_2: null, staff_id_1: null, staff_id_2: null });
    return slot.reload({ include: slotIncludes });
  }
  await slot.destroy();
  return null;
};

// The slot row at a position, with its subjects and staff (null if there is none).
const findSlotAt = ({ periodId, classGroupId, sectionId }, transaction) =>
  TimetableSlot.findOne({
    where: { period_id: periodId, class_group_id: classGroupId, section_id: sectionId },
    include: slotIncludes,
    transaction,
  });

// ── Content helpers ─────────────────────────────────────────────────────────────
// "Content" = what is taught in a cell (label, subjects, teachers). The break side
// (break_position) belongs to the class at that position and never moves with it.
const CONTENT_KEYS = ['label', 'subject_id_1', 'subject_id_2', 'staff_id_1', 'staff_id_2'];
const contentOf = (slot) => Object.fromEntries(CONTENT_KEYS.map((k) => [k, slot?.[k] ?? null]));
const isEmptyContent = (c) => !c || CONTENT_KEYS.every((k) => c[k] == null);
const staffOf = (c) => [c?.staff_id_1, c?.staff_id_2].filter((x) => x != null);
const sameContent = (a, b) => CONTENT_KEYS.every((k) => (a?.[k] ?? null) === (b?.[k] ?? null));
// "9th EAGLE", with the session when it is another one ("9th · 2026 EAGLE")
const placeName = (row, sessionId) => {
  if (!row) return 'another class';
  const other = sessionId != null && row.sessionId !== sessionId && row.sessionName ? ` · ${row.sessionName}` : '';
  return `${row.className}${other}${row.sectionName ? ` ${row.sectionName}` : ''}`;
};

// ── Write several cells at once (one transaction) ───────────────────────────────
// cells: [{ periodId, classGroupId, sectionId, content | null }] (content in column names).
// Every period must be a teaching period of this campus. Before anything is written, the
// FINAL state of each period is checked for every teacher placed by these cells
// (utils/teacherClash.js: one class per period, with its exceptions).
// Used by the swap (a shared lesson moves with all its classes) and by Undo / Reset.
const applyContents = async (campusId, cells, transaction) => {
  const periodIds = [...new Set(cells.map((c) => c.periodId))];
  const periods = await TimetablePeriod.findAll({ where: { id: periodIds, campus_id: campusId }, transaction });
  if (periods.length !== periodIds.length) throw new ApiError(404, 'Period not found');
  periods.forEach(assertTeachingPeriod);
  const periodById = new Map(periods.map((p) => [p.id, p]));
  if (new Set(periods.map((p) => p.temp_id)).size > 1) {
    throw new ApiError(422, 'These periods belong to different timetables');
  }

  // Exams-only subjects never go in the timetable.
  const subjectIds = [...new Set(cells.flatMap((c) => [c.content?.subject_id_1, c.content?.subject_id_2]).filter((x) => x != null))];
  if (subjectIds.length) {
    const examOnly = await Subject.findOne({ where: { id: subjectIds, used_for: 'exam' }, attributes: ['name'], transaction });
    if (examOnly) throw new ApiError(422, `${examOnly.name} is an exam paper only (Subjects page): it cannot go in the timetable`);
  }

  const scope = await scopeOf(campusId, cells.map((c) => c.classGroupId), transaction);
  const slots = await TimetableSlot.findAll({ where: { period_id: periodIds, class_group_id: scope }, transaction });
  const rows = await loadRows(scope, transaction);
  const twins = twinMap(rows);
  const rowOf = new Map(rows.map((r) => [r.key, r]));
  const sessionId = rowOf.get(posKey(cells[0].classGroupId, cells[0].sectionId))?.sessionId;
  const cellState = (key, content) => ({ content, place: placeName(rowOf.get(key), sessionId) });
  // period -> position -> { content, place (class name) }
  const finalState = new Map(periodIds.map((id) => [id, new Map()]));
  // this session's classes first: a class running in both sessions is named by this one
  const here = (sl) => (rowOf.get(posKey(sl.class_group_id, sl.section_id))?.sessionId === sessionId ? 0 : 1);
  for (const sl of [...slots].sort((a, b) => here(a) - here(b))) {
    const key = posKey(sl.class_group_id, sl.section_id);
    finalState.get(sl.period_id).set(key, cellState(key, contentOf(sl)));
  }
  for (const c of cells) {
    const key = posKey(c.classGroupId, c.sectionId);
    finalState.get(c.periodId).set(key, cellState(key, c.content ?? null));
  }

  // Teacher clashes in the final state (only for the teachers these cells place).
  const placed = new Map(); // periodId -> Set(staffId)
  for (const c of cells) {
    for (const id of staffOf(c.content)) {
      if (!placed.has(c.periodId)) placed.set(c.periodId, new Set());
      placed.get(c.periodId).add(id);
    }
  }
  const allStaff = [...new Set([...placed.values()].flatMap((set) => [...set]))];
  if (allStaff.length) {
    const [postings, staffRows] = await Promise.all([
      StaffPosting.findAll({ where: { staff_id: allStaff, campus_id: campusId }, attributes: ['staff_id', 'allow_concurrent_periods'], transaction }),
      Staff.findAll({ where: { id: allStaff }, attributes: ['id', 'full_name', 'gender'], transaction }),
    ]);
    const concurrent = new Set(postings.filter((p) => p.allow_concurrent_periods).map((p) => p.staff_id));
    for (const [periodId, staffIds] of placed) {
      for (const staffId of staffIds) {
        if (concurrent.has(staffId)) continue;
        const where = placesOf(finalState.get(periodId), staffId, twins);
        if (!isClash(where)) continue;
        const p = periodById.get(periodId);
        const who = staffRows.find((x) => x.id === staffId)?.full_name ?? 'A teacher';
        throw new ApiError(409, `${who} would be in ${where.length} classes in P${p.period_number} (${where.map((w) => w.place).join(', ')})`);
      }
    }
  }

  // Write.
  for (const c of cells) {
    const where = { period_id: c.periodId, class_group_id: c.classGroupId, section_id: c.sectionId };
    const row = await TimetableSlot.findOne({ where, transaction });
    if (isEmptyContent(c.content)) {
      if (!row) continue;
      if (row.break_position) await row.update(contentOf(null), { transaction });
      else await row.destroy({ transaction });
    } else if (row) {
      await row.update(contentOf(c.content), { transaction });
    } else {
      await TimetableSlot.create({ ...where, temp_id: periodById.get(c.periodId).temp_id, ...contentOf(c.content) }, { transaction });
    }
  }

  const out = [];
  for (const c of cells) {
    out.push({ periodId: c.periodId, classGroupId: c.classGroupId, sectionId: c.sectionId, slot: await findSlotAt(c, transaction) });
  }
  return out;
};

// ── Swap slots ─────────────────────────────────────────────────────────────────
// Swaps what is taught (label, subjects, teachers) between two cells; the break side stays
// with each class. A SHARED lesson (one teacher with several classes in the same period, e.g.
// DRILL for six classes, or an alternate teacher sharing a class) moves with all its classes:
//   - same class, two periods: every class tied to these lessons (through any of their
//     teachers, in either period, followed on and on) swaps the two periods together;
//   - two classes, same period: the two cells swap (the lesson stays in its period, nothing splits);
//   - two classes in two periods: only lessons that are not shared (else 422: swap inside one
//     class row or one period).
// The SAME class of the other running session (twinClasses.js) with the same lesson moves along:
// both sessions sit together, so their lessons stay together.
// Everything is checked on the final state before anything is written (one transaction).
// Answer: { slots: [{ periodId, classGroupId, sectionId, slot | null }], moved: classes moved (a class
// of two sessions counts once) }.
const swapSlots = async ({ campusId, slotA, slotB }) => {
  const { sequelize } = require('../../../models');
  const [periodA, periodB] = await Promise.all([
    findPeriodOrFail({ periodId: slotA.periodId, campusId }),
    findPeriodOrFail({ periodId: slotB.periodId, campusId }),
  ]);
  assertTeachingPeriod(periodA);
  assertTeachingPeriod(periodB);
  if (periodA.temp_id !== periodB.temp_id) throw new ApiError(422, 'These periods belong to different timetables');
  const sameCell = slotA.periodId === slotB.periodId && slotA.classGroupId === slotB.classGroupId && slotA.sectionId === slotB.sectionId;
  if (sameCell) throw new ApiError(422, 'Cannot swap a slot with itself');

  return sequelize.transaction(async (t) => {
    const scope = await scopeOf(campusId, [slotA.classGroupId, slotB.classGroupId], t);
    const slots = await TimetableSlot.findAll({
      where: { period_id: [...new Set([slotA.periodId, slotB.periodId])], class_group_id: scope },
      transaction: t,
    });
    const twins = twinMap(await loadRows(scope, t));
    const at = (periodId, key) => slots.find((s) => s.period_id === periodId && posKey(s.class_group_id, s.section_id) === key) ?? null;
    const sharers = (periodId, key) => {
      const own = staffOf(contentOf(at(periodId, key)));
      if (!own.length) return [];
      return slots
        .filter((s) => s.period_id === periodId && staffOf(contentOf(s)).some((id) => own.includes(id)))
        .map((s) => posKey(s.class_group_id, s.section_id));
    };
    const keyA = posKey(slotA.classGroupId, slotA.sectionId);
    const keyB = posKey(slotB.classGroupId, slotB.sectionId);
    // the cell + the same class of the other session when it holds the very same lesson
    const withTwins = (periodId, key) => {
      const own = contentOf(at(periodId, key));
      if (isEmptyContent(own)) return [key];
      return [key, ...[...(twins.get(key) ?? [])].filter((k) => sameContent(contentOf(at(periodId, k)), own))];
    };
    const crossed = () => [
      ...withTwins(slotA.periodId, keyA).map((key) => ({ periodId: slotA.periodId, ...parse(key), content: contentOf(at(slotB.periodId, keyB)) })),
      ...withTwins(slotB.periodId, keyB).map((key) => ({ periodId: slotB.periodId, ...parse(key), content: contentOf(at(slotA.periodId, keyA)) })),
    ];
    const parse = (key) => { const [classGroupId, sectionId] = key.split('-').map(Number); return { classGroupId, sectionId }; };

    let cells;
    let moved = 1;
    if (slotA.periodId === slotB.periodId) {
      cells = crossed();
    } else if (keyA === keyB) {
      const group = new Set([keyA]);
      const queue = [keyA];
      while (queue.length) {
        const key = queue.shift();
        for (const pid of [slotA.periodId, slotB.periodId]) {
          for (const other of sharers(pid, key)) {
            if (!group.has(other)) { group.add(other); queue.push(other); }
          }
        }
      }
      moved = [...group].filter((key) => ![...(twins.get(key) ?? [])].some((k) => group.has(k) && k < key)).length;
      cells = [...group].flatMap((key) => [
        { periodId: slotA.periodId, ...parse(key), content: contentOf(at(slotB.periodId, key)) },
        { periodId: slotB.periodId, ...parse(key), content: contentOf(at(slotA.periodId, key)) },
      ]);
    } else {
      const shared = (periodId, key) => {
        const own = withTwins(periodId, key);
        return sharers(periodId, key).some((k) => !own.includes(k));
      };
      if (shared(slotA.periodId, keyA) || shared(slotB.periodId, keyB)) {
        throw new ApiError(422, 'A shared lesson (one teacher with several classes) can only be swapped inside one class row (another period) or inside one period');
      }
      cells = crossed();
    }
    const out = await applyContents(campusId, cells, t);
    return { slots: out, moved };
  });
};

// ── Set several cells (Undo / Reset of the editing page) ───────────────────────
// cells: [{ periodId, classGroupId, sectionId, content: { label, subjectId1, subjectId2, staffId1, staffId2 } | null }]
const setSlots = async ({ campusId, cells }) => {
  const { sequelize } = require('../../../models');
  const norm = cells.map((c) => ({
    periodId: c.periodId,
    classGroupId: c.classGroupId,
    sectionId: c.sectionId,
    content: c.content ? {
      label: c.content.label ? String(c.content.label).trim().slice(0, 100) || null : null,
      subject_id_1: c.content.subjectId1 ?? null,
      subject_id_2: c.content.subjectId2 ?? null,
      staff_id_1: c.content.staffId1 ?? null,
      staff_id_2: c.content.staffId2 ?? null,
    } : null,
  }));
  const seen = new Set();
  for (const c of norm) {
    const k = `${c.periodId}-${c.classGroupId}-${c.sectionId}`;
    if (seen.has(k)) throw new ApiError(422, 'The same cell is listed twice');
    seen.add(k);
  }
  return sequelize.transaction((t) => applyContents(campusId, norm, t));
};

module.exports = { slotIncludes, upsertSlot, clearSlot, swapSlots, setSlots };
