import SuperAdminOnly from '../components/SuperAdminOnly'
import SchoolSettingsPage from '../pages/SchoolSettingsPage'

export const schoolSettingsRoutes = [
  { index: true, element: <SuperAdminOnly><SchoolSettingsPage /></SuperAdminOnly> },
]
