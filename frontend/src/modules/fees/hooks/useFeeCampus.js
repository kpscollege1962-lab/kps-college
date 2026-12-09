import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'

// Which campus the fee (and exams, lecture, cards, entry tests, photos...) screens work on: a
// campus role's own campus; Super Admin / School Admin pick one (?campus=, remembered between
// pages; useCampusScope). Picking a campus starts the page afresh (its filters belong to the campus).
export const useFeeCampus = () => {
  const s = useCampusScope()
  return { campusId: s.campusId, canPick: s.canPick, campuses: s.campuses, pickCampus: (id) => s.setCampus(Number(id), { reset: true }) }
}
