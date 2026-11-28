import { Navigate, useLocation } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'

// /portal/exams opens the exam list for the exam office, the award lists for a teacher.
export default function ExamsHome() {
  const ability = useAbility(AbilityContext)
  const { search } = useLocation()
  const office = ability.can('read', 'ExamResults') || ability.can('update', 'Exam')
  return <Navigate to={`${office ? 'list' : 'award-lists'}${search}`} replace />
}

