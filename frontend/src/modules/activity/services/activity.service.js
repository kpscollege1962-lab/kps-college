import { handleApiCall } from '@/lib/apiUtils'
import { activityApi, activityOneApi } from '../api/activity.api'

export const activityService = (params) => handleApiCall(() => activityApi(params), 'Could not load the activity log')
export const activityOneService = (id) => handleApiCall(() => activityOneApi(id), 'Could not load the changes')
