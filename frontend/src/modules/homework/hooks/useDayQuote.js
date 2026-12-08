import { useCallback, useEffect, useState } from 'react'
import { getDayQuoteService, saveDayQuoteService } from '../services/sheetQuote.service'

// The quote of the day for the assignment sheets of `date` (YYYY-MM-DD), the same on every
// proforma of both campuses. data = { quote, quoteNo, saved, setByOffice, sequence } or null
// (not loaded / failed: the sheet then prints the default quote).
export const useDayQuote = (date, enabled = true) => {
  const [state, setState] = useState({ date: null, data: null })

  useEffect(() => {
    if (!enabled || !date) return
    let cancelled = false
    getDayQuoteService(date).then((result) => {
      if (!cancelled) setState({ date, data: result.success ? result.data : null })
    })
    return () => { cancelled = true }
  }, [date, enabled])

  const save = useCallback(async (quote) => {
    const result = await saveDayQuoteService(date, quote)
    if (result.success) setState({ date, data: result.data })
    return result
  }, [date])

  const current = state.date === date
  return {
    data: current ? state.data : null,
    loading: Boolean(enabled && date && !current),
    save,
  }
}
