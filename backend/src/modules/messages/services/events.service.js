const crypto = require('crypto');
const { Op } = require('sequelize');
const {
  AttendanceSession, AttendanceRecord, FeeChallan, FeeChallanItem, FeePayment, Enrollment, Campus, ClassGroup, Section, Subject, Exam, ExamPaper,
  ExamCandidate, PortalNotice, StudentRequest, EntryTest, EntryTestApplicant, LibraryLoan, LibraryBook, RotaDay, RotaEntry,
  PayrollRun, Payslip, User,
} = require('../../../models');
const { localToday } = require('../../rota/utils/localDate');
const { addDays, periodLabel, money, OPEN, getFeeSettings, fineDueOn } = require('../../fees/utils/feeMath');
const { make, drop, readSettings, isReady } = require('./outbox.service');
const { guardiansOf, staffOf, activeStudentIds, activePostings, classText } = require('./people.service');
const { longDay, shortDay, plainDay, clock, rupees } = require('../utils/text');
const { waPhone } = require('../utils/phone');

// One function per thing that happened (called through utils/messageEvents `tell`, after the save)
// and the morning reminders. Each builds who is told and the details of the wording; the outbox
// does the rest (settings, numbers, nothing twice).

const hash = (text) => crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 10);
const CLASS = [{ model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] }, { model: Section, as: 'section', attributes: ['id', 'name'] }];
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00Z`) - Date.parse(`${a}T00:00Z`)) / 86400000);
const day = (v) => (v ? String(v).slice(0, 10) : null);

// ── Attendance ───────────────────────────────────────────────────────────────────
// A class's register of TODAY was submitted: the parents of the absent ones. A child marked
// present after the office reopened it: a message still waiting is taken back.
const absent = async (attendanceSessionId) => {
  const s = await AttendanceSession.findByPk(attendanceSessionId, { include: CLASS });
  if (!s || s.status !== 'submitted' || day(s.date) !== localToday()) return 0;
  const records = await AttendanceRecord.findAll({ where: { attendance_session_id: s.id } });
  const away = records.filter((r) => r.status === 'absent');
  const here = records.filter((r) => r.status !== 'absent').map((r) => r.student_id);
  if (here.length) await drop({ kind: 'absent', source: 'register', source_id: s.id, student_id: here }, 'not absent any more');
  const people = await guardiansOf(away.map((r) => r.student_id));
  return make('absent', away.filter((r) => people.has(r.student_id)).map((r) => {
    const p = people.get(r.student_id);
    return {
      ...p, campusId: s.campus_id, source: 'register', sourceId: s.id, ref: `absent:${r.student_id}:${day(s.date)}`,
      data: { ...p.data, class: classText(s) || p.data.class, date: longDay(s.date), reason: r.remarks ?? '' },
    };
  }));
};

// ── Fees ─────────────────────────────────────────────────────────────────────────
const openChallans = (where) => FeeChallan.findAll({
  where: { ...where, status: { [Op.in]: OPEN } },
  include: [{ model: Enrollment, as: 'enrollment', required: true, attributes: ['id', 'student_id'] }, { model: FeeChallanItem, as: 'items' }],
});
const balanceOf = (c) => money(money(c.total_amount) - money(c.paid_amount));
const challanData = (c) => ({
  month: [periodLabel(c.month, c.year), c.challan_group].filter(Boolean).join(' · '), amount: rupees(balanceOf(c)),
  due_date: plainDay(c.due_date), challan_no: c.challan_no,
});

const challansMade = async (ids) => {
  const list = (await openChallans({ id: ids })).filter((c) => balanceOf(c) > 0);
  const people = await guardiansOf(list.map((c) => c.enrollment.student_id));
  return make('fee_challan', list.filter((c) => people.has(c.enrollment.student_id)).map((c) => {
    const p = people.get(c.enrollment.student_id);
    return {
      ...p, campusId: c.campus_id, source: 'challan', sourceId: c.id, ref: `challan:${c.id}:${day(c.due_date)}:${balanceOf(c)}`,
      data: { ...p.data, ...challanData(c) },
    };
  }));
};

// Everything a student owes now (every campus and session: old dues follow the student).
const owedNow = async (studentId) => (await require('../../fees/services/feeClearance.service').owedOf(studentId)).owed;

const feePaid = async (paymentIds) => {
  const payments = await FeePayment.findAll({
    where: { id: paymentIds, voided_at: null },
    include: [{ model: FeeChallan, as: 'challan', required: true, include: [{ model: Enrollment, as: 'enrollment', required: true, attributes: ['id', 'student_id'] }] }],
    order: [['id', 'ASC']],
  });
  const byStudent = new Map();
  for (const p of payments) {
    const id = p.challan.enrollment.student_id;
    if (!byStudent.has(id)) byStudent.set(id, []);
    byStudent.get(id).push(p);
  }
  // a reminder that still waits would tell an old amount
  if (byStudent.size) await drop({ kind: 'fee_overdue', student_id: [...byStudent.keys()] }, 'the fee was paid');
  const people = await guardiansOf([...byStudent.keys()]);
  const out = [];
  for (const [id, list] of byStudent) {
    const p = people.get(id);
    if (!p) continue;
    const owed = await owedNow(id);
    out.push({
      ...p, campusId: list[0].challan.campus_id, source: 'payment', sourceId: list[0].id, ref: `paid:${id}:${list.map((x) => x.id).join(',')}`,
      data: {
        ...p.data, amount: rupees(list.reduce((s, x) => s + money(x.amount), 0)), receipt_no: list.map((x) => x.receipt_no).filter(Boolean).join(', '),
        date: plainDay(list[0].payment_date), balance: owed > 0 ? rupees(owed) : '0',
      },
    });
  }
  return make('fee_received', out);
};

// A payment was voided (a mistake): "we have received" must not go out any more.
const feeVoided = async (paymentId) => {
  const p = await FeePayment.findByPk(paymentId, { include: [{ model: FeeChallan, as: 'challan', include: [{ model: Enrollment, as: 'enrollment', attributes: ['student_id'] }] }] });
  const studentId = p?.challan?.enrollment?.student_id;
  if (!studentId || !(await isReady())) return 0;
  const { Message } = require('../../../models');
  const rows = await Message.findAll({ where: { kind: 'fee_received', student_id: studentId, status: 'waiting' }, attributes: ['id', 'ref'] });
  const mine = rows.filter((r) => r.ref.split(':')[2]?.split(',').includes(String(paymentId))).map((r) => r.id);
  return mine.length ? drop({ id: mine }, 'the payment was cancelled') : 0;
};

// Morning: the last date is near and the challan is not paid. Not when the parent has just been
// told about the new challan (within three days).
const feeDue = async () => {
  const settings = await readSettings();
  const before = settings.kinds.fee_due.days;
  const today = localToday();
  const list = (await openChallans({ due_date: { [Op.between]: [today, addDays(today, before)] } }))
    .filter((c) => balanceOf(c) > 0 && daysBetween(localToday(c.createdAt), today) >= 3);
  const people = await guardiansOf(list.map((c) => c.enrollment.student_id));
  return make('fee_due', list.filter((c) => people.has(c.enrollment.student_id)).map((c) => {
    const p = people.get(c.enrollment.student_id);
    return {
      ...p, campusId: c.campus_id, source: 'challan', sourceId: c.id, ref: `due:${c.id}:${day(c.due_date)}`, keepUntil: day(c.due_date),
      data: { ...p.data, ...challanData(c) },
    };
  }));
};

// Morning after the last date, and again every `days` days: ONE message per student with
// everything that is late (with the late fine), said by the campus where the student is now.
const feeOverdue = async () => {
  const settings = await readSettings();
  const repeat = settings.kinds.fee_overdue.days;
  const today = localToday();
  const byStudent = new Map();
  const fines = new Map();
  for (const c of await openChallans({ due_date: { [Op.lt]: today } })) {
    if (balanceOf(c) <= 0) continue;
    if (!fines.has(c.campus_id)) fines.set(c.campus_id, await getFeeSettings(c.campus_id));
    const id = c.enrollment.student_id;
    if (!byStudent.has(id)) byStudent.set(id, []);
    byStudent.get(id).push({ c, owed: money(balanceOf(c) + fineDueOn(c, c.items, fines.get(c.campus_id), today)) });
  }
  const people = await guardiansOf([...byStudent.keys()]);
  const out = [];
  for (const [id, list] of byStudent) {
    const p = people.get(id);
    if (!p) continue;
    list.sort((a, b) => String(a.c.due_date).localeCompare(String(b.c.due_date)) || a.c.id - b.c.id);
    const newest = list[list.length - 1].c;
    const late = daysBetween(day(newest.due_date), today);
    const round = repeat > 0 ? Math.floor((late - 1) / repeat) : 0;
    out.push({
      ...p, campusId: p.campusId ?? newest.campus_id, source: 'overdue', sourceId: id, ref: `overdue:${id}:${day(newest.due_date)}:${round}`,
      data: {
        ...p.data, amount: rupees(list.reduce((s, x) => s + x.owed, 0)), months: list.map((x) => periodLabel(x.c.month, x.c.year)).join(', '),
        due_date: plainDay(list[0].c.due_date), days_late: String(daysBetween(day(list[0].c.due_date), today)),
      },
    });
  }
  return make('fee_overdue', out);
};

// ── Examination ──────────────────────────────────────────────────────────────────
const { exclusionsOf, keepIn } = require('../../exams/utils/exclusions');

const examStudents = async (exam, classGroupIds) => keepIn(await Enrollment.findAll({
  where: { campus_id: exam.campus_id, session_id: exam.session_id, class_group_id: classGroupIds, status: 'active' }, include: CLASS,
}), await exclusionsOf(exam.id));

// The date sheet is out (exam "Scheduled"). onlyWaiting: the date sheet was changed afterwards:
// messages nobody sent yet get the new dates; who was told already is told by "Postpone a paper".
const dateSheet = async (examId, { onlyWaiting = false } = {}) => {
  const exam = await Exam.findByPk(examId);
  if (!exam || exam.status !== 'scheduled' || !(await isReady())) return 0;
  let only = null;
  if (onlyWaiting) {
    const { Message } = require('../../../models');
    only = new Set((await Message.findAll({ where: { kind: 'exam_datesheet', source: 'exam', source_id: exam.id, status: 'waiting' }, attributes: ['student_id'], raw: true })).map((m) => m.student_id));
    if (!only.size) return 0;
  }
  const papers = await ExamPaper.findAll({ where: { exam_id: exam.id }, include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }], order: [['paper_date', 'ASC'], ['start_time', 'ASC'], ['id', 'ASC']] });
  const dated = papers.filter((p) => p.paper_date);
  const students = (await examStudents(exam, [...new Set(papers.map((p) => p.class_group_id))])).filter((e) => !only || only.has(e.student_id));
  const [people, rolls] = await Promise.all([
    guardiansOf(students.map((e) => e.student_id)),
    ExamCandidate.findAll({ where: { exam_id: exam.id }, attributes: ['enrollment_id', 'roll_no'], raw: true }),
  ]);
  const rollOf = new Map(rolls.map((r) => [r.enrollment_id, r.roll_no]));
  return make('exam_datesheet', students.flatMap((e) => {
    const p = people.get(e.student_id);
    const mine = dated.filter((x) => x.class_group_id === e.class_group_id);
    if (!p || !mine.length) return [];
    const lines = mine.map((x) => `${shortDay(x.paper_date)}: ${x.subject?.name ?? ''}${x.start_time ? `, ${clock(x.start_time)}` : ''}`).join('\n');
    return [{
      ...p, campusId: exam.campus_id, source: 'exam', sourceId: exam.id, ref: `datesheet:${exam.id}:${e.student_id}:${hash(lines)}`, keepUntil: day(mine[mine.length - 1].paper_date),
      data: { ...p.data, class: classText(e), exam: exam.name, start_date: longDay(mine[0].paper_date), papers: lines, roll_no: rollOf.get(e.id) ?? '' },
    }];
  }));
};
// back to draft, or the results taken back: what is not sent yet does not go out
const examTakenBack = (examId, kind) => drop({ kind, source: 'exam', source_id: examId }, kind === 'exam_result' ? 'the results were taken back' : 'the date sheet was taken back');

const paperPostponed = async ({ paperId, was, reason }) => {
  const paper = await ExamPaper.findByPk(paperId, { include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }, { model: Exam, as: 'exam' }] });
  if (!paper?.exam) return 0;
  const exam = paper.exam;
  const students = await examStudents(exam, [paper.class_group_id]);
  const people = await guardiansOf(students.map((e) => e.student_id));
  const next = `${longDay(paper.paper_date)}${paper.start_time ? `, ${clock(paper.start_time)}` : ''}`;
  await dateSheet(exam.id, { onlyWaiting: true });
  return make('exam_postponed', students.filter((e) => people.has(e.student_id)).map((e) => {
    const p = people.get(e.student_id);
    return {
      ...p, campusId: exam.campus_id, source: 'paper', sourceId: paper.id, ref: `postponed:${paper.id}:${e.student_id}:${hash(next)}`, keepUntil: day(paper.paper_date),
      data: { ...p.data, class: classText(e), exam: exam.name, subject: paper.subject?.name ?? '', old_date: longDay(was), new_date: next, reason: reason ?? '' },
    };
  }));
};

const results = async (examId) => {
  const exam = await Exam.findByPk(examId);
  if (!exam || exam.status !== 'published' || !(await isReady())) return 0;
  const { classResults } = require('../../exams/services/results.service');
  const classes = [...new Set((await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['class_group_id'], raw: true })).map((p) => p.class_group_id))];
  const out = [];
  for (const cg of classes) {
    const sheet = await classResults(exam, cg);
    const rows = sheet.rows.filter((r) => r.result !== 'pending' && r.max > 0);
    const people = await guardiansOf(rows.map((r) => r.student.id));
    for (const r of rows) {
      const p = people.get(r.student.id);
      if (!p) continue;
      out.push({
        ...p, campusId: exam.campus_id, source: 'exam', sourceId: exam.id, ref: `result:${exam.id}:${p.studentId}:${hash(`${r.obtained}|${r.max}|${r.grade}|${r.result}`)}`,
        data: {
          ...p.data, class: [sheet.classInfo.name, r.sectionName].filter(Boolean).join(' '), exam: exam.name, marks: String(r.obtained), total: String(r.max),
          percent: String(r.percent), grade: r.grade ?? '', result: r.result === 'pass' ? 'Passed' : 'Not passed', position: r.classPosition ? String(r.classPosition) : '', remarks: r.remarks ?? '',
        },
      });
    }
  }
  return make('exam_result', out);
};

// ── Announcements (only with "Also send as a message" ticked) ────────────────────
const announcement = async (noticeId) => {
  const n = await PortalNotice.findByPk(noticeId);
  if (!n || !n.is_published) return 0;
  const people = [];
  if (n.audience !== 'staff') people.push(...(await guardiansOf(await activeStudentIds({ campusId: n.campus_id, classGroupId: n.class_group_id }))).values());
  if (n.audience !== 'students') {
    const posts = await activePostings(n.campus_id);
    const list = await staffOf(posts.map((p) => p.staff_id));
    for (const p of list.values()) people.push({ ...p, campusId: posts.find((x) => x.staff_id === p.staffId)?.campus_id ?? n.campus_id });
  }
  // one message per family / person, not one per child
  const seen = new Set();
  const words = hash(`${n.title}|${n.body ?? ''}`);
  const list = people.filter((p) => {
    const key = waPhone(p.phone) ?? p.email ?? `${p.audience}${p.studentId ?? p.staffId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return make('announcement', list.map((p) => ({
    ...p, source: 'notice', sourceId: n.id, ref: `notice:${n.id}:${words}:${p.studentId ? `s${p.studentId}` : `t${p.staffId}`}`,
    notBefore: day(n.starts_on), ...(n.ends_on ? { keepUntil: day(n.ends_on) } : {}), data: { ...p.data, title: n.title, message: n.body ?? '' },
  })));
};
const announcementGone = (noticeId) => drop({ kind: 'announcement', source: 'notice', source_id: noticeId }, 'the announcement was removed');

