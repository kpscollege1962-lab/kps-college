import {
  LayoutDashboard, GraduationCap, Landmark, ClipboardCheck, User, Settings, Globe, IdCard, Bell, Library, ShieldAlert, MessageCircle,
} from 'lucide-react'
import ROLES from '@/constants/roles'
import { roleLabel } from '@/shells/portal/utils/roleLabels'

const {
  SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, PRINCIPAL, TEACHER,
  ACCOUNTANT, RECEPTIONIST, STUDENT, EXAM_CONTROLLER, LIBRARIAN, PRO, CHIEF_PROCTOR,
} = ROLES

// Examination pages per role: the exam office (Exam Controller, Campus Admin, Super Admin), the
// viewers (Principal, School Admin), teachers (their award lists / papers / form master results).
const EXAM_OFFICE = [SUPER_ADMIN, CAMPUS_ADMIN, EXAM_CONTROLLER]
const EXAM_VIEW = [...EXAM_OFFICE, SCHOOL_ADMIN, PRINCIPAL]
// the PRO reads every STUDENT record (dates, roll numbers, marks, results...), not the papers,
// question bank, paper making or hall duties
const EXAM_READ = [...EXAM_VIEW, PRO]
// Lecture (course content, whiteboard, lecture record): teachers + office manage, viewers read.
const LECTURE_ROLES = [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, PRINCIPAL, TEACHER, EXAM_CONTROLLER]
const examPages = (path, roles, extra = {}) => ({ ...Object.fromEntries(roles.map((r) => [r, path])), ...extra })

/*
 * ONE menu for every role (the client's "sidebar design").
 *
 * Entries:
 *   { id, title, icon, page }                       a single entry
 *   { type: 'group', id, title, icon, items: [...] } a group; its items can hold sub-groups
 *   { type: 'divider', id }
 *
 * Options on an entry:
 *   roles   who sees it. Leave it out and EVERY role sees it. Set it for role-specific pages.
 *   page    the real page it opens
 *   live    optional: only these roles get the real page, the other roles in `roles`
 *           still see the entry but it opens "yet to be implemented"
 *   pages   use instead of page/live when the real page differs per role:
 *           { SUPER_ADMIN: '/portal/settings', CAMPUS_ADMIN: '/portal/campus-settings' }
 *   noHighlight    roles for which this entry opens a page another entry already shows,
 *                  so it is not highlighted a second time
 *   hideFor roles that do NOT see it, even though it has no `roles` list
 *   collapseWhenSingle   (group) when a role is left with a single entry in the group, show
 *                  just that entry instead of a one-item group
 *   keepTitleWhenSingle  (group, with collapseWhenSingle) the single entry keeps the GROUP's title
 *   opens   (group) id of the entry that opens by itself when the group is clicked open
 *   showFor a role (its real name) that sees it although `hideFor` hides it
 *   superOnly  only the Super Admin (school / campus settings, website): School Admin
 *           sees everything else exactly like the Super Admin (see `asRole`)
 *
 * An entry with no real page for a role opens "yet to be implemented".
 * When a feature gets built, give its entry a `page` (and `live` if needed). Nothing else changes.
 */
export const SOON_PREFIX = '/portal/soon'

