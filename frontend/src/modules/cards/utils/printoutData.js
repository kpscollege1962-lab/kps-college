// Printouts made from a Cards & certificates design: each page's own data turned into the design's
// {fields} and lists (data._rows[source], data._totals[source]; see TABLE_SOURCES in fields.js).
// `common` = the campus's school / letterhead details (usePrintDesign).
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { clock, marksText, ordinal, timeRange } from '@/modules/exams/utils/examFormat'
import { challanTitle, longDate, methodLabel, periodOf, rupees } from '@/modules/fees/utils/feeFormat'
import { dmy, longDay } from './fields'
import { dmcCode, signFields } from '@/modules/signatures/utils/signing'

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
    exam_seat: text(c.seat?.label),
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
          subject: `${text(p.subject)}${p.mode === 'oral' ? ' (Oral)' : ''}`,
          time: range,
          start: clock(p.startTime) || '',
          end: range.includes(' – ') ? range.split(' – ')[1] : '',
          total_marks: text(p.totalMarks),
          pass_marks: text(p.effectivePassMarks ?? p.passMarks),
          pass_percent: p.effectivePassPercent != null ? `${p.effectivePassPercent}%` : '',
        }
      }),
    },
  }
}

// ── Result card / DMC (Exams → Results & DMCs; My exams) ──
// r = a result row (classResults), className = the class's name, sizes = { section, class } or null,
// sheet = the marks sheet from the server { card: { exams, overall }, policy, declaredOn } (step 32):
// the session's examinations and the overall result. Without it the card shows this exam only.
const WORD = { pass: 'PASSED', fail: 'FAILED', pending: 'PENDING' }
const pct2 = (n) => (n === null || n === undefined || Number.isNaN(Number(n)) ? '' : Number(n).toFixed(2))
const blank0 = (n) => (n ? marksText(n) : '')
const shortLong = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '')
const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// the session's exams for the card: from the server's sheet, else this exam alone
export const examsOfCard = (exam, r, sizes, sheet) => sheet?.card?.exams?.length ? sheet.card : {
  exams: [{
    examId: exam?.id, name: exam?.name, total: r.max, obtained: r.obtained, percent: r.result === 'pending' ? null : r.percent, grade: r.grade,
    result: r.result, classPosition: r.classPosition, sectionPosition: r.sectionPosition, classStrength: sizes?.class ?? null, attendance: null,
  }],
  overall: {
    total: r.max, obtained: r.obtained, percent: r.result === 'pending' ? null : r.percent, grade: r.grade, result: r.result,
    classPosition: r.classPosition, sectionPosition: r.sectionPosition, classStrength: sizes?.class ?? null, attendance: null,
  },
}
export const attendanceText = (a) => (a && a.days ? `${a.present}/${a.days}` : a ? '0/0' : '')