// ── Requests ─────────────────────────────────────────────────────────────────────
// Leave and documents only: a complaint stays between the student and the office.
const requestAnswered = async (requestId) => {
  const r = await StudentRequest.findByPk(requestId);
  if (!r || r.type === 'complaint' || ['pending', 'cancelled'].includes(r.status)) return 0;
  const { STATUS_LABEL } = require('../../requests/utils/requestTypes');
  const p = (await guardiansOf([r.student_id])).get(r.student_id);
  if (!p) return 0;
  const span = r.type === 'leave' && r.from_date ? ` (${plainDay(r.from_date)}${r.to_date && day(r.to_date) !== day(r.from_date) ? ` to ${plainDay(r.to_date)}` : ''})` : '';
  const answer = r.status === 'issued' ? 'Ready, collect it from the school office' : STATUS_LABEL[r.status];
  return make('request_answer', [{
    ...p, campusId: r.campus_id, source: 'request', sourceId: r.id, ref: `request:${r.id}:${hash(`${r.status}|${r.reply ?? ''}`)}`,
    data: { ...p.data, request: `${r.subject}${span}`, answer, reply: r.reply ?? '' },
  }]);
};

// ── Entry test ───────────────────────────────────────────────────────────────────
const applicant = (a, t, className) => ({
  audience: 'applicant', campusId: t.campus_id, applicantId: a.id, name: a.father_name || a.full_name, phone: a.phone, email: null,
  about: [a.full_name, `entry test ${className ?? ''}`.trim()].join(', '), source: 'entry_test', sourceId: t.id,
  data: { student: a.full_name, father: a.father_name ?? '', class: className ?? '', test: t.name, roll_no: a.roll_no ?? '' },
});