export const MASTER_NAV = [
  { id: 'home', title: 'Home', icon: LayoutDashboard, page: '/portal' },

  {
    // Announcements for everyone (the office posts them there; one page for the portal and the
    // website); students' requests (leave, complaints, documents): students send them, the office
    // answers. The Super Admin finds them under Website → Announcements instead
    // (client's choice, Dec 2026).
    // Students and staff who only READ announcements have no entry here (client, Dec 2026): their
    // Home already shows the announcements (banner / Notices part with "All" links) and a student's
    // Home has the request buttons + "My requests". The Receptionist keeps Students' requests.
    type: 'group', id: 'notices-requests', title: 'Announcements & requests', icon: Bell, hideFor: [ROLES.GUARDIAN, SUPER_ADMIN, STUDENT], showFor: [SCHOOL_ADMIN],
    collapseWhenSingle: true,
    items: [
      { id: 'notices', title: 'Announcements', page: '/portal/announcements', hideFor: [TEACHER, EXAM_CONTROLLER, ACCOUNTANT, LIBRARIAN, RECEPTIONIST, PRO, CHIEF_PROCTOR] },
      { id: 'student-requests', title: "Students' requests", page: '/portal/student-requests', roles: [SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL, RECEPTIONIST, PRO] },
    ],
  },

  // messages to parents and staff: WhatsApp (opened and sent by hand), emails, history, wording
  { id: 'messages', title: 'Messages', icon: MessageCircle, page: '/portal/messages', roles: [SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL, PRO] },

  {
    type: 'group', id: 'academics', title: 'Academics', icon: GraduationCap,
    items: [
            {
        // Clicking Classes opens the class page itself: class management for admins, the timetable
        // and assignments for a teacher. The entries below are the rest of the class tools.
          type: 'group', id: 'classes-group', title: 'Classes',
           pages: { [SUPER_ADMIN]: '/portal/classes', [CAMPUS_ADMIN]: '/portal/classes', [TEACHER]: '/portal/my-classes' },
            items: [
          { id: 'class-teachers', title: 'Class teachers', page: '/portal/class-teacher-assignments', roles: [SUPER_ADMIN, CAMPUS_ADMIN] },
          { id: 'subjects', title: 'Subjects', page: '/portal/subjects', roles: [SUPER_ADMIN, SCHOOL_ADMIN] },
          // The campus timetable: admins edit it; every other staff role (Principal with the day's
          // rota rows, teachers, exam office, accountant, librarian, reception) reads it. Teachers
          // also keep their own timetable on top of Manage classes and every class tab.
          { id: 'timetable', title: 'Timetable',
            pages: {
              ...Object.fromEntries([SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL, TEACHER, EXAM_CONTROLLER, ACCOUNTANT, LIBRARIAN, RECEPTIONIST, PRO, CHIEF_PROCTOR]
                .map((r) => [r, '/portal/timetable'])),
              [STUDENT]: '/portal/my-timetable',
            } },
          // Teachers post homework and classwork inside Classes (Manage classes): no entry for them.
          // Admins and the principal get the Assignments page (view, proformas; admins also edit,
          // delete, restore). Campus roles and Super Admin land on their own / Working campus.
          { id: 'homework', title: 'Homework',
            pages: {
              [SUPER_ADMIN]: '/portal/assignments', [SCHOOL_ADMIN]: '/portal/assignments',
              [CAMPUS_ADMIN]: '/portal/assignments', [PRINCIPAL]: '/portal/assignments', [PRO]: '/portal/assignments',
              // Students: their own classwork and homework, hand-ins.
              [STUDENT]: '/portal/my-homework',
            },
            hideFor: [TEACHER] },
          // Office (Super Admin, School Admin, Campus Admin, Principal): daily overview; a teacher
          // goes to the Attendance tab of the class they are form master of.
          { id: 'attendance', title: 'Attendance', page: '/portal/attendance',
            live: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, PRINCIPAL, PRO, TEACHER, STUDENT] },
          // After the final exam result: promote to the next session (Super Admin / School Admin
          // promote and change a class; Campus Admin and Principal see it).
          { id: 'promotion', title: 'Promotion', page: '/portal/promotion', roles: [SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL, PRO] },
          { id: 'notebook-checking', title: 'Notebooks checking' },
          { id: 'class-reports', title: 'Reports' },
        ],
      },
      {
        type: 'group', id: 'lecture-group', title: 'Lecture',
        items: [
          // Home: start teaching (course file / chapter → whiteboard), blank whiteboards, the lecture
          // record. Course content: the PDFs per class + subject (students: their own class's).
          { id: 'lecture-home', title: 'Home',
            pages: examPages('/portal/lecture', LECTURE_ROLES) }, // students: Course content is their lecture page
          { id: 'course-content', title: 'Course content',
            pages: { ...examPages('/portal/course-content', LECTURE_ROLES), [STUDENT]: '/portal/my-course-content' } },
          // Syllabus: the year's plan per class + subject (chapters by month, approval, progress)
          { id: 'syllabus', title: 'Syllabus',
            pages: { ...examPages('/portal/syllabus', LECTURE_ROLES), [STUDENT]: '/portal/my-syllabus' } },
        ],
      },
    ],
  },

  {
    type: 'group', id: 'accounts', title: 'Accounts / finance', icon: Landmark,
    // students: one entry (My fees has its own tabs: all challans, pending, payments made)
    collapseWhenSingle: true, keepTitleWhenSingle: true,
    items: [
      { id: 'my-fees', title: 'My fees', page: '/portal/my-fees', roles: [STUDENT] },
      {
        type: 'group', id: 'payments-overview-group', title: 'Overview',
        items: [
          // Students: their own fees. Office: today's collection / the defaulters list.
          { id: 'last-payment', title: 'Detail of the last payment made',
            pages: {
              [SUPER_ADMIN]: '/portal/fees/collection', [SCHOOL_ADMIN]: '/portal/fees/collection',
              [CAMPUS_ADMIN]: '/portal/fees/collection', [ACCOUNTANT]: '/portal/fees/collection', [PRINCIPAL]: '/portal/fees/collection', [PRO]: '/portal/fees/collection',
            } },
          { id: 'pending-payments', title: 'Pending payments with due date',
            pages: {
              [SUPER_ADMIN]: '/portal/fees/defaulters', [SCHOOL_ADMIN]: '/portal/fees/defaulters',
              [CAMPUS_ADMIN]: '/portal/fees/defaulters', [ACCOUNTANT]: '/portal/fees/defaulters', [PRINCIPAL]: '/portal/fees/defaulters', [PRO]: '/portal/fees/defaulters',
            } },
        ],
      },
      // Fees office: collect, challans, defaulters, concessions, collection report, setup.
      { id: 'fees', title: 'Fees', page: '/portal/fees', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, ACCOUNTANT, PRINCIPAL, PRO] },
      // a student who leaves: the accounts office closes the fee account (needed for the SLC)
      { id: 'fee-clearance', title: 'Fee clearance (SLC)', page: '/portal/fees/clearance', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, ACCOUNTANT, PRINCIPAL, PRO] },
      // Finance office (/portal/finance tabs). Accountant enters, admins approve / pay, Principal views.
      { id: 'cash-bank', title: 'Cash & bank', page: '/portal/finance/accounts', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, ACCOUNTANT, PRINCIPAL] },
      { id: 'expenses', title: 'Expenses', page: '/portal/finance/expenses', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, ACCOUNTANT, PRINCIPAL] },
      // staff pay is not for the Accountant (no staff accounts)
      { id: 'payroll', title: 'Payroll & salaries', page: '/portal/finance/payroll', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, PRINCIPAL] },
      { id: 'profit-loss', title: 'Profit & loss', page: '/portal/finance/reports', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, ACCOUNTANT, PRINCIPAL] },
      // Staff: their own payslips.
      { id: 'my-payslips', title: 'My payslips', page: '/portal/my-payslips', roles: [TEACHER, PRINCIPAL, ACCOUNTANT, RECEPTIONIST, LIBRARIAN, PRO, CHIEF_PROCTOR] },
    ],
  },

  {
    type: 'group', id: 'examination', title: 'Examination', icon: ClipboardCheck,
    // students: one entry, My exams (its tabs: date sheet, course articulation, papers, roll no. & DMC)
    collapseWhenSingle: true, keepTitleWhenSingle: true,
    items: [
      // Date sheet (students: My exams with their date sheet and admit card).
      { id: 'exam-schedule', title: 'Schedule',
        pages: examPages('/portal/exams/date-sheet', [...EXAM_READ, TEACHER], { [STUDENT]: '/portal/my-exams' }) },
      // How many papers each subject has per class (English: Textbook, Grammar, Oral) and who
      // enters their marks (step 39): the exam office and the admins; viewers read.
      // What each exam paper covers (teachers write, the exam office approves; students see it).
      { id: 'course-articulation', title: 'Course articulation',
        pages: examPages('/portal/exams/syllabus', [...EXAM_VIEW, TEACHER], ) },
      // Class tests and quizzes: a temporary schedule every teacher makes for their own classes
      // (students see them in My exams).
      { id: 'class-tests', title: 'Class tests & quizzes', pages: examPages('/portal/exams/class-tests', [...EXAM_READ, TEACHER]) },
      {
        type: 'group', id: 'papers-group', title: 'Papers',
        items: [
          { id: 'question-bank', title: 'Question bank', pages: examPages('/portal/exams/question-bank', [...EXAM_VIEW, TEACHER]) },
          { id: 'question-papers', title: 'Question papers', pages: examPages('/portal/exams/papers/question', [...EXAM_VIEW, TEACHER]) },
          { id: 'answer-papers', title: 'Answer papers', pages: examPages('/portal/exams/papers/answer_key', [...EXAM_VIEW, TEACHER]) },
          { id: 'model-papers', title: 'Model papers',
            pages: examPages('/portal/exams/papers/model', [...EXAM_VIEW, TEACHER], ) },
        ],
      },
      {
        type: 'group', id: 'exam-enrollment-group', title: 'Enrollment',
        items: [
          // Student enrollments (moved here from Academics at the client's request)
          { id: 'enrollments', title: 'Enrollments', page: '/portal/enrollments', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN] },
          { id: 'roll-numbers', title: 'Roll numbers & admit cards', pages: examPages('/portal/exams/roll-numbers', EXAM_READ) },
          { id: 'exam-exclusions', title: 'Left out of the exam', pages: examPages('/portal/exams/exclusions', EXAM_READ) },
          { id: 'sitting-plan', title: 'Sitting plan', pages: examPages('/portal/exams/sitting-plan', EXAM_READ) },
          // the supervisor on duty in a hall writes its answer sheet numbers (step 42)
          { id: 'exam-hall', title: 'Exam hall duty', pages: examPages('/portal/exams/hall', [...EXAM_VIEW, TEACHER]) },
          { id: 'award-list', title: 'Award list and result entry', pages: examPages('/portal/exams/award-lists', [...EXAM_READ, TEACHER]) },
        ],
      },
      // Build question papers from the question bank: the exam office and the admins; a teacher
      // only where the exam office opened it to them (`needs`: /me/account paperMaking, step 38).
      { id: 'paper-making', title: 'Paper making', pages: examPages('/portal/exams/paper-making', [...EXAM_OFFICE, SCHOOL_ADMIN, TEACHER]),
        needs: { [TEACHER]: 'paperMaking' } },
      // Admission tests: applicants and test fee (reception / exam office), marks, merit list, admission.
      { id: 'entry-tests', title: 'Entry Tests Record', pages: examPages('/portal/entry-tests', [...EXAM_READ, RECEPTIONIST]) },
      {
        type: 'group', id: 'exam-reports-group', title: 'Reports',
        items: [
          // Results and DMCs: office + viewers; a teacher sees the class they are form master of.
          { id: 'dmcs', title: 'DMCs and roll Nos.',
            pages: examPages('/portal/exams/results', [...EXAM_READ, TEACHER], ) },
          { id: 'gazette', title: 'Gazette', pages: examPages('/portal/exams/gazette', EXAM_READ) },
          // a teacher: the evaluation of their own papers + sections, the progress of their form class
          { id: 'evaluation-reports', title: 'Evaluation reports', pages: examPages('/portal/exams/reports', [...EXAM_READ, TEACHER]) },
          { id: 'progress-reports', title: 'Progress reports', pages: examPages('/portal/exams/progress', [...EXAM_READ, TEACHER]) },
          { id: 'exam-fines', title: 'Exam fines', pages: examPages('/portal/exams/fines', EXAM_READ) },
          { id: 'exam-attendance', title: 'Attendance', pages: examPages('/portal/exams/attendance', EXAM_READ) },
        ],
      },
    ],
  },

  {
    // Library: the librarian's desk / books / loans / fines / summary / rules (Campus Admin and the
    // admins too, full access; Principal reads); everyone with a student / staff record: My library.
    type: 'group', id: 'library', title: 'Library', icon: Library, collapseWhenSingle: true, keepTitleWhenSingle: true,
    items: [
      // the librarian and the higher authority (Campus Admin, Super Admin / School Admin) run the library
      { id: 'library-desk', title: 'Issue & return', page: '/portal/library/desk', roles: [LIBRARIAN, CAMPUS_ADMIN, SUPER_ADMIN] },
      { id: 'library-books', title: 'Books & stock', page: '/portal/library/books', roles: [LIBRARIAN, CAMPUS_ADMIN, SUPER_ADMIN] },
      { id: 'library-loans', title: 'Loans & fines', page: '/portal/library/loans', roles: [LIBRARIAN, CAMPUS_ADMIN, SUPER_ADMIN] },
      { id: 'library-summary', title: 'Library record', page: '/portal/library/summary', roles: [LIBRARIAN, CAMPUS_ADMIN, SUPER_ADMIN] },
      // the Principal oversees: one entry, the record (its tabs: books, loans, fines, view only)
      { id: 'library-overview', title: 'Library', page: '/portal/library/summary', roles: [PRINCIPAL] },
      { id: 'my-library', title: 'My library', page: '/portal/my-library', roles: [STUDENT, TEACHER, EXAM_CONTROLLER, ACCOUNTANT, RECEPTIONIST, LIBRARIAN, PRO, CHIEF_PROCTOR] },
    ],
  },

  {
    // Discipline (Chief Proctor, client Dec 2026): the school's rules and regulations (EVERYONE reads
    // them: one entry "Rules & regulations" for students / teachers), the disciplinary records on
    // students' profiles and the discipline clearance before the SLC (Chief Proctor adds / closes;
    // office and PRO read); a student also sees their own record. No staff records (27 Dec 2026).
    type: 'group', id: 'discipline', title: 'Discipline', icon: ShieldAlert, collapseWhenSingle: true,
    items: [
      { id: 'discipline-rules', title: 'Rules & regulations', page: '/portal/discipline/rules' },
      { id: 'discipline-mine', title: 'My disciplinary record', page: '/portal/discipline/mine', roles: [STUDENT] },
      { id: 'discipline-records', title: 'Disciplinary records', page: '/portal/discipline/records', roles: [SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL, CHIEF_PROCTOR, PRO] },
      { id: 'discipline-clearance', title: 'Discipline clearance (SLC)', page: '/portal/discipline/clearance', roles: [SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL, CHIEF_PROCTOR, PRO] },
    ],
  },

  {
    // Looking at other people's profiles is for the roles that manage them. Everyone's OWN profile
    // and account settings are one page: Settings (/portal/account).
    type: 'group', id: 'profile', title: 'Profile', icon: User, collapseWhenSingle: true,
    items: [
      { id: 'students-profile', title: "Students' profile", page: '/portal/students',
        live: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, PRINCIPAL, ACCOUNTANT, RECEPTIONIST, LIBRARIAN, PRO, CHIEF_PROCTOR],
        roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, PRINCIPAL, ACCOUNTANT, RECEPTIONIST, LIBRARIAN, PRO, CHIEF_PROCTOR] },
      { id: 'staff-profile', title: "Staff's profile", page: '/portal/staff',
        live: [SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL, CHIEF_PROCTOR],
        roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, PRINCIPAL, CHIEF_PROCTOR] },
      { id: 'users-profile', title: "Users' profile", page: '/portal/users', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN] },
      // Students: their own details (read only), photo, password (the Settings page).
      { id: 'my-profile', title: 'My profile', page: '/portal/account', roles: [STUDENT] },
      { id: 'photos', title: 'Photos', page: '/portal/photos', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN] },
    ],
  },

  {
    // The school's public website: announcements (the sliding strip on its home page) and gallery
    // pictures, page text. Super Admin only (client, 25 Dec 2026).
    type: 'group', id: 'website', title: 'Website', icon: Globe, roles: [SUPER_ADMIN], superOnly: true,
    items: [
      {
        // everything announced: the website's sliding strip, the portal's notices, and the
        // students' requests (only the Super Admin sees the Website group)
        type: 'group', id: 'website-announcements-group', title: 'Announcements',
        items: [
          // ONE page for both: the public website's strip and the portal accounts
          { id: 'website-announcements', title: 'All announcements', page: '/portal/announcements', roles: [SUPER_ADMIN] },
          { id: 'website-student-requests', title: "Students' requests", page: '/portal/student-requests', roles: [SUPER_ADMIN] },
        ],
      },
      { id: 'website-gallery', title: 'Gallery', page: '/portal/website/gallery', roles: [SUPER_ADMIN] },
      { id: 'website-content', title: 'Page content', page: '/portal/website/content', roles: [SUPER_ADMIN], superOnly: true },
    ],
  },

  {
    // Cards & certificates: admins design (templates) and issue them; Principal views. Students and
    // staff see what was issued to them (download / print). One entry left = shown under the title.
    type: 'group', id: 'cards', title: 'Cards & certificates', icon: IdCard,
    collapseWhenSingle: true, keepTitleWhenSingle: true,
    items: [
      { id: 'card-templates', title: 'Templates', page: '/portal/cards', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, PRINCIPAL] },
      { id: 'card-issue', title: 'Issue cards', page: '/portal/cards/issue', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN] },
      { id: 'card-issued', title: 'Issued', page: '/portal/cards/issued', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, PRINCIPAL] },
      { id: 'card-printouts', title: 'Printouts', page: '/portal/cards/printouts', roles: [SUPER_ADMIN, SCHOOL_ADMIN, CAMPUS_ADMIN, PRINCIPAL] },
      { id: 'my-cards', title: 'My cards & certificates', page: '/portal/my-cards',
        roles: [STUDENT, TEACHER, PRINCIPAL, EXAM_CONTROLLER, ACCOUNTANT, RECEPTIONIST, LIBRARIAN, PRO, CHIEF_PROCTOR, CAMPUS_ADMIN] },
    ],
  },

  { type: 'divider', id: 'settings-divider' },

  {
    // Everyone: their own account settings (photo, email, phone, password). Admins also have the
    // school / campus settings; for everyone else the group is just one entry called "Settings".
    type: 'group', id: 'settings', title: 'Settings', icon: Settings,
    collapseWhenSingle: true, keepTitleWhenSingle: true,
    items: [
      // students reach the same page as Profile → My profile
      { id: 'account-settings', title: 'Account settings', page: '/portal/account', hideFor: [STUDENT] },
      { id: 'school-settings', title: 'School settings', pages: { [SUPER_ADMIN]: '/portal/settings' },
        roles: [SUPER_ADMIN], superOnly: true },
      // Super Admin: also the campus list (add / edit campuses) as a "Campuses" tab on this page.
      { id: 'campus-settings', title: 'Campus settings',
        pages: { [SUPER_ADMIN]: '/portal/campus-settings', [CAMPUS_ADMIN]: '/portal/campus-settings' },
        roles: [SUPER_ADMIN, CAMPUS_ADMIN], superOnly: true },
      { id: 'sessions', title: 'Sessions', page: '/portal/academic-sessions', roles: [SUPER_ADMIN, SCHOOL_ADMIN] },
      // every change and sign-in: who, role, campus, when, old → new (read ActivityLog)
      { id: 'activity-log', title: 'Activity log', page: '/portal/activity', roles: [SUPER_ADMIN, SCHOOL_ADMIN] },
    ],
  },
]

