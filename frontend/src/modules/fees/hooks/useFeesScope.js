import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import ROLES from '@/constants/roles'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useCampusList } from '@/modules/assignments/hooks/useCampusList'

// Which campus the Fees page works on (?campus=all|<id>). Super Admin and School Admin pick a
// campus or "Both campuses" (school level: challans, defaulters, collection report and fee setup
// for both together); Super Admin starts on the Working campus, School Admin on the first campus.
// Every other role: their own campus. (Other modules keep useFeeCampus: one campus at a time.)
export const useFeesScope = () => {
  const { activeRole } = useRoleContext()
  const [params, setParams] = useSearchParams()
  const global = [ROLES.SUPER_ADMIN, ROLES.SCHOOL_ADMIN].includes(activeRole?.roleName)
  const { campuses, fetchCampuses } = useCampusList()
  useEffect(() => { if (global) fetchCampuses() }, [global, fetchCampuses])

  if (!global) return { campusId: activeRole?.campusId ?? null, canPick: false, campuses: [], pickCampus: () => {} }
  const wanted = params.get('campus')
  const campusId = wanted === 'all' ? 'all'
    : Number(wanted) || (activeRole?.roleName === ROLES.SUPER_ADMIN && activeRole?.campusId) || campuses[0]?.id || null
  const pickCampus = (id) => {
    const next = new URLSearchParams()
    next.set('campus', String(id))
    setParams(next)
  }
  return { campusId, canPick: true, campuses, pickCampus }
}
