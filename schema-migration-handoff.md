# Schema migration handoff

Database changes that must be run by hand, in order. `npm run db:sync` only creates missing
tables; it never adds columns. Every script below does a dry run by default and changes data
only with `--apply`.

**All steps at once:** from `backend/`, `npm run db:migrate` (dry run) then `npm run db:migrate:apply`
(`src/scripts/migrateAll.js`, steps 1 to 14 in order; done steps are skipped). Client instructions: `DATABASE-UPDATE.md`.

## 1. Homework soft delete + audit columns (`homeworks`)

**Why:** admins (and teachers) now soft-delete assignments, admins can restore them from
"Recently deleted", and the app records who last edited and who deleted an assignment.

**Script:** `backend/src/scripts/addHomeworkSoftDelete.js`

Adds to `homeworks`:

| column | type | meaning |
|---|---|---|
| `deleted_at` | `DATETIME NULL` (indexed) | set when deleted; `NULL` = live |
| `updated_by_user_id` | `INT UNSIGNED NULL`, FK `users.id` `ON DELETE SET NULL` | who last edited |
| `deleted_by_user_id` | `INT UNSIGNED NULL`, FK `users.id` `ON DELETE SET NULL` | who deleted |

Existing rows are not changed (all stay live).

**Steps**

1. Take a full dump of the `edusphere` database yourself.
2. Dry run (changes nothing), from `backend/`:
   ```
   node src/scripts/addHomeworkSoftDelete.js
   ```
   Check the listed `ALTER TABLE` statements and row counts.
3. Stop the backend.
4. Apply, from `backend/`:
   ```
   node src/scripts/addHomeworkSoftDelete.js --apply
   ```
   It first writes a FULL `mysqldump` of the database to `backend/backups/` (git-ignored).
   Credentials come from `backend/.env`; the password is passed via the `MYSQL_PWD`
   environment variable only. `mysqldump` is found on PATH or in the usual Windows folders
   (MySQL, MariaDB, XAMPP, WAMP, Laragon); otherwise set `MYSQLDUMP_PATH` in `backend/.env`.
   If the backup fails, nothing is changed.
5. Start the backend version whose `Homework` model is `paranoid: true`.
6. Run `npm test` in `backend/`: both permission tests should pass (the ownership test is
   skipped until the columns exist).

**Order matters:** the new backend reads `deleted_at` in every homework query, so it must not
run against a database that has not had step 4.

**Safe to re-run:** columns, the index and the foreign keys that already exist are skipped.

**Undo:** restore the tables from the backup in `backend/backups/` (or your full dump), and run
the previous backend version.

## 2. Gender on every person (`users`, `student_contacts`, `guardians`)

**Why:** every person's name reads "Mr. NAME" / "Miss NAME" (see `backend/src/utils/personTitle.js`).
Staff and students already had `gender`; login accounts, student contacts and guardians did not.

**Script:** `backend/src/scripts/addPersonGender.js`

Adds a nullable `gender` ENUM('male','female') to `users`, `student_contacts` and `guardians`, then
fills only EMPTY genders from existing data:
- `users` from the linked staff / student / guardian record (`user_id`)
- `student_contacts` from `label`, `guardians` from `relationship` ("Father", "Uncle" -> male;
  "Mother", "Aunt" -> female; unknown words stay empty and are listed in the dry run)

Login accounts with no linked person (the admin accounts) stay empty, so they have no title.

**Steps** (backend stopped, from `backend/`):
```
node src/scripts/addPersonGender.js            # dry run, changes nothing
node src/scripts/addPersonGender.js --apply    # full backup into backend/backups/, then the changes
```
Then start the backend.

**Order matters:** the new backend reads `users.gender` on every login, so it must not run
against a database that has not had this step. Safe to re-run.

## 3. Father name for staff (`staff.father_name`)

**Why:** My Profile shows the father name; students already had one, staff did not.

**Script:** `backend/src/scripts/addStaffFatherName.js` (adds `father_name` VARCHAR(150) NULL after
`full_name`; existing staff get it empty and the office fills it in from the staff form).

**Steps** (backend stopped, from `backend/`):
```
node src/scripts/addStaffFatherName.js            # dry run, changes nothing
node src/scripts/addStaffFatherName.js --apply    # full backup into backend/backups/, then the change
```
**Order matters:** the new backend reads `staff.father_name`, so run this before starting it. Safe to re-run.

## 4. Timetable clean-up (data only, no schema change)

**Why:** assembly is not a teaching period (the app now refuses to fill it); old empty rows may
sit in assembly periods. Also lists classes that have no break side in a break period.

**Script:** `backend/src/scripts/fixTimetableSlots.js`
```
node src/scripts/fixTimetableSlots.js            # dry run: what would be deleted + classes missing a break side
node src/scripts/fixTimetableSlots.js --apply    # full backup, then deletes EMPTY assembly rows only
```
Assembly rows that hold something are only listed, never deleted. Classes missing a break side
are only listed: set them in Timetable -> Manage breaks (cup icon). Safe to re-run.

## 5. Rota tables (`rota_days`, `rota_absences`, `rota_entries`)

**Why:** the daily rota (arrangement for absent teachers) is stored separately from the timetable,
which is never changed by a rota.

**Script:** `backend/src/scripts/createRotaTables.js` (creates only the missing tables; never alters
or drops anything).
```
node src/scripts/createRotaTables.js            # dry run, changes nothing
node src/scripts/createRotaTables.js --apply    # full backup, then creates the three tables
```
**Order matters:** run it before starting the backend that has the rota. Safe to re-run.

## 6. Fees phase 1 (concessions, arrears, late fine, receipts, challan numbers)

**Why:** the complete fee office: concessions per student, unpaid challans carried forward as
arrears, a late fine, printed challan / receipt numbers, and voiding a payment instead of deleting it.

**Script:** `backend/src/scripts/addFeesPhase1.js`

Adds columns (existing rows keep their data):
- `fee_heads.frequency` ENUM('monthly','yearly') default 'monthly'
- `fee_challan_items`: `fee_head_id` may be empty; `kind` ENUM('fee','concession','arrears','fine') default 'fee'; `label`
- `fee_challans`: `challan_no` (unique; existing challans get CH-000123), status gains 'carried',
  `carried_to_challan_id` (FK, SET NULL), `fine_waived`
- `fee_payments`: `receipt_no` (unique; existing payments get RC-000123), `voided_at`, `voided_by` (FK users, SET NULL), `void_reason`

Creates tables `campus_fee_settings` and `student_concessions`.

**Steps** (backend stopped, from `backend/`):
```
node src/scripts/addFeesPhase1.js            # dry run, changes nothing
node src/scripts/addFeesPhase1.js --apply    # full backup into backend/backups/, then the changes
```
**Order matters:** the new backend reads these columns in every fee query, so run this before starting it.
Safe to re-run: done steps are skipped.

## 7. Finance: cash / bank accounts, ledger, expenses, payroll

**Why:** phases 2-4 of Accounts / finance: every rupee in or out is recorded per cash / bank account
(day book, balances), expenses with approval, payroll (salary structures, advances, monthly runs,
payslips), profit and loss and the Home dashboard.

**Script:** `backend/src/scripts/addFinance.js` (run AFTER step 6)

Creates the missing tables `finance_accounts`, `finance_transactions`, `expense_categories`, `expenses`,
`staff_salary_structures`, `staff_advances`, `payroll_runs`, `payslips`; adds `fee_payments.account_id`
(FK, SET NULL). Data: a "Cash in hand" account per campus (opening balance 0, set the real one in
Finance → Cash & bank), 15 usual expense categories, and fee payments already received are written into
the ledger (into that cash account).

