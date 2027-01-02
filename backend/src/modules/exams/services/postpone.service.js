// Postponing an exam paper (Date sheet → "Postpone a paper"): the paper moves to a later date /
// time, keeps its ORIGINAL date (exam_papers.postponed_from, step 37) so every date sheet, print and
// My exams shows "Postponed (was …)", and the students of that class are told at once with an
// important portal notice (Home, Announcements and the pop-up with a sound), optionally the campus
// staff too. A school exam (both campuses): the same paper (same class level + subject, same
// date) at the other campus moves with it unless the office says no.
const { Op } = require('sequelize');
const { sequelize, Exam, ExamPaper, ExamMark, ExamAwardList, ClassGroup, Subject, Campus, PortalNotice } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { tell } = require('../../../utils/messageEvents');
const { localToday } = require('../../rota/utils/localDate');
const { clean: cleanNotice } = require('../../requests/services/notices.service');

const day = (d) => (d ? String(d).slice(0, 10) : null);
const time = (t) => (t ? String(t).slice(0, 5) : null);
const longDay = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const clock = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const at = (date, t) => `${date} ${t || '00:00'}`;

const PAPER_INCLUDE = [
  { model: Subject, as: 'subject', attributes: ['id', 'name'] },
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
];

// why this paper cannot be moved (null = it can)
const blockerOf = async (exam, paper, date, startTime, transaction) => {
  if (exam.status === 'published') return 'the results are published (unpublish them first)';
  if (!paper.paper_date) return 'it has no date on the date sheet yet (set one there)';
  if (at(date, startTime ?? time(paper.start_time)) <= at(day(paper.paper_date), time(paper.start_time))) {
    return 'the new date / time must be later than the present one';
  }
  const marked = await ExamMark.count({
    where: { exam_paper_id: paper.id, [Op.or]: [{ marks: { [Op.ne]: null } }, { attendance: { [Op.ne]: 'present' } }] },
    transaction,
  });
  if (marked) return 'marks have already been entered for it';
  if (await ExamAwardList.count({ where: { exam_paper_id: paper.id, status: 'submitted' }, transaction })) return 'an award list is already submitted';
  const st = startTime ?? time(paper.start_time);
  const clash = await ExamPaper.findOne({
    where: { exam_id: paper.exam_id, class_group_id: paper.class_group_id, id: { [Op.ne]: paper.id }, paper_date: date, ...(st ? { start_time: `${st}:00` } : {}) },
    include: [{ model: Subject, as: 'subject', attributes: ['name'] }],
    transaction,
  });
  if (clash && (st ? true : !clash.start_time)) return `${clash.subject?.name ?? 'another paper'} of this class is already at that time`;
  return null;
};

const move = async (exam, paper, date, startTime, reason, transaction) => {
  const was = day(paper.paper_date);
  // the exam now lasts until the postponed paper
  if (exam.end_date && date > day(exam.end_date)) await exam.update({ end_date: date }, { transaction });
  await paper.update({
    postponed_from: paper.postponed_from ?? was, // the ORIGINAL date stays on a second postponement
    postpone_reason: reason || null,
    postponed_at: new Date(),
    paper_date: date,
    ...(startTime ? { start_time: `${startTime}:00` } : {}),
  }, { transaction });
  return was;
};

const announce = async ({ campusId, exam, paper, was, reason, tellStudents, tellStaff, userId, transaction }) => {
  const subject = paper.subject?.name ?? 'A';
  const className = paper.classGroup?.name ?? '';
  const t = time(paper.start_time);
  const title = `Paper postponed: ${subject} (${className})`;
  const body = [
    `The ${subject} paper of class ${className} (${exam.name}) set for ${longDay(was)} is postponed.`,
    `New date: ${longDay(day(paper.paper_date))}${t ? ` at ${clock(t)}` : ''}.`,
    reason ? `Reason: ${reason}` : null,
    'The date on your admit card for this paper is replaced by the new one.',
  ].filter(Boolean).join('\n');
  const common = { title, body, startsOn: localToday(), endsOn: day(paper.paper_date), important: true, published: true };
  const made = [];
  if (tellStudents) made.push({ ...(await cleanNotice(campusId, { ...common, audience: 'students', classGroupId: paper.class_group_id }, { canShare: false })) });
  if (tellStaff) made.push({ ...(await cleanNotice(campusId, { ...common, audience: 'staff' }, { canShare: false })) });
  for (const n of made) await PortalNotice.create({ ...n, created_by: userId, updated_by: userId }, { transaction });
  return made.length;
};

// { date, startTime?, reason?, tellStudents, tellStaff, bothCampuses }
const postponePaper = async ({ campusId, examId, paperId, date, startTime, reason, tellStudents = true, tellStaff = false, bothCampuses = true, userId }) => {
  const exam = await Exam.findOne({ where: { id: examId, campus_id: campusId } });
  if (!exam) throw new ApiError(404, 'Exam not found');
  const paper = await ExamPaper.findOne({ where: { id: paperId, exam_id: exam.id }, include: PAPER_INCLUDE });
  if (!paper) throw new ApiError(404, 'Paper not found');
  if (date < localToday()) throw new ApiError(422, 'The new date cannot be in the past');
  const why = String(reason ?? '').trim().slice(0, 255);

  const moved = []; // papers moved (this campus, the linked one): the parents are told after the save
  const answer = await sequelize.transaction(async (transaction) => {
    await paper.reload({ transaction, lock: transaction.LOCK.UPDATE });
    const block = await blockerOf(exam, paper, date, startTime, transaction);
    if (block) throw new ApiError(409, `This paper cannot be postponed: ${block}`);
    const was = await move(exam, paper, date, startTime, why, transaction);
    moved.push(paper.id);
    let notices = await announce({ campusId, exam, paper, was, reason: why, tellStudents, tellStaff, userId, transaction });

    // the same paper at the other campus of a school exam
    const others = [];
    if (exam.school_exam_id && bothCampuses) {
      const linked = await Exam.findAll({ where: { school_exam_id: exam.school_exam_id, id: { [Op.ne]: exam.id } }, transaction });
      for (const other of linked) {
        const campus = await Campus.findByPk(other.campus_id, { attributes: ['name'], transaction });
        const cls = await ClassGroup.findOne({ where: { campus_id: other.campus_id, session_id: other.session_id, level: paper.classGroup?.level }, transaction });
        const twin = cls && await ExamPaper.findOne({
          where: { exam_id: other.id, class_group_id: cls.id, subject_id: paper.subject_id, paper_date: was }, include: PAPER_INCLUDE, transaction,
        });
        if (!twin) { others.push({ campus: campus?.name, moved: false, why: 'no paper of this subject and class on that date' }); continue; }
        const otherBlock = await blockerOf(other, twin, date, startTime, transaction);
        if (otherBlock) { others.push({ campus: campus?.name, moved: false, why: otherBlock }); continue; }
        await move(other, twin, date, startTime, why, transaction);
        moved.push(twin.id);
        notices += await announce({ campusId: other.campus_id, exam: other, paper: twin, was, reason: why, tellStudents, tellStaff, userId, transaction });
        others.push({ campus: campus?.name, moved: true });
      }
    }
    return { paperId: paper.id, was, date, startTime: time(paper.start_time), notices, others };
  });
  if (tellStudents) for (const id of moved) tell('paperPostponed', { paperId: id, was: answer.was, reason: why });
  return answer;
};

module.exports = { postponePaper };
