/**
 * Runs every database update step (1 to 15 in schema-migration-handoff.md) in order.
 *
 *   npm run db:migrate          -> DRY RUN of every step (changes nothing)
 *   npm run db:migrate:apply    -> applies every step (each step backs the database up first)
 *
 * (Same as: node src/scripts/migrateAll.js [--apply])
 *
 * Every step is safe to re-run: what is already done is skipped. It stops at the first step that
 * fails; fix the problem and run it again. Stop the backend before running it with --apply.
 */
const path = require('path');
const { spawnSync } = require('child_process');

const APPLY = process.argv.includes('--apply');
const STEPS = [
  ['1', 'Homework soft delete', 'addHomeworkSoftDelete.js'],
  ['2', 'Gender on every person', 'addPersonGender.js'],
  ['3', 'Father name for staff', 'addStaffFatherName.js'],
  ['4', 'Timetable clean-up', 'fixTimetableSlots.js'],
  ['5', 'Rota tables', 'createRotaTables.js'],
  ['6', 'Fees phase 1', 'addFeesPhase1.js'],
  ['7', 'Finance (accounts, expenses, payroll)', 'addFinance.js'],
  ['8', 'Examination', 'addExams.js'],
  ['9', 'Examination part 2 and entry tests', 'addExamContent.js'],
  ['10', 'Family challans and answer sheets', 'addSiblingsAndAnswerSheets.js'],
  ['11', 'Sibling codes, date sheet rules, answer sheet no, matching questions', 'addStep11.js'],
  ['12', 'Opening balances, bank accounts on challans, paper layout', 'addStep12.js'],
  ['13', 'Copy old Cloudinary files to this computer', 'moveFilesToLocal.js'],
  ['14', 'Bank account stored on each fee challan', 'addStep14.js'],
  ['15', 'Lecture: course content, whiteboards, lecture log', 'addLectureModule.js'],
  ['16', 'Photos of students and staff; Lecture → Syllabus', 'addStep16.js'],
  ['17', 'Appearance saved per person (Settings → Appearance)', 'addStep17.js'],
  ['18', 'Public website: announcements, gallery, page text', 'addStep18.js'],
  ['19', 'Cards & certificates: templates, issued cards', 'addStep19.js'],
  ['20', 'Printout designs: admit card, result card, fee card, roll slip', 'addStep20.js'],
  ['21', 'Student fees: own amount per fee head', 'addStep21.js'],
  ['22', 'School exams: one exam for both campuses', 'addStep22.js'],
  ['23', 'Student and father email on the student record', 'addStep23.js'],
  ['24', 'Special assignments and the quote of the day on assignment sheets', 'addStep24.js'],
  ['25', 'The same role at more than one campus', 'addStep25.js'],
  ['26', 'Bank accounts for all campuses; SLO-based / exercise questions', 'addStep26.js'],
  ['27', 'Student portal: notices and requests (leave, complaints, documents)', 'addStep27.js'],
  ['28', 'Exam-only papers (typed on a date sheet) stay out of subjects and the timetable', 'addStep28.js'],
  ['29', 'A personal to-do list (Notices & requests → To do)', 'addStep29.js'],
  ['30', 'The library and the Librarian role', 'addStep30.js'],
  ['31', 'A student who leaves is marked Left / Transferred, never deleted', 'addStep31.js'],
  ['32', 'Marks sheet: Objective / Subjective marks and the overall result of the session', 'addStep32.js'],
  ['33', 'Subjects: used for timetable / exams / both, and exam papers split from a subject', 'addStep33.js'],
  ['34', 'Fee clearance: the accounts office closes a student\'s fee account before the SLC', 'addStep34.js'],
  ['35', 'More printouts and the school\'s own documents on Cards & certificates → Printouts', 'addStep35.js'],
  ['36', 'Website announcements also go to the portal accounts (notices)', 'addStep36.js'],
  ['37', 'Exam paper postponement (postponed_from, reason)', 'addStep37.js'],
  ['38', 'Examination: exclusions, exam fines, class tests / quizzes, sitting plan, extra sheets, paper-making access', 'addStep38.js'],
  ['39', 'Subject papers: exam papers of a subject per class level, who enters their marks per section', 'addStep39.js'],
  ['40', 'Award list: numbers of the extra answer sheets', 'addStep40.js'],
  ['41', 'Printouts: ready-made designs are the default (old empty choices removed)', 'addStep41.js'],
  ['42', 'Exams: written / oral papers, superintendent, deputy and hall supervisors', 'addStep42.js'],
  ['43', 'Exams: the ongoing exam counts every student present (no daily register)', 'addStep43.js'],
  ['44', "Students: the student's own phone number", 'addStep44.js'],
  ['45', 'Sitting plan per paper day (exam_seats.plan_day)', 'addStep45.js'],
  ['46', 'Subjects: merge duplicate exam subjects, remove unused ones', 'addStep46.js'],
  ['47', 'Fees: permanent (sibling) and temporary concessions', 'addStep47.js'],
  ['48', 'Exam fines on the fee card', 'addStep48.js'],
  ['49', 'Remove six student records that have no enrollment', 'addStep49.js'],
  ['51', 'Remove the misspelt duplicate subject "C. Scinece"', 'addStep51.js'],
  ['52', 'Digital signatures on DMCs and certificates (signatures, sign-offs, DMC check numbers)', 'addStep52.js'],
  ['53', 'School stamp next to the Principal\'s digital signature', 'addStep53.js'],
  ['54', 'DMCs signed by the form master + Controller, issued after approval', 'addStep54.js'],
  ['55', 'One-time fee heads (fines): charged on the next challan only', 'addStep55.js'],
  ['56', 'Pass percentage per exam paper (date sheet) instead of pass marks', 'addStep56.js'],
  ['57', 'Continuation sheets: Double (4 pages) or Single (2 pages)', 'addStep57.js'],
  ['58', 'Leaving certificates print the real date of leaving', 'addStep58.js'],
  ['59', 'Timetable prints (header / signer per print, in force from) and temporary timetables', 'addStep59.js'],
  ['60', 'Promotion after the final exam (promotions table, Passed out status)', 'addStep60.js'],
  ['61', 'PRO role (Public Relations Officer: reads every student record)', 'addStep61.js'],
  ['62', 'Discipline: Chief Proctor role, rules, disciplinary records, discipline clearance (SLC)', 'addStep62.js'],
  ['63', 'Activity log (who changed what, every sign-in)', 'addStep63.js'],
  ['64', 'Exam pass policy (single paper / aggregate marks) and result declaration date', 'addStep64.js'],
  ['65', 'Paper weightage: attendance and class performance marks inside a paper', 'addStep65.js'],
  ['66', 'Signing per campus and document: Manual or Digital', 'addStep66.js'],
  ['67', 'Separate challans per group (transport, examination, fines …)', 'addStep67.js'],
  ['68', 'Saved designs get boxes for the digital signatures', 'addStep68.js'],
  ['69', 'Challans printed combined or individual (a slip per category)', 'addStep69.js'],
  ['70', 'Categories for the school\'s own documents (Printouts)', 'addStep70.js'],
  ['71', 'No page count on answer copies for the Dec 2026 Annual Examination only', 'addStep71.js'],
  ['72', 'Students who move to another campus at promotion (Female Campus boys to the Male Campus)', 'addStep72.js'],
  ['73', 'Students without a result, and classes outside the exam, go back from the next session to the old one', 'addStep73.js'],
  ['74', 'Question papers answered on the paper, printed copies with their own serial numbers', 'addStep74.js'],
  ['75', 'Messages to parents and staff: email by itself, WhatsApp opened by the office, with the history', 'addStep75.js'],
];

const backendDir = path.resolve(__dirname, '..', '..');
console.log(APPLY
  ? 'APPLYING all database updates (each step takes a backup into backend/backups/ first).\n'
  : 'DRY RUN of all database updates: nothing is changed.\n');

for (const [no, title, file] of STEPS) {
  console.log(`\n========== Step ${no}: ${title} (${file}) ==========`);
  const run = spawnSync(process.execPath, [path.join(__dirname, file), ...(APPLY ? ['--apply'] : [])], {
    cwd: backendDir,
    stdio: 'inherit',
  });
  if (run.status !== 0) {
    console.error(`\nStep ${no} failed. Steps after it were NOT run. Fix the problem above and run this again`
      + ' (finished steps are skipped).');
    process.exit(1);
  }
}

console.log(APPLY
  ? '\nAll steps finished. Start the backend now.'
  : '\nDry run finished. If everything above looks right, run:  npm run db:migrate:apply');
