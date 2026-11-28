import { useCallback, useState } from 'react'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { listSubmissionsService, markSubmissionDoneService } from '../services/homework.service'

// The class list for one homework with each student's hand-in (teacher's review). Loads while
// `homeworkId` is set; `toggleChecked` marks a hand-in checked or takes the tick back.
export const useSubmissions = (campusId, homeworkId) => {
  const query = useFeeQuery(
    campusId && homeworkId ? `${campusId}|${homeworkId}` : null,
    () => listSubmissionsService(campusId, homeworkId),
  )
  const [busyId, setBusyId] = useState(null)
  const { reload } = query

  const toggleChecked = useCallback(async (submission) => {
    setBusyId(submission.id)
    const result = await markSubmissionDoneService(campusId, homeworkId, submission.id, submission.status !== 'done')
    setBusyId(null)
    if (result.success) reload()
    return result
  }, [campusId, homeworkId, reload])

  return { ...query, busyId, toggleChecked }
}
