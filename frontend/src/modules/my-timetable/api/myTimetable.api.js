import api from '@/lib/api'
import { handleApiCall } from '@/lib/apiUtils'

// the student's own class timetable (class + section from their enrollment)
export const myTimetableService = () => handleApiCall(() => api.get('/me/timetable'), 'Could not load your timetable')
