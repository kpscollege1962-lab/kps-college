import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Globe, MessageCircle, Pencil, Plus, Trash2, Users } from 'lucide-react'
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
  myNoticesService, announcementsService, createAnnouncementService, updateAnnouncementService, deleteAnnouncementService,
} from '../services/requests.service'
import { SITE_PAGES } from '@/modules/website/utils/websiteFormat'
import { AUDIENCE, fmtDay } from '../utils/requestFormat'
import NoticeCard from '../components/NoticeCard'
import TodoPanel from '../components/TodoPanel'

const STATE = {
  live: ['Showing', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'],
  scheduled: ['Scheduled', 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200'],
  ended: ['Ended', 'bg-muted text-muted-foreground'],
  hidden: ['Hidden', 'bg-muted text-muted-foreground'],
}

// Announcements: ONE place to announce anything (Dec 2026). Everyone reads the ones meant for them;
// the office (Super Admin, School Admin, Campus Admin, Principal) also posts them: to people's
// portal accounts and, Super Admin / School Admin, on the public website too. URL: tab.
// tabs for whoever posts (office): by where / who they are for, and my own to-do list
const POST_TABS = [
  { value: 'all', label: 'All' },
  { value: 'website', label: 'On the website' },
  { value: 'students', label: 'For students' },
  { value: 'staff', label: 'For staff' },
  { value: 'everyone', label: 'For everyone' },
  { value: 'todo', label: 'To do' },
]

export default function NoticesPage() {
  const ability = useAbility(AbilityContext)
  const canPost = ability.can('create', 'Notice')
  const tabs = POST_TABS.filter((t) => t.value !== 'website' || ability.can('create', 'WebsiteAnnouncement'))
  const [params, setParams] = useSearchParams()
  const tab = tabs.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'all'
  const setTab = (t) => { const n = new URLSearchParams(params); if (t === 'all') n.delete('tab'); else n.set('tab', t); setParams(n, { replace: true }) }
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{canPost && tab === 'todo' ? 'To do' : 'Announcements'}</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {!canPost ? 'School announcements for you.'
            : tab === 'todo' ? 'Your own task list: only you see it.'
              : 'Announce to students, staff or everyone (one class, one campus or both), and on the public website.'}
        </p>
      </div>
      {canPost && (
        <div className="flex flex-wrap gap-1">
          {tabs.map((t) => (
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
      {q.data && !list.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No announcements right now.</div>}
      {list.map((n) => <NoticeCard key={n.id} notice={n} />)}
    </div>
  )
}

function ManageNotices({ audience }) {
  // Super Admin / School Admin: one campus or both (the list merges both campuses' announcements)
  const scope = useCampusScope({ allowAll: true })
  const campusId = scope.campusId
  const ids = scope.isAll ? scope.campuses.map((c) => c.id) : campusId ? [campusId] : []
  const q = useFeeQuery(ids.length ? `${ids.join(',')}|announcements` : null, async () => {
    const all = await Promise.all(ids.map((id) => announcementsService(id)))
    const bad = all.find((r) => !r.success)
    if (bad) return bad
    const seen = new Map()
    for (const r of all) for (const a of r.data.announcements) seen.set(a.key, a) // one for both campuses comes once
    const list = [...seen.values()].sort((x, y) => String(y.startsOn).localeCompare(String(x.startsOn)) || String(y.key).localeCompare(String(x.key)))
    return { success: true, data: { list, canWebsite: all.some((r) => r.data.canWebsite) } }
  })
  const [editing, setEditing] = useState(null)
  const canWebsite = Boolean(q.data?.canWebsite)
  const list = (q.data?.list ?? []).filter((a) => !audience || (audience === 'website' ? a.website : a.audience === audience))
  const canShare = scope.canPick // Super Admin / School Admin: both campuses

  const remove = async (a) => {
    if (!window.confirm(`Remove “${a.title}”${a.website ? ' from the portal and the website' : ''}? To keep it, switch "Shown" off instead.`)) return
    const r = await deleteAnnouncementService(a.campusId ?? ids[0], a.key)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Announcement removed')
    q.reload()
  }
  // a new one is for the portal only; the website switch is always turned on by hand (it used to
  // start ON from the "On the website" tab, so a portal announcement went to the website too)
  const startNew = () => setEditing(audience && audience !== 'website' ? { audience } : {})

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <CampusFilter scope={scope} />
        <Button type="button" size="sm" className="ml-auto" disabled={!ids.length} onClick={startNew}><Plus className="mr-1 size-3.5" />New announcement</Button>
      </div>
      {q.loading && <Skeleton className="h-32 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !list.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">Nothing here yet. Press “New announcement”.</div>}
      <div className="space-y-2">
        {list.map((a) => {
          const [label, cls] = STATE[a.state]
          const shared = a.campusId === null
          const mayChange = (!shared || canShare) && (!a.website || canWebsite)
          return (
            <div key={a.key} className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{a.title}{a.important && <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">Important</span>}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  {a.audience !== 'none' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                      <Users className="size-3" />Portal: {AUDIENCE[a.audience]}{a.className ? <> · class <RichText text={classNameText(a.className)} ordinal /></> : ''}
                    </span>
                  )}
                  {a.website && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 font-medium text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                      <Globe className="size-3" />Website
                    </span>
                  )}
                  <span>{shared ? 'Both campuses' : a.campusName} · {fmtDay(a.startsOn)}{a.endsOn ? ` to ${fmtDay(a.endsOn)}` : ' onwards'}{a.createdBy ? ` · by ${a.createdBy}` : ''}</span>
                </div>
                {a.body && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground" dir="auto">{a.body}</p>}
              </div>
              <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', cls)}>{label}</span>
              {mayChange && (
                <div className="flex shrink-0 flex-col gap-0.5">
                  <Button type="button" size="icon-sm" variant="ghost" title="Edit" onClick={() => setEditing(a)}><Pencil className="size-3.5" /></Button>
                  <Button type="button" size="icon-sm" variant="ghost" title="Remove" onClick={() => remove(a)}><Trash2 className="size-3.5" /></Button>
                </div>
              )}
            </div>
          )
        })}
      </div>
      {editing && <AnnouncementForm defaultCampusId={campusId ?? ids[0]} campuses={scope.canPick ? scope.campuses : [{ id: campusId, name: scope.campusName(campusId) }]}
        canShare={canShare} canWebsite={canWebsite} startAll={scope.isAll} item={editing}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); q.reload() }} />}
    </div>
  )
}

const NONE = 'none'
const OTHER = 'other'
// who gets it in their portal account (Home, Notices and a pop-up with a chime)
const PORTAL = [
  { value: 'everyone', label: 'Everyone', hint: 'Students and staff' },
  { value: 'students', label: 'Students', hint: 'Student accounts' },
  { value: 'staff', label: 'Staff', hint: 'Teachers and office' },
  { value: NONE, label: 'Website only', hint: 'Not in the portal' },
]

// One form for every announcement: the portal part (who) and, for Super Admin / School Admin, the
// public website part. Campus: Male / Female / Both campuses (global roles); a campus account: its own.
function AnnouncementForm({ defaultCampusId, campuses, canShare, canWebsite, startAll, item, onClose, onSaved }) {
  const isNew = !item.key
  const { activeSession } = useSessionContext()
  const [target, setTarget] = useState(() => (isNew ? (startAll && canShare ? 'all' : String(defaultCampusId)) : item.campusId === null ? 'all' : String(item.campusId)))
  const campusId = target === 'all' ? null : Number(target)
  const campusLabel = (v) => (v === 'all' ? 'Both campuses' : campuses.find((c) => String(c.id) === v)?.name ?? 'Campus')
  const classesQ = useFeeQuery(campusId && activeSession?.id ? `${campusId}|${activeSession.id}|notice-classes` : null,
    () => listClassesService(campusId, { sessionId: activeSession.id, limit: 100 }))
  const classes = classesQ.data?.data ?? []
  const link = item.website?.linkUrl ?? ''
  const [f, setF] = useState(() => ({
    title: item.title ?? '', body: item.body ?? '', audience: item.audience ?? 'everyone',
    classGroupId: item.classGroupId ? String(item.classGroupId) : 'all',
    startsOn: item.startsOn ?? toLocalDateString(), endsOn: item.endsOn ?? '', important: item.important ?? false, published: item.published ?? true,
    website: Boolean(item.website),
    link: !link ? NONE : SITE_PAGES.some((p) => p.value === link) ? link : OTHER,
    linkUrl: link && !SITE_PAGES.some((p) => p.value === link) ? link : '',
    linkLabel: item.website?.linkLabel ?? '',
    sendMessage: false,
  }))
  const [busy, setBusy] = useState(false)
  const set = (p) => setF((x) => ({ ...x, ...p }))
  const oneClassAllowed = f.audience !== 'staff' && f.audience !== NONE && target !== 'all'
  const nowhere = f.audience === NONE && !f.website
  const portalTo = { everyone: 'everyone', students: 'students', staff: 'staff' }[f.audience]
  // spelled out above the buttons, so nobody puts it on the public website by mistake
  const whereTo = [portalTo && `the portal (${portalTo === 'everyone' ? 'students and staff' : portalTo})`, f.website && canWebsite && 'the public website'].filter(Boolean).join(' and ')
  const save = async () => {
    const linkUrl = !f.website || f.link === NONE ? null : f.link === OTHER ? f.linkUrl.trim() : f.link
    if (f.website && f.link === OTHER && !/^https?:\/\//i.test(linkUrl ?? '')) { toast.error('The web address must start with https://'); return }
    setBusy(true)
    const data = {
      title: f.title.trim(), body: f.body.trim() || null, audience: f.audience, allCampuses: target === 'all',
      ...(!isNew && campusId ? { campusId } : {}),
      classGroupId: oneClassAllowed && f.classGroupId !== 'all' ? Number(f.classGroupId) : null,
      startsOn: f.startsOn, endsOn: f.endsOn || null, important: f.important, published: f.published,
      sendMessage: f.sendMessage && f.published && f.audience !== NONE,
      website: canWebsite && f.website, linkUrl, linkLabel: linkUrl ? (f.linkLabel.trim() || null) : null,
    }
    const r = isNew
      ? await createAnnouncementService(campusId ?? defaultCampusId, data)
      : await updateAnnouncementService(item.campusId ?? defaultCampusId, item.key, data)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(isNew ? 'Announcement posted' : 'Announcement saved')
    onSaved()
  }
  const card = (active) => cn('rounded-lg border px-2.5 py-2 text-left text-sm transition-colors', active ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border bg-card hover:bg-muted')
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isNew ? 'New announcement' : 'Edit announcement'}</DialogTitle>
          <DialogDescription>Choose who gets it in their portal account{canWebsite ? ' and whether it also shows on the public website' : ''}.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2"><Label htmlFor="an-title" className="text-xs">Title</Label>
            <Input id="an-title" dir="auto" maxLength={200} value={f.title} placeholder="e.g. Annual day on 20 December" onChange={(e) => set({ title: e.target.value })} autoFocus /></div>
          <div className="space-y-1 sm:col-span-2"><Label htmlFor="an-body" className="text-xs">Message (optional)</Label>
            <Textarea id="an-body" rows={4} dir="auto" maxLength={5000} value={f.body} onChange={(e) => set({ body: e.target.value })} /></div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs">In the school portal</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PORTAL.filter((p) => p.value !== NONE || canWebsite || f.audience === NONE).map((p) => (
                <button key={p.value} type="button" aria-pressed={f.audience === p.value} className={card(f.audience === p.value)}
                  onClick={() => set({ audience: p.value, ...(p.value === NONE ? { website: true } : {}) })}>
                  <span className="block font-medium">{p.label}</span>
                  <span className="block text-[11px] text-muted-foreground">{p.hint}</span>
                </button>
              ))}
            </div>
            {f.audience !== NONE && <p className="text-[11px] text-muted-foreground">Shown on their Home and Announcements page, with a pop-up and a sound the first time they see it.</p>}
          </div>

          <div className="space-y-1"><Label className="text-xs">Campus</Label>
            <Select value={target} onValueChange={(v) => { if (v) { setTarget(v); set({ classGroupId: 'all' }) } }} disabled={!canShare}>
              <SelectTrigger className="w-full"><SelectValue>{campusLabel}</SelectValue></SelectTrigger>
              <SelectContent>
                {campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                {canShare && <SelectItem value="all">Both campuses</SelectItem>}
              </SelectContent>
            </Select></div>
          {oneClassAllowed ? (
            <div className="space-y-1"><Label className="text-xs">Students of</Label>
              <Select value={f.classGroupId} onValueChange={(v) => v && set({ classGroupId: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === 'all' ? 'Every class' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name ?? '')} ordinal />)}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Every class</SelectItem>
                  {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
                </SelectContent>
              </Select></div>
          ) : <div className="hidden sm:block" />}
          <div className="space-y-1"><Label htmlFor="an-from" className="text-xs">Show from</Label>
            <Input id="an-from" type="date" value={f.startsOn} onChange={(e) => set({ startsOn: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="an-to" className="text-xs">Until (empty = until removed)</Label>
            <Input id="an-to" type="date" value={f.endsOn} min={f.startsOn} onChange={(e) => set({ endsOn: e.target.value })} /></div>

          {canWebsite && (
            <div className={cn('space-y-2 rounded-xl border p-3 sm:col-span-2', f.website ? 'border-sky-300 bg-sky-50/60 dark:border-sky-800 dark:bg-sky-950/20' : 'border-border')}>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span><span className="inline-flex items-center gap-1 font-medium"><Globe className="size-3.5" />{f.audience === NONE ? 'On the public website' : 'Also on the public website'}</span>
                  <span className="block text-xs text-muted-foreground">
                    {f.audience === NONE ? '"Website only" is chosen above, so it goes on the website.' : 'The sliding strip on the website\'s home page and its Announcements page.'}
                  </span></span>
                {/* "Website only" above already means the website: no second switch for the same thing */}
                {f.audience !== NONE && <Switch checked={f.website} onCheckedChange={(v) => set({ website: v })} />}
              </label>
              {f.website && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1"><Label className="text-xs">Button on the website</Label>
                    <Select value={f.link} onValueChange={(v) => v && set({ link: v })}>
                      <SelectTrigger className="w-full"><SelectValue>{(v) => (v === NONE ? 'No button' : v === OTHER ? 'Another web address' : SITE_PAGES.find((p) => p.value === v)?.label)}</SelectValue></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>No button</SelectItem>
                        {SITE_PAGES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                        <SelectItem value={OTHER}>Another web address</SelectItem>
                      </SelectContent>
                    </Select></div>
                  {f.link !== NONE && (
                    <div className="space-y-1"><Label htmlFor="an-label" className="text-xs">Button text</Label>
                      <Input id="an-label" maxLength={60} value={f.linkLabel} placeholder="Read more" onChange={(e) => set({ linkLabel: e.target.value })} /></div>
                  )}
                  {f.link === OTHER && (
                    <div className="space-y-1 sm:col-span-2"><Label htmlFor="an-url" className="text-xs">Web address</Label>
                      <Input id="an-url" maxLength={500} value={f.linkUrl} placeholder="https://..." onChange={(e) => set({ linkUrl: e.target.value })} /></div>
                  )}
                </div>
              )}
            </div>
          )}

          {f.audience !== NONE && (
            <label className={cn('flex items-center justify-between gap-3 rounded-xl border p-3 text-sm sm:col-span-2', f.sendMessage ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/20' : 'border-border')}>
              <span><span className="inline-flex items-center gap-1 font-medium"><MessageCircle className="size-3.5" />Also send as a message{isNew ? '' : ' (again, if the text was changed)'}</span>
                <span className="block text-xs text-muted-foreground">
                  To {f.audience === 'staff' ? 'the staff' : f.audience === 'students' ? 'the parents' : 'the parents and the staff'}: emails go by themselves, WhatsApp messages wait under Messages.
                </span></span>
              <Switch checked={f.sendMessage} onCheckedChange={(v) => set({ sendMessage: v })} />
            </label>
          )}

          <label className="flex items-center gap-2 text-sm"><Switch checked={f.important} onCheckedChange={(v) => set({ important: v })} />Important (shown first, marked)</label>
          <label className="flex items-center gap-2 text-sm"><Switch checked={f.published} onCheckedChange={(v) => set({ published: v })} />Shown (off = draft)</label>
        </div>
        {nowhere
          ? <p className="text-xs text-destructive">Choose who sees it in the portal, or put it on the website.</p>
          : <p className="text-xs text-muted-foreground">Goes to: <b className="text-foreground">{whereTo}</b></p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || nowhere || !f.title.trim() || (f.endsOn && f.endsOn < f.startsOn)} onClick={save}>{busy ? 'Saving…' : isNew ? (f.website && canWebsite ? (portalTo ? 'Post to portal + website' : 'Post to website') : 'Post to portal') : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
