const { Op, fn, col } = require('sequelize');
const {
  sequelize, LibraryBook, LibraryCopy, LibraryLoan, LibrarySetting,
  Student, Staff, StaffPosting, Enrollment, ClassGroup, Section, User,
} = require('../../../models');
const { sessionIdsFor } = require('../../../utils/currentSession');
const ApiError = require('../../../utils/ApiError');
const { money } = require('../../fees/utils/feeMath');
const { localToday } = require('../../rota/utils/localDate');
const { addOtherIncome, defaultAccount } = require('../../finance/services/ledger.service');

// ── The campus library ─────────────────────────────────────────────────────────
// Titles (library_books) have copies (library_copies, each with an accession number); copies are
// lent to the campus's students and staff (library_loans). A late return earns a fine per day
// (after the grace days); a lost copy costs its price, a damaged one what the librarian decides.
// Fines are collected into the campus cash book ("Library fine" other income) or waived by the
// Campus Admin / admins. A student with books or unpaid fines has no library clearance (no SLC).

const DEFAULTS = { loanDaysStudent: 14, loanDaysStaff: 30, maxBooksStudent: 2, maxBooksStaff: 5, finePerDay: 10, graceDays: 0, maxRenewals: 1 };
const COPY_STATUS = ['available', 'issued', 'lost', 'damaged', 'withdrawn'];

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username : null);
const day = (d) => (d ? String(d).slice(0, 10) : null);
const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return localToday(new Date(y, m - 1, d + n));
};
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000);

// ── Rules ──────────────────────────────────────────────────────────────────────
const settingsDto = (s) => (s ? {
  loanDaysStudent: s.loan_days_student, loanDaysStaff: s.loan_days_staff,
  maxBooksStudent: s.max_books_student, maxBooksStaff: s.max_books_staff,
  finePerDay: money(s.fine_per_day), graceDays: s.grace_days, maxRenewals: s.max_renewals,
} : { ...DEFAULTS });

const getSettings = async (campusId) => settingsDto(await LibrarySetting.findOne({ where: { campus_id: campusId } }));

const saveSettings = async (campusId, d) => {
  const [row] = await LibrarySetting.findOrCreate({ where: { campus_id: campusId }, defaults: { campus_id: campusId } });
  await row.update({
    loan_days_student: d.loanDaysStudent ?? row.loan_days_student,
    loan_days_staff: d.loanDaysStaff ?? row.loan_days_staff,
    max_books_student: d.maxBooksStudent ?? row.max_books_student,
    max_books_staff: d.maxBooksStaff ?? row.max_books_staff,
    fine_per_day: d.finePerDay ?? row.fine_per_day,
    grace_days: d.graceDays ?? row.grace_days,
    max_renewals: d.maxRenewals ?? row.max_renewals,
  });
  return settingsDto(row);
};

// late fine of a loan on a date (returned or today)
const lateFine = (loan, rules, on = localToday()) => {
  const late = daysBetween(day(loan.due_on), on);
  if (late <= 0 || late <= rules.graceDays) return { lateDays: Math.max(0, late), amount: 0 };
  return { lateDays: late, amount: money(late * rules.finePerDay) };
};

// ── Catalogue and stock ────────────────────────────────────────────────────────
const bookDto = (b, counts = null) => ({
  id: b.id, title: b.title, author: b.author, publisher: b.publisher, isbn: b.isbn, category: b.category,
  edition: b.edition, publishYear: b.publish_year, language: b.language, shelf: b.shelf,
  price: b.price == null ? null : money(b.price), notes: b.notes, isActive: Boolean(b.is_active),
  ...(counts ? { copies: counts } : {}),
});

const countsOf = (rows) => {
  const c = { total: 0, available: 0, issued: 0, lost: 0, damaged: 0, withdrawn: 0 };
  for (const r of rows) { c[r.status] = (c[r.status] ?? 0) + Number(r.n); c.total += r.status === 'withdrawn' ? 0 : Number(r.n); }
  return c;
};

