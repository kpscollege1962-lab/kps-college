import api from '@/lib/api'

// The quote of the day on the assignment sheets (one per day, both campuses).
export const getDayQuoteApi = (date) => api.get(`/homework-quotes/${date}`)
export const saveDayQuoteApi = (date, quote) => api.put(`/homework-quotes/${date}`, { quote })
