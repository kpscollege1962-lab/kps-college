import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import ROLES from '@/constants/roles'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useCampusList } from '@/modules/assignments/hooks/useCampusList'

// Which campus the fee screens work on: a campus role's own campus, Super Admin's Working campus,
// otherwise (School Admin, Super Admin without a Working campus) the one picked (?campus= in the URL).
export const useFeeCampus = () => {
  const { activeRole } = useRoleContext()
  const [params, setParams] = useSearchParams()
  const fixedCampusId = activeRole?.roleName !== ROLES.SCHOOL_ADMIN ? activeRole?.campusId ?? null : null
  const { campuses, fetchCampuses } = useCampusList()
  useEffect(() => { if (!fixedCampusId) fetchCampuses() }, [fixedCampusId, fetchCampuses])

  const campusId = fixedCampusId ?? (Number(params.get('campus')) || campuses[0]?.id || null)
  const pickCampus = (id) => {
    const next = new URLSearchParams()
    next.set('campus', String(id))
    setParams(next)
  }
  return { campusId, canPick: !fixedCampusId, campuses, pickCampus }
}
