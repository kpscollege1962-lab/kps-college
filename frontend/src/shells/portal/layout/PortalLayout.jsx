import { Outlet } from 'react-router'
import Sidebar from './parts/Sidebar'
import Topbar from './parts/Topbar'
import NoticeAlerts from '@/modules/requests/components/NoticeAlerts'
import WaitingAlerts from '@/modules/signatures/components/WaitingAlerts'
import TwoSessionsBanner from '@/shells/portal/components/TwoSessionsBanner'

export default function PortalLayout() {
  return (
    <div className="app-backdrop flex h-dvh overflow-hidden bg-background">
      <Sidebar />

      {/* Main column */}
      <div className="flex flex-col flex-1 min-w-0">
        <Topbar />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {/* two sessions active together (partial promotion): which one the office pages show */}
          <TwoSessionsBanner />
          <Outlet />
        </main>
      </div>
      {/* new announcements pop up with a chime, for every account */}
      <NoticeAlerts />
      {/* DMCs / certificates waiting for my signature, issue or approval */}
      <WaitingAlerts />
    </div>
  )
}
