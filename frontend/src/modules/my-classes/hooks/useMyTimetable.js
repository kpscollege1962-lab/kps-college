import { useEffect, useState } from 'react'
import { getMyTimetableService } from '../services/teacherWorkspace.service'

// The signed-in teacher's own timetable at a campus (today's: a temporary timetable when one is
// issued for today, with `temp`; postingEntries = the normal timetable then, for posting work).
export const useMyTimetable = (campusId) => {
  const [entries, setEntries] = useState([])
  const [postingEntries, setPostingEntries] = useState(null)
  const [temp, setTemp] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!campusId) return
    let alive = true
    setLoading(true)
    setError(null)
    getMyTimetableService(campusId).then((result) => {
      if (!alive) return
      setLoading(false)
      if (result.success) {
        setEntries(result.data.entries)
        setPostingEntries(result.data.postingEntries ?? null)
        setTemp(result.data.temp ?? null)
      } else setError(result.message)
    })
    return () => { alive = false }
  }, [campusId])

  return { entries, postingEntries, temp, loading, error }
}