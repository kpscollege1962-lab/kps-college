import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Building2, Globe, ChevronDown, Check, Loader2 } from 'lucide-react'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { contextLabels } from '@/shells/portal/utils/roleLabels'
import WorkingCampusPicker from './WorkingCampusPicker'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'

// Shows the signed-in account's workspace: ALL its roles together ("Teacher · Accountant") and
// the campus. There is no switching between roles: the sidebar already has every role's entries.
// A person with roles at both campuses gets a campus picker (the roles of that campus open).
// A Super Admin also gets the "Working campus" picker underneath.
export default function SidebarContext({ collapsed }) {
  const navigate = useNavigate()
  // baseRole = the real workspace (activeRole may carry the Super Admin's picked campus)
  const { baseRole: activeRole, myCampuses, openWorkspace, canPickCampus } = useRoleContext()
  const [switching, setSwitching] = useState(false)

  if (!activeRole) return null

  const Icon = activeRole.layer === 'campus' ? Building2 : Globe
  const { primary: primaryLabel, secondary: secondaryLabel } = contextLabels(activeRole)
  const twoCampuses = myCampuses.length > 1

  const changeCampus = async (campus) => {
    if (campus.id === activeRole.campusId || switching) return
    setSwitching(true)
    try {
      await openWorkspace(campus.id)
      navigate('/portal', { replace: true })
    } catch (err) {
      toast.error(err?.message || 'Could not open that campus. Please try again.')
    } finally {
      setSwitching(false)
    }
  }

  const campusPicker = twoCampuses && (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={switching}
        title={`Campus: ${activeRole.campusName}`}
        className={collapsed
          ? 'flex w-full items-center justify-center rounded-lg py-2 outline-none text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent'
          : 'mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left outline-none hover:bg-sidebar-accent'}
      >
        {switching ? <Loader2 className="w-4 h-4 shrink-0 animate-spin text-muted-foreground" /> : <Building2 className="w-4 h-4 shrink-0 text-muted-foreground" />}
        {!collapsed && (
          <>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground leading-tight">Campus</p>
              <p className="truncate text-sm font-medium text-sidebar-foreground leading-tight">{activeRole.campusName}</p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side={collapsed ? 'right' : 'bottom'} className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Work in campus</p>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuGroup>
          {myCampuses.map((campus) => (
            <DropdownMenuItem key={campus.id} onClick={() => changeCampus(campus)} disabled={switching}>
              <Building2 className="w-4 h-4 mr-2 shrink-0" />
              <span className="flex-1 truncate">{campus.name}</span>
              {campus.id === activeRole.campusId && <Check className="w-3.5 h-3.5 ml-2 shrink-0 text-primary" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  // ── Collapsed: icon only with tooltip ──────────────────────────────────────
  if (collapsed) {
    return (
      <div className="px-2 py-2 border-b border-border flex flex-col items-center gap-1">
        <Tooltip>
          <TooltipTrigger render={<div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center cursor-default" />}>
            <Icon className="w-4 h-4 text-primary" />
          </TooltipTrigger>
          <TooltipContent side="right">
            <p className="font-medium">{primaryLabel}</p>
            <p className="text-xs text-muted-foreground">{secondaryLabel}</p>
          </TooltipContent>
        </Tooltip>
        {campusPicker}
        {canPickCampus && <WorkingCampusPicker collapsed />}
      </div>
    )
  }

  // ── Expanded ────────────────────────────────────────────────────────────────
  return (
    <div className="px-2 py-1.5 border-b border-border">
      <div className="flex items-center gap-2.5 px-3 py-2.5 w-full">
        <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0 text-left">
          <p className="text-sm font-semibold text-sidebar-foreground truncate leading-tight" title={primaryLabel}>{primaryLabel}</p>
          {!twoCampuses && <p className="text-xs text-muted-foreground truncate leading-tight">{secondaryLabel}</p>}
        </div>
      </div>
      {campusPicker}
      {canPickCampus && <WorkingCampusPicker />}
    </div>
  )
}
