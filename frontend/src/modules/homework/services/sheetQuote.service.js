import { handleApiCall } from '@/lib/apiUtils'
import { getDayQuoteApi, saveDayQuoteApi } from '../api/sheetQuote.api'

export const getDayQuoteService = (date) =>
  handleApiCall(() => getDayQuoteApi(date), 'Could not load the quote of the day')

export const saveDayQuoteService = (date, quote) =>
  handleApiCall(() => saveDayQuoteApi(date, quote), 'Could not save the quote')
