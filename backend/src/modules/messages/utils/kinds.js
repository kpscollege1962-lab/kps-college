// Every message the software prepares. `fields` = the {details} its wording may use (besides
// {school} and {campus}); a line of the wording whose details are ALL empty is left out.
//   to        who gets it (shown on the settings page)
//   keepDays  a WhatsApp message nobody sent goes out of the list after so many days (0 = same day)
//   days      a number the office may set ("remind n days before")
const KINDS = [
  {
    key: 'absent', group: 'Attendance', label: 'Child absent today', to: 'guardian', keepDays: 0,
    when: "When a class's register of today is submitted: for every child marked Absent.",
    fields: ['student', 'class', 'father', 'date', 'reason'],
    subject: 'Absent today: {student}',
    text: '{student} ({class}) is absent from school today, {date}.\nIf you did not know this, please contact the school.',
  },
  {
    key: 'fee_challan', group: 'Fees', label: 'New fee challan', to: 'guardian', keepDays: 14,
    when: 'When fee challans are generated.',
    fields: ['student', 'class', 'father', 'month', 'amount', 'due_date', 'challan_no'],
    subject: 'Fee challan {month}: {student}',
    text: 'The fee challan of {student} ({class}) for {month} is ready.\nAmount: Rs {amount}\nLast date: {due_date}\nChallan no: {challan_no}',
  },
  {
    key: 'fee_due', group: 'Fees', label: 'Last date is near', to: 'guardian', keepDays: 2,
    when: 'In the morning, some days before the last date, when the challan is not paid.',
    days: { key: 'daysBefore', label: 'Days before the last date', default: 2, min: 1, max: 10 },
    fields: ['student', 'class', 'father', 'month', 'amount', 'due_date', 'challan_no'],
    subject: 'Fee reminder: {student}',
    text: 'Reminder: the fee of {student} ({class}) for {month} is not paid yet.\nAmount: Rs {amount}\nLast date: {due_date}',
  },
  {
    key: 'fee_overdue', group: 'Fees', label: 'Fee is late', to: 'guardian', keepDays: 6,
    when: 'In the morning after the last date, and again every few days while it is not paid.',
    days: { key: 'repeatDays', label: 'Remind again every … days (0 = only once)', default: 10, min: 0, max: 60 },
    fields: ['student', 'class', 'father', 'amount', 'months', 'due_date', 'days_late'],
    subject: 'Fee not paid: {student}',
    text: 'The fee of {student} ({class}) is late.\nAmount to pay: Rs {amount}\nMonths: {months}\nIf you have paid already, please ignore this message.',
  },
  {
    key: 'fee_received', group: 'Fees', label: 'Fee received', to: 'guardian', keepDays: 3,
    when: 'When a fee payment is received.',
    fields: ['student', 'class', 'father', 'amount', 'receipt_no', 'date', 'balance'],
    subject: 'Fee received: {student}',
    text: 'We have received Rs {amount} for {student} ({class}) on {date}.\nReceipt no: {receipt_no}\nStill to pay: Rs {balance}\nThank you.',
  },
  {
    key: 'exam_datesheet', group: 'Examination', label: 'Date sheet is out', to: 'guardian', keepDays: 14,
    when: 'When an exam is set to "Scheduled" (the students see its date sheet).',
    fields: ['student', 'class', 'father', 'exam', 'start_date', 'papers', 'roll_no'],
    subject: '{exam}: date sheet of {student}',
    text: '{exam} starts on {start_date}. Papers of {student} ({class}):\n{papers}\nRoll no: {roll_no}',
  },
  {
    key: 'exam_postponed', group: 'Examination', label: 'Paper postponed', to: 'guardian', keepDays: 14,
    when: 'When a paper is postponed and "students of the class" are told.',
    fields: ['student', 'class', 'father', 'exam', 'subject', 'old_date', 'new_date', 'reason'],
    subject: 'Paper postponed: {subject}, {student}',
    text: 'The {subject} paper of {student} ({class}) is postponed.\nOld date: {old_date}\nNew date: {new_date}\nReason: {reason}',
  },
  {
    key: 'exam_result', group: 'Examination', label: 'Result is out', to: 'guardian', keepDays: 14,
    when: 'When the results of an exam are published (a child whose marks are missing gets none).',
    fields: ['student', 'class', 'father', 'exam', 'marks', 'total', 'percent', 'grade', 'result', 'position', 'remarks'],
    subject: '{exam}: result of {student}',
    text: 'Result of {student} ({class}) in {exam}:\nMarks: {marks} of {total} ({percent}%)\nGrade: {grade}\nResult: {result}',
  },
  {
    key: 'announcement', group: 'Announcements', label: 'Announcement', to: 'guardian or staff', keepDays: 7,
    when: 'When an announcement is posted with "Also send as a message" ticked.',
    fields: ['title', 'message'],
    subject: '{title}',
    text: '{title}\n{message}',
  },
  {
    key: 'request_answer', group: 'Requests', label: 'Leave / document request answered', to: 'guardian', keepDays: 7,
    when: "When the office answers a student's leave or document request (never for a complaint).",
    fields: ['student', 'class', 'father', 'request', 'answer', 'reply'],
    subject: 'Request answered: {student}',
    text: 'The request "{request}" of {student} ({class}): {answer}.\nReply: {reply}',
  },
  {
    key: 'entry_roll', group: 'Entry test', label: 'Entry test: date and roll no', to: 'parent of the applicant', keepDays: 14,
    when: 'When roll numbers are given to the applicants of an entry test.',
    fields: ['student', 'class', 'father', 'test', 'roll_no', 'date', 'time', 'venue'],
    subject: 'Entry test of {student}',
    text: 'Entry test of {student} for class {class}.\nRoll no: {roll_no}\nDate: {date}\nTime: {time}\nPlace: {venue}',
  },
  {
    key: 'entry_result', group: 'Entry test', label: 'Entry test: result', to: 'parent of the applicant', keepDays: 14,
    when: 'When the result of an entry test is declared.',
    fields: ['student', 'class', 'father', 'test', 'roll_no', 'marks', 'total', 'percent', 'result'],
    subject: 'Entry test result of {student}',
    text: 'Entry test result of {student} (class {class}, roll no {roll_no}): {result}.\nMarks: {marks} of {total} ({percent}%)\nPlease contact the school office for the next step.',
  },
  {
    key: 'library_overdue', group: 'Library', label: 'Library book is late', to: 'guardian or staff', keepDays: 6,
    when: 'In the morning after the last date of a library book, and again every few days until it is returned.',
    days: { key: 'repeatDays', label: 'Remind again every … days (0 = only once)', default: 10, min: 0, max: 60 },
    fields: ['name', 'student', 'class', 'book', 'due_date', 'days_late'],
    subject: 'Library book to return: {book}',
    text: 'Library book to return: "{book}", taken by {name}.\nLast date was: {due_date}',
  },
  {
    key: 'rota', group: 'Staff', label: 'Rota duty', to: 'staff', keepDays: 0,
    when: 'When a rota is issued: to each teacher who takes a class of an absent teacher.',
    fields: ['name', 'date', 'periods'],
    subject: 'Rota duty on {date}',
    text: '{name}, your extra periods on {date}:\n{periods}',
  },
  {
    key: 'salary', group: 'Staff', label: 'Salary paid', to: 'staff', keepDays: 7, secret: 'Payroll',
    when: 'When a payroll is paid.',
    fields: ['name', 'month', 'amount', 'date'],
    subject: 'Salary of {month}',
    text: '{name}, your salary of {month} is paid: Rs {amount} on {date}.\nThe payslip is in your school account.',
  },
  {
    key: 'account', group: 'Accounts', label: 'New login account', to: 'the new user', keepDays: 7, secret: 'User',
    when: 'When an account is made on Users\' profile. The password is never sent.',
    fields: ['name', 'username', 'role', 'link'],
    subject: 'Your school account',
    text: '{name}, your account in the school software is ready.\nUser name: {username}\nYou get the password from the school office.',
  },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.key, k]));
const COMMON_FIELDS = ['school', 'campus'];

const DEFAULT_GREETING = 'Assalam-o-Alaikum,';
const DEFAULT_SIGNATURE = '{school}\n{campus}';

module.exports = { KINDS, KIND, COMMON_FIELDS, DEFAULT_GREETING, DEFAULT_SIGNATURE };
