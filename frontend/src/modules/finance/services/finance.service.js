import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/finance.api'

// Field errors from the validators read better than the generic message.
const call = async (fn, fallback) => {
  const result = await handleApiCall(fn, fallback)
  const fieldErrors = result.data?.errors?.fieldErrors
  if (!result.success && fieldErrors && Object.keys(fieldErrors).length) {
    return { ...result, message: Object.values(fieldErrors).join(' • ') }
  }
  return result
}

export const listAccountsService  = (c)        => call(() => a.listAccountsApi(c), 'Failed to load accounts')
export const createAccountService = (c, d)     => call(() => a.createAccountApi(c, d), 'Failed to add the account')
export const updateAccountService = (c, id, d) => call(() => a.updateAccountApi(c, id, d), 'Failed to save the account')
export const dayBookService       = (c, p)     => call(() => a.dayBookApi(c, p), 'Failed to load the day book')
export const addIncomeService     = (c, d)     => call(() => a.addIncomeApi(c, d), 'Failed to record the income')
export const transferService      = (c, d)     => call(() => a.transferApi(c, d), 'Failed to record the transfer')
export const voidTxnService       = (c, id, d) => call(() => a.voidTxnApi(c, id, d), 'Failed to void the entry')

export const listCategoriesService = (c)        => call(() => a.listCategoriesApi(c), 'Failed to load categories')
export const createCategoryService = (c, d)     => call(() => a.createCategoryApi(c, d), 'Failed to add the category')
export const updateCategoryService = (c, id, d) => call(() => a.updateCategoryApi(c, id, d), 'Failed to save the category')
export const listExpensesService   = (c, p)     => call(() => a.listExpensesApi(c, p), 'Failed to load expenses')
export const createExpenseService  = (c, fd)    => call(() => a.createExpenseApi(c, fd), 'Failed to save the expense')
export const expenseActionService  = (c, id, action, d) => call(() => a.expenseActionApi(c, id, action, d), 'Failed to update the expense')

export const staffPayService      = (c)            => call(() => a.staffPayApi(c), 'Failed to load staff pay')
export const salaryHistoryService = (c, staffId)   => call(() => a.salaryHistoryApi(c, staffId), 'Failed to load the salary history')
export const setSalaryService     = (c, staffId, d) => call(() => a.setSalaryApi(c, staffId, d), 'Failed to save the salary')
export const listAdvancesService  = (c, p)         => call(() => a.listAdvancesApi(c, p), 'Failed to load advances')
export const giveAdvanceService   = (c, d)         => call(() => a.giveAdvanceApi(c, d), 'Failed to save the advance')
export const cancelAdvanceService = (c, id, d)     => call(() => a.cancelAdvanceApi(c, id, d), 'Failed to cancel the advance')
export const listRunsService      = (c)            => call(() => a.listRunsApi(c), 'Failed to load payrolls')
export const getRunService        = (c, id)        => call(() => a.getRunApi(c, id), 'Failed to load the payroll')
export const createRunService     = (c, d)         => call(() => a.createRunApi(c, d), 'Failed to make the payroll')
export const runActionService     = (c, id, action, d) => call(() => a.runActionApi(c, id, action, d), 'Failed to update the payroll')
export const updatePayslipService = (c, id, d)     => call(() => a.updatePayslipApi(c, id, d), 'Failed to save the payslip')
export const myPayslipsService    = ()             => call(() => a.myPayslipsApi(), 'Failed to load your payslips')

export const profitLossService       = (c, p) => call(() => (c === 'all' ? a.schoolProfitLossApi(p) : a.profitLossApi(c, p)), 'Failed to load profit and loss')
export const financeDashboardService = (c)    => call(() => (c === 'all' ? a.schoolDashboardApi() : a.financeDashboardApi(c)), 'Failed to load the finance dashboard')
