const { Op } = require('sequelize');
const {
  sequelize, ExamExclusion, ExamPaper, ClassGroup, Section, Enrollment, Student, User,
} = require('../../../models');
const { STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const ApiError = require('../../../utils/ApiError');
const { findExam } = require('../utils/examRules');

// Exclusions (step 38): classes / sections / students left out of a scheduled exam ("special
// students", a class that does not sit it). They get no roll number, admit card, seat, award list
// row or result. Added or removed any time until the result is published.
const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : null);

const assertOpen = (exam) => {
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: unpublish them first to change who sits the exam');
};

const examClassIds = async (exam) => (await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['class_group_id'], group: ['class_group_id'], raw: true }))
  .map((r) => r.class_group_id);

const listExclusions = async (campusId, examId) => {
  const exam = await findExam(campusId, examId);
  const rows = await ExamExclusion.findAll({
    where: { exam_id: exam.id },
    include: [
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
      {
        model: Enrollment, as: 'enrollment', attributes: ['id', 'class_group_id', 'section_id', 'class_no'],
        include: [
          { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'] },
          { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
          { model: Section, as: 'section', attributes: ['id', 'name'] },
        ],
      },
      { model: User, as: 'createdByUser', attributes: ['id', 'first_name', 'last_name', 'gender'] },
    ],
    order: [['id', 'ASC']],
  });
  // how many active students each class / section rule leaves out
  const counts = await Enrollment.findAll({
    where: { campus_id: campusId, session_id: exam.session_id, status: STUDIED_SESSION, class_group_id: [...new Set(rows.map((r) => r.class_group_id).filter(Boolean))] },
    attributes: ['class_group_id', 'section_id', [sequelize.fn('COUNT', sequelize.col('id')), 'n']],
    group: ['class_group_id', 'section_id'],
    raw: true,
  });
  const countFor = (cg, sec) => counts.filter((c) => c.class_group_id === cg && (!sec || c.section_id === sec)).reduce((a, c) => a + Number(c.n), 0);
  return {
    canChange: exam.status !== 'published',
    exclusions: rows.map((r) => {
      const e = r.enrollment;
      const scope = r.enrollment_id ? 'student' : r.section_id ? 'section' : 'class';
      return {
        id: r.id,
        scope,
        classGroupId: e?.class_group_id ?? r.class_group_id,
        className: (e?.classGroup ?? r.classGroup)?.name ?? null,
        level: (e?.classGroup ?? r.classGroup)?.level ?? null,
        sectionId: e?.section_id ?? r.section_id,
        sectionName: (e?.section ?? r.section)?.name ?? null,
        enrollmentId: r.enrollment_id,
        student: e?.student ? { id: e.student.id, fullName: e.student.full_name, fatherName: e.student.father_name, grNo: e.student.gr_no } : null,
        students: scope === 'student' ? 1 : countFor(r.class_group_id, r.section_id),
        reason: r.reason,
        by: userName(r.createdByUser),
        at: r.createdAt,
      };
    }),
  };
};

// { classGroupId, sectionId? } = a class / section; { enrollmentIds: [...] } = students.
const addExclusions = async (campusId, examId, userId, { classGroupId, sectionId, enrollmentIds, reason }) => {
  const exam = await findExam(campusId, examId);
  assertOpen(exam);
  const classIds = await examClassIds(exam);
  const why = reason?.trim() || null;
  const existing = await ExamExclusion.findAll({ where: { exam_id: exam.id } });
  if (enrollmentIds?.length) {
    const ids = [...new Set(enrollmentIds.map(Number))];
    const found = await Enrollment.findAll({
      where: { id: ids, campus_id: campusId, session_id: exam.session_id, status: STUDIED_SESSION, class_group_id: classIds },
      attributes: ['id'],
    });
    if (found.length !== ids.length) throw new ApiError(422, 'A chosen student is not in a class of this exam');
    const have = new Set(existing.map((x) => x.enrollment_id).filter(Boolean));
    const fresh = ids.filter((id) => !have.has(id));
    if (!fresh.length) throw new ApiError(409, 'These students are already left out of the exam');
    await ExamExclusion.bulkCreate(fresh.map((id) => ({ exam_id: exam.id, enrollment_id: id, reason: why, created_by: userId })));
    return { added: fresh.length };
  }
  if (!classGroupId) throw new ApiError(422, 'Choose a class, a section or the students');
  if (!classIds.includes(classGroupId)) throw new ApiError(422, 'That class has no papers in this exam');
  if (sectionId && !(await Section.findOne({ where: { id: sectionId, class_group_id: classGroupId } }))) throw new ApiError(404, 'Section not found in this class');
  const clash = existing.find((x) => !x.enrollment_id && x.class_group_id === classGroupId && ((x.section_id ?? null) === (sectionId ?? null) || !x.section_id));
  if (clash) throw new ApiError(409, clash.section_id || !sectionId ? 'This class / section is already left out of the exam' : 'The whole class is already left out of the exam');
  await sequelize.transaction(async (transaction) => {
    // a whole class replaces its sections' rules
    if (!sectionId) {
      await ExamExclusion.destroy({ where: { exam_id: exam.id, class_group_id: classGroupId, enrollment_id: null, section_id: { [Op.ne]: null } }, transaction });
    }
    await ExamExclusion.create({ exam_id: exam.id, class_group_id: classGroupId, section_id: sectionId || null, reason: why, created_by: userId }, { transaction });
  });
  return { added: 1 };
};

const removeExclusion = async (campusId, examId, exclusionId) => {
  const exam = await findExam(campusId, examId);
  assertOpen(exam);
  const row = await ExamExclusion.findOne({ where: { id: exclusionId, exam_id: exam.id } });
  if (!row) throw new ApiError(404, 'Not found');
  await row.destroy();
  return { removed: 1 };
};

module.exports = { listExclusions, addExclusions, removeExclusion };
