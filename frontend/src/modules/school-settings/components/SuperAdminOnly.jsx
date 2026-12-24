import { Navigate } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'

// School settings: only the Super Admin opens the page (the server refuses everyone else too).
export default function SuperAdminOnly({ children }) {
  const ability = useAbility(AbilityContext)
  return ability.can('update', 'SchoolSettings') ? children : <Navigate to="/portal" replace />
}
