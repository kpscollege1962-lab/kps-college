const { Op } = require('sequelize');
const { sequelize, ExamRoom, ExamSeat, ExamPaper, Subject, ClassGroup } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { findExam } = require('../utils/examRules');
const { listCandidates } = require('./exams.service');

// Sitting plan (step 38): examination rooms of the campus (rows x columns of desks, 1-3 students
// per desk) and, per exam, each candidate's room / desk / seat. Made AFTER the roll numbers are
// given (only students with a roll number are seated; students left out of the exam never are).
//   mode 'mix'   = classes mixed: neighbours (left / right / front / back) are of different classes
//   mode 'class' = class by class in roll number order
// One plan for the whole exam; making it again replaces it. A seat can be moved / swapped by hand.
// Step 45: a paper day may have its OWN plan (plan_day = the date; shuffled every day or the same
// seats on several days); a day without one uses the whole-exam plan (plan_day 'all').
// Step 42: two students of the SAME class never share a desk (a seat stays empty rather); classes
// whose papers are all ORAL are left out by default; per paper day only the classes with a
// WRITTEN paper that day sit (the day view, duty sheet and the hall supervisor's page).
const SEAT_LETTER = ['A', 'B', 'C'];
const seatLabel = (room, row, col, seat) => `${room.name} · Row ${row}, Desk ${col}${room.seats_per_desk > 1 ? ` (${SEAT_LETTER[seat - 1]})` : ''}`; // same text as listCandidates
const capacityOf = (r) => r.rows * r.cols * r.seats_per_desk;
const dayOf = (d) => (d ? String(d).slice(0, 10) : null);

// The exam's papers by day: [{ date, written [paper], oral [paper] }] (dated papers, in date
// order) and per class { written, oral } paper counts.
const paperDays = async (examId) => {
  const papers = await ExamPaper.findAll({
    where: { exam_id: examId },
    include: [
      { model: Subject, as: 'subject', attributes: ['id', 'name'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
    ],
    order: [['paper_date', 'ASC'], ['start_time', 'ASC'], ['id', 'ASC']],
  });
  const days = new Map();
  const classes = new Map();
  for (const p of papers) {
    const mode = p.paper_mode === 'oral' ? 'oral' : 'written';
    const c = classes.get(p.class_group_id) ?? { written: 0, oral: 0 };
    c[mode] += 1;
    classes.set(p.class_group_id, c);
    const date = dayOf(p.paper_date);
    if (!date) continue;
    if (!days.has(date)) days.set(date, { date, written: [], oral: [] });
    days.get(date)[mode].push({
      paperId: p.id, classGroupId: p.class_group_id, className: p.classGroup?.name ?? null, level: p.classGroup?.level ?? null,
      subjectId: p.subject_id, subject: p.subject?.name ?? null, startTime: p.start_time ? String(p.start_time).slice(0, 5) : null,
      durationMinutes: p.duration_minutes ?? null,
      answerOnPaper: Boolean(p.answer_on_paper), // no answer sheet: the question paper's serial number (step 74)
    });
  }
  return { days: [...days.values()], classes };
};

const roomDto = (r, used = 0) => ({
  id: r.id, name: r.name, rows: r.rows, cols: r.cols, seatsPerDesk: r.seats_per_desk, capacity: capacityOf(r),
  note: r.note, isActive: r.is_active, sortOrder: r.sort_order, used,
});

const listRooms = async (campusId, { includeInactive = true } = {}) => {
  const rooms = await ExamRoom.findAll({ where: { campus_id: campusId, ...(includeInactive ? {} : { is_active: true }) }, order: [['sort_order', 'ASC'], ['name', 'ASC']] });
  const used = rooms.length ? await ExamSeat.findAll({
    where: { room_id: rooms.map((r) => r.id) }, attributes: ['room_id', [sequelize.fn('COUNT', sequelize.fn('DISTINCT', sequelize.col('exam_id'))), 'n']], group: ['room_id'], raw: true,
  }) : [];
  const usedOf = new Map(used.map((u) => [u.room_id, Number(u.n)]));
  return { rooms: rooms.map((r) => roomDto(r, usedOf.get(r.id) ?? 0)) };
};

const saveRoom = async (campusId, { id, name, rows, cols, seatsPerDesk, note, isActive, sortOrder }) => {
  const clean = String(name ?? '').trim().slice(0, 60);
  if (!clean) throw new ApiError(422, 'Name the room');
  const clash = await ExamRoom.findOne({ where: { campus_id: campusId, name: clean, ...(id ? { id: { [Op.ne]: id } } : {}) } });
  if (clash) throw new ApiError(409, `There is already a room named ${clean}`);
  const values = {
    name: clean, rows: Number(rows), cols: Number(cols), seats_per_desk: Number(seatsPerDesk) || 1, note: note?.trim() || null,
    ...(isActive !== undefined ? { is_active: Boolean(isActive) } : {}), ...(sortOrder !== undefined ? { sort_order: Number(sortOrder) || 0 } : {}),
  };
  if (id) {
    const room = await ExamRoom.findOne({ where: { id, campus_id: campusId } });
    if (!room) throw new ApiError(404, 'Room not found');
    // a smaller room must still hold the seats already given in it
    const outside = await ExamSeat.findOne({
      where: { room_id: room.id, [Op.or]: [{ row_no: { [Op.gt]: values.rows } }, { col_no: { [Op.gt]: values.cols } }, { seat_no: { [Op.gt]: values.seats_per_desk } }] },
    });
    if (outside) throw new ApiError(409, 'Students are seated in the part of the room you took away: make the sitting plan again first');
    await room.update(values);
    return roomDto(room);
  }
  return roomDto(await ExamRoom.create({ ...values, campus_id: campusId, is_active: true }));
};

// A room used in a sitting plan is switched off instead (the plan keeps it).
const deleteRoom = async (campusId, roomId) => {
  const room = await ExamRoom.findOne({ where: { id: roomId, campus_id: campusId } });
  if (!room) throw new ApiError(404, 'Room not found');
  if (await ExamSeat.count({ where: { room_id: room.id } })) {
    await room.update({ is_active: false });
    return { switchedOff: true };
  }
  await room.destroy();
  return { deleted: true };
};

const ALL = 'all'; // plan_day of the whole-exam plan
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ''));
// the plan days in use: ['all'?, dates…]
const planDaysOf = async (examId, transaction) => (await ExamSeat.findAll({
  where: { exam_id: examId }, attributes: ['plan_day'], group: ['plan_day'], raw: true, transaction,
})).map((r) => r.plan_day);

