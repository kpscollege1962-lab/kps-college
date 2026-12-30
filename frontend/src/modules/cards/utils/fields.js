import { signFields } from '@/modules/signatures/utils/signing'
// The {fields} a design can use. The server fills them per person (modules/cards/utils/cardData.js);
// the issue adds title / dates / card number. `sample` is shown in the designer before a real
// person is picked.

// kinds: the template kinds a group is offered for (missing = every kind). Printout kinds have
// their own details (exam, result, fees, entry test); issued kinds have "This card".
const ISSUED = ['id_card', 'certificate', 'other']
const STUDENT_PRINTOUTS = ['admit_card', 'result_card', 'fee_card', 'fee_challan', 'fee_receipt', 'clearance_slip', 'answer_cover']
const DOCUMENTS = ['document'] // the school's own documents (Printouts tab)

export const FIELD_GROUPS = [
  {
    label: 'Person',
    audience: 'any',
    notKinds: ['date_sheet'],
    fields: [
      { key: 'name', label: 'Name', sample: 'Mr. MUHAMMAD AHMAD' },
      { key: 'father_name', label: "Father's name", sample: 'Mr. ABDUL RAHMAN' },
      { key: 'dob', label: 'Date of birth', sample: '15/01/2014' },
      { key: 'dob_long', label: 'Date of birth (in words)', sample: '15 January 2014' },
      { key: 'gender', label: 'Gender', sample: 'Male' },
      { key: 'address', label: 'Address', sample: 'Matta Road, Khwaza Khela, Swat' },
      { key: 'phone', label: 'Phone', sample: '0348-9021577' },
    ],
  },
  {
    label: 'Student',
    audience: 'student',
    kinds: [...ISSUED, ...STUDENT_PRINTOUTS, ...DOCUMENTS],
    fields: [
      { key: 'class', label: 'Class and section', sample: '5ᵗʰ EAGLE' },
      { key: 'class_name', label: 'Class', sample: '5ᵗʰ' },
      { key: 'section', label: 'Section', sample: 'EAGLE' },
      { key: 'roll_no', label: 'Roll / class no', sample: '12' },
      { key: 'gr_no', label: 'GR No', sample: '1756' },
      { key: 'blood_group', label: 'Blood group', sample: 'B+' },
      { key: 'b_form', label: 'B-Form No', sample: '15602-1234567-1' },
      { key: 'admission_date', label: 'Admission date', sample: '01/04/2022' },
      { key: 'religion', label: 'Religion', sample: 'ISLAM' },
    ],
  },
  {
    // school leaving certificate: filled for a student marked Left school / Transferred (the issue
    // date when the certificate is issued before that)
    label: 'Leaving',
    audience: 'student',
    kinds: ['certificate'],
    fields: [
      { key: 'leaving_date', label: 'Date of leaving', sample: '15/12/2026' },
      { key: 'leaving_date_long', label: 'Date of leaving (in words)', sample: 'Tuesday, 15 December 2026' },
      { key: 'leaving_reason', label: 'Reason for leaving (as marked)', sample: 'Moved to another city' },
    ],
  },
  {
    label: 'Staff',
    audience: 'staff',
    kinds: [...ISSUED, ...DOCUMENTS, 'payslip'],
    fields: [
      { key: 'role', label: 'Role (Teacher, Principal …)', sample: 'Teacher' },
      { key: 'cnic', label: 'CNIC', sample: '15602-0374688-9' },
      { key: 'employee_no', label: 'Employee No', sample: 'KPS-014' },
      { key: 'joining_date', label: 'Joining date', sample: '01/05/2015' },
    ],
  },
  {
    label: 'Exam',
    audience: 'any',
    kinds: ['admit_card', 'result_card', 'answer_cover', 'date_sheet'],
    fields: [
      { key: 'exam_name', label: 'Exam', sample: 'Annual Examination 2026' },
      { key: 'exam_roll_no', label: 'Exam roll no', sample: '501' },
      { key: 'exam_from', label: 'First paper date', sample: '01/03/2027' },
      { key: 'exam_to', label: 'Last paper date', sample: '10/03/2027' },
      { key: 'exam_seat', label: 'Seat (sitting plan)', sample: 'Hall A · Row 2, Desk 3' },
      { key: 'exam_rules', label: 'Rules & regulations', sample: '1. Bring this admit card to every paper.\n2. Reach the hall 15 minutes before the paper.\n3. Mobile phones are not allowed.' },
    ],
  },
  {
    label: 'Result',
    audience: 'any',
    kinds: ['result_card'],
    fields: [
      { key: 'total_marks', label: 'Total marks', sample: '700' },
      { key: 'obtained', label: 'Marks obtained', sample: '612' },
      { key: 'percentage', label: 'Percentage', sample: '87.43%' },
      { key: 'grade', label: 'Grade', sample: 'A1' },
      { key: 'grade_remark', label: 'Grade remark', sample: 'Outstanding' },
      { key: 'result', label: 'Result (PASS / FAIL)', sample: 'PASS' },
      { key: 'pass_marks', label: 'Pass marks (as set for the exam)', sample: '33' },
      { key: 'pass_percent', label: 'Pass percentage', sample: '33%' },
      { key: 'section_position', label: 'Position in section', sample: '2nd' },
      { key: 'class_position', label: 'Position in class', sample: '3rd' },
      { key: 'section_size', label: 'Students in section', sample: '32' },
      { key: 'class_size', label: 'Students in class', sample: '96' },
      { key: 'remarks', label: "Form master's remarks", sample: 'Hard working and well behaved.' },
      { key: 'result_percentage', label: 'Result / percentage (PASSED/83.00%)', sample: 'PASSED/83.00%' },
      { key: 'obj_total', label: 'Total Oral marks', sample: '50' },
      { key: 'subj_total', label: 'Total Written marks', sample: '550' },
      { key: 'obj_obtained', label: 'Oral marks obtained', sample: '41' },
      { key: 'subj_obtained', label: 'Written marks obtained', sample: '457' },
      { key: 'att_total', label: 'Total attendance marks (paper weightage)', sample: '10' },
      { key: 'att_obtained', label: 'Attendance marks obtained', sample: '9' },
      { key: 'perf_total', label: 'Total class performance marks (paper weightage)', sample: '10' },
      { key: 'perf_obtained', label: 'Class performance marks obtained', sample: '9' },
      { key: 'attendance', label: 'Attendance (this exam\'s term)', sample: '70/74' },
      { key: 'class_strength', label: 'Class strength', sample: '37' },
      { key: 'overall_total', label: 'Overall: total marks', sample: '600' },
      { key: 'overall_obtained', label: 'Overall: marks obtained', sample: '498' },
      { key: 'overall_percentage', label: 'Overall: percentage', sample: '83.00%' },
      { key: 'overall_grade', label: 'Overall: grade', sample: 'A1' },
      { key: 'overall_result', label: 'Overall: result', sample: 'PASSED' },
      { key: 'overall_class_position', label: 'Overall: class position', sample: '3rd' },
      { key: 'overall_section_position', label: 'Overall: section position', sample: '1st' },
      { key: 'overall_attendance', label: 'Overall: attendance (session)', sample: '138/146' },
      { key: 'result_declared_on', label: 'Result declared on', sample: 'Sat, 16 Jan 2027' },
      { key: 'date_of_issue', label: 'Date of issue (printing day)', sample: 'Mon, 18 Jan 2027' },
      { key: 'policy_note', label: 'Overall result policy note', sample: 'Result declared according to one examination marks policy' },
      { key: 'grade_scale', label: 'Grade scale', sample: 'A1 80%+ · A 70%+ · B 60%+ · C 50%+ · D 40%+ · E 33%+' },
    ],
  },
  {
    label: 'Fees',
    audience: 'any',
    kinds: ['fee_card', 'fee_challan'],
    fields: [
      { key: 'fee_charged', label: 'Charged (fees, old dues, fines; = paid + owed)', sample: '30,000' },
      { key: 'fee_concessions', label: 'Concessions', sample: '2,000' },
      { key: 'fee_fines', label: 'Fines', sample: '200' },
      { key: 'fee_paid', label: 'Paid', sample: '25,500' },
      { key: 'fee_balance', label: 'Owed now', sample: '2,700' },
    ],
  },
  {
    label: 'Challan',
    audience: 'any',
    kinds: ['fee_challan', 'fee_receipt'],
    fields: [
      { key: 'challan_no', label: 'Challan No', sample: 'CH-004512' },
      { key: 'challan_month', label: 'Fee month', sample: 'December 2026' },
      { key: 'challan_group', label: 'Challan group (Main fee, Transport …)', sample: 'Main fee' },
      { key: 'challan_title', label: 'Challan title (FEE CHALLAN / TRANSPORT CHALLAN)', sample: 'FEE CHALLAN' },
      { key: 'due_date', label: 'Due date', sample: '10/12/2026' },
      { key: 'due_date_long', label: 'Due date (in words)', sample: '10 Dec 2026' },
      { key: 'challan_total', label: 'Total of the challan', sample: 'Rs 3,000' },
      { key: 'challan_paid', label: 'Already paid', sample: '' },
      { key: 'challan_balance', label: 'Payable by the due date', sample: 'Rs 3,000' },
      { key: 'challan_late_total', label: 'Payable after the due date', sample: 'Rs 3,200' },
      { key: 'late_fine', label: 'Late fine', sample: 'Rs 200' },
      { key: 'challan_banks', label: 'Bank account(s) to pay into', sample: 'Bank Alfalah, KPS College, A/C 0123-4567890' },
      { key: 'challan_note', label: 'Note on the challans', sample: 'Fee once paid is not refundable.' },
    ],
  },
  {
    label: 'Receipt',
    audience: 'any',
    kinds: ['fee_receipt'],
    fields: [
      { key: 'receipt_no', label: 'Receipt No', sample: 'RC-000123' },
      { key: 'receipt_date', label: 'Date paid', sample: '08/12/2026' },
      { key: 'receipt_date_long', label: 'Date paid (in words)', sample: '8 Dec 2026' },
      { key: 'amount_paid', label: 'Amount received', sample: 'Rs 3,000' },
      { key: 'pay_method', label: 'Paid by (cash, bank …)', sample: 'Cash' },
      { key: 'reference_no', label: 'Reference No', sample: '' },
      { key: 'paid_into', label: 'Paid into (account)', sample: 'Cash in hand' },
      { key: 'received_by', label: 'Received by', sample: 'Mr. ACCOUNTANT' },
      { key: 'balance_after', label: 'Balance after this payment', sample: 'Rs 0' },
      { key: 'voided', label: 'Voided (with the reason)', sample: '' },
    ],
  },
  {
    label: 'Copy',
    audience: 'any',
    kinds: ['fee_receipt', 'clearance_slip'],
    fields: [
      { key: 'copy', label: 'Which copy (printed twice: parent / school …)', sample: 'Parent copy' },
    ],
  },
  {
    label: 'Payslip',
    audience: 'any',
    kinds: ['payslip'],
    fields: [
      { key: 'pay_month', label: 'Month', sample: 'December 2026' },
      { key: 'pay_status', label: 'PAID / NOT PAID YET', sample: 'PAID' },
      { key: 'basic_pay', label: 'Basic pay', sample: 'Rs 30,000' },
      { key: 'gross_pay', label: 'Gross pay', sample: 'Rs 35,000' },
      { key: 'total_deductions', label: 'Total deductions', sample: 'Rs 2,000' },
      { key: 'net_pay', label: 'Net pay', sample: 'Rs 33,000' },
      { key: 'payslip_note', label: 'Note', sample: '' },
    ],
  },
  {
    label: 'Fee clearance',
    audience: 'any',
    kinds: ['clearance_slip'],
    fields: [
      { key: 'clearance_no', label: 'Clearance No', sample: 'FC-00012' },
      { key: 'closed_on', label: 'Account closed on', sample: '18 Dec 2026' },
      { key: 'left_on', label: 'Left school on', sample: '15 Dec 2026' },
      { key: 'billed_up_to', label: 'Fees billed up to', sample: 'December 2026' },
      { key: 'fee_paid_total', label: 'Total fee paid', sample: 'Rs 30,000' },
      { key: 'closed_by', label: 'Closed by', sample: 'Mr. ACCOUNTANT' },
      { key: 'clearance_note', label: 'Note', sample: '' },
    ],
  },
  {
    label: 'Answer sheet',
    audience: 'any',
    kinds: ['answer_cover'],
    fields: [
      { key: 'answer_sheet_no', label: 'Answer sheet No', sample: '1042' },
      { key: 'subject', label: 'Subject', sample: 'Mathematics' },
      { key: 'paper_date', label: 'Paper date', sample: '02/03/2027' },
      { key: 'paper_date_long', label: 'Paper date (in words)', sample: '2 Mar 2027' },
      { key: 'paper_total', label: 'Total marks', sample: '100' },
      { key: 'paper_pass', label: 'Pass marks', sample: '33' },
    ],
  },
  {
    label: 'Date sheet',
    audience: 'any',
    kinds: ['date_sheet'],
    fields: [
      { key: 'sheet_class', label: 'Class', sample: '5ᵗʰ' },
    ],
  },
  {
    label: 'Applicant',
    audience: 'any',
    kinds: ['roll_slip'],
    fields: [
      { key: 'form_no', label: 'Form No', sample: '0042' },
      { key: 'test_roll_no', label: 'Test roll no', sample: '017' },
      { key: 'class_applied', label: 'Class applied for', sample: '6ᵗʰ' },
      { key: 'previous_school', label: 'Previous school', sample: 'Govt. Primary School' },
    ],
  },
  {
    label: 'Entry test',
    audience: 'any',
    kinds: ['roll_slip'],
    fields: [
      { key: 'test_name', label: 'Test', sample: 'Admission Test 2027' },
      { key: 'test_date', label: 'Test date', sample: '15/02/2027' },
      { key: 'test_date_long', label: 'Test date (in words)', sample: '15 February 2027' },
      { key: 'test_time', label: 'Test time', sample: '9:00 AM' },
      { key: 'venue', label: 'Venue', sample: 'Main hall, Male Campus' },
      { key: 'instructions', label: 'Instructions', sample: 'Bring this slip, two pencils and a clipboard.' },
    ],
  },
  {
    label: 'This card',
    audience: 'any',
    kinds: ISSUED,
    fields: [
      { key: 'title', label: 'Title of the issue', sample: 'Student Card 2026' },
      { key: 'extra', label: "The person's own line", sample: 'First position in class 5th' },
      { key: 'issue_date', label: 'Issue date', sample: '06/12/2026' },
      { key: 'issue_date_long', label: 'Issue date (in words)', sample: '6 December 2026' },
      // a certificate (SLC, character…) never expires: no "valid until" (Dec 2026, client)
      { key: 'valid_until', label: 'Valid until', sample: '31/03/2027', notKinds: ['certificate'] },
      { key: 'code', label: 'Card number', sample: 'K7Q2M9XH4P' },
    ],
  },
  {
    label: 'This document',
    audience: 'any',
    kinds: DOCUMENTS,
    fields: [
      { key: 'title', label: 'Name of the document', sample: 'Admission Form' },
      { key: 'extra', label: 'Line typed when printing', sample: 'For the annual sports day' },
      { key: 'issue_date', label: 'Date printed on it', sample: '06/12/2026' },
      { key: 'issue_date_long', label: 'Date (in words)', sample: '6 December 2026' },
    ],
  },
  {
    label: 'School',
    audience: 'any',
    fields: [
      { key: 'school_name', label: 'School name', sample: 'Khyber Public School And College' },
      { key: 'school_short', label: 'Short name', sample: 'KPS' },
      { key: 'campus_name', label: 'Campus', sample: 'Male Campus' },
      { key: 'campus_address', label: 'Campus address', sample: 'Matta Road, Khwaza Khela, Swat' },
      { key: 'campus_phone', label: 'Campus phone', sample: '0348-9021577' },
      { key: 'campus_footer', label: 'Footer text (campus settings)', sample: 'Principal, KPS & College, Khwaza Khela Swat' },
      { key: 'session', label: 'Session', sample: '2026' },
    ],
  },
]

