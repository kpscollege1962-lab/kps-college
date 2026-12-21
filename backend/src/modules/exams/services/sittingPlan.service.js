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

// Seats of the exam with the candidate on each, room by room.
const getPlan = async (campusId, examId) => {
  const exam = await findExam(campusId, examId);
  const [{ candidates }, seats, { rooms }] = await Promise.all([
    listCandidates(campusId, examId),
    ExamSeat.findAll({ where: { exam_id: exam.id }, include: [{ model: ExamRoom, as: 'room' }] }),
    listRooms(campusId),
  ]);
  const byEnrollment = new Map(candidates.map((c) => [c.enrollmentId, c]));
  const usedRooms = new Map();
  const seated = new Set();
  for (const s of seats) {
    const c = byEnrollment.get(s.enrollment_id);
    if (!c) continue; // left out of the exam / no longer active since the plan was made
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
  const { days, classes: paperCount } = await paperDays(exam.id);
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
    days,
    classes: [...classes.values()].sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.classGroupId - b.classGroupId),
    duties,
    staff,
    totals: {
      candidates: candidates.length,
      withRollNo: withRoll.length,
      seated: seated.size,
      notSeated: withRoll.filter((c) => !seated.has(c.enrollmentId)).length,
      withoutRollNo: candidates.length - withRoll.length,
    },
  };
};

const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });

// Makes the plan again: { roomIds (in the order to fill), classGroupIds (none = every class with a
// WRITTEN paper; an exam without any written paper = every class), mode mix | class }.
// Two students of the same class never share a desk: when only such students are left a seat
// stays empty, and the plan is refused (409) if the rooms then run out.
const generatePlan = async (campusId, examId, { roomIds, classGroupIds, mode = 'mix' }) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: the sitting plan is closed');
  const { candidates } = await listCandidates(campusId, examId);
  let pool = candidates.filter((c) => c.rollNo);
  if (!pool.length) throw new ApiError(409, 'Give roll numbers first: the sitting plan seats students by roll number');
  if (classGroupIds?.length) pool = pool.filter((c) => classGroupIds.includes(c.classGroupId));
  else {
    const { classes: count } = await paperDays(exam.id);
    const written = pool.filter((c) => (count.get(c.classGroupId)?.written ?? 0) > 0);
    if (written.length) pool = written; // oral-only classes need no seat
  }
  if (!pool.length) throw new ApiError(422, 'No student of the chosen classes has a roll number');
  const rooms = await ExamRoom.findAll({ where: { id: roomIds, campus_id: campusId, is_active: true } });
  if (rooms.length !== new Set(roomIds).size) throw new ApiError(422, 'Choose the campus\'s active rooms');
  const ordered = roomIds.map((id) => rooms.find((r) => r.id === Number(id)));

  // class queues in roll number order (lowest class first)
  const classes = [...new Set(pool.map((c) => c.classGroupId))];
  const levelOf = new Map(pool.map((c) => [c.classGroupId, c.level ?? 0]));
  classes.sort((a, b) => (levelOf.get(a) - levelOf.get(b)) || a - b);
  // a desk seats at most one student of each class
  const capacity = ordered.reduce((a, r) => a + r.rows * r.cols * Math.min(r.seats_per_desk, classes.length), 0);
  if (capacity < pool.length) {
    throw new ApiError(409, `The chosen rooms seat ${capacity} (one student of each class on a desk) but ${pool.length} students sit the exam: add ${pool.length - capacity} more seats (another room)`);
  }
  const queues = new Map(classes.map((cg) => [cg, pool.filter((c) => c.classGroupId === cg).sort((a, b) => natural(a.rollNo, b.rollNo))]));
  const all = [...pool].sort((a, b) => (levelOf.get(a.classGroupId) - levelOf.get(b.classGroupId)) || natural(a.rollNo, b.rollNo));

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
            // class by class in roll order; the desk partner comes from the next class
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
          seats.push({ exam_id: exam.id, room_id: room.id, enrollment_id: pick.enrollmentId, row_no: row, col_no: col, seat_no: seat });
          left -= 1;
        }
      }
    }
  }
  if (left) {
    throw new ApiError(409, `${left} student(s) could not be seated: two students of the same class never share a desk and too few students of other classes are left to sit beside them. Add another room (or choose more rooms)`);
  }
  await sequelize.transaction(async (transaction) => {
    await ExamSeat.destroy({ where: { exam_id: exam.id }, transaction });
    await ExamSeat.bulkCreate(seats, { transaction });
  });
  return {
    seated: seats.length,
    rooms: new Set(seats.map((s) => s.room_id)).size,
    skippedWithoutRollNo: candidates.length - candidates.filter((c) => c.rollNo).length,
    leftOut: candidates.filter((c) => c.rollNo).length - pool.length, // e.g. oral-only classes
  };
};

const clearPlan = async (campusId, examId) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: the sitting plan is closed');
  return { removed: await ExamSeat.destroy({ where: { exam_id: exam.id } }) };
};

// Move one student to a seat (a student already there swaps places with them).
const moveSeat = async (campusId, examId, enrollmentId, { roomId, row, col, seat = 1 }) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: the sitting plan is closed');
  const room = await ExamRoom.findOne({ where: { id: roomId, campus_id: campusId } });
  if (!room) throw new ApiError(404, 'Room not found');
  if (row > room.rows || col > room.cols || seat > room.seats_per_desk) throw new ApiError(422, 'That seat is not in the room');
  const { candidates } = await listCandidates(campusId, examId);
  if (!candidates.some((c) => c.enrollmentId === enrollmentId && c.rollNo)) throw new ApiError(422, 'Only a student of this exam with a roll number can be seated');
  // two students of the same class never share a desk (the student on the new seat, if any,
  // takes the mover's old seat)
  const cls = new Map(candidates.map((c) => [c.enrollmentId, c]));
  const all = await ExamSeat.findAll({ where: { exam_id: exam.id } });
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
    const mine = await ExamSeat.findOne({ where: { exam_id: exam.id, enrollment_id: enrollmentId }, transaction, lock: transaction.LOCK.UPDATE });
    const there = await ExamSeat.findOne({ where: { exam_id: exam.id, room_id: room.id, row_no: row, col_no: col, seat_no: seat }, transaction, lock: transaction.LOCK.UPDATE });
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
    await ExamSeat.create({ exam_id: exam.id, room_id: room.id, enrollment_id: enrollmentId, row_no: row, col_no: col, seat_no: seat }, { transaction });
  });
  return getPlan(campusId, examId);
};

// enrollmentId -> seat label, for the admit cards
const seatsOf = async (examId) => {
  const seats = await ExamSeat.findAll({ where: { exam_id: examId }, include: [{ model: ExamRoom, as: 'room' }] });
  return new Map(seats.map((s) => [s.enrollment_id, { room: s.room.name, row: s.row_no, col: s.col_no, seat: s.seat_no, label: seatLabel(s.room, s.row_no, s.col_no, s.seat_no) }]));
};

module.exports = { listRooms, saveRoom, deleteRoom, getPlan, generatePlan, clearPlan, moveSeat, seatsOf, seatLabel, paperDays };