**Steps** (backend stopped, from `backend/`):
```
node src/scripts/addFinance.js            # dry run, changes nothing
node src/scripts/addFinance.js --apply    # full backup into backend/backups/, then the changes
```
**Order matters:** run step 6 first, and both before starting the new backend. Safe to re-run.

## 8. Examination: exams, date sheets, award lists, marks, roll numbers, papers

**Why:** the Examination module (date sheets, roll numbers / admit cards, award lists, results and
DMCs, evaluation reports, question / model papers).

**Script:** `backend/src/scripts/addExams.js`

Creates the missing tables `exams`, `exam_papers`, `exam_award_lists`, `exam_marks`, `exam_candidates`,
`exam_paper_files`. No existing table or data is changed.

**Steps** (backend stopped, from `backend/`):
```
node src/scripts/addExams.js            # dry run, changes nothing
node src/scripts/addExams.js --apply    # full backup into backend/backups/, then the tables
```
Run it before starting the backend that has Examination (the exam pages need these tables). Safe to re-run.

## 9. Examination part 2: course articulation, question bank, paper making, entry tests

**Why:** chapters + exam syllabus (course articulation), the question bank and question papers built
in the system, and admission (entry) tests with applicants, marks, merit list and admission.

**Script:** `backend/src/scripts/addExamContent.js` (run AFTER step 8)

Creates the missing tables `course_chapters`, `exam_syllabi`, `question_bank`, `exam_question_papers`,
`entry_tests`, `entry_test_papers`, `entry_test_applicants`, `entry_test_marks`. No existing table or
data is changed.

**Steps** (backend stopped, from `backend/`):
```
node src/scripts/addExamContent.js            # dry run, changes nothing
node src/scripts/addExamContent.js --apply    # full backup into backend/backups/, then the tables
```
Safe to re-run.

## 10. Family challans (siblings) and checked answer sheets

**Why:** siblings can get one family challan; teachers attach each student's checked answer sheet
to the award list.

**Script:** `backend/src/scripts/addSiblingsAndAnswerSheets.js` (after steps 6 and 8)

Adds `fee_challans.family_no` (+ index `idx_fee_challan_family_no`) and `exam_marks.answer_sheet_url`,
`answer_sheet_public_id`, `answer_sheet_name`. No data is changed.

