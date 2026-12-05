import api from '@/lib/api'

// Home dashboards: headline figures + one row of graphs for each kind of account.
export const officeDashboardApi  = (campusId) => api.get('/dashboard/office', { params: campusId ? { campusId } : {} })
export const teacherDashboardApi = (campusId) => api.get('/dashboard/teacher', { params: { campusId } })
export const studentDashboardApi = ()         => api.get('/dashboard/student')
