import { Navigate } from 'react-router'
import ExamsLayout from '../components/ExamsLayout'
import ExamsHome from '../components/ExamsHome'
import ExamsListPage from '../pages/ExamsListPage'
import DateSheetPage from '../pages/DateSheetPage'
import RollNumbersPage from '../pages/RollNumbersPage'
import AwardListsPage from '../pages/AwardListsPage'
import ResultsPage from '../pages/ResultsPage'
import GazettePage from '../pages/GazettePage'
import EvaluationPage from '../pages/EvaluationPage'
import ExamAttendancePage from '../pages/ExamAttendancePage'
import PapersPage from '../pages/PapersPage'
import SyllabusPage from '../pages/SyllabusPage'
import PaperMakingPage from '../pages/PaperMakingPage'
import QuestionBankPage from '../pages/QuestionBankPage'
import ExclusionsPage from '../pages/ExclusionsPage'
import SittingPlanPage from '../pages/SittingPlanPage'
import ExamFinesPage from '../pages/ExamFinesPage'
import ProgressPage from '../pages/ProgressPage'
import ClassTestsPage from '../pages/ClassTestsPage'
import ExamHallPage from '../pages/ExamHallPage'

export const examRoutes = [
  {
    element: <ExamsLayout />,
    children: [
      { index: true, element: <ExamsHome /> },
      { path: 'list', element: <ExamsListPage /> },
      { path: 'date-sheet', element: <DateSheetPage /> },
      { path: 'roll-numbers', element: <RollNumbersPage /> },
      { path: 'award-lists', element: <AwardListsPage /> },
      { path: 'results', element: <ResultsPage /> },
      { path: 'gazette', element: <GazettePage /> },
      { path: 'reports', element: <EvaluationPage /> },
      { path: 'attendance', element: <ExamAttendancePage /> },
      { path: 'papers/:kind?', element: <PapersPage /> },
      { path: 'syllabus', element: <SyllabusPage /> },
      { path: 'paper-making', element: <PaperMakingPage /> },
      { path: 'question-bank', element: <QuestionBankPage /> },
      { path: 'exclusions', element: <ExclusionsPage /> },
      { path: 'sitting-plan', element: <SittingPlanPage /> },
      { path: 'hall', element: <ExamHallPage /> },
      { path: 'fines', element: <ExamFinesPage /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'class-tests', element: <ClassTestsPage /> },
      // Subject papers was removed (Dec 2026): its work is on the date sheet now
      { path: 'subject-papers', element: <Navigate to="/portal/exams/date-sheet" replace /> },
    ],
  },
]