// School Admin has every right except the school / campus settings and the website (and code / database): in the
// menu it is the Super Admin, minus the `superOnly` entries (null = does not see it).
const asRole = (entry, roleName) => {
  if (roleName !== SCHOOL_ADMIN) return roleName
  return entry.superOnly ? null : SUPER_ADMIN
}

// Roles whose menu shows only real pages: an entry that would open "yet to be implemented" is left
// out (students see only what they can use).
const NO_PLACEHOLDERS = [STUDENT, LIBRARIAN, ACCOUNTANT, PRO, CHIEF_PROCTOR]

// Workspace flags an entry may need for a role (`needs: { [ROLE]: 'flag' }`), e.g. paper making
// for a teacher the exam office allowed (activeRole.paperMaking). Set by resolveNavTree.
let FLAGS = {}
const flagged = (entry, roleName) => !entry.needs?.[roleName] || Boolean(FLAGS[entry.needs[roleName]])

const visibleTo = (entry, name) => {
  const roleName = asRole(entry, name)
  return Boolean(roleName) && (!entry.roles || entry.roles.includes(roleName)) && (!entry.hideFor?.includes(roleName) || Boolean(entry.showFor?.includes(name))) && flagged(entry, roleName)
}

const pageFor = (entry, name) => {
  const roleName = asRole(entry, name)
  if (!roleName) return null
  if (!flagged(entry, roleName)) return null
  if (entry.pages) return entry.pages[roleName] ?? null
  if (!entry.page) return null
  if (entry.live && !entry.live.includes(roleName)) return null
  return entry.page
}

