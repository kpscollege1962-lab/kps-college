// Printouts made from a Cards & certificates design: each page's own data turned into the design's
// {fields} and lists (data._rows[source], data._totals[source]; see TABLE_SOURCES in fields.js).
// `common` = the campus's school / letterhead details (usePrintDesign).
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { clock, marksText, ordinal, timeRange } from '@/modules/exams/utils/examFormat'
import { dmy, longDay } from './fields'

const weekday = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00`).toLocaleDateString('en-GB', { weekday: 'long' }) : '')
const text = (v) => (v === null || v === undefined ? '' : String(v))

// a student as exams send it: { fullName, fatherName, grNo, dateOfBirth, address, photoUrl }
const studentPart = (s = {}) => ({
  name: text(s.fullName),
  father_name: text(s.fatherName),
  dob: dmy(s.dateOfBirth),
  dob_long: longDay(s.dateOfBirth),
  address: text(s.address),
  photo: text(s.photoUrl),
  gr_no: text(s.grNo),
})

// ── Admit card (Exams → Roll numbers & admit cards; My exams) ──
// c = a candidate { student, rollNo, className, sectionName, classNo }, papers = its class's papers
export const admitCardData = (common, exam, c, papers = []) => {
  const list = [...papers].sort((a, b) => `${a.date ?? ''} ${a.startTime ?? ''}`.localeCompare(`${b.date ?? ''} ${b.startTime ?? ''}`))
  return {
    ...common,
    ...studentPart(c.student),
    class: classLabelText(c.className, c.sectionName),
    class_name: classNameText(c.className),
    section: text(c.sectionName),
    roll_no: text(c.classNo),
    exam_name: text(exam?.name),
    exam_roll_no: text(c.rollNo),
    exam_from: dmy(list[0]?.date),
    exam_to: dmy(list[list.length - 1]?.date),
    // the date sheet's Rules & regulations, numbered, one per line
    exam_rules: String(exam?.datesheetRules ?? '').split('\n').map((l) => l.trim().replace(/^\d{1,2}\s*[.)-]\s*/, '')).filter(Boolean)
      .map((l, i) => `${i + 1}. ${l}`).join('\n'),
    _rows: {
      papers: list.map((p) => {
        const range = timeRange(p.startTime, p.durationMinutes)
        return {
          date: dmy(p.date),
          day: weekday(p.date),
          subject: text(p.subject),
          time: range,
          start: clock(p.startTime) || '',
          end: range.includes(' – ') ? range.split(' – ')[1] : '',
          total_marks: text(p.totalMarks),
          pass_marks: text(p.effectivePassMarks ?? p.passMarks),
        }
      }),
    },
  }
}

// ── Result card / DMC (Exams → Results & DMCs; My exams) ──
// r = a result row (classResults), className = the class's name, sizes = { section, class } or null
export const resultCardData = (common, exam, r, className, sizes = null) => {
  // pass marks as the exam office set them: one number when every paper has the same, else the
  // exam's pass percentage of each paper
  const counted = (r.subjects ?? []).filter((x) => x.attendance !== 'exempt' && x.passMarks != null)
  const passSet = [...new Set(counted.map((x) => String(x.passMarks)))]
  const passPercent = exam?.passPercent != null ? `${Number(exam.passPercent)}%` : ''
  const word = r.result === 'pass' ? 'PASS' : r.result === 'fail' ? `FAIL (${r.failedSubjects} subject${r.failedSubjects === 1 ? '' : 's'})` : 'Pending'
  return {
    ...common,
    ...studentPart(r.student),
    class: classLabelText(className, r.sectionName),
    class_name: classNameText(className),
    section: text(r.sectionName),
    roll_no: text(r.classNo),
    exam_name: text(exam?.name),
    exam_roll_no: text(r.rollNo),
    total_marks: text(r.max),
    obtained: marksText(r.obtained),
    percentage: r.result === 'pending' || r.percent == null ? '' : `${r.percent}%`,
    grade: text(r.grade),
    grade_remark: text(r.gradeRemark),
    result: word,
    section_position: r.sectionPosition ? ordinal(r.sectionPosition) : '',
    class_position: r.classPosition ? ordinal(r.classPosition) : '',
    section_size: text(sizes?.section),
    class_size: text(sizes?.class),
    remarks: text(r.remarks),
    pass_marks: passSet.length === 1 ? passSet[0] : passPercent ? `${passPercent} of each paper` : '',
    pass_percent: passPercent,
    grade_scale: (exam?.gradeScale ?? []).map((g) => `${g.grade} ${g.min}%+`).join(' · '),
    _rows: {
      marks: (r.subjects ?? []).map((s) => {
        const exempt = s.attendance === 'exempt'
        return {
          subject: text(s.subject),
          total_marks: exempt ? '—' : text(s.totalMarks),
          pass_marks: exempt ? '—' : text(s.passMarks),
          obtained: s.attendance === 'absent' ? 'Absent' : exempt ? 'Exempt' : (marksText(s.marks) || '—'),
          grade: text(s.grade),
          status: s.passed === true ? 'Pass' : s.passed === false ? 'Fail' : '',
        }
      }),
    },
    _totals: {
      marks: { subject: 'Total', total_marks: text(r.max), obtained: marksText(r.obtained), grade: text(r.grade), status: r.result === 'pass' ? 'Pass' : r.result === 'fail' ? 'Fail' : '' },
    },
  }
}

// ── Entry test roll number slip (Entry tests → Applicants) ──
export const rollSlipData = (common, test, a, papers = []) => ({
  ...common,
  name: text(a.fullName),
  father_name: text(a.fatherName),
  dob: dmy(a.dateOfBirth),
  dob_long: longDay(a.dateOfBirth),
  address: text(a.address),
  phone: text(a.phone),
  photo: text(a.photoUrl),
  form_no: text(a.formNo),
  test_roll_no: text(a.rollNo),
  class_applied: classNameText(a.className),
  previous_school: text(a.previousSchool),
  test_name: text(test?.name),
  test_date: dmy(test?.testDate),
  test_date_long: longDay(test?.testDate),
  test_time: test?.startTime ? clock(test.startTime) : '',
  venue: text(test?.venue),
  instructions: text(test?.instructions),
  _rows: { subjects: papers.map((p) => ({ subject: text(p.subject), total_marks: text(p.totalMarks), pass_marks: text(p.effectivePassMarks ?? p.passMarks) })) },
  _totals: { subjects: { subject: 'Total', total_marks: text(papers.reduce((n, p) => n + (Number(p.totalMarks) || 0), 0) || '') } },
})

// ── Fee card (Fees): a card from GET fee-reports/fee-cards { data, rows, totals } ──
export const feeCardData = (common, card) => ({
  ...common,
  ...card.data,
  _rows: { months: card.rows ?? [] },
  _totals: { months: card.totals ?? {} },
})