// a field may also leave out some kinds (notKinds: valid_until is not on certificates)
const offeredFor = (kind) => (x) => !x.notKinds || !kind || !x.notKinds.includes(kind)
export const fieldsFor = (audience, kind) => FIELD_GROUPS.filter((g) => (
  (!g.kinds || !kind || g.kinds.includes(kind))
  && offeredFor(kind)(g)
  && (g.audience === 'any' || audience === 'any' || g.audience === audience)
)).map((g) => (g.fields.some((f) => f.notKinds) ? { ...g, fields: g.fields.filter(offeredFor(kind)) } : g))

// certificates never expire (no "valid until"); ID cards and other cards may
export const hasValidity = (kind) => kind !== 'certificate'

// ── tables (printouts): the lists a table element can show ──
// Each source: its columns (key → label) and made-up rows for the designer. The printing page puts
// the real rows in data._rows[source] (and the total row in data._totals[source]).
export const TABLE_SOURCES = {
  papers: {
    label: 'Date sheet papers',
    columns: { date: 'Date', day: 'Day', subject: 'Subject', time: 'Time', start: 'Starts', end: 'Ends', total_marks: 'Total marks', pass_marks: 'Pass marks', pass_percent: 'Pass %' },
    sample: [
      ['01/03/2027', 'Monday', 'English', '9:00 – 12:00'], ['02/03/2027', 'Tuesday', 'Mathematics', '9:00 – 12:00'],
      ['03/03/2027', 'Wednesday', 'Urdu', '9:00 – 11:30'], ['04/03/2027', 'Thursday', 'General Science', '9:00 – 11:30'],
      ['06/03/2027', 'Saturday', 'Islamiyat', '9:00 – 11:00'], ['08/03/2027', 'Monday', 'Pakistan Studies', '9:00 – 11:00'],
      ['10/03/2027', 'Wednesday', 'Computer', '9:00 – 10:30'],
    ].map(([date, day, subject, time]) => ({ date, day, subject, time, start: time.split(' – ')[0], end: time.split(' – ')[1], total_marks: '100', pass_marks: '33', pass_percent: '33%' })),
  },
  marks: {
    label: 'Subject marks',
    columns: {
      sr: 'Sr.', subject: 'Subject', total_marks: 'Total marks', obj_total: 'Total Oral', subj_total: 'Total Written',
      obtained: 'Obtained', obj_obtained: 'Obtained Oral', subj_obtained: 'Obtained Written', percent: 'Result %',
      att_total: 'Total Attendance', perf_total: 'Total Class perf.', att_obtained: 'Obtained Attendance', perf_obtained: 'Obtained Class perf.',
      pass_marks: 'Pass marks', grade: 'Grade', status: 'Status',
    },
    sample: [['English Literature', 0, 75, 62], ['Urdu Literature', 0, 75, 58], ['Islamiyat', 0, 100, 81], ['Mathematics', 0, 100, 95],
      ['Social Studies', 0, 100, 77], ['General Science', 0, 100, 84], ['General Viva', 50, 0, 41]]
      .map(([subject, o, sj, m], i) => ({
        sr: String(i + 1), subject, total_marks: String(o + sj), obj_total: o ? String(o) : '', subj_total: sj ? String(sj) : '',
        obtained: String(m), obj_obtained: o ? String(m) : '', subj_obtained: sj ? String(m) : '', percent: `${(Math.round((m / (o + sj)) * 10000) / 100).toFixed(2)}%`,
        // paper weightage sample: Mathematics 100 = written 80 + attendance 10 + class performance 10
        ...(subject === 'Mathematics' ? { subj_total: '80', subj_obtained: '77', att_total: '10', att_obtained: '9', perf_total: '10', perf_obtained: '9' } : {}),
        pass_marks: String(Math.ceil((o + sj) * 0.33)), grade: m / (o + sj) >= 0.8 ? 'A1' : 'A', status: 'Pass',
      })),
    total: { subject: 'Total', total_marks: '600', obj_total: '50', subj_total: '530', att_total: '10', perf_total: '10', obtained: '498', obj_obtained: '41', subj_obtained: '439', att_obtained: '9', perf_obtained: '9', percent: '83.00%', grade: 'A1', status: 'Pass' },
  },
  // the session's examinations on this result card; the total row is the OVERALL result
  exams: {
    label: 'Examinations of the session',
    columns: {
      exam: 'Examination(s)', total: 'Total marks', obtained: 'Obtained marks', percentage: 'Percentage', grade: 'Grade', result: 'Result',
      class_position: 'Class position', section_position: 'Section position', class_strength: 'Class strength', attendance: 'Attendance',
    },
    sample: [
      { exam: 'First Term Examinations', total: '600', obtained: '471', percentage: '78.50', grade: 'A', result: 'PASSED', class_position: '4', section_position: '2', class_strength: '37', attendance: '68/72' },
      { exam: 'Final Term Examinations', total: '600', obtained: '498', percentage: '83.00', grade: 'A1', result: 'PASSED', class_position: '3', section_position: '1', class_strength: '37', attendance: '70/74' },
    ],
    total: { exam: 'Overall Result', total: '600', obtained: '498', percentage: '83.00%', grade: 'A1', result: 'PASSED', class_position: '3', section_position: '1', class_strength: '37', attendance: '138/146' },
  },
  months: {
    label: 'Fee months',
    columns: {
      month: 'Month', fee: 'Fee', concession: 'Concession', arrears: 'Arrears', fine: 'Fine', total: 'Total',
      paid: 'Paid', balance: 'Balance', paid_on: 'Paid on', receipt_no: 'Receipt No', status: 'Status',
    },
    sample: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, i) => {
      const paid = i < 9
      return {
        month: `${m} 2026`, fee: '2,500', concession: i % 4 === 1 ? '500' : '', arrears: '', fine: i === 4 ? '200' : '',
        total: i % 4 === 1 ? '2,000' : i === 4 ? '2,700' : '2,500', paid: paid ? (i % 4 === 1 ? '2,000' : i === 4 ? '2,700' : '2,500') : '',
        balance: paid ? '0' : i < 11 ? '2,500' : '', paid_on: paid ? `${String(8 + (i % 3)).padStart(2, '0')}/${String(i + 1).padStart(2, '0')}/2026` : '',
        receipt_no: paid ? `RC-${String(120 + i).padStart(6, '0')}` : '', status: paid ? 'Paid' : i < 11 ? 'Unpaid' : '',
      }
    }),
    total: { fee: '30,000', concession: '1,500', fine: '200', paid: '22,700', balance: '5,000' },
  },
  // a list of chosen details, one per row: "Percentage | 87.43%", "Grade | A1" … (any design)
  details: {
    label: 'Details (one row per item you choose)',
    columns: { label: 'Item', value: 'Value' },
    sample: [],
  },
  challan: {
    label: 'Challan lines',
    columns: { sr: 'Sr.', description: 'Description', amount: 'Amount' },
    sample: [['Tuition fee', 'Rs 2,500'], ['Computer fee', 'Rs 300'], ['Sibling concession', '-Rs 300'], ['Previous dues', 'Rs 500']]
      .map(([description, amount], i) => ({ sr: String(i + 1), description, amount })),
    total: { description: 'Total', amount: 'Rs 3,000' },
  },
  earnings: {
    label: 'Payslip earnings',
    columns: { item: 'Earnings', amount: 'Amount' },
    sample: [['Basic pay', 'Rs 30,000'], ['House rent', 'Rs 3,000'], ['Conveyance', 'Rs 2,000']].map(([item, amount]) => ({ item, amount })),
    total: { item: 'Gross', amount: 'Rs 35,000' },
  },
  deductions: {
    label: 'Payslip deductions',
    columns: { item: 'Deductions', amount: 'Amount' },
    sample: [['Provident fund', 'Rs 1,000'], ['Advance recovery', 'Rs 1,000']].map(([item, amount]) => ({ item, amount })),
    total: { item: 'Total', amount: 'Rs 2,000' },
  },
  subjects: {
    label: 'Entry test subjects',
    columns: { subject: 'Subject', total_marks: 'Total marks', pass_marks: 'Pass marks' },
    sample: [['English', 30], ['Mathematics', 40], ['Urdu', 30]].map(([subject, t]) => ({ subject, total_marks: String(t), pass_marks: String(Math.ceil(t * 0.4)) })),
    total: { subject: 'Total', total_marks: '100', pass_marks: '' },
  },
}
// the list each printout kind fills
export const SOURCE_OF_KIND = { admit_card: 'papers', result_card: 'marks', fee_card: 'months', roll_slip: 'subjects', fee_challan: 'challan', payslip: 'earnings', date_sheet: 'papers' }
// more lists a printout kind can show (the designer adds a tile for each)
export const EXTRA_SOURCES_OF_KIND = {
  result_card: [{ source: 'exams', label: 'Exams', title: 'The session\'s examinations, with the overall result as the last row' }],
  payslip: [{ source: 'deductions', label: 'Deductions', title: 'The payslip\'s deductions, with their total' }],
  fee_challan: [{ source: 'months', label: 'Fee card', title: 'The student\'s fee card: a row per month of the session (fee, paid, receipt, balance)' }],
}
// a new table's columns (the designer's "Table" button)
export const DEFAULT_COLUMNS = {
  papers: [['date', 18], ['day', 16], ['subject', 40], ['time', 26]],
  marks: [['sr', 6], ['subject', 34], ['obj_total', 12], ['subj_total', 12], ['obj_obtained', 12], ['subj_obtained', 12], ['percent', 12]],
  exams: [['exam', 24], ['total', 9], ['obtained', 10], ['percentage', 10], ['grade', 7], ['result', 10], ['class_position', 9], ['section_position', 9], ['class_strength', 9], ['attendance', 9]],
  details: [['label', 45], ['value', 55]],
  months: [['month', 14], ['fee', 11], ['concession', 11], ['fine', 8], ['total', 11], ['paid', 11], ['paid_on', 12], ['receipt_no', 12], ['balance', 10]],
  subjects: [['subject', 60], ['total_marks', 40]],
  challan: [['sr', 10], ['description', 60], ['amount', 30]],
  earnings: [['item', 65], ['amount', 35]],
  deductions: [['item', 65], ['amount', 35]],
}
// the first rows of a new Details table, per design kind (all can be changed in the table settings)
const DETAILS_ROWS = {
  result_card: [['percentage', 'Percentage'], ['grade', 'Grade'], ['result', 'Result'], ['section_position', 'Position in section'], ['class_position', 'Position in class']],
  fee_card: [['fee_charged', 'Charged'], ['fee_paid', 'Paid'], ['fee_balance', 'Owed now']],
  admit_card: [['exam_name', 'Exam'], ['exam_roll_no', 'Roll No.'], ['class', 'Class']],
  fee_challan: [['challan_no', 'Challan No'], ['challan_month', 'Month'], ['due_date', 'Due date'], ['name', 'Student'], ['father_name', 'Father'], ['gr_no', 'GR No'], ['class', 'Class']],
  fee_receipt: [['receipt_no', 'Receipt No'], ['receipt_date', 'Date'], ['name', 'Student'], ['gr_no', 'GR No'], ['class', 'Class'], ['challan_no', 'Challan'], ['challan_month', 'Month'], ['amount_paid', 'Amount received'], ['pay_method', 'Paid by'], ['paid_into', 'Paid into'], ['balance_after', 'Balance after this payment']],
  payslip: [['name', 'Name'], ['pay_month', 'Month'], ['pay_status', 'Status']],
  clearance_slip: [['name', 'Student'], ['father_name', 'Father'], ['gr_no', 'GR No'], ['class', 'Class'], ['session', 'Session'], ['left_on', 'Left school on'], ['billed_up_to', 'Fees billed up to'], ['fee_paid_total', 'Total fee paid'], ['closed_on', 'Account closed on']],
  answer_cover: [['exam_roll_no', 'Roll No.'], ['answer_sheet_no', 'Answer sheet No'], ['name', 'Name'], ['father_name', "Father's name"], ['class', 'Class'], ['subject', 'Subject'], ['paper_date', 'Date']],
  date_sheet: [['exam_name', 'Exam'], ['sheet_class', 'Class']],
}
export const detailsRowsFor = (kind) => (DETAILS_ROWS[kind] ?? [['name', 'Name'], ['father_name', "Father's name"], ['class', 'Class']])
  .map(([key, label]) => ({ key, label }))
