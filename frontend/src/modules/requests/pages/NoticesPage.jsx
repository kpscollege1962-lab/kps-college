import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { toLocalDateString } from '@/lib/dateUtils'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { listClassesService } from '@/modules/classes/services/classes.service'
import {
  myNoticesService, noticesService, createNoticeService, updateNoticeService, deleteNoticeService,
} from '../services/requests.service'
import { AUDIENCE, fmtDay } from '../utils/requestFormat'
import NoticeCard from '../components/NoticeCard'
import TodoPanel from '../components/TodoPanel'

const STATE = {
  live: ['Showing', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'],
  scheduled: ['Scheduled', 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200'],
  ended: ['Ended', 'bg-muted text-muted-foreground'],
  hidden: ['Hidden', 'bg-muted text-muted-foreground'],
}

// Notices / alerts inside the portal. Everyone reads the ones meant for them; the office (Super
// Admin, School Admin, Campus Admin, Principal) also posts them: tab "Post notices". URL: tab.
// tabs for whoever posts notices (office): the notices by who they are for, and my own to-do list
const POST_TABS = [
  { value: 'all', label: 'All notices' },
  { value: 'students', label: 'For students' },
  { value: 'staff', label: 'For staff' },
  { value: 'everyone', label: 'For everyone' },
  { value: 'todo', label: 'To do' },
]

export default function NoticesPage() {
  const ability = useAbility(AbilityContext)
  const canPost = ability.can('create', 'Notice')
  const [params, setParams] = useSearchParams()
  const tab = POST_TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'all'
  const setTab = (t) => { const n = new URLSearchParams(params); if (t === 'all') n.delete('tab'); else n.set('tab', t); setParams(n, { replace: true }) }
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{canPost && tab === 'todo' ? 'To do' : 'Notices'}</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {!canPost ? 'School notices and alerts for you.'
            : tab === 'todo' ? 'Your own task list: only you see it.'
              : 'Post notices for students, staff or everyone, at one campus or both.'}
        </p>
      </div>
      {canPost && (
        <div className="flex flex-wrap gap-1">
          {POST_TABS.map((t) => (
            <Button key={t.value} type="button" size="sm" variant={tab === t.value ? 'default' : 'outline'} onClick={() => setTab(t.value)}>{t.label}</Button>
          ))}
        </div>
      )}
      {!canPost ? <MyNotices /> : tab === 'todo' ? <TodoPanel /> : <ManageNotices audience={tab === 'all' ? null : tab} />}
    </div>
  )
}

function MyNotices() {
  const q = useFeeQuery('my-notices', () => myNoticesService())
  const list = q.data?.notices ?? []
  return (
    <div className="space-y-2">
      {q.loading && <Skeleton className="h-32 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !list.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No notices right now.</div>}
      {list.map((n) => <NoticeCard key={n.id} notice={n} />)}
    </div>
  )
}

function ManageNotices({ audience }) {
  // Super Admin / School Admin: one campus or both (the list merges both campuses' notices)
  const scope = useCampusScope({ allowAll: true })
  const campusId = scope.campusId
  const ids = scope.isAll ? scope.campuses.map((c) => c.id) : campusId ? [campusId] : []
  const q = useFeeQuery(ids.length ? `${ids.join(',')}|notices` : null, async () => {
    const all = await Promise.all(ids.map((id) => noticesService(id)))
    const bad = all.find((r) => !r.success)
    if (bad) return bad
    const seen = new Map()
    for (const r of all) for (const n of r.data.notices) seen.set(n.id, n) // a notice for all campuses comes once
    const notices = [...seen.values()].sort((a, b) => String(b.startsOn).localeCompare(String(a.startsOn)) || b.id - a.id)
    return { success: true, data: { notices } }
  })
  const [editing, setEditing] = useState(null)
  const list = (q.data?.notices ?? []).filter((n) => !audience || n.audience === audience)
  const canShare = scope.canPick // Super Admin / School Admin: notices for all campuses

  const remove = async (n) => {
    if (!window.confirm(`Remove the notice “${n.title}”? To keep it, switch "Shown" off instead.`)) return
    const r = await deleteNoticeService(n.campusId ?? ids[0], n.id)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Notice removed')
    q.reload()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <CampusFilter scope={scope} />
        <Button type="button" size="sm" className="ml-auto" disabled={!ids.length} onClick={() => setEditing(audience ? { audience } : {})}><Plus className="mr-1 size-3.5" />New notice{audience ? ` ${({ students: 'for students', staff: 'for staff', everyone: 'for everyone' })[audience]}` : ''}</Button>
      </div>
      {q.loading && <Skeleton className="h-32 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !list.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No notices {audience ? `for ${audience}` : ''} yet. Press “New notice”.</div>}
      <div className="space-y-2">
        {list.map((n) => {
          const [label, cls] = STATE[n.state]
          const shared = n.campusId === null
          return (
            <div key={n.id} className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{n.title}{n.important && <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">Important</span>}</p>
                <p className="text-xs text-muted-foreground">
                  {AUDIENCE[n.audience]}{n.className ? <> · class <RichText text={classNameText(n.className)} ordinal /></> : ''} · {shared ? 'both campuses' : n.campusName}
                  {' · '}{fmtDay(n.startsOn)}{n.endsOn ? ` to ${fmtDay(n.endsOn)}` : ' onwards'}{n.createdBy ? ` · by ${n.createdBy}` : ''}
                </p>
                {n.body && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground" dir="auto">{n.body}</p>}
              </div>
              <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', cls)}>{label}</span>
              {(!shared || canShare) && (
                <div className="flex shrink-0 flex-col gap-0.5">
                  <Button type="button" size="icon-sm" variant="ghost" title="Edit" onClick={() => setEditing(n)}><Pencil className="size-3.5" /></Button>
                  <Button type="button" size="icon-sm" variant="ghost" title="Remove" onClick={() => remove(n)}><Trash2 className="size-3.5" /></Button>
                </div>
              )}
            </div>
          )
        })}
      </div>
      {editing && <NoticeDialog defaultCampusId={campusId ?? ids[0]} campuses={scope.canPick ? scope.campuses : [{ id: campusId, name: scope.campusName(campusId) }]}
        canShare={canShare} startAll={scope.isAll} notice={editing}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); q.reload() }} />}
    </div>
  )
}

// Campus: Male / Female / Both campuses (Super Admin / School Admin); a campus account: its own.
function NoticeDialog({ defaultCampusId, campuses, canShare, startAll, notice, onClose, onSaved }) {
  const isNew = !notice.id
  const { activeSession } = useSessionContext()
  const [target, setTarget] = useState(() => (isNew ? (startAll && canShare ? 'all' : String(defaultCampusId)) : notice.campusId === null ? 'all' : String(notice.campusId)))
  const campusId = target === 'all' ? null : Number(target)
  const campusLabel = (v) => (v === 'all' ? 'Both campuses' : campuses.find((c) => String(c.id) === v)?.name ?? 'Campus')
  const classesQ = useFeeQuery(campusId && activeSession?.id ? `${campusId}|${activeSession.id}|notice-classes` : null,
    () => listClassesService(campusId, { sessionId: activeSession.id, limit: 100 }))
  const classes = classesQ.data?.data ?? []
  const [f, setF] = useState(() => ({
    title: notice.title ?? '', body: notice.body ?? '', audience: notice.audience ?? 'everyone',
    classGroupId: notice.classGroupId ? String(notice.classGroupId) : 'all',
    startsOn: notice.startsOn ?? toLocalDateString(), endsOn: notice.endsOn ?? '', important: notice.important ?? false, published: notice.published ?? true,
  }))
  const [busy, setBusy] = useState(false)
  const set = (p) => setF((x) => ({ ...x, ...p }))
  const oneClassAllowed = f.audience !== 'staff' && target !== 'all'
  const save = async () => {
    setBusy(true)
    const data = {
      title: f.title.trim(), body: f.body.trim() || null, audience: f.audience, allCampuses: target === 'all',
      ...(!isNew && campusId ? { campusId } : {}),
      classGroupId: oneClassAllowed && f.classGroupId !== 'all' ? Number(f.classGroupId) : null,
      startsOn: f.startsOn, endsOn: f.endsOn || null, important: f.important, published: f.published,
    }
    // new: posted at the chosen campus (any campus for "Both"); edit: through the notice's own campus
    const r = isNew
      ? await createNoticeService(campusId ?? defaultCampusId, data)
      : await updateNoticeService(notice.campusId ?? defaultCampusId, notice.id, data)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(isNew ? 'Notice posted' : 'Notice saved')
    onSaved()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isNew ? 'New notice' : 'Edit notice'}</DialogTitle>
          <DialogDescription>Shown on the Notices page and on Home of the people it is for, between the two dates.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2"><Label htmlFor="nt-title" className="text-xs">Title</Label>
            <Input id="nt-title" dir="auto" maxLength={200} value={f.title} onChange={(e) => set({ title: e.target.value })} autoFocus /></div>
          <div className="space-y-1 sm:col-span-2"><Label htmlFor="nt-body" className="text-xs">Text (optional)</Label>
            <Textarea id="nt-body" rows={5} dir="auto" maxLength={10000} value={f.body} onChange={(e) => set({ body: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">For</Label>
            <Select value={f.audience} onValueChange={(v) => v && set({ audience: v })}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => AUDIENCE[v]}</SelectValue></SelectTrigger>
              <SelectContent>{Object.entries(AUDIENCE).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select></div>
          <div className="space-y-1"><Label className="text-xs">Campus</Label>
            <Select value={target} onValueChange={(v) => { if (v) { setTarget(v); set({ classGroupId: 'all' }) } }} disabled={!canShare}>
              <SelectTrigger className="w-full"><SelectValue>{campusLabel}</SelectValue></SelectTrigger>
              <SelectContent>
                {campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                {canShare && <SelectItem value="all">Both campuses</SelectItem>}
              </SelectContent>
            </Select></div>
          {oneClassAllowed && (
            <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Students of</Label>
              <Select value={f.classGroupId} onValueChange={(v) => v && set({ classGroupId: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === 'all' ? 'Every class' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name ?? '')} ordinal />)}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Every class</SelectItem>
                  {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
                </SelectContent>
              </Select></div>
          )}
          <div className="space-y-1"><Label htmlFor="nt-from" className="text-xs">Show from</Label>
            <Input id="nt-from" type="date" value={f.startsOn} onChange={(e) => set({ startsOn: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="nt-to" className="text-xs">Until (empty = until removed)</Label>
            <Input id="nt-to" type="date" value={f.endsOn} min={f.startsOn} onChange={(e) => set({ endsOn: e.target.value })} /></div>
          <label className="flex items-center gap-2 text-sm"><Switch checked={f.important} onCheckedChange={(v) => set({ important: v })} />Important (shown first, marked)</label>
          <label className="flex items-center gap-2 text-sm"><Switch checked={f.published} onCheckedChange={(v) => set({ published: v })} />Shown</label>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !f.title.trim() || (f.endsOn && f.endsOn < f.startsOn)} onClick={save}>{busy ? 'Saving…' : isNew ? 'Post notice' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