```
node src/scripts/addSiblingsAndAnswerSheets.js            # dry run
node src/scripts/addSiblingsAndAnswerSheets.js --apply    # backup, then the columns
```
(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 11. Sibling codes, date sheet rules, answer sheet numbers, matching questions

**Script:** `backend/src/scripts/addStep11.js` (after steps 8 and 9)

Adds `students.fee_family_code` (siblings joined / separated by hand), `exams.datesheet_rules`,
`exam_marks.answer_sheet_no`, and the question type `matching` to `question_bank.type`. No data changed.

```
node src/scripts/addStep11.js            # dry run
node src/scripts/addStep11.js --apply    # backup, then the changes
```
(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 12. Opening balances, bank accounts on challans, paper layout

**Script:** `backend/src/scripts/addStep12.js` (after steps 6, 7 and 9)

- Creates `fee_opening_balances` (old unpaid fee per student and session; added once to the next challan as "Previous dues").
- Adds `finance_accounts.on_challan` (bank accounts printed on fee challans); each campus's default bank account is marked.
- Adds `exam_question_papers.layout` (`together` | `separate`: objective and subjective on separate pages).

```
node src/scripts/addStep12.js            # dry run
node src/scripts/addStep12.js --apply    # backup, then the changes
```

## 13. Copy old Cloudinary files to this computer

**Script:** `backend/src/scripts/moveFilesToLocal.js` (any time; needs internet while it runs)

Uploads now go to `backend/src/public/uploads/` (served at `/uploads/...`). This copies files still on
Cloudinary (profile photos, campus titles / watermark / logos, homework files and hand-ins, expense
bills, exam papers, answer sheets, question pictures, applicant photos) and updates their URLs. A file
that cannot be downloaded is left on Cloudinary and reported; run again to retry.
A file Cloudinary answers **404** for was deleted there (its link was already broken): it can never be
copied. `node src/scripts/moveFilesToLocal.js --apply --clear-missing` removes those dead links.

```
node src/scripts/moveFilesToLocal.js            # dry run (lists the files)
node src/scripts/moveFilesToLocal.js --apply    # backup, then copy
```

## 14. Bank account stored on each fee challan

**Script:** `backend/src/scripts/addStep14.js` (after step 6)

Adds `fee_challans.bank_accounts` (TEXT, JSON copy of the bank account(s) printed on the challan,
chosen in Generate challans). Older challans stay NULL and print the campus's current challan bank.

```
node src/scripts/addStep14.js            # dry run
node src/scripts/addStep14.js --apply    # backup, then the column
```
(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 15. Lecture: course content, whiteboards, lecture log

**Script:** `backend/src/scripts/addLectureModule.js` (after step 9)

Creates `course_materials` (course PDFs per class + subject), `course_material_chapters` (page
ranges), `lecture_boards` + `lecture_board_pages` (saved whiteboard writing) and `lecture_logs`
(what was taught). No existing table changes. The PDFs are stored in
`backend/src/public/uploads/course-content/` (keep it in your backups). The frontend needs
`npm install` once (new package `pdfjs-dist`).

```
node src/scripts/addLectureModule.js            # dry run
node src/scripts/addLectureModule.js --apply    # backup, then the tables
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 16. Photos of students and staff; Lecture → Syllabus

**Script:** `backend/src/scripts/addStep16.js` (after step 9)

Adds `students.photo_url` / `photo_public_id` and `staff.photo_url` / `photo_public_id`
(VARCHAR, NULL = no photo). Creates `syllabus_plans` (one per campus + session + class + subject:
status draft | submitted | approved, office note, who submitted / approved) and
`syllabus_plan_items` (chapter or typed topic, details, from / to month, done date). No data is
changed. Photos are stored in `backend/src/public/uploads/photos/` (keep it in your backups). The
frontend needs `npm install` once (new package `@mediapipe/tasks-vision`, used to make photo
backgrounds white; it works offline).

```
node src/scripts/addStep16.js            # dry run
node src/scripts/addStep16.js --apply    # backup, then the columns and tables
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 17. Appearance saved per person

**Script:** `backend/src/scripts/addStep17.js`

Adds `users.appearance` (VARCHAR(120), JSON such as `{"theme":"light","style":"glass","palette":"kps"}`;
NULL = the default look). Each person's choice in Settings → Appearance is saved on their own
account and follows them to any computer. No existing data is changed.

```
node src/scripts/addStep17.js            # dry run
node src/scripts/addStep17.js --apply    # backup, then the column
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 18. Public website: announcements, gallery, page text

**Script:** `backend/src/scripts/addStep18.js`

Creates three new tables; no existing data is changed:
- `website_announcements`: notices on the website (title, message, optional button link, whole school
  or one campus, show from / until dates, important, shown or hidden, who wrote / changed it).
- `website_gallery_photos`: gallery pictures (album, caption, campus, home slideshow, shown or hidden,
  order). The picture files are kept in `backend/src/public/uploads/website/` (keep it in your backups).
- `website_content`: the page text written in Website → Page content (one row per section; a missing
  row means the built-in default text is shown).

```
node src/scripts/addStep18.js            # dry run
node src/scripts/addStep18.js --apply    # backup, then the tables
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 19. Cards & certificates: designs, issued cards

**Script:** `backend/src/scripts/addStep19.js`

Creates three new tables; no existing data is changed:
- `card_templates`: card / certificate designs (name, ID card / certificate / other, for students /
  staff / both, the design as JSON, put away flag; `campus_id` NULL = used by both campuses).
- `card_issues`: one issue of a design (title, issue date, valid until, issued / withdrawn with who and
  why) with a COPY of the design as it was when issued.
- `card_issue_items`: one card per person (student or staff member), its card number (unique, used by
  the QR check page `/verify/<number>`), the person's details as they were when issued, their own line,
  issued / withdrawn.

Pictures uploaded in the designer are kept in `backend/src/public/uploads/cards/` (keep it in your backups).

```
node src/scripts/addStep19.js            # dry run
node src/scripts/addStep19.js --apply    # backup, then the tables
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 20. Printout designs: admit card, result card, fee card, roll slip

**Script:** `backend/src/scripts/addStep20.js`

- `card_templates.kind` gets four more values: `admit_card`, `result_card`, `fee_card`, `roll_slip`
  (designs for printouts; they are never issued to people). Existing designs are not changed.
- New table `card_template_uses`: which design each campus prints for each printout (campus +
  printout unique; `template_id` NULL or no row = the page's built-in layout; a deleted or put-away
  design falls back to the built-in layout). Chosen in Cards & certificates → Printouts.

```
node src/scripts/addStep20.js            # dry run
node src/scripts/addStep20.js --apply    # backup, then the changes
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 21. Student fees (a student's own amount for a fee head)

**Script:** `backend/src/scripts/addStep21.js`

Creates one new table; no existing data is changed:
- `student_fee_items`: a student's own amount for one fee head in a session (Fees → Student fees),
  e.g. a different Transport charge per route. Challans generated afterwards use it instead of the
  class amount; 0 = that head is not charged to the student.

```
node src/scripts/addStep21.js            # dry run
node src/scripts/addStep21.js --apply    # backup, then the table
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 22. School exams: one exam for both campuses

**Script:** `backend/src/scripts/addStep22.js`

One new table and one new column; no existing data is changed:
- `school_exams` (session, name, created_by): an examination run for both campuses together
  (Examination → School exams (both campuses)).
- `exams.school_exam_id` (NULL = an ordinary campus exam; index + foreign key, ON DELETE SET NULL):
  links each campus's exam to the school exam. "Separate the campuses" sets it back to NULL.

```
node src/scripts/addStep22.js            # dry run
node src/scripts/addStep22.js --apply    # backup, then the table and the column
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
After deploying, the School Admin must sign in again to get the new "SchoolExam" permission.

## 23. Student and father email on the student record

**Script:** `backend/src/scripts/addStep23.js`

Two new columns; no existing data is changed:
- `students.email` and `students.father_email` (VARCHAR(150) NULL): contact emails, filled by the
  office (student form) or by the class in-charge (form master) on the class's Students tab.
  Not the student's sign-in account email.

```
node src/scripts/addStep23.js            # dry run
node src/scripts/addStep23.js --apply    # backup, then the columns
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 24. Special assignments and the quote of the day on assignment sheets

**Script:** `backend/src/scripts/addStep24.js`

No existing data is changed:
- `homeworks.type` gets a third kind `'special'` (ENUM homework | classwork | special): a special
  assignment with its own assigned and due date, given by the teacher besides the day's
  classwork and homework. Students hand it in like homework.
- new table `homework_day_quotes` (quote_date unique, quote, quote_no, set_by_user_id): ONE quote
  per day for both campuses, printed on every assignment sheet of that day.

```
node src/scripts/addStep24.js            # dry run
node src/scripts/addStep24.js --apply    # backup, then the column change and the table
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 25. The same role at more than one campus

**Script:** `backend/src/scripts/addStep25.js`

`user_role_campuses` had an extra UNIQUE key on (user_id, role_id), added long ago by Sequelize
for the many-to-many association. It allowed a person to hold a role at ONE campus only (giving
"Accountant" at the second campus failed). The key is dropped; the table's own key
`uq_user_role_campus` (user_id, role_id, campus_id) stays, so a role is still given once per campus.
No data is changed.

```
node src/scripts/addStep25.js            # dry run
node src/scripts/addStep25.js --apply    # backup, then the key is dropped
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
After deploying, everyone signs in once more (open sessions are moved to the new workspace by themselves).

## 26. Bank accounts for all campuses; SLO-based / exercise questions

**Script:** `backend/src/scripts/addStep26.js`

- `finance_accounts.campus_id` may be NULL: NULL = a bank account for ALL campuses (Cash & bank →
  "All campuses", added by Super Admin / School Admin). Every campus can use it (fee challans,
  payments, expenses, salaries); each ledger row still carries the campus the money belongs to.
- `question_bank.source` ENUM('slo','exercise') NULL and `question_bank.source_ref` VARCHAR(200):
  whether a question is SLO-based or from a book exercise, and which SLO / exercise. Questions
  written before stay NULL ("not said").

```
node src/scripts/addStep26.js            # dry run
node src/scripts/addStep26.js --apply    # backup, then the column changes
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 27. Student portal: notices and requests

**Script:** `backend/src/scripts/addStep27.js`

Two new tables, nothing existing changed:
- `portal_notices`: notices / alerts inside the portal (title, text, audience everyone | students |
  staff, one campus or every campus (`campus_id` NULL), optionally one class, from / until dates,
  important, published).
- `student_requests`: a student's leave application (from / to dates), complaint, or document
  request (birth certificate, bonafide, character certificate, duplicate SLC, other), with an
  optional photo / PDF, the office's status and reply.

```
node src/scripts/addStep27.js            # dry run
node src/scripts/addStep27.js --apply    # backup, then the two tables
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 28. Exam-only papers

**Script:** `backend/src/scripts/addStep28.js`

`subjects.exam_only` TINYINT(1) NOT NULL DEFAULT 0. A paper typed on an exam date sheet ("Or type a
paper": Viva, English Grammar…) is saved as an exam-only subject: it works in the date sheet, award
lists, results and DMCs, but never shows in the Subjects list or the timetable (the timetable also
refuses it). Existing subjects stay normal school subjects.

```
node src/scripts/addStep28.js            # dry run
node src/scripts/addStep28.js --apply    # backup, then the column
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 29. A personal to-do list

**Script:** `backend/src/scripts/addStep29.js`

New table `todo_items` (user_id, title, note, due_date, done_at): each person's own tasks on
Notices & requests → To do, private to the account. Nothing existing is changed.

```
node src/scripts/addStep29.js            # dry run
node src/scripts/addStep29.js --apply    # backup, then the table
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 30. The library and the Librarian role

**Script:** `backend/src/scripts/addStep30.js`

- `roles`: new campus role `LIBRARIAN` (Librarian).
- `library_books` (titles of a campus library), `library_copies` (each physical copy; accession no
  unique per campus; status available | issued | lost | damaged | withdrawn), `library_loans`
  (books lent to students / staff: issued / due / returned, renewals, fine + its status none |
  unpaid | paid | waived, the cash-book row of a paid fine), `library_settings` (per campus: loan
  days and book limits for students / staff, fine per day, grace days, renewals).

```
node src/scripts/addStep30.js            # dry run
node src/scripts/addStep30.js --apply    # backup, then the role and the tables
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 31. A student who leaves is marked, never deleted

**Script:** `backend/src/scripts/addStep31.js`

- `enrollments`: new columns `left_on` (DATE), `status_reason` (VARCHAR 255), `status_changed_by`,
  `status_changed_at`: the date, reason and who marked an enrollment Left school (withdrawn) /
  Transferred. Existing rows are not changed. The Enrollments page now marks a leaving student
  instead of deleting the enrollment; delete is only allowed for a wrong entry with no records.

```
node src/scripts/addStep31.js            # dry run
node src/scripts/addStep31.js --apply    # backup, then the columns
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 32. Marks sheet: Objective / Subjective marks and the overall result

**Script:** `backend/src/scripts/addStep32.js`

- `exam_papers.obj_marks`: the Objective / Oral part of a paper's total (the rest is Subjective;
  NULL = all subjective, as before).
- `exam_marks.obj_obtained`, `exam_marks.subj_obtained`: the two parts a student got (`marks`
  stays the total, so results work as before).
- `exams.overall_policy` (JSON): how the overall result of the session is worked out on the
  result card (this exam only, all exams added, or weighted). NULL = this exam only.

```
node src/scripts/addStep32.js            # dry run
node src/scripts/addStep32.js --apply    # backup, then the columns
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 33. Subjects: used for timetable / exams / both, and split exam papers

**Script:** `backend/src/scripts/addStep33.js`

- `subjects.used_for` ('both' | 'timetable' | 'exam') replaces `subjects.exam_only` (dropped).
  Filled from the data: exam_only = 1 -> exam; Drill / Break / Recess / Assembly / Lunch ->
  timetable; on a date sheet but in no timetable slot -> exam; the rest -> both. The dry run lists them.
- `subjects.parent_subject_id` (FK to subjects, ON DELETE SET NULL): an exam paper split from a
  subject (English Grammar from English Textbook); the parent's teacher enters its marks. Nothing
  is linked by the script: link the parts on the Subjects page (Split / Edit).
- Step 28 no longer adds `exam_only` back once this step is in place.

```
node src/scripts/addStep33.js            # dry run
node src/scripts/addStep33.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 34. Fee clearance (the accounts office closes a student's fee account before the SLC)

**Script:** `backend/src/scripts/addStep34.js`

- New table `fee_clearances`: student, campus, the enrollment it was closed on, status
  ('closed' | 'reopened'), note, total paid and the last month billed when closed, who / when
  closed, who / when / why reopened. Nothing existing is changed.
- After this step a school leaving certificate is refused until the student's fee account is
  closed (Fees → Clearance), and a closed account gets no new challans.

```
node src/scripts/addStep34.js            # dry run
node src/scripts/addStep34.js --apply    # backup, then the new table
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 35. More printouts and the school's own documents (Cards & certificates → Printouts)

**Script:** `backend/src/scripts/addStep35.js`

- `card_templates.kind` gets more values: `document` (a form / letter / slip the school adds
  and designs on the Printouts tab and prints for chosen students or staff) and the new printouts
  `fee_challan`, `fee_receipt`, `payslip`, `clearance_slip`, `answer_cover`, `date_sheet`.
- `card_template_uses.purpose` gets the same six printouts (which design each one uses at a
  campus). Existing templates and choices are not touched.

```
node src/scripts/addStep35.js            # dry run
node src/scripts/addStep35.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.

## 36. Website announcements also go to the portal accounts

**Script:** `backend/src/scripts/addStep36.js`

- `website_announcements.portal_notice_id` (INT UNSIGNED NULL, FK `portal_notices.id` ON DELETE SET
  NULL): the portal notice made from an announcement for everyone / students / staff ("Also show
  in the school portal"). NULL = only on the website. Existing announcements are not changed.

```
node src/scripts/addStep36.js            # dry run
node src/scripts/addStep36.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Must run before the backend with this change starts (the website pages read the new column).

## 37. Exam paper postponement

**Script:** `backend/src/scripts/addStep37.js`

- `exam_papers.postponed_from` (DATE NULL): the paper's ORIGINAL date once it is postponed (kept on a
  second postponement); `postpone_reason` (VARCHAR 255 NULL); `postponed_at` (DATETIME NULL).
  Existing papers are not changed (NULL = never postponed).

```
node src/scripts/addStep37.js            # dry run
node src/scripts/addStep37.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Must run before the backend with this change starts (every exam paper query reads the new columns).

## 38. Examination: left-out students, exam fines, class tests / quizzes, sitting plan, extra sheets, paper-making access

**Script:** `backend/src/scripts/addStep38.js`

- New tables (nothing existing is changed):
  - `exam_exclusions`: a student, a section or a whole class left out of one exam (reason, who, when).
  - `exam_fines`: fines recorded for an exam (absent, late, admit card, misconduct, answer sheet, other):
    amount, unpaid / paid / waived, the cash book row when paid (`txn_id`), who waived it and why.
  - `class_tests` + `class_test_marks`: teachers' class tests and quizzes (outside the exams) and their marks.
  - `exam_rooms` + `exam_seats`: the campus's exam rooms (rows × desks × seats per desk) and each
    student's seat for an exam (one seat per student, one student per seat).
  - `exam_paper_makers`: teachers the exam office has opened paper making to (one exam, or every exam).
- `exam_marks`: two new columns `extra_sheets` (TINYINT UNSIGNED NULL, the number of extra / continuation
  sheets) and `extra_sheet_files` (TEXT NULL, the uploaded extra sheets as JSON).

```
node src/scripts/addStep38.js            # dry run
node src/scripts/addStep38.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Must run before the backend with this change starts (every award list query reads the new `exam_marks` columns).
After deploying, teachers and the School Admin sign in again (or reload the page) so the new rights show.

## 39. Subject papers: exam papers of a subject per class level, who enters their marks

**Script:** `backend/src/scripts/addStep39.js`

- New tables (nothing existing is changed):
  - `subject_level_papers` (subject_id, level, paper_subject_id, sort_order, updated_by; unique
    (subject_id, level, paper_subject_id)): the exam papers of a timetable subject in one class level,
    both campuses (English in 3rd = English Textbook, English Grammar, English Oral). No rows = one paper,
    the subject itself.
  - `exam_paper_teachers` (campus_id, section_id, subject_id, staff_id NULL = exam office, set_by; unique
    (section_id, subject_id)): who enters a paper's marks in a section. No row = the subject's timetable teacher.
- Drops `subject_markers` (the first version of this step, 20 Dec 2026) when it is empty; kept otherwise.

```
node src/scripts/addStep39.js            # dry run
node src/scripts/addStep39.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Must run before the backend with this change starts (the date sheet and every award list / exam teacher check read the tables).
Applied on the development database `edusphere` on 20 Dec 2026 (backup `edusphere-full-before-step39-2026-12-20T17-32-51-749Z.sql`).

## 40. Award list: numbers of the extra answer sheets

**Script:** `backend/src/scripts/addStep40.js`

- `exam_marks`: new column `extra_sheet_nos` (TEXT NULL, JSON list of strings) after `extra_sheet_files`: the
  numbers of the extra (continuation) sheets a student was given in the hall, typed on the award list.
  `extra_sheets` stays (= how many: the numbers, or the checked copies when more). Nothing else changes.

```
node src/scripts/addStep40.js            # dry run
node src/scripts/addStep40.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Must run before the backend with this change starts (every award list query reads the column).
Applied on the development database `edusphere` on 20 Dec 2026 (backup `edusphere-full-before-step40-2026-12-20T17-46-05-025Z.sql`).

## 41. Printouts: ready-made designs are the default

**Script:** `backend/src/scripts/addStep41.js` (data only, no table change)

- From now on a printout with nothing chosen (no `card_template_uses` row) prints its READY-MADE design from
  Cards & certificates; a row with `template_id` NULL means "the old built-in layout, chosen on purpose".
- Removes the old `card_template_uses` rows with `template_id` NULL (they meant "nothing chosen" before), so
  those printouts use the ready-made designs too. Rows with a design are kept.

```
node src/scripts/addStep41.js            # dry run (lists the rows)
node src/scripts/addStep41.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Run it with this change deployed (before: the old built-in layout stays for those printouts).
Applied on the development database `edusphere` on 20 Dec 2026 (backup `edusphere-full-before-step41-2026-12-20T17-58-08-805Z.sql`;
Male Campus result_card and roll_slip went to the ready-made design).

## 42. Exams: written / oral papers, superintendent, deputy and hall supervisors

**Script:** `backend/src/scripts/addStep42.js`

- `exam_papers.paper_mode` ENUM('written','oral') NOT NULL DEFAULT 'written': an oral paper has no answer
  sheets, and its class needs no seat in the sitting plan that day. Existing papers stay 'written'.
- New table `exam_duties` (exam_id, role superintendent | deputy | supervisor, duty_date, room_id, staff_id,
  set_by): the superintendent and deputy superintendent of an exam (duty_date and room_id NULL) and the
  supervisors of each hall (exam room) per paper day. The supervisor on duty writes the answer sheet and
  continuation sheet numbers of the students seated in that hall.

```
node src/scripts/addStep42.js            # dry run
node src/scripts/addStep42.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Must run before the backend with this change starts (every exam paper query reads the column).
Applied on the development database `edusphere` on 21 Dec 2026 (backup `edusphere-full-before-step42-2026-12-21T14-19-10-337Z.sql`).

## 43. Exams: the ongoing annual exam counts every student present

**Script:** `backend/src/scripts/addStep43.js`

- `exams.attendance_from_register` TINYINT(1) NOT NULL DEFAULT 1: every exam (and every new one) takes the
  paper-day attendance from the daily register (step 40 rule).
- The Dec 2026 annual exam (exams not published that start between 14 and 23 Dec 2026; or `--exams=1,2`) gets 0:
  every student counts present on the award list, the Exam hall page and the exam attendance page; Absent /
  Exempt can still be marked by hand on the award list (user's request: "just for this exam which is ongoing").

```
node src/scripts/addStep43.js            # dry run (lists the exams)
node src/scripts/addStep43.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Must run before the backend with this change starts (every exam query reads the column).
Applied on the development database `edusphere` on 21 Dec 2026 (backup `edusphere-full-before-step43-2026-12-21T14-26-25-912Z.sql`;
exams #1 Male Campus and #2 Female Campus Annual Examination).

## 44. Students: the student's own phone number

**Script:** `backend/src/scripts/addStep44.js`

- `students.phone` VARCHAR(20) NULL: the student's own phone, on the Personal tab of the student form (next to
  Student Email), the profile card and the class in-charge's edit. Parents / guardians stay in `student_contacts`
  (Contacts tab: Relation, Guardian Name, Guardian Phone).

```
node src/scripts/addStep44.js            # dry run
node src/scripts/addStep44.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Must run before the backend with this change starts (every student query reads the column).
Applied on the development database `edusphere` on 21 Dec 2026 (backup `edusphere-full-before-step44-2026-12-21T14-42-26-894Z.sql`).

## 45. Sitting plan per paper day (shuffle the seats day by day)

**Script:** `backend/src/scripts/addStep45.js`

- `exam_seats.plan_day` VARCHAR(10) NOT NULL DEFAULT 'all': 'all' = the whole-exam plan (every seat made
  before), 'YYYY-MM-DD' = that paper day's own plan. A day without its own plan uses the whole-exam plan.
- Unique keys now include `plan_day` (`uq_exam_day_seat_student`, `uq_exam_day_seat_place`); the old keys
  `uq_exam_seat_student` / `uq_exam_seat_place` are dropped after the new ones are added.

```
node src/scripts/addStep45.js            # dry run
node src/scripts/addStep45.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Must run before the backend with this change starts (every sitting plan query reads the column).
Applied on the development database `edusphere` on 21 Dec 2026 (backup `edusphere-full-before-step45-2026-12-21T18-09-54-464Z.sql`).

## 46. Subjects: exam and timetable subjects kept apart (data clean-up)

**Script:** `backend/src/scripts/addStep46.js` (data only, no new column)

- Merges duplicate exam subjects into the name that stays: `G.Viva` → `General Viva`, `Islamiat` (exam-only
  copy) → `Islamyat`. Date sheet papers (`exam_papers`) and who-enters-the-marks rows (`exam_paper_teachers`)
  move to the kept subject, then the old subject is deleted. Refused when a class would get the same paper
  twice, or when another table points at the old subject.
- Deletes subjects marked "timetable + exams" that are used nowhere: `Maths`, `Nzira`, `Urdu B`.
- Subjects are found by name; missing ones are skipped.

```
node src/scripts/addStep46.js            # dry run
node src/scripts/addStep46.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Applied on the development database `edusphere` on 22 Dec 2026 (backup `edusphere-full-before-step46-2026-12-22T16-38-07-922Z.sql`).

## 47. Fees: permanent (sibling) and temporary concessions

**Script:** `backend/src/scripts/addStep47.js`

- `student_concessions.duration` ENUM('permanent','temporary') NOT NULL DEFAULT 'permanent': permanent = the
  sibling concession (stays from session to session until switched off); temporary = given by hand for some months.
- `student_concessions.student_id` (NOT NULL, FK students, index `idx_concession_student`), filled from the
  enrollment of every existing row: a concession now follows the student, not one enrollment.
- `student_concessions.from_month` / `to_month` DATE NULL (first day of the first / last month of a temporary one).
- `student_concessions.kind` gains `'medical'` (medical leave).
- Existing rows (all sibling) become permanent; none is switched off (those that fail the new CNIC + father name
  check show "Not verified" and keep applying).

```
node src/scripts/addStep47.js            # dry run
node src/scripts/addStep47.js --apply    # backup, then the change
```

(or everything at once: `npm run db:migrate`, then `npm run db:migrate:apply`). Safe to re-run.
Must run before the backend with this change starts (the concessions list and challan generation read the new columns).
Applied on the development database `edusphere` on 24 Dec 2026 (backup `edusphere-full-before-step47-2026-12-24T18-57-14-178Z.sql`).

## 48. Exam fines on the fee card

**Script:** `backend/src/scripts/addStep48.js`

- `exam_fines.on_fee_card` TINYINT(1) NOT NULL DEFAULT 0: the fine prints on the student's fee card.

Must run before the backend with this change starts (fee cards and exam fines read the column). Dry run by default,
`--apply` backs up first. Safe to re-run.
Applied on the development database `edusphere` on 25 Dec 2026 (backup `edusphere-full-before-step48-2026-12-24T19-02-38-345Z.sql`).

## 49. Six student records without an enrollment removed (data only)

**Script:** `backend/src/scripts/addStep49.js`

- Removes 1738-1 ASAD ULLAH, 1760-1 AWAIS KHAN, 1661-0 MUHAMMAD HASHAM, 106-n ANABIA GUL, 1680-1 HINA KHAN and
  026-n AL ANUD with their parent contacts and register entries (the school enters them again).
- Matched by GR No + name + father name. Skipped when the student has an enrollment, a login or any other record.

Dry run by default, `--apply` backs up first. Safe to re-run.
Applied on the development database `edusphere` on 25 Dec 2026 (backup `edusphere-full-before-step49-2026-12-24T19-02-39-873Z.sql`).

## 50. Two enrolled student records removed (data only, run by hand)

**Script:** `backend/src/scripts/addStep50.js` (NOT in `npm run db:migrate`: it deletes enrolled students)

- Removes 1680-n HINA KHAN and 1065-N ANABIA GUL (Female Campus) with their enrollment, unpaid December challans
  (CH-000377, CH-000348), attendance, contacts and register entry; the school enters them again.
- Matched by GR No + name + father name + the day the record was added, so a re-entered student never matches.
  Stops on a payment, a login or any other record.

Dry run by default, `--apply` backs up first.
Applied on the development database `edusphere` on 25 Dec 2026 (backup `edusphere-full-before-step50-2026-12-24T19-20-33-245Z.sql`).

## 51. Misspelt duplicate subject "C. Scinece" removed (data only)

**Script:** `backend/src/scripts/addStep51.js` (in `npm run db:migrate`)

- Removes the subject "C. Scinece" (a typing mistake; the real subject is Computer Science, used in the 8th class
  timetable and date sheet). Only when it is used nowhere (same check as Delete on the Subjects page), else kept.

Dry run by default, `--apply` backs up first. Safe to re-run.
Applied on the development database `edusphere` on 25 Dec 2026 (backup `edusphere-full-before-step51-2026-12-25T09-04-18-725Z.sql`).

## 52. Digital signatures on DMCs and certificates (new tables)

**Script:** `backend/src/scripts/addStep52.js` (in `npm run db:migrate`)

- New table `user_signatures`: the signature of a Principal / Controller of Examinations (Settings → My signature),
  a PNG kept in the database (never a public file).
- New table `doc_signatures`: who signed the DMCs of a class (exam + class) or an issue of certificates, when, a copy
  of the signature picture and a SHA-256 fingerprint of what was signed. Cancelled (voided_at / by / reason), never
  deleted.
- New table `dmc_codes`: the check number of each signed DMC (printed with a QR code, opened on `/verify/<code>`)
  and the result as it was signed.
- Nothing existing is changed.

Dry run by default, `--apply` backs up first. Safe to re-run.
Applied on the development database `edusphere` on 25 Dec 2026 (backup `edusphere-full-before-step52-2026-12-25T11-26-04-513Z.sql`).

## 53. School stamp next to the Principal's digital signature (new table + column)

**Script:** `backend/src/scripts/addStep53.js` (in `npm run db:migrate`, after step 52)

- New table `campus_stamps`: the school stamp of each campus (PNG in the database), uploaded by the Super Admin
  in Settings → Campus settings (School stamp).
- `doc_signatures.stamp` (MEDIUMTEXT NULL): a copy of the stamp on what the Principal signed.
- Nothing existing is changed.

Dry run by default, `--apply` backs up first. Safe to re-run.
Applied on the development database `edusphere` on 25 Dec 2026 (backup `edusphere-full-before-step53-2026-12-25T11-28-20-022Z.sql`).

## 54. DMCs signed by the form master + Controller, issued after approval (new table + columns)

**Script:** `backend/src/scripts/addStep54.js` (in `npm run db:migrate`, after steps 52 and 53)

- `doc_signatures.section_id` (INT NULL, FK sections): the section a form master signed the DMCs for (NULL = the
  whole class, the Controller of Examinations).
- `doc_signatures.applied_by` (INT NULL, FK users): the Super Admin who put someone's saved signature on a line
  (NULL = signed by the signer themselves).
- New table `dmc_issues` (one row per exam + class): Issue by the Controller -> approval by the Campus Admin,
  Principal or Super Admin (pending / issued / returned / withdrawn, who / when / note). Students see their result
  and DMC only once their class is issued.
- DMC signatures of the step-52 layout on the Principal line (if any) are cancelled: DMCs are now signed by the
  form master of each section + the Controller.

Dry run by default, `--apply` backs up first. Safe to re-run.
Applied on the development database `edusphere` on 25 Dec 2026 (backup `edusphere-full-before-step54-2026-12-25T15-37-22-113Z.sql`; nothing to cancel).

## 55. One-time fee heads (fines) (enum value + column + data)

**Script:** `backend/src/scripts/addStep55.js` (in `npm run db:migrate`)

- `fee_heads.frequency` ENUM gets `'once'` = one time: charged on the next challan only, never brought again on
  later challans.
- `student_fee_items.charged_challan_id` (INT NULL, FK fee_challans, ON DELETE SET NULL): the challan that charged a
  student's one-time amount (NULL = still to be charged). Cancelling that challan sets it back to NULL; saving the
  student's amount again (a new fine) also sets it back to NULL.
- Every fee head of the Fines category becomes `'once'` (fines are always one time from now on; the app keeps it so).

Must run before the new code is deployed (the models read the new column). Dry run by default, `--apply` backs up
first. Safe to re-run.
Applied on the development database `edusphere` on 26 Dec 2026 (backup `edusphere-full-before-step55-2026-12-25T19-17-23-812Z.sql`; 8 Fines heads changed, none had been charged).

## 56. Pass percentage per exam paper (column + data)

**Script:** `backend/src/scripts/addStep56.js` (in `npm run db:migrate`)

- `exam_papers.pass_percent` (DECIMAL(5,2) NULL): the paper's own pass % on the date sheet (NULL = the exam's pass %).
  Pass marks = that % of the paper's total, rounded up to whole marks (the same rule as before).
- Papers that had their own pass marks get them as a percentage (60 of 100 -> 60%) and `pass_marks` is emptied
  (no longer written; the code still reads it for a paper without a pass %).

Must run before the new code is deployed (the model reads the new column). Dry run by default, `--apply` backs up
first. Safe to re-run.
Applied on the development database `edusphere` on 26 Dec 2026 (backup `edusphere-full-before-step56-2026-12-26T08-37-27-976Z.sql`; 7 papers of exam 2 had 60 of 100 -> 60%, pass marks unchanged).

## 57. Continuation sheets: Double (4 pages) or Single (2 pages) (column)

**Script:** `backend/src/scripts/addStep57.js` (in `npm run db:migrate`)

- `exam_marks.extra_sheet_singles` (TEXT NULL, JSON list): the continuation sheet numbers that are SINGLE sheets
  (2 pages). Every other continuation sheet number is a double sheet (4 pages), so the numbers entered before count as
  double until changed on the Exam hall page.
- The checked answer copy is now ONE file (answer sheet 4 pages + 4 per double + 2 per single continuation sheet);
  the upload is refused when pages are missing or more than entered. Backend needs `npm install` (new package
  `pdf-lib`, counts the PDF's pages).

Must run before the new code is deployed (the model reads the new column). Dry run by default, `--apply` backs up
first. Safe to re-run.
Applied on the development database `edusphere` on 26 Dec 2026 (backup `edusphere-full-before-step57-2026-12-26T08-46-56-598Z.sql`; 108 student papers already had continuation sheet numbers: they count as Double).

## 58. Leaving certificates print the real date of leaving (data, card templates)

**Script:** `backend/src/scripts/addStep58.js` (in `npm run db:migrate`)

- Saved leaving certificate designs (kind certificate, name "leaving" / SLC) that print `{issue_date}` right after the
  "Date of leaving" label get `{leaving_date}` there instead (the day the student was marked Left school /
  Transferred; the issue date when the certificate is issued before that). Nothing else in the design changes;
  certificates already issued keep the copy they were issued with.

Dry run by default, `--apply` backs up first. Safe to re-run (no code depends on it running first).
Applied on the development database `edusphere` on 26 Dec 2026 (templates 7 (Female) and 20 (Male)).

## 59. Timetable print settings and temporary timetables (schema)

**Script:** `backend/src/scripts/addStep59.js` (in `npm run db:migrate`)

- `campuses.timetable_print` (TEXT NULL, JSON): the date the timetable is in force from, the list of designations
  (Principal, Controller of Examinations, Section In-charge, Director, Librarian, Chief Proctor, Accountant…) and per
  print (class-wise, teacher-wise, subject-wise, rota sheet) the header picture and who signs (the first line of the
  footer). NULL = the campus's old header choice and the footer as typed.
- `timetable_periods.temp_id` and `timetable_slots.temp_id` (INT UNSIGNED NOT NULL DEFAULT 0): 0 = the normal
  timetable, else the temporary timetable the row belongs to. The unique key `uq_campus_period` (campus, period
  number) becomes `uq_campus_temp_period` (campus, temp_id, period number); index `idx_slot_temp`.
- New tables `timetable_temps` (campus, session, title, reason, status draft | issued, created / issued by + at) and
  `timetable_temp_days` (temp, campus, date; unique temp + date).

Must run before the new code is deployed (every timetable query reads `temp_id`). Dry run by default, `--apply`
backs up first. Safe to re-run. Existing periods and slots get temp_id 0 = the normal timetable, nothing else changes.
Applied on the development database `edusphere` on 26 Dec 2026 (backup `edusphere-full-before-step59-2026-12-26T09-48-05-914Z.sql`).

## 60. Promotion after the final exam (schema)

**Script:** `backend/src/scripts/addStep60.js` (in `npm run db:migrate`)

- `enrollments.status` ENUM gains `passed_out` (a student of the school's last class who passed the final exam; counted as a
  leaver like Left school / Transferred: fee clearance, SLC, the "Students who left" report) and `completed` (moved on to the
  next session by Promotion: the record of the old session; its marks, DMCs and fees keep working. A student has ONE active
  enrollment at a time).
- New table `promotions` (campus, from / to session, exam, student, `from_enrollment_id` UNIQUE, `to_enrollment_id`, percent,
  policy percent, outcome promoted | stayed | passed_out, changed reason re_exam | affidavit | other + note, changed by / at,
  created by). One row per student per promotion; the new session's enrollment is `to_enrollment_id`.

Dry run by default, `--apply` backs up first. Safe to re-run. Nothing else changes.
Applied on the development database `edusphere` on 27 Dec 2026 (backups `edusphere-full-before-step60-2026-12-27T06-48-40-827Z.sql`,
then `edusphere-full-before-step60-2026-12-27T07-38-31-957Z.sql` for `completed`).

## 61. PRO role (Public Relations Officer)

**Script:** `backend/src/scripts/addStep61.js` (in `npm run db:migrate`)

- `roles`: a new campus role `PRO` (label "PRO"). Rights in `casl/roles/pro.abilities.js`: reads every record of the campus's
  students (profile, attendance, homework, fees, exams, entry tests, promotion, students' requests), changes nothing,
  nothing about staff. Given per campus or at both campuses in the account popup.

Dry run by default, `--apply` backs up first. Safe to re-run. Nothing else changes.
Applied on the development database `edusphere` on 27 Dec 2026 (backup `edusphere-full-before-step61-2026-12-27T11-49-58-332Z.sql`).

## 62. Discipline and the Chief Proctor role

**Script:** `backend/src/scripts/addStep62.js` (in `npm run db:migrate`)

- `roles`: a new campus role `CHIEF_PROCTOR` ("Chief Proctor"): a teacher (keeps the Teacher role) who also keeps the rules,
  adds disciplinary records and closes the discipline account of a leaving student.
- New table `discipline_rules` (campus, title, body, sort order, shown, created / updated by).
- New table `discipline_records` (campus, kind student | staff, student / enrollment / staff, incident date, category, title,
  details, action taken, rule, optional file `uploads/discipline`, created by). Only the Super Admin deletes one.
- New table `discipline_clearances` (campus, student, enrollment, status closed | reopened, note, records count, closed / reopened
  by + at, reopen reason). The SLC needs a closed discipline account (cards `createIssue`, "Students who left" report).

Dry run by default, `--apply` backs up first. Safe to re-run. Nothing existing changes, but from now on every leaving
certificate also needs the Chief Proctor's discipline clearance (the check is skipped while the tables do not exist).
Applied on the development database `edusphere` on 27 Dec 2026 (backup `edusphere-full-before-step62-2026-12-27T12-24-45-959Z.sql`).

## 63. Activity log and saved report looks

**Script:** `backend/src/scripts/addStep63.js` (in `npm run db:migrate`)

- New table `activity_logs`: one row per sign-in (failed ones too, the password never stored) and per request that changed
  something (add / change / delete): who (user, username, name, roles with campus), campus, method, path, route, module,
  answer status, message, IP, browser, time taken, and the changes (`changes` JSON: table, row, field old → new; passwords /
  tokens written as •••). Read on Settings → Activity log (Super Admin, School Admin). Logging is skipped while the table
  does not exist.
- New table `report_looks` (report key unique, settings JSON: header, footer, printed-on, page numbers, paper, page,
  size, margins; updated by): the default look of a report in the print / export window, saved by Super Admin / School
  Admin.

Dry run by default, `--apply` backs up first. Safe to re-run. Nothing existing changes.
Applied on the development database `edusphere` on 27 Dec 2026 (two runs, a backup before each).

## 64. Exam pass policy and result declaration date

```
node backend/src/scripts/addStep64.js            # dry run
node backend/src/scripts/addStep64.js --apply    # backup, then the changes
```

- `exams.pass_policy` ENUM('paper','aggregate') NOT NULL DEFAULT 'paper': single paper policy (pass
  every paper, the rule so far) or aggregate marks policy (the total % reaches the exam's pass %).
- `exams.result_declare_on` DATE NULL: the result declaration date set with the exam, printed on the
  DMC as "Result declared on" (empty = the day the results were published).
- Existing exams keep the single paper rule. Safe to re-run. In `npm run db:migrate`.
- Applied on dev `edusphere` on 28 Dec 2026 (backup `edusphere-full-before-step64-2026-12-28T17-05-15-056Z.sql`).

## 65. Paper weightage: attendance and class performance marks inside a paper

```
node backend/src/scripts/addStep65.js            # dry run
node backend/src/scripts/addStep65.js --apply    # backup, then the changes
```

- `exam_papers.attendance_marks`, `exam_papers.performance_marks` DECIMAL(6,2) NULL: the part of the
  paper's total given for attendance (worked out from the daily register) and for class performance;
  the written / oral part is the rest. NULL = not used (every paper made before).
- `exam_marks.attendance_obtained`, `exam_marks.performance_obtained` DECIMAL(6,2) NULL: a student's
  marks of those parts (`exam_marks.marks` stays the whole paper, every part added).
- Existing papers and marks are not changed. Safe to re-run. In `npm run db:migrate`.
- Applied on dev `edusphere` on 30 Dec 2026 (backup `edusphere-full-before-step65-2026-12-30T14-10-33-763Z.sql`).

## 66. Signing per campus and document: Manual or Digital

```
node backend/src/scripts/addStep66.js            # dry run
node backend/src/scripts/addStep66.js --apply    # backup, then the change
```

- `campuses.signing_modes` TEXT NULL: JSON { dmc, certificate, exam_papers, fee_papers }, each
  'manual' (the lines print empty, signed by hand) or 'digital' (the saved signatures and the school
  stamp print by themselves). NULL = every document Manual. Set in Settings → Campus settings → Signatures.
- Read with plain SQL (not on the Campus model), so the app keeps working before the step is run.
- The old click-to-sign rows (`doc_signatures`, `dmc_issues`) are kept as history and no longer
  printed; students now see a result when it is published (no Issue / Approve step).
- Safe to re-run. In `npm run db:migrate`.
- Applied on dev `edusphere` on 30 Dec 2026 (backup `edusphere-full-before-step66-2026-12-30T14-52-43-021Z.sql`).

## 67. Separate challans per group (Transport, Examination, Fines …)

```
node backend/src/scripts/addStep67.js            # dry run
node backend/src/scripts/addStep67.js --apply    # backup, then the change
```

- `fee_heads.challan_group` VARCHAR(40) NULL: the challan a fee head is billed on (Fee heads →
  "Printed on"). NULL = the main fee challan; a name (Transport, Examination …) = its own challan.
- `fee_challans.challan_group` VARCHAR(40) NOT NULL DEFAULT '': '' = the main fee challan (every
  challan made before this step), else the group's own challan.
- The unique key `uq_challan_enrollment_period` becomes (enrollment_id, session_id, month, year,
  challan_group): one challan per student, month AND group.
- **Run BEFORE starting the new backend**: the FeeChallan / FeeHead models read the new columns.
- Nothing changes for a campus until a fee head is given a group: every challan stays on the main one.
- Safe to re-run. In `npm run db:migrate`.
- Applied on dev `edusphere` on 30 Dec 2026 (backup `edusphere-full-before-step67-2026-12-30T15-12-45-107Z.sql`)
  and on the scratch copy `edusphere_scratch` (tests).

## 68. Signature boxes in saved designs (digital signatures)

- `node src/scripts/addStep68.js` (dry run) / `--apply` (full backup first). Data only, no new column.
- A Digital signature (step 66) prints only where a design has a signature picture (`{sign_form_master}`,
  `{sign_exam_controller}`, `{sign_principal}`, `{sign_accountant}`, `{sign_received_by}`, `{stamp}`). Designs saved
  before step 66 had only the line + label, so saved signatures never printed on them (Male Campus DMC, template 12).
- Each labelled signature line ("Form master", "Controller of Examinations", "Principal", "Accountant" …) of a saved
  design of a signed kind that has no picture gets one just above the line (10 mm, smaller when tight), "Principal"
  also the stamp; a DMC with Form master + Controller lines but no Principal gets a Principal line in the middle.
  Nothing is added where it would cover another text / table / picture: those lines are listed to add by hand.
  In Manual mode the boxes print nothing.
- Safe to re-run. In `npm run db:migrate`.
- Applied on dev `edusphere` on 31 Dec 2026 (backup `edusphere-full-before-step68-2026-12-31T15-25-44-223Z.sql`):
  templates 1, 4, 5, 7, 10, 11, 12. Left for the designer: admit cards 2, 3, 10 (Controller line), fee card 8 (Accounts office).

## 69. Challans printed combined or individual (slip per category)

`node src/scripts/addStep69.js` (dry run), then `node src/scripts/addStep69.js --apply` (takes a backup first).

- Adds `fee_payments.challan_part VARCHAR(20) NULL` (the slip a payment was made for: fees | facilities | fines; NULL = the whole challan).
- Clears `fee_heads.challan_group` (the "Printed on" setting is no longer in Fee setup): Generate challans makes one challan per student again, and the print splits it.
- Safe to run again (the column is only added when missing).

## 70. Categories for the school's own documents

`node src/scripts/addStep70.js` (dry run), then `node src/scripts/addStep70.js --apply` (takes a backup first).

- Adds `card_templates.category VARCHAR(60) NULL`: the heading a document is listed under on Cards & certificates → Printouts ("Letters", "Forms" …). NULL = no category.
- Safe to run again.

## 71. No page count on answer copies for the current exam only

`node src/scripts/addStep71.js` (dry run), then `node src/scripts/addStep71.js --apply` (takes a backup first).

- Adds `exams.check_sheet_pages TINYINT(1) NOT NULL DEFAULT 1` (1 = a checked answer copy must have exactly the pages of the answer sheet + continuation sheets, as before).
- Sets it to 0 for the Dec 2026 Annual Examination at both campuses (the exams step 43 marked `attendance_from_register = 0`): their copies are taken without counting pages. Every other and every new exam keeps the check.
- Safe to run again.


## 72. Students who move to another campus at promotion

`node src/scripts/addStep72.js` (dry run), then `node src/scripts/addStep72.js --apply` (takes a backup first).

- Adds `campuses.promotion_move TEXT NULL`: JSON {toCampusId, who boys | girls | all, level null | class level}. The Female Campus's boys go to the Male Campus when they reach its lowest class (level null = automatic: the other campus's lowest class). Set on the Promotion page ("Moving to another campus"). NULL = nobody moves (as before).
- Safe to run again.

## 73. Students wrongly put into the next session at promotion go back to their old session

`node src/scripts/addStep73.js` (dry run), then `node src/scripts/addStep73.js --apply` (takes a backup first).

- No new column: a data repair. Until 2 Jan 2027 "Promote students" put every student below the percentage into the same class of the NEXT session, also classes that had no papers in the exam (9th, 10th) and students without a result. The rule is: only who FAILED the exam repeats the class in the next session; a class outside the exam, and a student whose marks are missing, stays in the old session.
- For every student of these two groups: the next-session enrollment is removed (with the own fee amounts copied there and its challans that never had a payment), the old enrollment is active again and the promotion row is removed.
- Left alone and listed: a student with a payment or any other record in the next session, enrolled there by hand, or active somewhere else. Promoted, failed (repeating) and passed-out students are not touched.
- The dry run also lists students whose challan of a month existed only in the next session: generate that month again in the old session afterwards.
- Safe to run again.

## 74. Question papers answered on the paper, with serial numbers

`node src/scripts/addStep74.js` (dry run), then `node src/scripts/addStep74.js --apply` (takes a backup first).

- Adds `exam_papers.answer_on_paper TINYINT(1) NOT NULL DEFAULT 0`: 1 = the students write in the question paper itself (Nursery, KG, 1st …), no separate answer sheet. Every paper stays 0 until the exam office chooses its class (Examination → Paper making → "Answer on the question paper").
- Adds `exam_question_papers.text_size VARCHAR(10) NULL` (normal | large | xlarge, NULL = by the class).
- New table `exam_paper_copies`: a row per printed copy (`serial_no` Q00001 …, unique, never used twice; `pages`). Whose copy it is = `exam_marks.answer_sheet_no`.
- The frontend needs `npm install` (new package `jsqr`, reads the small code on a scanned page).
- Safe to run again.

## 75. Messages to parents and staff (email, WhatsApp)

`node src/scripts/addStep75.js` (dry run), then `node src/scripts/addStep75.js --apply` (takes a backup first).

- New table `messages`: every message to a parent or staff member with its text, number / email and state (waiting | sent | failed | skipped). `ref` + `channel` + `is_test` is unique, so nobody is told the same thing twice.
- New table `message_settings`: test mode, test number / email, first and last lines, which messages are on and their wording.
- **Test mode is ON** until the office presses "Start for real" (Messages -> Settings). Until then nothing goes to a parent, only to the test number / email.
- Emails need `SMTP_USER` and `SMTP_PASS` in `backend/.env` (Gmail: the address and a 16 letter "app password", not the normal password), then restart the backend. Optional `SMTP_FROM`. Without them WhatsApp works and emails wait.
- No extra program: the backend sends the emails itself (no Redis, no `npm run worker:email`).
- No new packages. Safe to run again.
