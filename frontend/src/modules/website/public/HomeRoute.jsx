import { useSelector } from 'react-redux'
import { Navigate, useSearchParams } from 'react-router'
import HomePage from './pages/HomePage'

// The website's home page is for visitors: a signed-in person goes straight to the portal, unless
// they asked to look at the website (/?view=site: "Open website" in Portal → Website).
export default function HomeRoute() {
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated)
  const [params] = useSearchParams()
  if (isAuthenticated && params.get('view') !== 'site') return <Navigate to="/portal" replace />
  return <HomePage />
}
