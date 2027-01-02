import { Navigate } from 'react-router'
import AuthGuard from '@/shells/portal/guards/AuthGuard'
import ContextGuard from '@/shells/portal/guards/ContextGuard'
import PortalLayout from '@/shells/portal/layout/PortalLayout'
import RoleSelectPage from '@/shells/portal/pages/RoleSelectPage'
import DashboardPage from '@/modules/dashboard/pages/DashboardPage'
import { campusRoutes } from '@/modules/campuses/routes/campuses.routes'
import { schoolSettingsRoutes } from '@/modules/school-settings/routes/school-settings.routes'
import { campusSettingsRoutes } from '@/modules/campus-settings/routes/campus-settings.routes'
import { academicSessionRoutes } from '@/modules/academic-sessions/routes/academicSessions.routes'
import { classRoutes } from '@/modules/classes/routes/classes.routes'
import { staffRoutes } from '@/modules/staff/routes/staff.routes'
import { studentRoutes } from '@/modules/students/routes/students.routes'
import { enrollmentRoutes } from '@/modules/enrollments/routes/enrollments.routes'
import { subjectRoutes } from '@/modules/subjects/routes/subjects.routes'
import { timetableRoutes } from '@/modules/timetable/routes/timetable.routes'
import { classTeacherAssignmentRoutes } from '@/modules/class-teacher-assignments/routes/classTeacherAssignments.routes'
import { attendanceRoutes } from '@/modules/attendance/routes/attendance.routes'
import NotFoundPage from '@/app/pages/NotFoundPage'
import AbilityProvider from '@/casl/AbilityProvider'
import { feeRoutes } from '@/modules/fees/routes/index'
import MyFeesPage from '@/modules/fees/pages/MyFeesPage'
import MyHomeworkPage from '@/modules/my-homework/pages/MyHomeworkPage'
import MyRequestsPage from '@/modules/requests/pages/MyRequestsPage'
import MyTimetablePage from '@/modules/my-timetable/pages/MyTimetablePage'
import MyLibraryPage from '@/modules/library/pages/MyLibraryPage'
import { libraryRoutes } from '@/modules/library/routes/library.routes'
import PromotionPage from '@/modules/promotion/pages/PromotionPage'
import ActivityLogPage from '@/modules/activity/pages/ActivityLogPage'
import MessagesPage from '@/modules/messages/pages/MessagesPage'
import { disciplineRoutes } from '@/modules/discipline/routes/discipline.routes'
import StudentRequestsPage from '@/modules/requests/pages/StudentRequestsPage'
import NoticesPage from '@/modules/requests/pages/NoticesPage'
import { examRoutes } from '@/modules/exams/routes/index'
import MyExamsPage from '@/modules/exams/pages/MyExamsPage'
import SchoolExamsPage from '@/modules/exams/pages/SchoolExamsPage'
import { entryTestRoutes } from '@/modules/entry-tests/routes/index'
import UserAccountsPage from '@/modules/user-accounts/pages/UserAccountsPage'
import { financeRoutes } from '@/modules/finance/routes/index'
import MyPayslipsPage from '@/modules/finance/pages/MyPayslipsPage'
import AccountSettingsPage from '@/modules/account/pages/AccountSettingsPage'
import { myClassesRoutes } from '@/modules/my-classes/routes/myClasses.routes'
import { assignmentRoutes } from '@/modules/assignments/routes/assignments.routes'
import ComingSoonPage from '@/shells/portal/pages/ComingSoonPage'
import { photosRoutes } from '@/modules/photos/routes/photos.routes'
import { websiteRoutes } from '@/modules/website/routes/website.routes'
import { cardsRoutes } from '@/modules/cards/routes/cards.routes'
import MyCardsPage from '@/modules/cards/pages/MyCardsPage'
import { courseContentRoutes, lectureRoutes, myCourseContentRoutes, syllabusRoutes, mySyllabusRoutes } from '@/modules/lecture/routes/lecture.routes'
export const portalShellRoutes = {
  path: '/portal',
  element: <AuthGuard />,         // layer 1: must be logged in
  children: [
    // Role selection — accessible after login but before a context is chosen
    { path: 'select-role', element: <RoleSelectPage /> },

    // All portal pages — require an active role context
    {
      element: (
        <AbilityProvider>
          <ContextGuard />   {/* layer 2: must have an active role context */}
        </AbilityProvider>
      ),
      children: [
        {
          element: <PortalLayout />,
          children: [
            { index: true, element: <DashboardPage /> },
            { path: 'campuses',  children: campusRoutes },
            { path: 'settings', children: schoolSettingsRoutes },
            { path: 'campus-settings',     children: campusSettingsRoutes },
            { path: 'academic-sessions',   children: academicSessionRoutes },
            { path: 'classes',             children: classRoutes },
            { path: 'staff',               children: staffRoutes },
            { path: 'students',            children: studentRoutes },
            { path: 'enrollments',         children: enrollmentRoutes },
            { path: 'promotion',           element: <PromotionPage /> },   // promotion after the final exam
            { path: 'activity',            element: <ActivityLogPage /> }, // activity log (Super Admin, School Admin)
            { path: 'messages',            element: <MessagesPage /> },    // messages to parents and staff (WhatsApp, email)
            { path: 'discipline',          children: disciplineRoutes },  // rules, disciplinary records, discipline clearance (Chief Proctor)
            { path: 'subjects',            children: subjectRoutes },
            { path: 'timetable',           children: timetableRoutes },
            { path: 'class-teacher-assignments', children: classTeacherAssignmentRoutes },
            { path: 'attendance',           children: attendanceRoutes },
            { path: 'fees',                 children: feeRoutes },
            { path: 'my-fees',              element: <MyFeesPage /> },
            { path: 'my-homework',          element: <MyHomeworkPage /> },
            { path: 'exams',                children: examRoutes },
            { path: 'my-exams',             element: <MyExamsPage /> },
            { path: 'school-exams',         element: <SchoolExamsPage /> },
            { path: 'entry-tests',          children: entryTestRoutes },
            { path: 'users',                element: <UserAccountsPage /> },
            { path: 'finance',              children: financeRoutes },
            { path: 'my-payslips',          element: <MyPayslipsPage /> },
            { path: 'profile',              element: <Navigate to="/portal/account" replace /> }, // old My Profile → Settings
            { path: 'account',              element: <AccountSettingsPage /> }, // sidebar → Settings
            { path: 'my-classes', children: myClassesRoutes },
            { path: 'assignments', children: assignmentRoutes },
            { path: 'course-content', children: courseContentRoutes },      // Lecture → Course content
            { path: 'lecture', children: lectureRoutes },                   // Lecture → Home, whiteboard
            { path: 'my-course-content', children: myCourseContentRoutes }, // students
            { path: 'syllabus', children: syllabusRoutes },                 // Lecture → Syllabus
            { path: 'my-syllabus', children: mySyllabusRoutes },            // students
            { path: 'photos', children: photosRoutes },                     // Profile → Photos
            { path: 'website', children: websiteRoutes },                   // Website (public site content)
            { path: 'cards', children: cardsRoutes },                       // Cards & certificates (admins)
            { path: 'my-cards', element: <MyCardsPage /> },                 // own cards & certificates
            { path: 'announcements', element: <NoticesPage /> },             // ONE place to announce (portal + website)
            { path: 'notices', element: <NoticesPage /> },                  // older address of the same page
            { path: 'my-timetable', element: <MyTimetablePage /> },        // students: own class only
            { path: 'library', children: libraryRoutes },                  // Library (Librarian, office)
            { path: 'my-library', element: <MyLibraryPage /> },             // own library books (students, staff)
            { path: 'my-requests', element: <MyRequestsPage /> },           // students: leave, complaints, documents
            { path: 'student-requests', element: <StudentRequestsPage /> }, // office answers them
            { path: 'soon/:featureId', element: <ComingSoonPage /> },
// Feature module routes will be added here as they are built

            { path: '*', element: <NotFoundPage /> },
          ],
        },
      ],
    },
  ],
}
