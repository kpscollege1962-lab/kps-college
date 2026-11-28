import { Navigate } from 'react-router'
import FinanceLayout from '../components/FinanceLayout'
import AccountsPage from '../pages/AccountsPage'
import ExpensesPage from '../pages/ExpensesPage'
import PayrollPage from '../pages/PayrollPage'
import SalariesPage from '../pages/SalariesPage'
import ProfitLossPage from '../pages/ProfitLossPage'

// /portal/finance: Cash & bank, Expenses, Payroll, Salaries & advances, Profit & loss.
export const financeRoutes = [
  {
    element: <FinanceLayout />,
    children: [
      { index: true, element: <Navigate to="accounts" replace /> },
      { path: 'accounts', element: <AccountsPage /> },
      { path: 'expenses', element: <ExpensesPage /> },
      { path: 'payroll', element: <PayrollPage /> },
      { path: 'salaries', element: <SalariesPage /> },
      { path: 'reports', element: <ProfitLossPage /> },
    ],
  },
]