// signing (step 52): the class's DMC signatures; their pictures + the check number (QR) once complete
export const resultCardData = (common, exam, r, className, sizes = null, sheet = null, signing = null) => {
  // pass marks as the exam office set them: one number when every paper has the same, else the
  // exam's pass percentage of each paper
  const counted = (r.subjects ?? []).filter((x) => x.attendance !== 'exempt' && x.passMarks != null)
  const passSet = [...new Set(counted.map((x) => String(x.passMarks)))]
  const passPercent = exam?.passPercent != null ? `${Number(exam.passPercent)}%` : ''
  const word = r.result === 'pass' ? 'PASS' : r.result === 'fail' ? `FAIL (${r.failedSubjects} subject${r.failedSubjects === 1 ? '' : 's'})` : 'Pending'
  const card = examsOfCard(exam, r, sizes, sheet)
  const o = card.overall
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
    ...signFields(signing),
    code: dmcCode(signing, r.enrollmentId),
    pass_marks: passSet.length === 1 ? passSet[0] : passPercent ? `${passPercent} of each paper` : '',
    pass_percent: passPercent,
    grade_scale: (exam?.gradeScale ?? []).map((g) => `${g.grade} ${g.min}%+`).join(' · '),
    // the marks sheet (step 32)
    obj_total: blank0(r.objMax), subj_total: blank0(r.subjMax),
    obj_obtained: r.objMax ? marksText(r.objObtained) : '', subj_obtained: r.subjMax ? marksText(r.subjObtained) : '',
    // paper weightage (step 65): attendance / class performance parts
    att_total: blank0(r.attMax), perf_total: blank0(r.perfMax),
    att_obtained: r.attMax ? marksText(r.attObtained) : '', perf_obtained: r.perfMax ? marksText(r.perfObtained) : '',
    attendance: attendanceText(card.exams.find((x) => x.examId === exam?.id)?.attendance),
    class_strength: text(o.classStrength ?? sizes?.class),
    overall_total: text(o.total),
    overall_obtained: marksText(o.obtained),
    overall_percentage: o.percent == null || o.result === 'pending' ? '' : `${pct2(o.percent)}%`,
    overall_grade: text(o.grade),
    overall_result: WORD[o.result] ?? '',
    overall_class_position: o.classPosition ? ordinal(o.classPosition) : '',
    overall_section_position: o.sectionPosition ? ordinal(o.sectionPosition) : '',
    overall_attendance: attendanceText(o.attendance),
    result_percentage: o.result === 'pending' ? 'PENDING' : `${WORD[o.result] ?? ''}/${pct2(o.percent)}%`,
    result_declared_on: shortLong(sheet?.declaredOn),
    date_of_issue: shortLong(todayIso()),
    policy_note: text(sheet?.policy?.note ?? exam?.overallPolicy?.note),
    _rows: {
      marks: (r.subjects ?? []).map((s, i) => {
        const exempt = s.attendance === 'exempt'
        const absent = s.attendance === 'absent'
        const mark = (v, part) => (!part ? '' : absent ? 'Abs' : exempt ? '—' : (v == null ? '' : marksText(v)))
        return {
          sr: String(i + 1),
          subject: text(s.subject),
          total_marks: exempt ? '—' : text(s.totalMarks),
          obj_total: blank0(s.objTotal),
          subj_total: blank0(s.subjTotal),
          pass_marks: exempt ? '—' : text(s.passMarks),
          obtained: absent ? 'Absent' : exempt ? 'Exempt' : (marksText(s.marks) || '—'),
          obj_obtained: mark(s.objMarks ?? (s.subjTotal ? null : s.marks), s.objTotal),
          subj_obtained: mark(s.subjMarks ?? (s.objTotal ? null : s.marks), s.subjTotal),
          att_total: blank0(s.attTotal),
          perf_total: blank0(s.perfTotal),
          att_obtained: mark(s.attMarks, s.attTotal),
          perf_obtained: mark(s.perfMarks, s.perfTotal),
          percent: absent ? '0.00%' : exempt ? 'Exempt' : s.percent == null ? '' : `${pct2(s.percent)}%`,
          grade: text(s.grade),
          status: s.passed === true ? 'Pass' : s.passed === false ? 'Fail' : '',
        }
      }),
      exams: card.exams.map((x) => ({
        exam: text(x.name),
        total: text(x.total),
        obtained: marksText(x.obtained),
        percentage: x.result === 'pending' ? '' : pct2(x.percent),
        grade: text(x.grade),
        result: WORD[x.result] ?? '',
        class_position: text(x.classPosition),
        section_position: text(x.sectionPosition),
        class_strength: text(x.classStrength),
        attendance: attendanceText(x.attendance),
      })),
    },
    _totals: {
      marks: {
        subject: 'Total', total_marks: text(r.max), obj_total: blank0(r.objMax), subj_total: blank0(r.subjMax),
        obtained: marksText(r.obtained), obj_obtained: r.objMax ? marksText(r.objObtained) : '', subj_obtained: r.subjMax ? marksText(r.subjObtained) : '',
        att_total: blank0(r.attMax), perf_total: blank0(r.perfMax),
        att_obtained: r.attMax ? marksText(r.attObtained) : '', perf_obtained: r.perfMax ? marksText(r.perfObtained) : '',
        percent: r.result === 'pending' ? '' : `${pct2(r.percent)}%`, grade: text(r.grade), status: r.result === 'pass' ? 'Pass' : r.result === 'fail' ? 'Fail' : '',
      },
      exams: {
        exam: 'Overall Result', total: text(o.total), obtained: marksText(o.obtained),
        percentage: o.result === 'pending' ? '' : `${pct2(o.percent)}%`, grade: text(o.grade), result: WORD[o.result] ?? '',
        class_position: text(o.classPosition), section_position: text(o.sectionPosition), class_strength: text(o.classStrength), attendance: attendanceText(o.attendance),
      },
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

// ── Fee challan (Fees → Collect fee, Challans; the student's My fees) ──
// challan = the challan DTO with { student, class }, settings = readFeeSettings (late fine, note, banks)
const banksOf = (challan, settings) => (Array.isArray(challan?.bankAccounts) ? challan.bankAccounts
  : settings?.banks?.length ? settings.banks
    : (settings?.bankName || settings?.bankAccountNo) ? [{ bankName: settings.bankName, accountTitle: settings.bankAccountTitle, accountNo: settings.bankAccountNo }] : [])
const studentOf = (challan) => ({
  name: text(challan.student?.fullName),
  father_name: text(challan.student?.fatherName),
  gr_no: text(challan.student?.grNo),
  photo: text(challan.student?.photoUrl),
  dob: dmy(challan.student?.dateOfBirth),
  dob_long: longDay(challan.student?.dateOfBirth),
  address: text(challan.student?.address),
  class: challan.class ? classLabelText(challan.class.className, challan.class.sectionName) : '',
  class_name: classNameText(challan.class?.className ?? ''),
  section: text(challan.class?.sectionName),
  roll_no: text(challan.class?.classNo),
})
// the challan's lines, then the money already received on it (a row per receipt; the challan
// list may carry only the paid total), so Total − paid = Balance adds up on the printed challan
const challanRows = (challan) => {
  const rows = (challan.items ?? []).map((i, n) => ({ sr: String(n + 1), description: text(i.label), amount: rupees(i.amount) }))
  const paid = Number(challan.paid) || 0
  if (paid <= 0) return rows
  rows.push({ sr: '', description: 'Total', amount: rupees(challan.total) })
  const receipts = (challan.payments ?? []).filter((p) => !p.voided)
  if (receipts.length) {
    for (const p of receipts) rows.push({ sr: '', description: `Paid ${dmy(p.paymentDate)}${p.receiptNo ? ` (${p.receiptNo})` : ''}`, amount: rupees(-p.amount) })
  } else rows.push({ sr: '', description: 'Already paid', amount: rupees(-paid) })
  return rows
}
export const challanData = (common, challan, settings) => {
  const fine = Number(settings?.lateFineAmount) || 0
  const hasFine = (challan.items ?? []).some((i) => i.kind === 'fine')
  // the late fine is for the main fee challan only (step 67: none on a Transport / Exam … challan)
  const lateTotal = Number(challan.balance) + (!challan.group && !hasFine && !challan.fineWaived && fine > 0 ? fine : 0)
  return {
    ...common,
    ...studentOf(challan),
    challan_no: text(challan.challanNo),
    // "Dec 2026 · Transport" on a separate challan
    challan_month: text(periodOf(challan)),
    challan_group: text(challan.group || 'Main fee'),
    challan_title: challanTitle(challan),
    due_date: dmy(challan.dueDate),
    due_date_long: challan.dueDate ? longDate(challan.dueDate) : '',
    challan_total: rupees(challan.total),
    challan_paid: challan.paid > 0 ? rupees(challan.paid) : '',
    // a challan paid in full / carried into a newer one says so (it used to print Rs 0)
    challan_balance: challan.status === 'carried' ? `Carried to ${challan.carriedToChallanNo ?? 'the next challan'}`
      : Number(challan.balance) <= 0 && Number(challan.paid) > 0 ? 'Paid' : rupees(challan.balance),
    challan_late_total: Number(challan.balance) > 0 && lateTotal !== Number(challan.balance) ? rupees(lateTotal) : '',
    late_fine: fine > 0 ? rupees(fine) : '',
    challan_note: text(settings?.challanNote),
    challan_banks: banksOf(challan, settings).map((b) => [b.bankName, b.accountTitle, b.accountNo ? `A/C ${b.accountNo}` : ''].filter(Boolean).join(', ')).join('\n'),
    _rows: { challan: challanRows(challan) },
    // with money received the last row is what is left (like the built-in challan), else the total
    _totals: { challan: Number(challan.paid) > 0
      ? { description: 'Balance', amount: challan.status === 'carried' ? 'Carried' : rupees(Math.max(0, Number(challan.total) - Number(challan.paid))) }
      : { description: 'Total', amount: rupees(challan.total) } },
  }
}

// a fee card design that also has challan parts but the student has no challan to pay: the
// challan's own lines empty (never "{challan_no}" on paper), the bank accounts and the note from
// Fee setup / Cash & bank
export const noChallanData = (settings) => ({
  challan_no: '', challan_month: '', challan_group: '', challan_title: 'FEE CHALLAN', due_date: '', due_date_long: '',
  challan_total: '', challan_paid: '', challan_balance: '', challan_late_total: '', late_fine: '',
  challan_note: text(settings?.challanNote),
  challan_banks: banksOf(null, settings).map((b) => [b.bankName, b.accountTitle, b.accountNo ? `A/C ${b.accountNo}` : ''].filter(Boolean).join(', ')).join('\n'),
  _rows: { challan: [] },
  _totals: { challan: {} },
})

// a fee challan design that also shows the student's fee card (the "Fee challan + fee card" design):
// the card's months / fee_* fields join the challan's own fields (the challan's wins on a clash)
// a design with challan parts ({challan_…}, {due_date}, the challan table): e.g. "Fee challan + fee
// card" saved as the campus's fee card
export const designHasChallan = (design) => {
  const json = JSON.stringify(design ?? '')
  return /\{(challan_|due_date|late_fine)/.test(json) || json.includes('"source":"challan"')
}

export const challanWithFeeCard = (data, card) => (card ? {
  ...card.data,
  ...data,
  _rows: { ...data._rows, months: card.rows ?? [] },
  _totals: { ...data._totals, months: card.totals ?? {} },
} : data)

// ── Fee receipt (Fees → Collect fee) ──
export const receiptData = (common, challan, payment) => {
  const paidUpTo = (challan.payments ?? []).filter((p) => !p.voided && p.id <= payment.id).reduce((sum, p) => sum + p.amount, 0)
  const after = Math.max(0, Math.round((challan.total - paidUpTo) * 100) / 100)
  return {
    ...common,
    ...studentOf(challan),
    challan_no: text(challan.challanNo),
    challan_month: text(periodOf(challan)),
    receipt_no: text(payment.receiptNo),
    receipt_date: dmy(payment.paymentDate),
    receipt_date_long: payment.paymentDate ? longDate(payment.paymentDate) : '',
    amount_paid: rupees(payment.amount),
    pay_method: text(methodLabel(payment.method)),
    reference_no: text(payment.referenceNo),
    paid_into: payment.accountName ? `${payment.accountName}${payment.accountNo ? ` · A/c ${payment.accountNo}` : ''}` : '',
    received_by: text(payment.receivedByName),
    // Digital fee papers (step 66): the signature of whoever received the money, else the Accountant's
    sign_received_by: common._receivers?.[payment.receivedById] || common.sign_accountant || '',
    balance_after: rupees(after),
    voided: payment.voided ? `VOIDED: ${text(payment.voidReason)}` : '',
  }
}

// ── Staff payslip (Accounts → Payroll; the staff member's My payslips) ──
export const payslipData = (common, slip, period, status) => {
  const earnings = [
    ['Basic pay', slip.basic],
    ...(slip.allowances ?? []).map((l) => [l.name, l.amount]),
    ...(slip.bonus ? [['Bonus', slip.bonus]] : []),
  ]
  const deductions = [
    ...(slip.deductions ?? []).map((l) => [l.name, l.amount]),
    ...(slip.unpaidDeduction ? [[`Unpaid leave (${slip.unpaidDays} day${slip.unpaidDays === 1 ? '' : 's'})`, slip.unpaidDeduction]] : []),
    ...(slip.advanceRecovery ? [['Advance recovery', slip.advanceRecovery]] : []),
  ]
  const row = ([item, amount]) => ({ item: text(item), amount: rupees(amount) })
  return {
    ...common,
    name: text(slip.staffName),
    photo: text(slip.staffPhotoUrl),
    pay_month: text(period),
    pay_status: status === 'paid' ? 'PAID' : 'NOT PAID YET',
    basic_pay: rupees(slip.basic),
    gross_pay: rupees(slip.gross),
    total_deductions: rupees(slip.totalDeductions),
    net_pay: rupees(slip.net),
    payslip_note: text(slip.note),
    _rows: { earnings: earnings.map(row), deductions: deductions.map(row) },
    _totals: { earnings: { item: 'Gross', amount: rupees(slip.gross) }, deductions: { item: 'Total', amount: rupees(slip.totalDeductions) } },
  }
}

// ── Fee clearance slip (Fees → Collect fee / Clearance: account closed for the SLC) ──
export const clearanceData = (common, student, clearance) => ({
  ...common,
  name: text(student.fullName),
  father_name: text(student.fatherName),
  gr_no: text(student.grNo),
  photo: text(student.photoUrl),
  dob: dmy(student.dateOfBirth),
  dob_long: longDay(student.dateOfBirth),
  address: text(student.address),
  class: student.className ? classLabelText(student.className, student.sectionName) : '',
  class_name: classNameText(student.className ?? ''),
  section: text(student.sectionName),
  session: text(student.sessionName ?? common.session),
  left_on: student.leftOn ? longDate(student.leftOn) : '',
  clearance_no: `FC-${String(clearance.id).padStart(5, '0')}`,
  closed_on: clearance.closedAt ? longDate(String(clearance.closedAt).slice(0, 10)) : '',
  billed_up_to: text(clearance.lastMonth ?? '—'),
  fee_paid_total: rupees(clearance.paidTotal),
  clearance_note: text(clearance.note),
  closed_by: text(clearance.closedByName),
})

// ── Answer sheet cover (Examination → Award lists): one per student of the list ──
export const answerCoverData = (common, list, s) => ({
  ...common,
  ...studentPart(s.student),
  class: classLabelText(list.paper?.className, list.section?.name),
  class_name: classNameText(list.paper?.className ?? ''),
  section: text(list.section?.name),
  roll_no: text(s.classNo),
  exam_name: text(list.exam?.name),
  exam_roll_no: text(s.rollNo),
  answer_sheet_no: text(s.answerSheetNo),
  subject: text(list.paper?.subject),
  paper_date: dmy(list.paper?.date),
  paper_date_long: list.paper?.date ? longDate(list.paper.date) : '',
  paper_total: text(list.paper?.totalMarks),
  paper_pass: text(list.paper?.passMarks),
})

// ── Date sheet (Examination → Date sheet): one page per class ──
// cls = { name, papers } as the Date sheet page has it
export const dateSheetData = (common, exam, cls) => {
  const list = [...(cls.papers ?? [])].sort((a, b) => `${a.date ?? '9999'} ${a.startTime ?? ''}`.localeCompare(`${b.date ?? '9999'} ${b.startTime ?? ''}`))
  return {
    ...common,
    sheet_class: classNameText(cls.name ?? ''),
    class: classNameText(cls.name ?? ''),
    exam_name: text(exam?.name),
    exam_from: dmy(list[0]?.date ?? exam?.startDate),
    exam_to: dmy(list[list.length - 1]?.date ?? exam?.endDate),
    exam_rules: String(exam?.datesheetRules ?? '').split('\n').map((l) => l.trim().replace(/^\d{1,2}\s*[.)-]\s*/, '')).filter(Boolean)
      .map((l, i) => `${i + 1}. ${l}`).join('\n'),
    _rows: {
      papers: list.map((p) => {
        const range = timeRange(p.startTime, p.durationMinutes)
        return {
          date: dmy(p.date), day: weekday(p.date), subject: `${text(p.subject)}${p.mode === 'oral' ? ' (Oral)' : ''}`, time: range,
          start: clock(p.startTime) || '', end: range.includes(' – ') ? range.split(' – ')[1] : '',
          total_marks: text(p.totalMarks), pass_marks: text(p.effectivePassMarks ?? p.passMarks),
          pass_percent: p.effectivePassPercent != null ? `${p.effectivePassPercent}%` : '',
        }
      }),
    },
  }
}
