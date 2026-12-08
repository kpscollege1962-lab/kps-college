import { handleApiCall } from '@/lib/apiUtils'
import { fetchAbilitiesApi } from '../api/abilities.api'

export const fetchAbilitiesService = (campusId) =>
  handleApiCall(
    () => fetchAbilitiesApi(campusId),
    'Failed to load workspace abilities'
  )