const listBooks = async (campusId, { q, category, available, includeInactive } = {}) => {
  const where = { campus_id: campusId };
  if (!includeInactive) where.is_active = true;
  if (category) where.category = category;
  if (q) {
    const like = { [Op.like]: `%${q}%` };
    const byCopy = await LibraryCopy.findAll({ where: { campus_id: campusId, accession_no: q }, attributes: ['book_id'] });
    where[Op.or] = [{ title: like }, { author: like }, { isbn: like }, ...(byCopy.length ? [{ id: byCopy.map((x) => x.book_id) }] : [])];
  }
  const books = await LibraryBook.findAll({ where, order: [['title', 'ASC']], limit: 1000 });
  const ids = books.map((b) => b.id);
  const counts = ids.length ? await LibraryCopy.findAll({
    where: { book_id: ids }, attributes: ['book_id', 'status', [fn('COUNT', col('id')), 'n']], group: ['book_id', 'status'], raw: true,
  }) : [];
  const byBook = new Map();
  for (const r of counts) { if (!byBook.has(r.book_id)) byBook.set(r.book_id, []); byBook.get(r.book_id).push(r); }
  let rows = books.map((b) => bookDto(b, countsOf(byBook.get(b.id) ?? [])));
  if (available) rows = rows.filter((b) => b.copies.available > 0);
  const categories = (await LibraryBook.findAll({
    where: { campus_id: campusId, category: { [Op.ne]: null } }, attributes: [[fn('DISTINCT', col('category')), 'category']], raw: true,
  })).map((r) => r.category).filter(Boolean).sort();
  return { books: rows, categories };
};

const findBook = async (campusId, id, transaction) => {
  const b = await LibraryBook.findOne({ where: { id, campus_id: campusId }, transaction });
  if (!b) throw new ApiError(404, 'Book not found');
  return b;
};

const borrowerOf = (l) => (l.borrower_type === 'student'
  ? { type: 'student', id: l.student_id, name: l.student?.full_name ?? null, grNo: l.student?.gr_no ?? null }
  : { type: 'staff', id: l.staff_id, name: l.staff?.full_name ?? null });

const getBook = async (campusId, id) => {
  const b = await findBook(campusId, id);
  const copies = await LibraryCopy.findAll({ where: { book_id: b.id }, order: [['accession_no', 'ASC']] });
  const open = await LibraryLoan.findAll({
    where: { copy_id: copies.map((c) => c.id), returned_on: null },
    include: [{ model: Student, as: 'student', attributes: ['id', 'full_name', 'gr_no', 'gender'] }, { model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender'] }],
  });
  const loanOf = new Map(open.map((l) => [l.copy_id, l]));
  return {
    book: bookDto(b, countsOf(copies.map((c) => ({ status: c.status, n: 1 })))),
    copies: copies.map((c) => {
      const l = loanOf.get(c.id);
      return {
        id: c.id, accessionNo: c.accession_no, status: c.status, conditionNote: c.condition_note, acquiredOn: c.acquired_on,
        loan: l ? { id: l.id, dueOn: day(l.due_on), overdue: day(l.due_on) < localToday(), borrower: borrowerOf(l) } : null,
      };
    }),
  };
};

const cleanBook = (d) => {
  const title = String(d.title ?? '').trim();
  if (!title) throw new ApiError(422, 'Write the title');
  const text = (v, max) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, max));
  return {
    title: title.slice(0, 255), author: text(d.author, 200), publisher: text(d.publisher, 200), isbn: text(d.isbn, 30),
    category: text(d.category, 80), edition: text(d.edition, 40), language: text(d.language, 40), shelf: text(d.shelf, 60),
    publish_year: d.publishYear ? Number(d.publishYear) || null : null,
    price: d.price === '' || d.price == null ? null : money(d.price), notes: text(d.notes, 2000),
  };
};

