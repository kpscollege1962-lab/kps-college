import { Navigate } from 'react-router'
import DisciplineLayout from '../pages/DisciplineLayout'
import RulesPage from '../pages/RulesPage'
import RecordsPage from '../pages/RecordsPage'
import ClearancePage from '../pages/ClearancePage'

export const disciplineRoutes = [
  {
    element: <DisciplineLayout />,
    children: [
      { index: true, element: <Navigate to="rules" replace /> },
      { path: 'rules', element: <RulesPage /> },
      { path: 'records', element: <RecordsPage /> },
      { path: 'clearance', element: <ClearancePage /> },
    ],
  },
]
