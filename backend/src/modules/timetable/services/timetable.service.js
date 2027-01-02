const {
  TimetablePeriod, TimetablePeriodTiming, TimetableSlot,
  ClassGroup, Section, Staff, StaffPosting,
} = require('../../../models');
const { slotIncludes } = require('./slot.service');
const { posKey, loadRows, twinMap } = require('../utils/twinClasses');
const { runningClasses, clashScope } = require('../../../utils/runningClasses');
const ApiError = require('../../../utils/ApiError');

// ── GET full campus timetable ──────────────────────────────────────────────────

// The periods are shared by every session. The page shows ONE session's classes (`rows`), but a teacher
// may also be busy in another running session (classes held back at promotion): those classes come as
// `others` [{ classGroupId, sectionId, classGroupName "9th · 2026", sectionName, twin }] (twin = it is
// the same class as one of `rows`: they sit together). Lessons of any other class (finished session,
// emptied class) are left out.
const otherRunning = async (campusId, rows) => {
  if (!rows.length) return [];
  const live = await runningClasses(campusId);
  const mine = new Set(rows.map((r) => r.classGroupId));
  const ids = [...await clashScope(campusId, rows[0].classGroupId)].filter((id) => live.has(id) && !mine.has(id));
  if (!ids.length) return [];
  const all = await loadRows([...mine, ...ids]);
  const twins = twinMap(all);
  const shown = new Set(rows.map((r) => posKey(r.classGroupId, r.sectionId)));
  return all.filter((r) => !mine.has(r.classGroupId)).map((r) => ({
    classGroupId: r.classGroupId, sectionId: r.sectionId,
    classGroupName: `${r.className} · ${r.sessionName}`, sectionName: r.sectionName,
    twin: [...(twins.get(r.key) ?? [])].some((k) => shown.has(k)),
  }));
};

// tempId: 0 = the normal timetable, else a temporary timetable (step 59).
const getCampusTimetable = async ({ campusId, sessionId, tempId = 0 }) => {
  if (!sessionId) {
    throw new ApiError(422, 'Session is required to view the timetable');
  }

  // ── 1. Fetch periods with timings and slots for this campus ─────────────────
  const periods = await TimetablePeriod.findAll({
    where: { campus_id: campusId, temp_id: tempId },
    order: [['period_number', 'ASC']],
    include: [
      { model: TimetablePeriodTiming, as: 'timings' },
      {
        model: TimetableSlot, as: 'slots',
        include: [
          { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
          { model: Section,    as: 'section',    attributes: ['id', 'name'] },
          ...slotIncludes,
        ],
      },
    ],
  });

  // ── 2. Fetch all classes for this campus + session, with all sections ────────
  //       Null-named sections are intentionally included — they are valid slot
  //       coordinates for unsectioned classes and must appear as grid rows.
  const classGroups = await ClassGroup.findAll({
    where: { campus_id: campusId, session_id: sessionId },
    attributes: ['id', 'name', 'level'],
    include: [
      {
        model: Section,
        as: 'sections',
        attributes: ['id', 'name'],
        // No where clause — include ALL sections, named and null
      },
    ],
    order: [['level', 'ASC'], ['name', 'ASC']],
  });

  // ── 3. Build rows — one row per (classGroup, section) pair ──────────────────
  //       For unsectioned classes (single null section): one row, sectionName null.
  //       For sectioned classes: one row per named section.
  const rows = [];
  for (const cg of classGroups) {
    for (const section of (cg.sections ?? [])) {
      rows.push({
        classGroupId:    cg.id,
        sectionId:       section.id,
        classGroupName:  cg.name,
        classGroupLevel: cg.level,
        sectionName:     section.name ?? null,
      });
    }
  }

  // ── 4. Sort: by classGroupLevel ASC, then sectionName ASC (null sorts first) ─
  rows.sort((a, b) => {
    if (a.classGroupLevel !== b.classGroupLevel) {
      return (a.classGroupLevel ?? 0) - (b.classGroupLevel ?? 0);
    }
    // null sectionName (unsectioned) sorts before named sections
    if (a.sectionName === null && b.sectionName !== null) return -1;
    if (a.sectionName !== null && b.sectionName === null) return 1;
    return (a.sectionName ?? '').localeCompare(b.sectionName ?? '');
  });

  // ── 5. Only the lessons of this session and of the other running classes ─────
  const others = tempId ? [] : await otherRunning(campusId, rows);
  const known = new Set([...rows, ...others].map((r) => posKey(r.classGroupId, r.sectionId)));
  const shown = periods.map((p) => {
    const period = p.toJSON();
    return { ...period, slots: (period.slots ?? []).filter((s) => known.has(posKey(s.class_group_id, s.section_id))) };
  });

  return { periods: shown, rows, others };
};

// ── GET class timetable ────────────────────────────────────────────────────────

const getClassTimetable = async ({ campusId, classGroupId, sectionId, tempId = 0 }) => {
  let resolvedSectionId = sectionId ? parseInt(sectionId) : null;

  // If no sectionId provided, find the null section for this class
  if (!resolvedSectionId) {
    const nullSection = await Section.findOne({
      where: { class_group_id: parseInt(classGroupId), name: null },
    });
    if (!nullSection) {
      // Class has named sections but no sectionId was provided
      throw new ApiError(422, 'This class has sections. Please provide a sectionId.');
    }
    resolvedSectionId = nullSection.id;
  }

  const periods = await TimetablePeriod.findAll({
    where: { campus_id: parseInt(campusId), temp_id: tempId },
    order: [['period_number', 'ASC']],
    include: [
      { model: TimetablePeriodTiming, as: 'timings' },
      {
        model: TimetableSlot, as: 'slots',
        where: { class_group_id: parseInt(classGroupId), section_id: resolvedSectionId },
        required: false,
        include: slotIncludes,
      },
    ],
  });
  return periods;
};

// ── GET staff posted at campus (for slot dropdowns / staff panel) ──────────────

const getTimetableStaff = async ({ campusId }) => {
  const staff = await Staff.findAll({
  attributes: ['id', 'full_name', 'name_initials', 'gender'],
    include: [{
      model: StaffPosting,
      as: 'postings',
      where: { campus_id: campusId, is_active: 1, is_timetable_eligible: 1 },
      attributes: [],
    }],
    order: [['full_name', 'ASC']],
  });
  return staff;
};

module.exports = { getCampusTimetable, getClassTimetable, getTimetableStaff };