// Seats of the exam with the candidate on each, room by room. Step 45: `day` (a paper date) shows
// that day's own plan when it has one, else the whole-exam plan ('all').
const getPlan = async (campusId, examId, { day = null } = {}) => {
  const exam = await findExam(campusId, examId);
  const { days, classes: paperCount } = await paperDays(exam.id);
  const planDays = await planDaysOf(exam.id);
  const dayPlans = planDays.filter(isDay).sort();
  const theDay = isDay(day) ? days.find((d) => d.date === day && d.written.length) ?? null : null;
  const planDay = theDay && dayPlans.includes(theDay.date) ? theDay.date : ALL;
  const [{ candidates }, seats, { rooms }] = await Promise.all([
    listCandidates(campusId, examId),
    ExamSeat.findAll({ where: { exam_id: exam.id, plan_day: planDay }, include: [{ model: ExamRoom, as: 'room' }] }),
    listRooms(campusId),
  ]);
  // on a paper day only the classes with a written paper that day sit
  const writing = theDay ? new Set(theDay.written.map((p) => p.classGroupId)) : null;
  const byEnrollment = new Map(candidates.map((c) => [c.enrollmentId, c]));
  const usedRooms = new Map();
  const seated = new Set();
  for (const s of seats) {
    const c = byEnrollment.get(s.enrollment_id);
    if (!c) continue; // left out of the exam / no longer active since the plan was made
    if (writing && !writing.has(c.classGroupId)) continue;
    seated.add(s.enrollment_id);
    if (!usedRooms.has(s.room_id)) usedRooms.set(s.room_id, { ...roomDto(s.room), seats: [] });
    usedRooms.get(s.room_id).seats.push({
      enrollmentId: c.enrollmentId, row: s.row_no, col: s.col_no, seat: s.seat_no, label: seatLabel(s.room, s.row_no, s.col_no, s.seat_no),
      rollNo: c.rollNo, classGroupId: c.classGroupId, className: c.className, sectionName: c.sectionName,
      student: { fullName: c.student.fullName, fatherName: c.student.fatherName, grNo: c.student.grNo },
    });
  }
  const plan = [...usedRooms.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  for (const r of plan) r.seats.sort((a, b) => a.row - b.row || a.col - b.col || a.seat - b.seat);
  const withRoll = candidates.filter((c) => c.rollNo);
  const expected = writing ? withRoll.filter((c) => writing.has(c.classGroupId)) : withRoll;
  // the classes of the exam for "Make the plan": oral-only classes start unticked
  const classes = new Map();
  for (const c of candidates) {
    if (!classes.has(c.classGroupId)) {
      const n = paperCount.get(c.classGroupId) ?? { written: 0, oral: 0 };
      classes.set(c.classGroupId, { classGroupId: c.classGroupId, name: c.className, level: c.level, students: 0, withRollNo: 0, written: n.written, oral: n.oral });
    }
    const x = classes.get(c.classGroupId);
    x.students += 1;
    if (c.rollNo) x.withRollNo += 1;
  }
  const { dutiesOf, campusStaff } = require('./examDuties.service'); // (no cycle at load time)
  const [duties, staff] = await Promise.all([dutiesOf(exam.id), campusStaff(campusId)]);
  return {
    exam: { id: exam.id, name: exam.name, status: exam.status },
    rooms,
    plan,
    day: theDay?.date ?? null,
    planDay, // 'all' | the day's date (it has its own plan)
    hasWholePlan: planDays.includes(ALL),
    dayPlans,
    days,
    classes: [...classes.values()].sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.classGroupId - b.classGroupId),
    duties,
    staff,
    totals: {
      candidates: candidates.length,
      withRollNo: withRoll.length,
      seated: seated.size,
      notSeated: expected.filter((c) => !seated.has(c.enrollmentId)).length,
      withoutRollNo: candidates.length - withRoll.length,
    },
  };
};