// the next free accession number of the campus (numbers only: the highest + 1)
const nextAccession = async (campusId, transaction) => {
  const [r] = await sequelize.query(
    "SELECT MAX(CAST(accession_no AS UNSIGNED)) AS n FROM library_copies WHERE campus_id = ? AND accession_no REGEXP '^[0-9]+$'",
    { replacements: [campusId], transaction },
  );
  return Number(r[0]?.n ?? 0) + 1;
};

// new copies: `accessionNos` typed (each unique at the campus), or `count` numbered automatically
const makeCopies = async (campusId, book, { count, accessionNos, acquiredOn }, transaction) => {
  let numbers = (Array.isArray(accessionNos) ? accessionNos : []).map((x) => String(x).trim()).filter(Boolean);
  if (!numbers.length) {
    const n = Math.max(1, Math.min(200, Number(count) || 1));
    const first = await nextAccession(campusId, transaction);
    numbers = Array.from({ length: n }, (_, i) => String(first + i));
  }
  if (new Set(numbers).size !== numbers.length) throw new ApiError(422, 'An accession number is written twice');
  const taken = await LibraryCopy.findAll({ where: { campus_id: campusId, accession_no: numbers }, attributes: ['accession_no'], transaction });
  if (taken.length) throw new ApiError(409, `Accession number already used: ${taken.map((t) => t.accession_no).join(', ')}`);
  await LibraryCopy.bulkCreate(numbers.map((a) => ({
    book_id: book.id, campus_id: campusId, accession_no: a.slice(0, 30), status: 'available', acquired_on: acquiredOn || localToday(),
  })), { transaction });
  return numbers;
};

const createBook = async (campusId, data, userId) => sequelize.transaction(async (transaction) => {
  const b = await LibraryBook.create({ ...cleanBook(data), campus_id: campusId, created_by: userId }, { transaction });
  const numbers = await makeCopies(campusId, b, { count: data.copies ?? 1, accessionNos: data.accessionNos, acquiredOn: data.acquiredOn }, transaction);
  return { id: b.id, accessionNos: numbers };
});

const updateBook = async (campusId, id, data) => {
  const b = await findBook(campusId, id);
  await b.update({ ...cleanBook({ ...bookDto(b), ...data, publishYear: data.publishYear ?? b.publish_year }), ...(data.isActive !== undefined ? { is_active: Boolean(data.isActive) } : {}) });
  return bookDto(b);
};

const addCopies = async (campusId, bookId, data) => sequelize.transaction(async (transaction) => {
  const b = await findBook(campusId, bookId, transaction);
  return { accessionNos: await makeCopies(campusId, b, data, transaction) };
});

// stock record of one copy: lost / damaged / withdrawn / back to available (never while lent)
const updateCopy = async (campusId, copyId, { status, conditionNote }) => {
  const c = await LibraryCopy.findOne({ where: { id: copyId, campus_id: campusId } });
  if (!c) throw new ApiError(404, 'Copy not found');
  if (status !== undefined) {
    if (!COPY_STATUS.includes(status) || status === 'issued') throw new ApiError(422, 'Choose available, lost, damaged or withdrawn');
    if (c.status === 'issued') throw new ApiError(409, 'This copy is lent out: take it back on the Desk first');
  }
  await c.update({ ...(status !== undefined ? { status } : {}), ...(conditionNote !== undefined ? { condition_note: conditionNote ? String(conditionNote).slice(0, 255) : null } : {}) });
  return { id: c.id, status: c.status, conditionNote: c.condition_note };
};

// ── Borrowers (the campus's students and staff) ────────────────────────────────
// A student studying now = an active enrollment in any active session (two sessions may be active
// together after a partial promotion; a student has one active enrollment).
const activeSessionIds = () => sessionIdsFor(null);