const entryRolls = async (testId) => {
  const t = await EntryTest.findByPk(testId);
  if (!t || t.status === 'declared' || !t.test_date || day(t.test_date) < localToday()) return 0;
  const rows = await EntryTestApplicant.findAll({ where: { entry_test_id: t.id, roll_no: { [Op.ne]: null } }, include: [{ model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] }] });
  return make('entry_roll', rows.map((a) => {
    const p = applicant(a, t, a.classGroup?.name);
    const data = { ...p.data, date: longDay(t.test_date), time: clock(t.start_time), venue: t.venue ?? '' };
    return { ...p, data, keepUntil: day(t.test_date), ref: `entry-roll:${a.id}:${hash([a.roll_no, data.date, data.time, data.venue].join('|'))}` };
  }));
};

const entryResults = async (testId) => {
  const t = await EntryTest.findByPk(testId);
  if (!t || t.status !== 'declared') return 0;
  const { classes } = await require('../../entry-tests/services/entryTests.service').meritList(t.campus_id, t.id);
  const rows = classes.flatMap((c) => c.rows.filter((r) => r.result === 'pass' || r.result === 'fail').map((r) => ({ r, className: c.classInfo.name })));
  const byId = new Map((await EntryTestApplicant.findAll({ where: { id: rows.map((x) => x.r.id) } })).map((a) => [a.id, a]));
  return make('entry_result', rows.filter((x) => byId.has(x.r.id)).map(({ r, className }) => {
    const p = applicant(byId.get(r.id), t, className);
    return {
      ...p, ref: `entry-result:${r.id}:${hash(`${r.obtained}|${r.max}|${r.result}`)}`,
      data: { ...p.data, marks: String(r.obtained), total: String(r.max), percent: String(r.percent), result: r.result === 'pass' ? 'Passed' : 'Not passed' },
    };
  }));
};
const entryTakenBack = (testId) => drop({ kind: 'entry_result', source: 'entry_test', source_id: testId }, 'the result was taken back');

