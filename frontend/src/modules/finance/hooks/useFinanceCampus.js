import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import ROLES from '@/constants/roles'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useCampusList } from '@/modules/assignments/hooks/useCampusList'

// Which campus Accounts & finance shows. Super Admin and School Admin pick: "All campuses"
// (everything of both campuses together, read only) or one campus (?campus=all|<id>; Super Admin
// starts on the Working campus when one is set). Every other role: their own campus.
export const useFinanceCampus = () => {
  const { activeRole } = useRoleContext()
  const [params, setParams] = useSearchParams()
  const global = [ROLES.SUPER_ADMIN, ROLES.SCHOOL_ADMIN].includes(activeRole?.roleName)
  const { campuses, fetchCampuses } = useCampusList()
  useEffect(() => { if (global) fetchCampuses() }, [global, fetchCampuses])

  if (!global) return { campusId: activeRole?.campusId ?? null, canPick: false, campuses: [], pickCampus: () => {} }
  const wanted = params.get('campus')
  const campusId = wanted === 'all' ? 'all'
    : Number(wanted) || (activeRole?.roleName === ROLES.SUPER_ADMIN && activeRole?.campusId) || 'all'
  const pickCampus = (id) => {
    const next = new URLSearchParams()
    next.set('campus', String(id))
    setParams(next)
  }
  return { campusId, canPick: true, campuses, pickCampus }
}
