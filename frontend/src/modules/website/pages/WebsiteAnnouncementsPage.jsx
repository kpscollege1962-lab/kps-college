import { useState } from 'react'
import { useAbility } from '@casl/react'
import { toast } from 'sonner'
import { ExternalLink, Megaphone, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { longDate } from '@/modules/fees/utils/feeFormat'
import AnnouncementDialog from '../components/AnnouncementDialog'
import { announcementsService, deleteAnnouncementService, updateAnnouncementService } from '../services/website.service'
import { STATE, SITE_PAGES, announcementState } from '../utils/websiteFormat'

const FILTERS = [['all', 'All'], ['live', 'On the website'], ['scheduled', 'Scheduled'], ['ended', 'Ended'], ['hidden', 'Hidden']]

// Portal → Website → Announcements (Super Admin, School Admin).
export default function WebsiteAnnouncementsPage() {
  const ability = useAbility(AbilityContext)
  const canEdit = ability.can('update', 'WebsiteAnnouncement')
  const q = useFeeQuery('web-announcements', () => announcementsService())
  const [filter, setFilter] = useState('all')
  const [dialog, setDialog] = useState(null) // { announcement? }
  const [confirm, setConfirm] = useState(null)

  if (q.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  const { today, campuses, announcements } = q.data
  const withState = announcements.map((a) => ({ ...a, state: announcementState(a, today) }))
  const count = (k) => (k === 'all' ? withState.length : withState.filter((a) => a.state === k).length)
  const shown = filter === 'all' ? withState : withState.filter((a) => a.state === filter)

  const togglePublished = async (a) => {
    const r = await updateAnnouncementService(a.id, { isPublished: !a.isPublished })
    if (!r.success) { toast.error(r.message); return }
    toast.success(r.data.isPublished ? 'Shown on the website' : 'Hidden from the website')
    q.reload()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={cn('rounded-full px-3 py-1 text-xs font-medium', filter === k ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground')}
            >
              {label} <span className="opacity-70">{count(k)}</span>
            </button>
          ))}
        </div>
        {canEdit && <Button className="ml-auto" onClick={() => setDialog({})}><Plus className="size-4" /> New announcement</Button>}
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-14 text-center text-sm text-muted-foreground">
          <Megaphone className="size-8 opacity-40" />
          {announcements.length ? 'Nothing in this list.' : 'No announcements yet. They slide across the top of the website’s home page.'}
        </div>
      ) : (
        <div className="space-y-2">
          {shown.map((a) => (
            <div key={a.id} className={cn('rounded-xl border bg-card p-4', a.isPinned && a.state === 'live' ? 'border-amber-300 dark:border-amber-700' : 'border-border')}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={cn('rounded-full px-2 py-0.5 font-medium', STATE[a.state].className)}>{STATE[a.state].label}</span>
                    {a.isPinned && <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400"><Star className="size-3 fill-current" />Important</span>}
                    <span className="text-muted-foreground">{a.campusName ?? 'Whole school'}</span>
                    <span className="text-muted-foreground">· {longDate(a.startsOn)}{a.endsOn ? ` to ${longDate(a.endsOn)}` : ', no end date'}</span>
                  </div>
                  <p className="mt-1 font-semibold">{a.title}</p>
                  {a.body && <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-sm text-muted-foreground">{a.body}</p>}
                  {a.linkUrl && (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-primary">
                      <ExternalLink className="size-3" />{a.linkLabel || 'Read more'} → {SITE_PAGES.find((p) => p.value === a.linkUrl)?.label ?? a.linkUrl}
                    </p>
                  )}
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <label className="mr-2 flex items-center gap-1.5 text-xs text-muted-foreground" title="Show on the website">
                      <Switch size="sm" checked={a.isPublished} onCheckedChange={() => togglePublished(a)} /> Shown
                    </label>
                    <Button size="icon-sm" variant="ghost" title="Edit" onClick={() => setDialog({ announcement: a })}><Pencil className="size-4" /></Button>
                    <Button size="icon-sm" variant="ghost" title="Remove" onClick={() => setConfirm(a)}><Trash2 className="size-4" /></Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {dialog && (
        <AnnouncementDialog
          open
          key={dialog.announcement?.id ?? 'new'}
          onOpenChange={(v) => !v && setDialog(null)}
          announcement={dialog.announcement}
          campuses={campuses}
          onSaved={() => q.reload()}
        />
      )}

      <AlertDialog open={Boolean(confirm)} onOpenChange={(v) => !v && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove “{confirm?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>It is taken off the website and cannot be brought back. To keep it for later, switch “Shown” off instead.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                const r = await deleteAnnouncementService(confirm.id)
                if (!r.success) { toast.error(r.message); return }
                toast.success('Announcement removed')
                setConfirm(null)
                q.reload()
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
