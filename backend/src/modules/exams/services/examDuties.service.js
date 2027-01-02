const { Op } = require('sequelize');
const {
  sequelize, ExamDuty, ExamRoom, ExamMark, ExamAwardList, Staff, StaffPosting,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { findExam } = require('../utils/examRules');
const { listCandidates } = require('./exams.service');
const { paperDays } = require('./sittingPlan.service');
const { copiesOf, claimCopy } = require('./paperCopies.service');
const { normalSerial } = require('../utils/serialNo');
const { registersOn, examAttendanceOf, REGISTER_LABEL } = require('../utils/registerAttendance');

// Examination duties (step 42, user's design Dec 2026):
//   superintendent + deputy superintendent: one each for the whole exam;
//   supervisors: per paper day, the teacher(s) on duty in each hall (room of the sitting plan).
// The answer sheet number and the continuation (extra) sheet numbers of a student are written
// ONLY by the supervisor on duty in the student's hall that day; the superintendent and the
// deputy may write / correct them in every hall (also for a student without a seat). The exam
// office reads; the award list shows them read-only.

const day = (d) => (d ? String(d).slice(0, 10) : null);
const MAX_PER_HALL = 4;

// Teachers of the campus: active posting with "Available for Timetable" (the TEACHER role is
// no proof: every staff member gets it at first sign-in): [{ id, name }]
const campusStaff = async (campusId) => {
  const postings = await StaffPosting.findAll({
    where: { campus_id: campusId, is_active: true, is_timetable_eligible: true },
    attributes: ['staff_id'],
    include: [{ model: Staff, as: 'staff', required: true, attributes: ['id', 'full_name', 'gender'] }],
  });
  return [...new Map(postings.map((p) => [p.staff.id, { id: p.staff.id, name: p.staff.full_name }])).values()]
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
};

// { superintendent {id,name}|null, deputy, supervisors [{ date, roomId, staff [{id,name}] }] }
const dutiesOf = async (examId) => {
  const rows = await ExamDuty.findAll({
    where: { exam_id: examId },
    include: [{ model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender'] }],
    order: [['duty_date', 'ASC'], ['room_id', 'ASC'], ['id', 'ASC']],
  });
  const person = (r) => (r ? { id: r.staff_id, name: r.staff?.full_name ?? null } : null);
  const cells = new Map();
  for (const r of rows.filter((x) => x.role === 'supervisor')) {
    const key = `${day(r.duty_date)}|${r.room_id}`;
    if (!cells.has(key)) cells.set(key, { date: day(r.duty_date), roomId: r.room_id, staff: [] });
    cells.get(key).staff.push(person(r));
  }
  return {
    superintendent: person(rows.find((r) => r.role === 'superintendent')),
    deputy: person(rows.find((r) => r.role === 'deputy')),
    supervisors: [...cells.values()],
  };
};

// Replaces every duty of the exam: { superintendentId, deputyId, supervisors [{ date, roomId, staffIds }] }.
const saveDuties = async (campusId, examId, { superintendentId = null, deputyId = null, supervisors = [] }, userId) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: the duties are closed');
  if (superintendentId && deputyId && superintendentId === deputyId) throw new ApiError(422, 'The superintendent and the deputy superintendent must be two people');
  const posted = new Set((await campusStaff(campusId)).map((s) => s.id));
  const ids = [superintendentId, deputyId, ...supervisors.flatMap((s) => s.staffIds ?? [])].filter(Boolean);
  const outside = ids.filter((id) => !posted.has(id));
  if (outside.length) {
    const people = await Staff.findAll({ where: { id: outside }, attributes: ['id', 'full_name', 'gender'] });
    const who = people.map((p) => p.full_name).join(', ') || 'Someone chosen';
    throw new ApiError(422, `Only teachers of this campus can have an exam duty. Not a teacher here: ${who} (staff profile, Employment: "Available for Timetable")`);
  }
  const { days } = await paperDays(exam.id);
  const paperDates = new Set(days.map((d) => d.date));
  const rooms = new Map((await ExamRoom.findAll({ where: { campus_id: campusId } })).map((r) => [r.id, r]));
  const names = new Map((await campusStaff(campusId)).map((s) => [s.id, s.name]));
  const rows = [];
  const busy = new Map(); // `${date}|${staffId}` -> room name
  const seenCell = new Set();
  for (const s of supervisors) {
    const staffIds = [...new Set((s.staffIds ?? []).filter(Boolean))];
    if (!staffIds.length) continue;
    if (!paperDates.has(s.date)) throw new ApiError(422, `${s.date} is not a paper day of this exam`);
    const room = rooms.get(s.roomId);
    if (!room) throw new ApiError(422, 'Choose a room of this campus');
    if (seenCell.has(`${s.date}|${s.roomId}`)) throw new ApiError(422, `${room.name} on ${s.date} is given twice`);
    seenCell.add(`${s.date}|${s.roomId}`);
    if (staffIds.length > MAX_PER_HALL) throw new ApiError(422, `At most ${MAX_PER_HALL} supervisors in one hall`);
    for (const id of staffIds) {
      const k = `${s.date}|${id}`;
      if (busy.has(k)) throw new ApiError(422, `${names.get(id) ?? 'A teacher'} has two halls on ${s.date} (${busy.get(k)} and ${room.name})`);
      busy.set(k, room.name);
      rows.push({ exam_id: exam.id, role: 'supervisor', duty_date: s.date, room_id: room.id, staff_id: id, set_by: userId });
    }
  }
  if (superintendentId) rows.push({ exam_id: exam.id, role: 'superintendent', duty_date: null, room_id: null, staff_id: superintendentId, set_by: userId });
  if (deputyId) rows.push({ exam_id: exam.id, role: 'deputy', duty_date: null, room_id: null, staff_id: deputyId, set_by: userId });
  await sequelize.transaction(async (transaction) => {
    await ExamDuty.destroy({ where: { exam_id: exam.id }, transaction });
    if (rows.length) await ExamDuty.bulkCreate(rows, { transaction });
  });
  return dutiesOf(exam.id);
};

// Everything the hall page needs for one paper day. actor: { staffId, office (reads every hall) }.
// rows are per student AND written paper of that day (a class with two written papers that day
// has two lines per student).
const buildHall = async (campusId, examId, date, actor) => {
  const exam = await findExam(campusId, examId);
  const { days } = await paperDays(exam.id);
  const writtenDays = days.filter((d) => d.written.length);
  const duties = await ExamDuty.findAll({ where: { exam_id: exam.id } });
  const mine = duties.filter((d) => actor.staffId && d.staff_id === actor.staffId);
  const isSuper = mine.some((d) => d.role === 'superintendent' || d.role === 'deputy');
  const myRole = mine.find((d) => d.role === 'superintendent') ? 'superintendent' : (mine.find((d) => d.role === 'deputy') ? 'deputy' : null);
  const myDays = [...new Set(mine.filter((d) => d.role === 'supervisor').map((d) => day(d.duty_date)))].sort();
  if (!isSuper && !myDays.length && !actor.office) throw new ApiError(403, 'You have no examination duty in this exam');

  // the day: asked, else today when it is a written paper day, else the next one, else the last
  const today = day(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString());
  const pickFrom = isSuper || actor.office ? writtenDays.map((d) => d.date) : myDays;
  const chosen = date ?? pickFrom.find((d) => d === today) ?? pickFrom.find((d) => d > today) ?? pickFrom[pickFrom.length - 1] ?? null;
  const theDay = writtenDays.find((d) => d.date === chosen) ?? null;

  const base = {
    exam: { id: exam.id, name: exam.name, status: exam.status },
    days: writtenDays.map((d) => ({ date: d.date, myDuty: myDays.includes(d.date) })),
    date: chosen,
    role: myRole,
    office: Boolean(actor.office),
  };
  if (!theDay) return { ...base, copies: {}, papers: [], oral: [], halls: [], index: new Map() };

  const myRooms = new Set(duties.filter((d) => d.role === 'supervisor' && day(d.duty_date) === chosen && d.staff_id === actor.staffId).map((d) => d.room_id));
  const papersOf = new Map();
  for (const p of theDay.written) {
    if (!papersOf.has(p.classGroupId)) papersOf.set(p.classGroupId, []);
    papersOf.get(p.classGroupId).push(p);
  }
  const { candidates } = await listCandidates(campusId, examId);
  const sitting = candidates.filter((c) => papersOf.has(c.classGroupId));
  const paperIds = theDay.written.map((p) => p.paperId);
  // step 45: the seats of THIS day (its own plan, else the whole-exam plan)
  const { seatsOn } = require('./sittingPlan.service');
  const [register, marks, lists, rooms, dutyRows, daySeats] = await Promise.all([
    registersOn({ exam, campusId, sessionId: exam.session_id, sectionIds: sitting.map((c) => c.sectionId), date: chosen }),
    ExamMark.findAll({ where: { exam_paper_id: paperIds, enrollment_id: sitting.map((c) => c.enrollmentId) } }),
    ExamAwardList.findAll({ where: { exam_paper_id: paperIds, status: 'submitted' }, attributes: ['exam_paper_id', 'section_id'] }),
    ExamRoom.findAll({ where: { campus_id: campusId } }),
    ExamDuty.findAll({ where: { exam_id: exam.id, role: 'supervisor', duty_date: chosen }, include: [{ model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender'] }] }),
    seatsOn(exam.id, chosen),
  ]);
  const markOf = new Map(marks.map((m) => [`${m.enrollment_id}-${m.exam_paper_id}`, m]));
  const submitted = new Set(lists.map((l) => `${l.exam_paper_id}-${l.section_id}`));
  const roomOf = new Map(rooms.map((r) => [r.id, r]));
  const supervisorsOf = new Map();
  for (const d of dutyRows) {
    if (!supervisorsOf.has(d.room_id)) supervisorsOf.set(d.room_id, []);
    supervisorsOf.get(d.room_id).push(d.staff?.full_name ?? null);
  }
  const published = exam.status === 'published';

  const halls = new Map(); // roomId | 'none' -> hall
  const index = new Map(); // `${enrollmentId}-${paperId}` -> row (with roomKey, canWrite)
  for (const c0 of sitting) {
    const c = { ...c0, seat: daySeats.get(c0.enrollmentId) ?? null };
    const roomKey = c.seat?.roomId ?? 'none';
    const canWrite = !published && (isSuper || (roomKey !== 'none' && myRooms.has(roomKey)));
    const visible = isSuper || actor.office || (roomKey !== 'none' && myRooms.has(roomKey));
    const reg = register.get(c.sectionId)?.byStudent.get(c.student.id) ?? null;
    const fromReg = examAttendanceOf(reg);
    for (const p of papersOf.get(c.classGroupId)) {
      const m = markOf.get(`${c.enrollmentId}-${p.paperId}`);
      // exempt (award list) wins; else the register; else what the award list says
      let attendance = null;
      if (m?.attendance === 'exempt') attendance = 'exempt';
      else if (fromReg) attendance = fromReg.attendance;
      else if (m?.attendance === 'absent') attendance = 'absent';
      else if (exam.attendance_from_register === false) attendance = 'present'; // step 43: everyone present
      let lock = null;
      if (published) lock = 'Results are published';
      else if (submitted.has(`${p.paperId}-${c.sectionId}`)) lock = 'The award list is submitted: the exam office must unlock it first';
      else if (attendance === 'absent') lock = 'Absent: no answer sheet';
      else if (attendance === 'exempt') lock = 'Exempt from this paper: no answer sheet';
      const row = {
        enrollmentId: c.enrollmentId, paperId: p.paperId, subject: p.subject, startTime: p.startTime,
        rollNo: c.rollNo, className: c.className, sectionId: c.sectionId, sectionName: c.sectionName,
        student: { fullName: c.student.fullName, fatherName: c.student.fatherName, grNo: c.student.grNo },
        seat: c.seat ? { row: c.seat.row, col: c.seat.col, seat: c.seat.seat, label: c.seat.label } : null,
        attendance,
        register: reg ? { status: reg.status, label: REGISTER_LABEL[reg.status], remarks: reg.remarks ?? null } : null,
        answerSheetNo: m?.answer_sheet_no ?? null,
        extraSheetNos: m?.extra_sheet_nos ?? [],
        // the continuation sheets above that are single (2 pages); the rest are double (step 57)
        singleSheetNos: (m?.extra_sheet_singles ?? []).filter((n) => (m?.extra_sheet_nos ?? []).includes(n)),
        // step 74: the number is the serial number printed on the student's question paper
        answerOnPaper: p.answerOnPaper,
        lock,
        canWrite: canWrite && !lock,
      };
      index.set(`${c.enrollmentId}-${p.paperId}`, { ...row, roomKey, markRow: m ?? null });
      if (!visible) continue;
      if (!halls.has(roomKey)) {
        const r = roomKey === 'none' ? null : roomOf.get(roomKey);
        halls.set(roomKey, {
          roomId: roomKey === 'none' ? null : roomKey,
          name: r ? r.name : 'Not seated (no seat in the sitting plan)',
          sortOrder: r ? r.sort_order : 99999,
          seatsPerDesk: r?.seats_per_desk ?? 1,
          supervisors: roomKey === 'none' ? [] : (supervisorsOf.get(roomKey) ?? []),
          canWrite,
          rows: [],
        });
      }
      halls.get(roomKey).rows.push(row);
    }
  }
  const list = [...halls.values()].sort((a, b) => a.sortOrder - b.sortOrder || String(a.name).localeCompare(String(b.name)));
  for (const h of list) {
    h.rows.sort((a, b) => (a.seat && b.seat
      ? a.seat.row - b.seat.row || a.seat.col - b.seat.col || a.seat.seat - b.seat.seat
      : String(a.rollNo ?? '').localeCompare(String(b.rollNo ?? ''), undefined, { numeric: true })) || a.paperId - b.paperId);
    h.students = new Set(h.rows.map((r) => r.enrollmentId)).size;
    h.absent = new Set(h.rows.filter((r) => r.attendance === 'absent').map((r) => r.enrollmentId)).size;
    delete h.sortOrder;
  }
  // the serial numbers to pick from, for the papers answered on the question paper (step 74); only
  // for who may write them (the numbers say nothing about the paper's questions)
  const onPaper = theDay.written.filter((p) => p.answerOnPaper).map((p) => p.paperId);
  const copies = await copiesOf(onPaper);
  return {
    ...base,
    copies: Object.fromEntries([...copies].map(([paperId, l]) => [paperId, l.map((c) => ({ serialNo: c.serialNo, enrollmentId: c.enrollmentId }))])),
    papers: theDay.written,
    oral: theDay.oral,
    halls: list,
    index,
  };
};

const hallView = async (campusId, examId, date, actor) => {
  const { index, ...view } = await buildHall(campusId, examId, date, actor);
  return view;
};

// records [{ enrollmentId, paperId, answerSheetNo, extraSheetNos, singleSheetNos }] of ONE paper day
// (singleSheetNos = the continuation sheets that are single, 2 pages; the others are double).
const saveHall = async (campusId, examId, actor, { date, records }) => {
  const { index } = await buildHall(campusId, examId, date, actor);
  const clean = [];
  for (const r of records) {
    const row = index.get(`${r.enrollmentId}-${r.paperId}`);
    if (!row) throw new ApiError(422, 'A student in the list does not sit a written paper on this day');
    const typed = String(r.answerSheetNo ?? '').trim() || null;
    // answered on the question paper: "121" / "q121" = the printed serial number Q00121
    const sheetNo = typed && row.answerOnPaper ? normalSerial(typed) ?? typed : typed;
    const nos = [...new Set((r.extraSheetNos ?? []).map((n) => String(n).trim()).filter(Boolean))];
    const singleSet = new Set((r.singleSheetNos ?? []).map((n) => String(n).trim().toLowerCase()));
    const singles = nos.filter((n) => singleSet.has(n.toLowerCase()));
    const same = (row.answerSheetNo ?? null) === sheetNo && JSON.stringify(row.extraSheetNos) === JSON.stringify(nos)
      && JSON.stringify(row.singleSheetNos) === JSON.stringify(singles);
    if (same) continue; // nothing changed on this line
    if (!row.canWrite) {
      throw new ApiError(row.lock ? 409 : 403, row.lock
        ? `${row.rollNo ?? row.student.fullName}: ${row.lock}`
        : 'Only the supervisor on duty in this hall (or the superintendent / deputy superintendent) writes its answer sheet numbers');
    }
    clean.push({ ...r, row, sheetNo, nos, singles });
  }
  if (!clean.length) return { saved: 0 };

  // a sheet number is given once on a paper day (one stack of sheets for every hall, class and
  // paper of that day)
  const dayPapers = [...new Set([...index.values()].map((r) => r.paperId))];
  const changing = new Set(clean.map((c) => `${c.enrollmentId}-${c.paperId}`));
  const seen = new Map();
  const others = await ExamMark.findAll({
    where: { exam_paper_id: dayPapers, [Op.or]: [{ answer_sheet_no: { [Op.ne]: null } }, { extra_sheet_nos: { [Op.ne]: null } }] },
    attributes: ['enrollment_id', 'exam_paper_id', 'answer_sheet_no', 'extra_sheet_nos'],
  });
  for (const o of others) {
    if (changing.has(`${o.enrollment_id}-${o.exam_paper_id}`)) continue;
    for (const n of [o.answer_sheet_no, ...o.extra_sheet_nos].filter(Boolean)) seen.set(String(n).toLowerCase(), true);
  }
  for (const c of clean) {
    for (const n of [c.sheetNo, ...c.nos].filter(Boolean)) {
      const k = n.toLowerCase();
      if (seen.has(k)) throw new ApiError(422, `Sheet no. ${n} is already given to another student today`);
      seen.set(k, true);
    }
  }

  await sequelize.transaction(async (transaction) => {
    // the changed lines let go of their old serial numbers first, so two students can swap theirs
    for (const c of clean.filter((x) => x.row.answerOnPaper && x.row.answerSheetNo && x.row.answerSheetNo !== x.sheetNo)) {
      await ExamMark.update({ answer_sheet_no: null }, { where: { exam_paper_id: c.paperId, enrollment_id: c.enrollmentId }, transaction });
    }
    for (const c of clean) {
      if (c.sheetNo && c.row.answerOnPaper) await claimCopy({ id: c.paperId }, c.enrollmentId, c.sheetNo, transaction);
      const m = await ExamMark.findOne({ where: { exam_paper_id: c.paperId, enrollment_id: c.enrollmentId }, transaction, lock: transaction.LOCK.UPDATE });
      if (m) {
        const files = m.extra_sheet_files?.length ?? 0;
        const empty = m.attendance === 'present' && m.marks === null && m.obj_obtained === null && m.subj_obtained === null
          && !m.remarks && !m.answer_sheet_url && !files;
        if (!c.sheetNo && !c.nos.length && empty) await m.destroy({ transaction });
        else {
          await m.update({
            answer_sheet_no: c.sheetNo, extra_sheet_nos: c.nos, extra_sheet_singles: c.singles, extra_sheets: Math.max(c.nos.length, files) || null,
          }, { transaction });
        }
      } else if (c.sheetNo || c.nos.length) {
        await ExamMark.create({
          exam_paper_id: c.paperId, enrollment_id: c.enrollmentId, attendance: 'present', marks: null,
          answer_sheet_no: c.sheetNo, extra_sheet_nos: c.nos, extra_sheet_singles: c.singles, extra_sheets: c.nos.length || null, entered_by: actor.userId,
        }, { transaction });
      }
    }
  });
  return { saved: clean.length };
};

module.exports = { campusStaff, dutiesOf, saveDuties, hallView, saveHall };
