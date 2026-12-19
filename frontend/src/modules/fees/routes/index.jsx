import { Navigate } from 'react-router'
import FeesLayout from '../components/FeesLayout'
import FeeCollectPage from '../pages/FeeCollectPage'
import FeeChallansPage from '../pages/FeeChallansPage'
import FeeDefaultersPage from '../pages/FeeDefaultersPage'
import FeeConcessionsPage from '../pages/FeeConcessionsPage'
import StudentFeesPage from '../pages/StudentFeesPage'
import FeeCollectionReportPage from '../pages/FeeCollectionReportPage'
import FeeSetupPage from '../pages/FeeSetupPage'
import FeeHeadsPage from '../pages/FeeHeadsPage'
import FeeClearancePage from '../pages/FeeClearancePage'

// /portal/fees: tabs (FeesLayout) — Collect fee, Challans, Defaulters, Concessions, Student fees, Collection report, Fee setup, Clearance.
export const feeRoutes = [
  {
    element: <FeesLayout />,
    children: [
      { index: true, element: <Navigate to="collect" replace /> },
      { path: 'collect', element: <FeeCollectPage /> },
      { path: 'challans', element: <FeeChallansPage /> },
      { path: 'defaulters', element: <FeeDefaultersPage /> },
      { path: 'concessions', element: <FeeConcessionsPage /> },
      { path: 'student-fees', element: <StudentFeesPage /> },
      { path: 'collection', element: <FeeCollectionReportPage /> },
      { path: 'setup', element: <FeeSetupPage /> },
      { path: 'clearance', element: <FeeClearancePage /> },
      { path: 'fee-heads', element: <FeeHeadsPage /> },
    ],
  },
]
