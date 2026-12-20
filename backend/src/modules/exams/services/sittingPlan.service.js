const { Op } = require('sequelize');
const { sequelize, ExamRoom, ExamSeat } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { findExam } = require('../utils/examRules');
const { listCandidates } = require('./exams.service');

// Sitting plan (step 38): examination rooms of the campus (rows x columns of desks, 1-3 students
// per desk) and, per exam, each candidate's room / desk / seat. Made AFTER the roll numbers are
// given (only students with a roll number are seated; students left out of the exam never are).
//   mode 'mix'   = classes mixed: neighbours (left / right / front / back) are of different classes
//   mode 'class' = class by class in roll number order
// One plan for the whole exam; making it again replaces it. A seat can be moved / swapped by hand.
const SEAT_LETTER = ['A', 'B', 'C'];
const seatLabel = (room, row, col, seat) => `${room.name} · Row ${row}, Desk ${col}${room.seats_per_desk > 1 ? ` (${SEAT_LETTER[seat - 1]})` : ''}`; // same text as listCandidates
const capacityOf = (r) => r.rows * r.cols * r.seats_per_desk;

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
  return {
    exam: { id: exam.id, name: exam.name, status: exam.status },
    rooms,
    plan,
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

// Makes the plan again: { roomIds (in the order to fill), classGroupIds (none = every class with
// roll numbers), mode mix | class }.
const generatePlan = async (campusId, examId, { roomIds, classGroupIds, mode = 'mix' }) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: the sitting plan is closed');
  const { candidates } = await listCandidates(campusId, examId);
  let pool = candidates.filter((c) => c.rollNo);
  if (!pool.length) throw new ApiError(409, 'Give roll numbers first: the sitting plan seats students by roll number');
  if (classGroupIds?.length) pool = pool.filter((c) => classGroupIds.includes(c.classGroupId));
  if (!pool.length) throw new ApiError(422, 'No student of the chosen classes has a roll number');
  const rooms = await ExamRoom.findAll({ where: { id: roomIds, campus_id: campusId, is_active: true } });
  if (rooms.length !== new Set(roomIds).size) throw new ApiError(422, 'Choose the campus\'s active rooms');
  const ordered = roomIds.map((id) => rooms.find((r) => r.id === Number(id)));
  const capacity = ordered.reduce((a, r) => a + capacityOf(r), 0);
  if (capacity < pool.length) throw new ApiError(409, `The chosen rooms seat ${capacity} but ${pool.length} students sit the exam: add ${pool.length - capacity} more seats (another room)`);

  // class queues in roll number order (lowest class first)
  const classes = [...new Set(pool.map((c) => c.classGroupId))];
  const levelOf = new Map(pool.map((c) => [c.classGroupId, c.level ?? 0]));
  classes.sort((a, b) => (levelOf.get(a) - levelOf.get(b)) || a - b);
  const queues = new Map(classes.map((cg) => [cg, pool.filter((c) => c.classGroupId === cg).sort((a, b) => natural(a.rollNo, b.rollNo))]));
  const all = [...pool].sort((a, b) => (levelOf.get(a.classGroupId) - levelOf.get(b.classGroupId)) || natural(a.rollNo, b.rollNo));

  const seats = [];
  let left = pool.length;
  let flat = 0;
  for (const room of ordered) {
    if (!left) break;
    const grid = new Map(); // `${row}-${j}` -> classGroupId
    // desks are filled down each column (row 1 .. n), column by column; j = seat column across the room
    for (let col = 1; col <= room.cols && left; col += 1) {
      for (let seat = 1; seat <= room.seats_per_desk && left; seat += 1) {
        const j = (col - 1) * room.seats_per_desk + (seat - 1);
        for (let row = 1; row <= room.rows && left; row += 1) {
          let pick;
          if (mode === 'class') {
            pick = all[flat];
            flat += 1;
          } else {
            // the class this seat should have (a diagonal pattern: no neighbour of the same class),
            // else the class with most students left that differs from the seat behind / beside
            const near = new Set([grid.get(`${row - 1}-${j}`), grid.get(`${row}-${j - 1}`)].filter(Boolean));
            const want = classes[(row + j) % classes.length];
            let cg = queues.get(want)?.length && !near.has(want) ? want : null;
            if (!cg) {
              const options = classes.filter((k) => queues.get(k).length).sort((a, b) => queues.get(b).length - queues.get(a).length);
              cg = options.find((k) => !near.has(k)) ?? options[0];
            }
            pick = queues.get(cg).shift();
          }
          grid.set(`${row}-${j}`, pick.classGroupId);
          seats.push({ exam_id: exam.id, room_id: room.id, enrollment_id: pick.enrollmentId, row_no: row, col_no: col, seat_no: seat });
          left -= 1;
        }
      }
    }
  }
  await sequelize.transaction(async (transaction) => {
    await ExamSeat.destroy({ where: { exam_id: exam.id }, transaction });
    await ExamSeat.bulkCreate(seats, { transaction });
  });
  return { seated: seats.length, rooms: new Set(seats.map((s) => s.room_id)).size, skippedWithoutRollNo: candidates.length - candidates.filter((c) => c.rollNo).length };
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

module.exports = { listRooms, saveRoom, deleteRoom, getPlan, generatePlan, clearPlan, moveSeat, seatsOf, seatLabel };
