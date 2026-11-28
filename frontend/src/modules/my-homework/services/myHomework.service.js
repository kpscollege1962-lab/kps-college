import { handleApiCall } from '@/lib/apiUtils'
import { listMyHomeworkApi, myHomeworkSummaryApi, handInApi, takeBackApi } from '../api/myHomework.api'

export const listMyHomeworkService = (params) =>
  handleApiCall(() => listMyHomeworkApi(params), 'Could not load your homework')

export const myHomeworkSummaryService = () =>
  handleApiCall(() => myHomeworkSummaryApi(), 'Could not load your homework')

export const handInService = (homeworkId, file, onProgress) => {
  const formData = new FormData()
  formData.append('file', file)
  return handleApiCall(
    () => handInApi(homeworkId, formData, (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100))),
    'Could not hand in your homework',
  )
}

export const takeBackService = (homeworkId) =>
  handleApiCall(() => takeBackApi(homeworkId), 'Could not take back your hand-in')