// ── Library (morning) ────────────────────────────────────────────────────────────
const libraryOverdue = async () => {
  const settings = await readSettings();
  const repeat = settings.kinds.library_overdue.days;
  const today = localToday();
  const loans = await LibraryLoan.findAll({ where: { returned_on: null, due_on: { [Op.lt]: today } }, include: [{ model: LibraryBook, as: 'book', attributes: ['id', 'title'] }] });
  const [parents, staff] = await Promise.all([guardiansOf(loans.map((l) => l.student_id)), staffOf(loans.map((l) => l.staff_id))]);
  return make('library_overdue', loans.flatMap((l) => {
    const p = l.student_id ? parents.get(l.student_id) : staff.get(l.staff_id);
    if (!p) return [];
    const late = daysBetween(day(l.due_on), today);
    const round = repeat > 0 ? Math.floor((late - 1) / repeat) : 0;
    return [{
      ...p, campusId: l.campus_id, source: 'loan', sourceId: l.id, ref: `library:${l.id}:${day(l.due_on)}:${round}`,
      data: { ...p.data, name: l.student_id ? p.about : p.name, book: l.book?.title ?? '', due_date: plainDay(l.due_on), days_late: String(late) },
    }];
  }));
};

// ── Staff ────────────────────────────────────────────────────────────────────────
const rotaIssued = async ({ campusId, date }) => {
  const d = await RotaDay.findOne({ where: { campus_id: campusId, rota_date: date } });
  if (!d || d.status !== 'issued' || day(d.rota_date) < localToday()) return 0;
  const { issuedCoverFor } = require('../../rota/services/rotaEffects.service');
  const ids = [...new Set((await RotaEntry.findAll({ where: { rota_day_id: d.id, substitute_staff_id: { [Op.ne]: null } }, attributes: ['substitute_staff_id'], raw: true })).map((e) => e.substitute_staff_id))];
  const { Message } = require('../../../models');
  // a teacher who has no extra period any more
  const waiting = (await isReady()) ? await Message.findAll({ where: { kind: 'rota', source: 'rota', source_id: d.id, status: 'waiting' }, attributes: ['staff_id'], raw: true }) : [];
  const free = waiting.map((w) => w.staff_id).filter((id) => !ids.includes(id));
  if (free.length) await drop({ kind: 'rota', source: 'rota', source_id: d.id, staff_id: free }, 'the rota was changed');
  const people = await staffOf(ids, campusId);
  const out = [];
  for (const id of ids) {
    const p = people.get(id);
    if (!p) continue;
    const covers = (await issuedCoverFor({ staffId: id, date, campusId })).sort((a, b) => a.entry.period.period_number - b.entry.period.period_number);
    const lines = [...new Set(covers.map(({ entry, subjects }) => `Period ${entry.period.period_number}: ${classText(entry)}${subjects.length ? `, ${subjects.map((s) => s.name).join(' / ')}` : ''} (for ${entry.absentStaff?.full_name ?? ''})`))].join('\n');
    out.push({ ...p, source: 'rota', sourceId: d.id, ref: `rota:${d.id}:${date}:${id}:${hash(lines)}`, keepUntil: day(d.rota_date), data: { ...p.data, date: longDay(date), periods: lines } });
  }
  return make('rota', out);
};
const rotaGone = (rotaDayId) => drop({ kind: 'rota', source: 'rota', source_id: rotaDayId }, 'the rota was taken back');

