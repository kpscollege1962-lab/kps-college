import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'

// Which campus the Fees page works on (?campus=all|<id>). Super Admin and School Admin pick a
// campus or "Both campuses" (school level: challans, defaulters, collection report and fee setup
// for both together), remembered between pages. Every other role: their own campus.
// (Other modules keep useFeeCampus: one campus at a time.)
export const useFeesScope = () => {
  const s = useCampusScope({ allowAll: true })
  return {
    campusId: s.isAll ? 'all' : s.campusId,
    canPick: s.canPick,
    campuses: s.campuses,
    pickCampus: (id) => s.setCampus(id === 'all' ? 'all' : Number(id), { reset: true }),
  }
}
