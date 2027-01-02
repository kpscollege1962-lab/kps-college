import { handleApiCall } from '@/lib/apiUtils'
import {
  messageSummaryApi, messagesToSendApi, messageHistoryApi, wrongNumbersApi, messageActionApi,
  messageSettingsApi, saveMessageSettingsApi, sendTestEmailApi,
} from '../api/messages.api'

export const messageSummaryService = (campusId) => handleApiCall(() => messageSummaryApi(campusId), 'Could not load the messages')
export const messagesToSendService = (campusId, kind) => handleApiCall(() => messagesToSendApi(campusId, kind), 'Could not load the messages')
export const messageHistoryService = (params) => handleApiCall(() => messageHistoryApi(params), 'Could not load the history')
export const wrongNumbersService = (campusId) => handleApiCall(() => wrongNumbersApi(campusId), 'Could not load the numbers')
export const messageSettingsService = (campusId) => handleApiCall(() => messageSettingsApi(campusId), 'Could not load the settings')
export const saveMessageSettingsService = (campusId, data) => handleApiCall(() => saveMessageSettingsApi(campusId, data), 'Could not save')
export const sendTestEmailService = (campusId) => handleApiCall(() => sendTestEmailApi(campusId), 'The test email could not be sent')

// at most 500 messages in one request: a longer list goes in parts
export const messageActionService = async (action, campusId, ids) => {
  let last = { success: true, data: {} }
  for (let i = 0; i < ids.length; i += 500) {
    last = await handleApiCall(() => messageActionApi(action, campusId, ids.slice(i, i + 500)), 'Could not save')
    if (!last.success) return last
  }
  return last
}