const salaryPaid = async (runId) => {
  const run = await PayrollRun.findByPk(runId);
  if (!run || run.status !== 'paid') return 0;
  const slips = (await Payslip.findAll({ where: { payroll_run_id: run.id } })).filter((s) => money(s.net) > 0);
  const people = await staffOf(slips.map((s) => s.staff_id), run.campus_id);
  return make('salary', slips.filter((s) => people.has(s.staff_id)).map((s) => {
    const p = people.get(s.staff_id);
    return { ...p, source: 'payslip', sourceId: s.id, ref: `salary:${s.id}`, data: { ...p.data, month: periodLabel(run.month, run.year), amount: rupees(s.net), date: plainDay(run.paid_date) } };
  }));
};

const accountMade = async ({ userId, campusId = null, role = null }) => {
  const u = await User.findByPk(userId);
  if (!u) return 0;
  const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username;
  const campus = campusId ? await Campus.findByPk(campusId, { attributes: ['id'] }) : null;
  return make('account', [{
    audience: 'user', campusId: campus?.id ?? null, name, phone: u.phone, email: u.email, about: `New account: ${u.username}`, source: 'user', sourceId: u.id, ref: `account:${u.id}`,
    data: { name, username: u.username, role: role ? role.replace(/_/g, ' ').toLowerCase() : '', link: process.env.FRONTEND_URL ?? '' },
  }]);
};

module.exports = {
  absent, challansMade, feePaid, feeVoided, feeDue, feeOverdue, dateSheet, examTakenBack, paperPostponed, results,
  announcement, announcementGone, requestAnswered, entryRolls, entryResults, entryTakenBack, libraryOverdue, rotaIssued, rotaGone, salaryPaid, accountMade,
};
