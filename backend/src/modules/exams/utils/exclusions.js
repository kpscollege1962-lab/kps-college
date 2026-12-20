const { ExamExclusion } = require('../../../models');

// Who is left out of an exam (step 38, exam_exclusions): a whole class, one section or one
// student. `isOut(enrollment)` takes an Enrollment (or { id, class_group_id, section_id }).
// Every list of an exam's students (candidates / roll numbers / admit cards, award lists,
// results, gazette, exam attendance, sitting plan, award list completion) goes through it.
const exclusionsOf = async (examId, { transaction } = {}) => {
  const rows = await ExamExclusion.findAll({ where: { exam_id: examId }, transaction });
  const classes = new Set();
  const sections = new Set();
  const students = new Map();
  for (const r of rows) {
    if (r.enrollment_id) students.set(r.enrollment_id, r);
    else if (r.section_id) sections.add(`${r.class_group_id}-${r.section_id}`);
    else if (r.class_group_id) classes.add(r.class_group_id);
  }
  const ruleOf = (e) => {
    if (!e) return null;
    const id = e.id ?? e.enrollmentId;
    const cg = e.class_group_id ?? e.classGroupId;
    const sec = e.section_id ?? e.sectionId;
    if (students.has(id)) return students.get(id);
    if (classes.has(cg)) return rows.find((r) => !r.enrollment_id && !r.section_id && r.class_group_id === cg);
    if (sections.has(`${cg}-${sec}`)) return rows.find((r) => !r.enrollment_id && r.class_group_id === cg && r.section_id === sec);
    return null;
  };
  return {
    rows,
    any: rows.length > 0,
    isOut: (e) => Boolean(ruleOf(e)),
    ruleOf,
    classOut: (cg) => classes.has(cg),
    sectionOut: (cg, sec) => classes.has(cg) || sections.has(`${cg}-${sec}`),
  };
};

const keepIn = (list, ex) => (ex.any ? list.filter((e) => !ex.isOut(e)) : list);

module.exports = { exclusionsOf, keepIn };
