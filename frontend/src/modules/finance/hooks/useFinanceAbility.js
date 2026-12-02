import { useMemo } from 'react'
import { useOutletContext } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'

// The user's permissions on the Accounts & finance pages. With "All campuses" chosen the pages are
// read only (adding, approving, paying is done on one campus), so only `read` passes.
export const useFinanceAbility = () => {
  const ability = useAbility(AbilityContext)
  const { allCampuses } = useOutletContext() ?? {}
  return useMemo(() => (allCampuses
    ? { can: (action, subject) => action === 'read' && ability.can(action, subject) }
    : ability), [ability, allCampuses])
}
