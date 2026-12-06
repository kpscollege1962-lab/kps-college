import { useMemo } from 'react'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { sampleService } from '../services/cards.service'
import { SAMPLE } from '../utils/fields'

// Details shown on designs before a real person is chosen: made-up person details + the campus's
// real school name, address, session, letterhead and watermark.
export const useCardSample = (campusId) => {
  const { data } = useFeeQuery(campusId ? `card-sample:${campusId}` : null, () => sampleService(campusId))
  return useMemo(() => {
    const real = Object.fromEntries(Object.entries(data?.data ?? {}).filter(([, v]) => v !== '' && v != null))
    return { ...SAMPLE, ...real }
  }, [data])
}
