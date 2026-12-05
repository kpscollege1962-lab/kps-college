import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/dashboard.api'

// campusId: a campus id, or 'all' / empty for every campus (School Admin, Super Admin without a Working campus)
export const officeDashboardService  = (campusId) => handleApiCall(() => a.officeDashboardApi(campusId === 'all' ? null : campusId), 'Failed to load the dashboard')
export const teacherDashboardService = (campusId) => handleApiCall(() => a.teacherDashboardApi(campusId), 'Failed to load the dashboard')
export const studentDashboardService = ()         => handleApiCall(() => a.studentDashboardApi(), 'Failed to load the dashboard')