const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });
const shuffled = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// Seats `pool` (candidates) in the rooms in order: [{ room_id, enrollment_id, row_no, col_no, seat_no }].
// Two students of the same class never share a desk (a seat stays empty rather; 409 when the rooms
// run out). random = a shuffle: classes and the students of each class in a random order.
const arrange = (pool, ordered, mode, { random = false, what = 'the exam' } = {}) => {
  let classes = [...new Set(pool.map((c) => c.classGroupId))];
  const levelOf = new Map(pool.map((c) => [c.classGroupId, c.level ?? 0]));
  classes.sort((a, b) => (levelOf.get(a) - levelOf.get(b)) || a - b);
  if (random) classes = shuffled(classes);
  const rank = new Map(classes.map((cg, i) => [cg, i]));
  const capacity = ordered.reduce((a, r) => a + r.rows * r.cols * Math.min(r.seats_per_desk, classes.length), 0);
  if (capacity < pool.length) {
    throw new ApiError(409, `The chosen rooms seat ${capacity} (one student of each class on a desk) but ${pool.length} students sit ${what}: add ${pool.length - capacity} more seats (another room)`);
  }
  const inOrder = (list) => (random ? shuffled(list) : [...list].sort((a, b) => natural(a.rollNo, b.rollNo)));
  const queues = new Map(classes.map((cg) => [cg, inOrder(pool.filter((c) => c.classGroupId === cg))]));
  const all = classes.flatMap((cg) => queues.get(cg).slice()).sort((a, b) => rank.get(a.classGroupId) - rank.get(b.classGroupId));

  const seats = [];
  let left = pool.length;
  for (const room of ordered) {
    if (!left) break;
    const grid = new Map(); // `${row}-${j}` -> classGroupId
    const desks = new Map(); // `${row}-${col}` -> Set(classGroupId) already on that desk
    // desks are filled down each column (row 1 .. n), column by column; j = seat column across the room
    for (let col = 1; col <= room.cols && left; col += 1) {
      for (let seat = 1; seat <= room.seats_per_desk && left; seat += 1) {
        const j = (col - 1) * room.seats_per_desk + (seat - 1);
        for (let row = 1; row <= room.rows && left; row += 1) {
          const desk = desks.get(`${row}-${col}`) ?? new Set();
          let pick = null;
          if (mode === 'class') {
            // class by class; the desk partner comes from the next class
            const i = all.findIndex((c) => !desk.has(c.classGroupId));
            if (i >= 0) [pick] = all.splice(i, 1);
          } else {
            // the class this seat should have (a diagonal pattern: no neighbour of the same class),
            // else the class with most students left that differs from the seat behind / beside;
            // never a class already on this desk
            const near = new Set([grid.get(`${row - 1}-${j}`), grid.get(`${row}-${j - 1}`)].filter(Boolean));
            const free = (k) => queues.get(k).length > 0 && !desk.has(k);
            const want = classes[(row + j) % classes.length];
            let cg = free(want) && !near.has(want) ? want : null;
            if (!cg) {
              const options = classes.filter(free).sort((a, b) => queues.get(b).length - queues.get(a).length);
              cg = options.find((k) => !near.has(k)) ?? options[0] ?? null;
            }
            if (cg) pick = queues.get(cg).shift();
          }
          if (!pick) continue; // only students of a class already on this desk are left: seat stays empty
          desk.add(pick.classGroupId);
          desks.set(`${row}-${col}`, desk);
          grid.set(`${row}-${j}`, pick.classGroupId);
          seats.push({ room_id: room.id, enrollment_id: pick.enrollmentId, row_no: row, col_no: col, seat_no: seat });
          left -= 1;
        }
      }
    }
  }
  if (left) {
    throw new ApiError(409, `${left} student(s) of ${what} could not be seated: two students of the same class never share a desk and too few students of other classes are left to sit beside them. Add another room (or choose more rooms)`);
  }
  return seats;
};