const searchBorrowers = async (campusId, q) => {
  const text = String(q ?? '').trim();
  if (text.length < 2) return { borrowers: [] };
  const like = { [Op.like]: `%${text}%` };
  const sessionIds = await activeSessionIds();
  const [students, staff] = await Promise.all([
    sessionIds.length ? Enrollment.findAll({
      where: { campus_id: campusId, session_id: sessionIds, status: 'active' },
      include: [
        { model: Student, as: 'student', required: true, attributes: ['id', 'full_name', 'gr_no', 'father_name', 'gender', 'photo_url'], where: { [Op.or]: [{ full_name: like }, { gr_no: like }] } },
        { model: ClassGroup, as: 'classGroup', attributes: ['name'] }, { model: Section, as: 'section', attributes: ['name'] },
      ],
      limit: 15,
    }) : [],
    Staff.findAll({
      where: { [Op.or]: [{ full_name: like }, { cnic: like }] },
      include: [{ model: StaffPosting, as: 'postings', required: true, where: { campus_id: campusId, is_active: 1 }, attributes: ['id'] }],
      attributes: ['id', 'full_name', 'gender', 'photo_url', 'cnic'], limit: 10,
    }),
  ]);
  return {
    borrowers: [
      ...students.map((e) => ({ type: 'student', id: e.student.id, name: e.student.full_name, sub: [e.classGroup?.name, e.section?.name].filter(Boolean).join(' ') + (e.student.gr_no ? ` · GR ${e.student.gr_no}` : ''), photo: e.student.photo_url })),
      ...staff.map((s) => ({ type: 'staff', id: s.id, name: s.full_name, sub: 'Staff', photo: s.photo_url })),
    ],
  };
};