// An account's roles at a campus work together: an entry shows when ANY of its roles sees it,
// and opens the page of the first of them (main role first) that has a real page for it.
const roleFor = (entry, roleNames) => roleNames.find((r) => pageFor(entry, r)) ?? roleNames[0]

// Another role of the account opens a DIFFERENT page for the same entry (Classes: class
// management for a Campus Admin, Manage classes for a teacher): that page gets an entry of its
// own, "Classes (Teacher)", so nothing a role has is lost.
const extraItems = (entry, roleNames, mainPage) => {
  const seen = new Set([mainPage])
  const out = []
  for (const r of roleNames) {
    const page = pageFor(entry, r)
    if (!page || seen.has(page)) continue
    seen.add(page)
    out.push({
      type: 'item', id: `${entry.id}--${r}`, title: `${entry.title} (${roleLabel(r)})`, icon: entry.icon,
      path: page, soon: false, noHighlight: !!entry.noHighlight?.includes(r),
    })
  }
  return out
}

const toItem = (entry, roleNames) => {
  const roleName = roleFor(entry, roleNames)
  const page = pageFor(entry, roleName)
  return {
    type: 'item',
    id: entry.id,
    title: entry.title,
    icon: entry.icon,
    path: page ?? `${SOON_PREFIX}/${entry.id}`,
    soon: !page,
    noHighlight: !!entry.noHighlight?.includes(roleName),
  }
}