// Makes a plan: { roomIds (in the order to fill), classGroupIds (none = every class with a WRITTEN
// paper; an exam without any written paper = every class), mode mix | class, days, shuffle }.
// Step 45: days empty = the whole-exam plan ('all', replaces it); days = those paper days get
// their OWN plan (replaces theirs), seating only the classes with a written paper that day:
// shuffle = a new arrangement every day, else the same seats on each of them.
const generatePlan = async (campusId, examId, { roomIds, classGroupIds, mode = 'mix', days: wanted = [], shuffle = false }) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: the sitting plan is closed');
  const { candidates } = await listCandidates(campusId, examId);
  let pool = candidates.filter((c) => c.rollNo);
  if (!pool.length) throw new ApiError(409, 'Give roll numbers first: the sitting plan seats students by roll number');
  const { days, classes: count } = await paperDays(exam.id);
  if (classGroupIds?.length) pool = pool.filter((c) => classGroupIds.includes(c.classGroupId));
  else {
    const written = pool.filter((c) => (count.get(c.classGroupId)?.written ?? 0) > 0);
    if (written.length) pool = written; // oral-only classes need no seat
  }
  if (!pool.length) throw new ApiError(422, 'No student of the chosen classes has a roll number');
  const rooms = await ExamRoom.findAll({ where: { id: roomIds, campus_id: campusId, is_active: true } });
  if (rooms.length !== new Set(roomIds).size) throw new ApiError(422, 'Choose the campus\'s active rooms');
  const ordered = roomIds.map((id) => rooms.find((r) => r.id === Number(id)));

  const plans = new Map(); // plan_day -> seats
  const chosenDays = [...new Set((wanted ?? []).map(String))].sort();
  if (!chosenDays.length) {
    plans.set(ALL, arrange(pool, ordered, mode, { random: Boolean(shuffle) }));
  } else {
    const dayList = chosenDays.map((d) => {
      const x = days.find((y) => y.date === d && y.written.length);
      if (!x) throw new ApiError(422, `${d} is not a day with a written paper of this exam`);
      return x;
    });
    const writersOf = (x) => {
      const w = new Set(x.written.map((p) => p.classGroupId));
      return pool.filter((c) => w.has(c.classGroupId));
    };
    const label = (x) => new Date(`${x.date}T00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    if (shuffle || dayList.length === 1) {
      for (const x of dayList) {
        const who = writersOf(x);
        if (!who.length) throw new ApiError(422, `No chosen class writes a paper on ${label(x)}`);
        plans.set(x.date, arrange(who, ordered, mode, { random: Boolean(shuffle), what: `on ${label(x)}` }));
      }
    } else {
      // the same seats on every chosen day: one arrangement of everyone writing on any of them,
      // each day keeping the students who write that day
      const union = new Map();
      for (const x of dayList) for (const c of writersOf(x)) union.set(c.enrollmentId, c);
      if (!union.size) throw new ApiError(422, 'No chosen class writes a paper on these days');
      const base = arrange([...union.values()], ordered, mode, { what: 'on these days' });
      for (const x of dayList) {
        const w = new Set(writersOf(x).map((c) => c.enrollmentId));
        plans.set(x.date, base.filter((s) => w.has(s.enrollment_id)));
      }
    }
  }
  const rows = [...plans.entries()].flatMap(([planDay, seats]) => seats.map((s) => ({ ...s, exam_id: exam.id, plan_day: planDay })));
  await sequelize.transaction(async (transaction) => {
    await ExamSeat.destroy({ where: { exam_id: exam.id, plan_day: [...plans.keys()] }, transaction });
    await ExamSeat.bulkCreate(rows, { transaction });
  });
  const firstSeats = [...plans.values()];
  return {
    seated: Math.max(0, ...firstSeats.map((x) => x.length)),
    days: chosenDays,
    rooms: new Set(rows.map((s) => s.room_id)).size,
    skippedWithoutRollNo: candidates.length - candidates.filter((c) => c.rollNo).length,
    leftOut: candidates.filter((c) => c.rollNo).length - pool.length, // e.g. oral-only classes
  };
};

// Clears a plan: { day } = only that day's own plan (the day then uses the whole-exam plan);
// no day = every plan of the exam.
const clearPlan = async (campusId, examId, { day = null } = {}) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: the sitting plan is closed');
  return { removed: await ExamSeat.destroy({ where: { exam_id: exam.id, ...(isDay(day) ? { plan_day: day } : {}) } }) };
};

// Copies one plan to other paper days (each gets it as its OWN plan, replacing one it had):
// `from` 'all' (the whole-exam plan) or a day with its own plan; `to` = paper days with a written
// paper. Each day keeps only the seats of students who write a paper that day; students who write
// that day but have no seat in the copied plan are counted (`notSeated`) to be seated by hand.
// Removing students never puts two of a class on one desk, so the desk rule still holds.
const copyPlan = async (campusId, examId, { from = ALL, to = [] }) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: the sitting plan is closed');
  const source = isDay(from) ? from : ALL;
  const seats = await ExamSeat.findAll({ where: { exam_id: exam.id, plan_day: source }, raw: true });
  if (!seats.length) throw new ApiError(404, source === ALL ? 'There is no whole-exam plan to copy' : 'That day has no plan of its own to copy');
  const { days } = await paperDays(exam.id);
  const targets = [...new Set(to.map(String))].filter((d) => d !== source).sort();
  if (!targets.length) throw new ApiError(422, 'Choose the day(s) to copy the plan to');
  const label = (date) => new Date(`${date}T00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const { candidates } = await listCandidates(campusId, examId);
  const classOf = new Map(candidates.filter((c) => c.rollNo).map((c) => [c.enrollmentId, c.classGroupId]));
  const out = [];
  const rows = [];
  for (const date of targets) {
    const x = days.find((y) => y.date === date && y.written.length);
    if (!x) throw new ApiError(422, `${label(date)} is not a day with a written paper of this exam`);
    const writing = new Set(x.written.map((p) => p.classGroupId));
    const kept = seats.filter((s) => writing.has(classOf.get(s.enrollment_id)));
    if (!kept.length) throw new ApiError(422, `Nobody in this plan writes a paper on ${label(date)}`);
    const seated = new Set(kept.map((s) => s.enrollment_id));
    const writers = [...classOf].filter(([, cg]) => writing.has(cg)).map(([id]) => id);
    out.push({ date, seated: kept.length, notSeated: writers.filter((id) => !seated.has(id)).length });
    for (const s of kept) {
      rows.push({ exam_id: exam.id, plan_day: date, room_id: s.room_id, enrollment_id: s.enrollment_id, row_no: s.row_no, col_no: s.col_no, seat_no: s.seat_no });
    }
  }
  await sequelize.transaction(async (transaction) => {
    await ExamSeat.destroy({ where: { exam_id: exam.id, plan_day: targets }, transaction });
    await ExamSeat.bulkCreate(rows, { transaction });
  });
  return { from: source, days: out };
};

// Move one student to a seat (a student already there swaps places with them), in one plan:
// planDay 'all' (default) or a day that has its own plan.
const moveSeat = async (campusId, examId, enrollmentId, { roomId, row, col, seat = 1, planDay = ALL }) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: the sitting plan is closed');
  const key = isDay(planDay) ? planDay : ALL;
  if (key !== ALL && !(await ExamSeat.count({ where: { exam_id: exam.id, plan_day: key } }))) {
    throw new ApiError(404, 'This day has no plan of its own');
  }
  const room = await ExamRoom.findOne({ where: { id: roomId, campus_id: campusId } });
  if (!room) throw new ApiError(404, 'Room not found');
  if (row > room.rows || col > room.cols || seat > room.seats_per_desk) throw new ApiError(422, 'That seat is not in the room');
  const { candidates } = await listCandidates(campusId, examId);
  if (!candidates.some((c) => c.enrollmentId === enrollmentId && c.rollNo)) throw new ApiError(422, 'Only a student of this exam with a roll number can be seated');
  // two students of the same class never share a desk (the student on the new seat, if any,
  // takes the mover's old seat)
  const cls = new Map(candidates.map((c) => [c.enrollmentId, c]));
  const scope = { exam_id: exam.id, plan_day: key };
  const all = await ExamSeat.findAll({ where: scope });
  const mineNow = all.find((x) => x.enrollment_id === enrollmentId);
  const thereNow = all.find((x) => x.room_id === room.id && x.row_no === row && x.col_no === col && x.seat_no === seat);
  const clash = (who, roomId, r, c, away) => {
    const k = cls.get(who)?.classGroupId;
    return all.find((x) => x.room_id === roomId && x.row_no === r && x.col_no === c && !away.includes(x.enrollment_id)
      && cls.get(x.enrollment_id)?.classGroupId === k);
  };
  if (!(thereNow && mineNow && thereNow.id === mineNow.id)) {
    const away = [enrollmentId, thereNow?.enrollment_id].filter(Boolean);
    const a = clash(enrollmentId, room.id, row, col, away);
    const b = thereNow && mineNow ? clash(thereNow.enrollment_id, mineNow.room_id, mineNow.row_no, mineNow.col_no, away) : null;
    const bad = a ?? b;
    if (bad) {
      const c = cls.get(bad.enrollment_id);
      throw new ApiError(409, `Two students of the same class cannot share a desk: ${c?.rollNo ?? 'a student'} (${c?.className ?? ''}) already sits at Row ${bad.row_no}, Desk ${bad.col_no}`);
    }
  }
  await sequelize.transaction(async (transaction) => {
    const mine = await ExamSeat.findOne({ where: { ...scope, enrollment_id: enrollmentId }, transaction, lock: transaction.LOCK.UPDATE });
    const there = await ExamSeat.findOne({ where: { ...scope, room_id: room.id, row_no: row, col_no: col, seat_no: seat }, transaction, lock: transaction.LOCK.UPDATE });
    if (there && mine && there.id === mine.id) return;
    if (there) {
      if (mine) {
        // swap: park one first (the place is unique)
        const back = { room_id: mine.room_id, row_no: mine.row_no, col_no: mine.col_no, seat_no: mine.seat_no };
        await mine.destroy({ transaction });
        await there.update(back, { transaction });
      } else {
        await there.destroy({ transaction });
      }
    } else if (mine) {
      await mine.destroy({ transaction });
    }
    await ExamSeat.create({ ...scope, room_id: room.id, enrollment_id: enrollmentId, row_no: row, col_no: col, seat_no: seat }, { transaction });
  });
  return getPlan(campusId, examId, { day: key === ALL ? null : key });
};

