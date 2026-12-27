const { Op } = require('sequelize');
const { ExamPaperMaker, Exam, Staff } = require('../../../models');
const { currentSession } = require('../../../utils/currentSession');
const ApiError = require('../../../utils/ApiError');
const { subjectTeachers } = require('../utils/examRules');

// Who may make question papers besides the exam office (step 38): the exam office opens paper
// making to chosen teachers, for every exam of the campus (exam_id NULL) or one exam. The teacher
// still works only on the subjects + class levels they teach.
const listMakers = async (campusId) => {
  const session = await currentSession(campusId);
  const teachers = new Map();
  if (session) {
    for (const staff of (await subjectTeachers(campusId, session.id)).values()) for (const s of staff) teachers.set(s.id, s.name);
  }
  const rows = await ExamPaperMaker.findAll({
    where: { campus_id: campusId },
    include: [{ model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender'] }, { model: Exam, as: 'exam', attributes: ['id', 'name'] }],
    order: [['id', 'ASC']],
  });
  for (const r of rows) if (r.staff && !teachers.has(r.staff_id)) teachers.set(r.staff_id, r.staff.full_name);
  return {
    teachers: [...teachers].map(([id, name]) => ({ id, name })).sort((a, b) => String(a.name).localeCompare(String(b.name))),
    makers: rows.map((r) => ({ id: r.id, staffId: r.staff_id, name: r.staff?.full_name ?? null, examId: r.exam_id, examName: r.exam?.name ?? null, at: r.createdAt })),
  };
};

const addMakers = async (campusId, userId, { staffIds, examId }) => {
  if (examId && !(await Exam.findOne({ where: { id: examId, campus_id: campusId } }))) throw new ApiError(404, 'Exam not found');
  const ids = [...new Set(staffIds.map(Number))];
  const staff = await Staff.findAll({ where: { id: ids }, attributes: ['id'] });
  if (staff.length !== ids.length) throw new ApiError(404, 'A chosen teacher was not found');
  const have = await ExamPaperMaker.findAll({ where: { campus_id: campusId, staff_id: ids, exam_id: examId ? [null, examId] : null } });
  const covered = new Set(have.map((h) => h.staff_id));
  const fresh = ids.filter((id) => !covered.has(id));
  if (!fresh.length) throw new ApiError(409, 'These teachers can already make papers here');
  // every exam replaces the teacher's one-exam permissions
  if (!examId) await ExamPaperMaker.destroy({ where: { campus_id: campusId, staff_id: fresh, exam_id: { [Op.ne]: null } } });
  await ExamPaperMaker.bulkCreate(fresh.map((id) => ({ campus_id: campusId, staff_id: id, exam_id: examId || null, granted_by: userId })));
  return { added: fresh.length };
};

const removeMaker = async (campusId, id) => {
  const row = await ExamPaperMaker.findOne({ where: { id, campus_id: campusId } });
  if (!row) throw new ApiError(404, 'Not found');
  await row.destroy();
  return { removed: 1 };
};

// The signed-in teacher's own permission at a campus (the Paper making tab / sidebar entry).
const myAccess = async (campusId, staffId) => {
  if (!staffId) return { allowed: false, allExams: false, examIds: [] };
  const rows = await ExamPaperMaker.findAll({ where: { campus_id: campusId, staff_id: staffId }, attributes: ['exam_id'], raw: true });
  return { allowed: rows.length > 0, allExams: rows.some((r) => r.exam_id === null), examIds: rows.map((r) => r.exam_id).filter(Boolean) };
};

module.exports = { listMakers, addMakers, removeMaker, myAccess };