// roleNames: the roles that see this level (a group's items only count the roles that see the group).
const resolveEntries = (entries, roleNames) => {
  const out = []
  for (const entry of entries) {
    if (entry.type === 'divider') {
      out.push({ type: 'divider', id: entry.id })
      continue
    }
    const seeing = roleNames.filter((r) => visibleTo(entry, r))
    if (!seeing.length) continue
    if (entry.type === 'group') {
      const opensPath = pageFor(entry, roleFor(entry, seeing))
      const items = [...extraItems(entry, seeing, opensPath), ...resolveEntries(entry.items, seeing)]
      if (!items.length) continue // empty groups are dropped
      if (entry.collapseWhenSingle && items.length === 1 && items[0].type === 'item') {
        out.push({ ...items[0], icon: entry.icon, ...(entry.keepTitleWhenSingle && { title: entry.title }) })
      } else {
        out.push({ type: 'group', id: entry.id, title: entry.title, icon: entry.icon, items, opensPath })
      }
    } else {
      const item = toItem(entry, seeing)
      if (item.soon && seeing.every((r) => NO_PLACEHOLDERS.includes(r))) continue
      out.push(item, ...extraItems(entry, seeing, item.soon ? null : item.path))
    }
  }
  return out
}

// The menu for the workspace (every role of the account at its campus, main role first):
// [{ type: 'item' | 'group' | 'divider', ... }]; groups can hold groups.
export const resolveNavTree = (activeRole) => {
  const roleNames = activeRole?.roleNames ?? (activeRole?.roleName ? [activeRole.roleName] : [])
  if (!roleNames.length) return []
  FLAGS = { paperMaking: Boolean(activeRole?.paperMaking) }

  // no divider at the very start, the very end, or twice in a row
  return resolveEntries(MASTER_NAV, roleNames).filter(
    (e, i, all) => e.type !== 'divider' || (i > 0 && i < all.length - 1 && all[i - 1].type !== 'divider')
  )
}

// For the "yet to be implemented" page: the entry's title and where it sits ("Academics / Classes").
export const findNavEntry = (id, entries = MASTER_NAV, trail = []) => {
  for (const entry of entries) {
    if (entry.type === 'group') {
      const hit = findNavEntry(id, entry.items, [...trail, entry.title])
      if (hit) return hit
    } else if (entry.type !== 'divider' && entry.id === id) {
      return { title: entry.title, groupTitle: trail.length ? trail.join(' / ') : null }
    }
  }
  return null
}