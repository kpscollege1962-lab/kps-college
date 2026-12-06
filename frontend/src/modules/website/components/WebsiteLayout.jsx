import { NavLink, Outlet } from 'react-router'
import { useAbility } from '@casl/react'
import { ExternalLink } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// Portal → Website: what the public website shows. Announcements and Gallery: Super Admin and
// School Admin; Page content (the text of the pages): Super Admin.
export default function WebsiteLayout() {
  const ability = useAbility(AbilityContext)
  const tabs = [
    ability.can('read', 'WebsiteAnnouncement') && { path: 'announcements', label: 'Announcements' },
    ability.can('read', 'WebsiteGallery') && { path: 'gallery', label: 'Gallery' },
    ability.can('update', 'WebsiteContent') && { path: 'content', label: 'Page content' },
  ].filter(Boolean)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Website</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">What visitors see on the school&apos;s public website</p>
        </div>
        <Button variant="outline" nativeButton={false} render={<a href="/?view=site" target="_blank" rel="noopener noreferrer" />}>
          <ExternalLink className="size-4" /> Open website
        </Button>
      </div>
      <nav className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
        {tabs.map((t) => (
          <NavLink
            key={t.path}
            to={t.path}
            className={({ isActive }) => cn(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm',
              isActive ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      {tabs.length ? <Outlet /> : <p className="text-sm text-muted-foreground">You do not have access to the website settings.</p>}
    </div>
  )
}
