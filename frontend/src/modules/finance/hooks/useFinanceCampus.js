import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'

// Which campus Accounts & finance shows. Super Admin and School Admin pick: "All campuses"
// (everything of both campuses together, read only; the first time) or one campus
// (?campus=all|<id>, remembered between pages). Every other role: their own campus.
export const useFinanceCampus = () => {
  const s = useCampusScope({ allowAll: true, defaultAll: true })
  return {
    campusId: s.isAll ? 'all' : s.campusId,
    canPick: s.canPick,
    campuses: s.campuses,
    pickCampus: (id) => s.setCampus(id === 'all' ? 'all' : Number(id), { reset: true }),
  }
}