const seatDto = (s) => ({ roomId: s.room_id, room: s.room.name, row: s.row_no, col: s.col_no, seat: s.seat_no, label: seatLabel(s.room, s.row_no, s.col_no, s.seat_no) });

// enrollmentId -> seat of the WHOLE-EXAM plan (admit cards)
const seatsOf = async (examId) => {
  const seats = await ExamSeat.findAll({ where: { exam_id: examId, plan_day: ALL }, include: [{ model: ExamRoom, as: 'room' }] });
  return new Map(seats.map((s) => [s.enrollment_id, seatDto(s)]));
};

// enrollmentId -> seat on one paper day: that day's own plan, else the whole-exam plan
const seatsOn = async (examId, date) => {
  const own = isDay(date) ? await ExamSeat.count({ where: { exam_id: examId, plan_day: date } }) : 0;
  const seats = await ExamSeat.findAll({ where: { exam_id: examId, plan_day: own ? date : ALL }, include: [{ model: ExamRoom, as: 'room' }] });
  return new Map(seats.map((s) => [s.enrollment_id, seatDto(s)]));
};

module.exports = { listRooms, saveRoom, deleteRoom, getPlan, generatePlan, clearPlan, copyPlan, moveSeat, seatsOf, seatsOn, seatLabel, paperDays };