// every field, for choosing a Details row: [{ key, label, group }]
export const ALL_FIELDS = FIELD_GROUPS.flatMap((g) => g.fields.map((f) => ({ key: f.key, label: f.label, group: g.label })))

export const columnsFor = (source) => (DEFAULT_COLUMNS[source] ?? []).map(([key, width]) => ({
  key, label: TABLE_SOURCES[source].columns[key], width, align: ['subject', 'month', 'day', 'exam', 'description', 'item'].includes(key) ? 'left' : key === 'amount' ? 'right' : 'center',
}))

const SAMPLE_ROWS = {
  _rows: Object.fromEntries(Object.entries(TABLE_SOURCES).map(([k, v]) => [k, v.sample])),
  _totals: Object.fromEntries(Object.entries(TABLE_SOURCES).filter(([, v]) => v.total).map(([k, v]) => [k, v.total])),
}

export const SAMPLE = { ...Object.fromEntries(FIELD_GROUPS.flatMap((g) => g.fields.map((f) => [f.key, f.sample]))), ...SAMPLE_ROWS }

// today on this computer, YYYY-MM-DD
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const dmy = (iso) => {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}
export const longDay = (iso) => {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

// What a card is filled with: the person's saved details + the issue's title / dates + its number.
export const cardData = (issue, item) => ({
  ...(item?.data ?? {}),
  title: issue?.title ?? '',
  extra: item?.extraText ?? '',
  issue_date: dmy(issue?.issueDate),
  issue_date_long: longDay(issue?.issueDate),
  valid_until: dmy(issue?.validUntil),
  // a signed certificate (step 52): the signature pictures; its QR code only once fully signed
  ...signFields(issue?.signing),
  code: issue?.signing && !issue.signing.complete ? null : item?.code ?? '',
})

// "{name} of class {class}" -> filled text. Unknown fields are left as they are; empty ones vanish.
// A text whose details are ALL empty is left out entirely ("Valid until {valid_until}" with no date).
// {field} = the detail; {field|text} = the detail, or the text when the detail is empty (e.g. the
// template's default remarks). A text whose details are ALL empty (and have no default) is left out.
const FIELD_RE = /\{([a-z_]+)(?:\|([^}]*))?\}/g
export const fillText = (text, data) => {
  const src = String(text ?? '')
  const has = (k) => Object.prototype.hasOwnProperty.call(data ?? {}, k)
  const used = [...src.matchAll(FIELD_RE)].filter((m) => has(m[1]))
  if (used.length && used.every((m) => String(data[m[1]] ?? '').trim() === '' && !(m[2] ?? '').trim())) return ''
  return src.replace(FIELD_RE, (all, key, fallback) => {
    if (!has(key)) return all
    const v = String(data[key] ?? '')
    return v.trim() === '' && fallback !== undefined ? fallback : v
  })
}
// the default written after "|" in {key|…} (null when there is none)
export const fieldDefault = (content, key) => {
  const m = new RegExp(`\\{${key}(?:\\|([^}]*))?\\}`).exec(String(content ?? ''))
  return m ? (m[1] ?? '') : null
}
export const setFieldDefault = (content, key, value) => String(content ?? '').replace(
  new RegExp(`\\{${key}(?:\\|[^}]*)?\\}`), `{${key}${value ? `|${value.replace(/[{}]/g, '')}` : ''}}`,
)

// the page that confirms a card (QR code)
export const verifyUrl = (code) => `${window.location.origin}/verify/${code}`