const LOAN_INCLUDE = [
  { model: LibraryBook, as: 'book', attributes: ['id', 'title', 'author', 'price'] },
  { model: LibraryCopy, as: 'copy', attributes: ['id', 'accession_no'] },
  { model: Student, as: 'student', attributes: ['id', 'full_name', 'gr_no', 'gender'] },
  { model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender'] },
  { model: User, as: 'issuer', attributes: ['id', 'first_name', 'last_name', 'username'] },
];

const loanDto = (l, rules) => {
  const open = !l.returned_on;
  const est = open && rules ? lateFine(l, rules) : null;
  return {
    id: l.id, campusId: l.campus_id,
    book: l.book ? { id: l.book.id, title: l.book.title, author: l.book.author } : null,
    accessionNo: l.copy?.accession_no ?? null,
    borrower: borrowerOf(l),
    issuedOn: day(l.issued_on), dueOn: day(l.due_on), returnedOn: day(l.returned_on), renewals: l.renewals,
    open, overdue: open && day(l.due_on) < localToday(),
    lateDays: est ? est.lateDays : null, fineSoFar: est ? est.amount : null,
    returnCondition: l.return_condition,
    fine: { amount: money(l.fine_amount), reason: l.fine_reason, status: l.fine_status, paidOn: day(l.fine_paid_on), waiveReason: l.waive_reason },
    issuedBy: userName(l.issuer), notes: l.notes,
  };
};

const borrowerWhere = (type, id) => (type === 'student' ? { borrower_type: 'student', student_id: id } : { borrower_type: 'staff', staff_id: id });

// the borrower must belong to the campus: a student actively enrolled there, staff posted there
const assertBorrower = async (campusId, type, id) => {
  if (type === 'student') {
    const sessionIds = await activeSessionIds();
    const e = sessionIds.length && await Enrollment.findOne({ where: { student_id: id, campus_id: campusId, session_id: sessionIds, status: 'active' } });
    if (!e) throw new ApiError(404, 'This student is not enrolled at this campus');
    return e;
  }
  if (type === 'staff') {
    const p = await StaffPosting.findOne({ where: { staff_id: id, campus_id: campusId, is_active: 1 } });
    if (!p) throw new ApiError(404, 'This staff member is not posted at this campus');
    return p;
  }
  throw new ApiError(422, 'Choose a student or a staff member');
};

const borrowerAccount = async (campusId, type, id) => {
  await assertBorrower(campusId, type, id);
  const rules = await getSettings(campusId);
  const person = type === 'student'
    ? await Student.findByPk(id, { attributes: ['id', 'full_name', 'gr_no', 'father_name', 'gender', 'photo_url'] })
    : await Staff.findByPk(id, { attributes: ['id', 'full_name', 'gender', 'photo_url'] });
  const loans = await LibraryLoan.findAll({ where: { campus_id: campusId, ...borrowerWhere(type, id) }, include: LOAN_INCLUDE, order: [['id', 'DESC']], limit: 60 });
  const open = loans.filter((l) => !l.returned_on);
  const unpaid = loans.filter((l) => l.fine_status === 'unpaid');
  const limit = type === 'student' ? rules.maxBooksStudent : rules.maxBooksStaff;
  const overdue = open.filter((l) => day(l.due_on) < localToday());
  const reason = overdue.length ? 'Has an overdue book: take it back first'
    : unpaid.length ? 'Has an unpaid library fine' : open.length >= limit ? `Already has ${open.length} book(s) (limit ${limit})` : null;
  return {
    borrower: { type, id, name: person?.full_name ?? null, grNo: person?.gr_no ?? null, fatherName: person?.father_name ?? null, photo: person?.photo_url ?? null },
    rules, limit, canBorrow: !reason, reason,
    dueIfIssuedToday: addDays(localToday(), type === 'student' ? rules.loanDaysStudent : rules.loanDaysStaff),
    open: open.map((l) => loanDto(l, rules)),
    history: loans.filter((l) => l.returned_on).slice(0, 20).map((l) => loanDto(l, rules)),
    unpaidFines: money(unpaid.reduce((s, l) => s + money(l.fine_amount), 0)),
  };
};

// ── Desk: issue, return, renew ─────────────────────────────────────────────────
const issueBook = async (campusId, { accessionNo, copyId, borrowerType, borrowerId, dueOn }, userId) => sequelize.transaction(async (transaction) => {
  const copy = await LibraryCopy.findOne({
    where: { campus_id: campusId, ...(copyId ? { id: copyId } : { accession_no: String(accessionNo ?? '').trim() }) },
    include: [{ model: LibraryBook, as: 'book' }], transaction, lock: transaction.LOCK.UPDATE,
  });
  if (!copy) throw new ApiError(404, 'No copy with this accession number at this campus');
  if (copy.status !== 'available') throw new ApiError(409, `This copy is ${copy.status}`);
  if (!copy.book?.is_active) throw new ApiError(409, 'This title is switched off');
  const enrollment = await assertBorrower(campusId, borrowerType, borrowerId);
  const account = await borrowerAccount(campusId, borrowerType, borrowerId);
  if (!account.canBorrow) throw new ApiError(409, account.reason);
  const today = localToday();
  const due = dueOn || account.dueIfIssuedToday;
  if (due < today) throw new ApiError(422, 'The due date cannot be in the past');
  const loan = await LibraryLoan.create({
    campus_id: campusId, copy_id: copy.id, book_id: copy.book_id, borrower_type: borrowerType,
    ...(borrowerType === 'student' ? { student_id: borrowerId, enrollment_id: enrollment.id } : { staff_id: borrowerId }),
    issued_on: today, due_on: due, issued_by: userId,
  }, { transaction });
  await copy.update({ status: 'issued' }, { transaction });
  return { id: loan.id, dueOn: due, title: copy.book.title, accessionNo: copy.accession_no };
});

const findLoan = async (campusId, id, transaction) => {
  const l = await LibraryLoan.findOne({ where: { id, campus_id: campusId }, include: LOAN_INCLUDE, transaction });
  if (!l) throw new ApiError(404, 'Loan not found');
  return l;
};

// condition ok | damaged (fine = damageFine typed) | lost (fine = the book's price unless typed);
// a late return adds the late fine
const returnBook = async (campusId, loanId, { condition = 'ok', damageFine, lostFine, notes }, userId) => sequelize.transaction(async (transaction) => {
  const l = await findLoan(campusId, loanId, transaction);
  if (l.returned_on) throw new ApiError(409, 'This book is already back');
  const rules = await getSettings(campusId);
  const today = localToday();
  const late = lateFine(l, rules, today);
  let amount = late.amount;
  const reasons = late.amount ? [`${late.lateDays} day(s) late`] : [];
  if (condition === 'lost') {
    const price = lostFine != null && lostFine !== '' ? money(lostFine) : money(l.book?.price ?? 0);
    amount = money(amount + price);
    reasons.push('book lost');
  } else if (condition === 'damaged' && Number(damageFine) > 0) {
    amount = money(amount + money(damageFine));
    reasons.push('book damaged');
  }
  await l.update({
    returned_on: today, returned_by: userId, return_condition: condition,
    fine_amount: amount, fine_reason: reasons.join(', ') || null, fine_status: amount > 0 ? 'unpaid' : 'none',
    notes: notes ? String(notes).slice(0, 255) : l.notes,
  }, { transaction });
  await LibraryCopy.update({ status: condition === 'lost' ? 'lost' : condition === 'damaged' ? 'damaged' : 'available' }, { where: { id: l.copy_id }, transaction });
  return loanDto(await findLoan(campusId, loanId, transaction), rules);
});

const renewLoan = async (campusId, loanId) => {
  const l = await findLoan(campusId, loanId);
  if (l.returned_on) throw new ApiError(409, 'This book is already back');
  const rules = await getSettings(campusId);
  if (l.renewals >= rules.maxRenewals) throw new ApiError(409, `Renewed ${l.renewals} time(s) already (the limit)`);
  if (day(l.due_on) < localToday()) throw new ApiError(409, 'The book is overdue: take it back (and the fine) first');
  const days = l.borrower_type === 'student' ? rules.loanDaysStudent : rules.loanDaysStaff;
  await l.update({ due_on: addDays(localToday(), days), renewals: l.renewals + 1 });
  return loanDto(await findLoan(campusId, loanId), rules);
};

// ── Lists ──────────────────────────────────────────────────────────────────────
const listLoans = async (campusId, { state = 'open', q, borrowerType } = {}) => {
  const today = localToday();
  const where = { campus_id: campusId };
  if (state === 'open') where.returned_on = null;
  if (state === 'overdue') { where.returned_on = null; where.due_on = { [Op.lt]: today }; }
  if (state === 'returned') where.returned_on = { [Op.ne]: null };
  if (borrowerType) where.borrower_type = borrowerType;
  const include = LOAN_INCLUDE.map((i) => i);
  if (q) {
    const like = { [Op.like]: `%${q}%` };
    const [books, students, staff, copies] = await Promise.all([
      LibraryBook.findAll({ where: { campus_id: campusId, title: like }, attributes: ['id'] }),
      Student.findAll({ where: { [Op.or]: [{ full_name: like }, { gr_no: like }] }, attributes: ['id'], limit: 200 }),
      Staff.findAll({ where: { full_name: like }, attributes: ['id'], limit: 200 }),
      LibraryCopy.findAll({ where: { campus_id: campusId, accession_no: q }, attributes: ['id'] }),
    ]);
    where[Op.or] = [
      { book_id: books.map((b) => b.id) }, { student_id: students.map((s) => s.id) }, { staff_id: staff.map((s) => s.id) }, { copy_id: copies.map((c) => c.id) },
    ];
  }
  const rules = await getSettings(campusId);
  const rows = await LibraryLoan.findAll({ where, include, order: state === 'returned' ? [['returned_on', 'DESC'], ['id', 'DESC']] : [['due_on', 'ASC'], ['id', 'ASC']], limit: 500 });
  return { loans: rows.map((l) => loanDto(l, rules)) };
};

const listFines = async (campusId, { status = 'unpaid' } = {}) => {
  const where = { campus_id: campusId, fine_status: status === 'all' ? { [Op.ne]: 'none' } : status };
  const rows = await LibraryLoan.findAll({ where, include: LOAN_INCLUDE, order: [['returned_on', 'DESC'], ['id', 'DESC']], limit: 500 });
  return { fines: rows.map((l) => loanDto(l)), total: money(rows.reduce((s, l) => s + money(l.fine_amount), 0)) };
};

// ── Fines ──────────────────────────────────────────────────────────────────────
// collected into the campus cash book (or a chosen account) as "Library fine" other income
// the income and the "paid" mark in ONE transaction, the loan row locked (a double click cannot
// collect the fine twice)
const collectFine = async (campusId, loanId, { accountId, date }, userId, actor = null) => {
  const l = await findLoan(campusId, loanId);
  const who = borrowerOf(l);
  await sequelize.transaction(async (transaction) => {
    const locked = await LibraryLoan.findOne({ where: { id: l.id, campus_id: campusId }, transaction, lock: transaction.LOCK.UPDATE });
    if (!locked || locked.fine_status !== 'unpaid') throw new ApiError(409, 'No unpaid fine on this loan');
    const account = accountId ? { id: accountId } : await defaultAccount(campusId, 'cash', transaction);
    const txnId = await addOtherIncome({
      campusId, accountId: account.id, date: date || localToday(), amount: money(locked.fine_amount), category: 'Library fine',
      description: `${l.book?.title ?? 'Book'} (${l.copy?.accession_no ?? ''}) · ${who.name ?? ''}${locked.fine_reason ? ` · ${locked.fine_reason}` : ''}`.slice(0, 250),
      referenceNo: `LIB-${l.id}`, userId, actor, transaction,
    });
    await locked.update({ fine_status: 'paid', fine_paid_on: date || localToday(), fine_txn_id: txnId, fine_by: userId }, { transaction });
  });
  return loanDto(await findLoan(campusId, loanId));
};

const waiveFine = async (campusId, loanId, reason, userId) => {
  const l = await findLoan(campusId, loanId);
  if (l.fine_status !== 'unpaid') throw new ApiError(409, 'No unpaid fine on this loan');
  if (!String(reason ?? '').trim()) throw new ApiError(422, 'Write why the fine is waived');
  await l.update({ fine_status: 'waived', waive_reason: String(reason).trim().slice(0, 255), fine_by: userId });
  return loanDto(await findLoan(campusId, loanId));
};

// ── Summary ────────────────────────────────────────────────────────────────────
const summary = async (campusId, { from, to } = {}) => {
  const today = localToday();
  const start = from || `${today.slice(0, 7)}-01`;
  const end = to || today;
  const [titles, copyRows, openLoans, overdue, issuedIn, returnedIn, unpaid, collected, waived, byCategory, top] = await Promise.all([
    LibraryBook.count({ where: { campus_id: campusId, is_active: true } }),
    LibraryCopy.findAll({ where: { campus_id: campusId }, attributes: ['status', [fn('COUNT', col('id')), 'n']], group: ['status'], raw: true }),
    LibraryLoan.count({ where: { campus_id: campusId, returned_on: null } }),
    LibraryLoan.count({ where: { campus_id: campusId, returned_on: null, due_on: { [Op.lt]: today } } }),
    LibraryLoan.count({ where: { campus_id: campusId, issued_on: { [Op.between]: [start, end] } } }),
    LibraryLoan.count({ where: { campus_id: campusId, returned_on: { [Op.between]: [start, end] } } }),
    LibraryLoan.sum('fine_amount', { where: { campus_id: campusId, fine_status: 'unpaid' } }),
    LibraryLoan.sum('fine_amount', { where: { campus_id: campusId, fine_status: 'paid', fine_paid_on: { [Op.between]: [start, end] } } }),
    LibraryLoan.sum('fine_amount', { where: { campus_id: campusId, fine_status: 'waived', updatedAt: { [Op.between]: [`${start} 00:00:00`, `${end} 23:59:59`] } } }),
    sequelize.query(`SELECT COALESCE(b.category, 'Uncategorised') AS category, COUNT(DISTINCT b.id) AS titles, COUNT(c.id) AS copies,
        SUM(c.status = 'issued') AS issued FROM library_books b LEFT JOIN library_copies c ON c.book_id = b.id AND c.status <> 'withdrawn'
        WHERE b.campus_id = ? AND b.is_active = 1 GROUP BY COALESCE(b.category, 'Uncategorised') ORDER BY copies DESC`, { replacements: [campusId] }).then(([r]) => r),
    sequelize.query(`SELECT b.id, b.title, b.author, COUNT(l.id) AS loans FROM library_loans l JOIN library_books b ON b.id = l.book_id
        WHERE l.campus_id = ? AND l.issued_on BETWEEN ? AND ? GROUP BY b.id, b.title, b.author ORDER BY loans DESC LIMIT 10`, { replacements: [campusId, start, end] }).then(([r]) => r),
  ]);
  const copies = countsOf(copyRows);
  return {
    from: start, to: end,
    titles, copies, onLoan: openLoans, overdue,
    issuedInPeriod: issuedIn, returnedInPeriod: returnedIn,
    unpaidFines: money(unpaid ?? 0), finesCollected: money(collected ?? 0), finesWaived: money(waived ?? 0),
    byCategory: byCategory.map((r) => ({ category: r.category, titles: Number(r.titles), copies: Number(r.copies), issued: Number(r.issued ?? 0) })),
    mostBorrowed: top.map((r) => ({ id: r.id, title: r.title, author: r.author, loans: Number(r.loans) })),
  };
};

// ── The signed-in person's own books (students and staff, every campus) ───────
const myLibrary = async (userId) => {
  const [student, staff] = await Promise.all([
    Student.findOne({ where: { user_id: userId }, attributes: ['id'] }),
    Staff.findOne({ where: { user_id: userId }, attributes: ['id'] }),
  ]);
  if (!student && !staff) return { loans: [], unpaidFines: 0, linked: false };
  const where = { [Op.or]: [...(student ? [borrowerWhere('student', student.id)] : []), ...(staff ? [borrowerWhere('staff', staff.id)] : [])] };
  const rows = await LibraryLoan.findAll({ where, include: LOAN_INCLUDE, order: [['returned_on', 'ASC'], ['due_on', 'ASC'], ['id', 'DESC']], limit: 200 });
  const rulesBy = new Map();
  for (const l of rows) if (!rulesBy.has(l.campus_id)) rulesBy.set(l.campus_id, await getSettings(l.campus_id));
  return {
    linked: true,
    loans: rows.map((l) => loanDto(l, rulesBy.get(l.campus_id))),
    unpaidFines: money(rows.filter((l) => l.fine_status === 'unpaid').reduce((s, l) => s + money(l.fine_amount), 0)),
  };
};

// ── Library clearance (school leaving certificate) ─────────────────────────────
const clearanceOf = async (studentId) => {
  const rows = await LibraryLoan.findAll({
    where: { borrower_type: 'student', student_id: studentId, [Op.or]: [{ returned_on: null }, { fine_status: 'unpaid' }] },
    attributes: ['id', 'returned_on', 'fine_status', 'fine_amount'],
  });
  const books = rows.filter((l) => !l.returned_on).length;
  const fines = money(rows.filter((l) => l.fine_status === 'unpaid').reduce((s, l) => s + money(l.fine_amount), 0));
  return { clear: !books && !fines, books, fines };
};

module.exports = {
  DEFAULTS, getSettings, saveSettings, listBooks, getBook, createBook, updateBook, addCopies, updateCopy,
  searchBorrowers, borrowerAccount, issueBook, returnBook, renewLoan, listLoans, listFines, collectFine, waiveFine,
  summary, myLibrary, clearanceOf, nextAccession,
};
