import { Navigate } from 'react-router'
import LibraryLayout from '../components/LibraryLayout'
import DeskPage from '../pages/DeskPage'
import BooksPage from '../pages/BooksPage'
import LoansPage from '../pages/LoansPage'
import FinesPage from '../pages/FinesPage'
import SummaryPage from '../pages/SummaryPage'
import RulesPage from '../pages/RulesPage'

// /portal/library/* (Librarian, Campus Admin, Principal, Super Admin / School Admin)
export const libraryRoutes = [
  {
    element: <LibraryLayout />,
    children: [
      { index: true, element: <Navigate to="summary" replace /> },
      { path: 'desk', element: <DeskPage /> },
      { path: 'books', element: <BooksPage /> },
      { path: 'loans', element: <LoansPage /> },
      { path: 'fines', element: <FinesPage /> },
      { path: 'summary', element: <SummaryPage /> },
      { path: 'rules', element: <RulesPage /> },
    ],
  },
]
