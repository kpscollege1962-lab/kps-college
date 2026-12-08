import { useSelector } from 'react-redux'
import { Navigate, Outlet, useLocation } from 'react-router'

// Requires an open workspace (all the account's roles at one campus, see utils/workspace.js)
// before allowing access to the portal. Otherwise (also a session opened by an older version
// with a single role) it goes through /portal/select-role, which opens it and comes back to the
// intended destination.
export default function ContextGuard() {
  const activeRole = useSelector((state) => state.roleContext.activeRole)
  const location   = useLocation()

  if (!activeRole?.merged) {
    return (
      <Navigate
        to="/portal/select-role"
        state={{ from: location }}
        replace
      />
    )
  }

  return <Outlet />
}
