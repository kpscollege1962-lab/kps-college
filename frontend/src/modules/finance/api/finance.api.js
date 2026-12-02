import api from '@/lib/api'

const f = (campusId) => `/campuses/${campusId}/finance`
// campusId 'all' = every campus together (read only, Super Admin / School Admin): /finance/...
const r = (campusId) => (campusId === 'all' ? '/finance' : f(campusId))

// Accounts / ledger
export const listAccountsApi   = (campusId)           => api.get(`${r(campusId)}/accounts`)
export const createAccountApi  = (campusId, data)     => api.post(`${f(campusId)}/accounts`, data)
export const updateAccountApi  = (campusId, id, data) => api.patch(`${f(campusId)}/accounts/${id}`, data)
export const dayBookApi        = (campusId, params)   => api.get(`${r(campusId)}/day-book`, { params })
export const addIncomeApi      = (campusId, data)     => api.post(`${f(campusId)}/income`, data)
export const transferApi       = (campusId, data)     => api.post(`${f(campusId)}/transfers`, data)
export const voidTxnApi        = (campusId, id, data) => api.post(`${f(campusId)}/transactions/${id}/void`, data)

// Expenses
export const listCategoriesApi  = (campusId)           => api.get(`${r(campusId)}/expense-categories`)
export const createCategoryApi  = (campusId, data)     => api.post(`${f(campusId)}/expense-categories`, data)
export const updateCategoryApi  = (campusId, id, data) => api.patch(`${f(campusId)}/expense-categories/${id}`, data)
export const listExpensesApi    = (campusId, params)   => api.get(`${r(campusId)}/expenses`, { params })
export const createExpenseApi   = (campusId, formData) =>
  api.post(`${f(campusId)}/expenses`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
export const expenseActionApi   = (campusId, id, action, data) => api.post(`${f(campusId)}/expenses/${id}/${action}`, data)

// Payroll
export const staffPayApi       = (campusId)               => api.get(`${r(campusId)}/staff-pay`)
export const salaryHistoryApi  = (campusId, staffId)      => api.get(`${f(campusId)}/staff/${staffId}/salary`)
export const setSalaryApi      = (campusId, staffId, data) => api.post(`${f(campusId)}/staff/${staffId}/salary`, data)
export const listAdvancesApi   = (campusId, params)       => api.get(`${r(campusId)}/advances`, { params })
export const giveAdvanceApi    = (campusId, data)         => api.post(`${f(campusId)}/advances`, data)
export const cancelAdvanceApi  = (campusId, id, data)     => api.post(`${f(campusId)}/advances/${id}/cancel`, data)
export const listRunsApi       = (campusId)               => api.get(`${r(campusId)}/payroll-runs`)
export const getRunApi         = (campusId, id)           => api.get(`${f(campusId)}/payroll-runs/${id}`)
export const createRunApi      = (campusId, data)         => api.post(`${f(campusId)}/payroll-runs`, data)
export const runActionApi      = (campusId, id, action, data) => api.post(`${f(campusId)}/payroll-runs/${id}/${action}`, data)
export const updatePayslipApi  = (campusId, id, data)     => api.patch(`${f(campusId)}/payslips/${id}`, data)
export const myPayslipsApi     = ()                       => api.get('/me/payslips')

// Reports
export const profitLossApi       = (campusId, params) => api.get(`${f(campusId)}/reports/profit-loss`, { params })
export const financeDashboardApi = (campusId)         => api.get(`${f(campusId)}/reports/dashboard`)
export const schoolProfitLossApi = (params)           => api.get('/finance/profit-loss', { params })
export const schoolDashboardApi  = ()                 => api.get('/finance/dashboard')
