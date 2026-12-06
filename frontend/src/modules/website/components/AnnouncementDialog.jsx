import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { createAnnouncementService, updateAnnouncementService } from '../services/website.service'
import { SITE_PAGES, todayIso } from '../utils/websiteFormat'

const NONE = 'none'
const OTHER = 'other'
const ALL = 'all'

const formOf = (a) => {
  const page = a?.linkUrl ? (SITE_PAGES.some((p) => p.value === a.linkUrl) ? a.linkUrl : OTHER) : NONE
  return {
    title: a?.title ?? '',
    body: a?.body ?? '',
    campusId: a?.campusId ? String(a.campusId) : ALL,
    startsOn: a?.startsOn ?? todayIso(),
    endsOn: a?.endsOn ?? '',
    link: page,
    linkUrl: page === OTHER ? a.linkUrl : '',
    linkLabel: a?.linkLabel ?? '',
    isPinned: Boolean(a?.isPinned),
    isPublished: a ? a.isPublished : true,
  }
}

// New / edit announcement. Shown on the website from "Show from" to "Until" (empty = until removed
// or hidden). Important ones come first and are marked in the sliding strip.
export default function AnnouncementDialog({ open, onOpenChange, announcement, campuses, onSaved }) {
  const [form, setForm] = useState(() => formOf(announcement))
  const [busy, setBusy] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const save = async () => {
    if (!form.title.trim()) { toast.error('Write a title'); return }
    if (form.endsOn && form.endsOn < form.startsOn) { toast.error('"Until" is before "Show from"'); return }
    const linkUrl = form.link === NONE ? '' : form.link === OTHER ? form.linkUrl.trim() : form.link
    if (form.link === OTHER && !/^https?:\/\//i.test(linkUrl)) { toast.error('The web address must start with https://'); return }
    const body = {
      title: form.title.trim(),
      body: form.body.trim() || null,
      campusId: form.campusId === ALL ? null : Number(form.campusId),
      startsOn: form.startsOn,
      endsOn: form.endsOn || null,
      linkUrl: linkUrl || null,
      linkLabel: linkUrl ? (form.linkLabel.trim() || null) : null,
      isPinned: form.isPinned,
      isPublished: form.isPublished,
    }
    setBusy(true)
    const r = announcement ? await updateAnnouncementService(announcement.id, body) : await createAnnouncementService(body)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(announcement ? 'Announcement saved' : 'Announcement added')
    onSaved?.(r.data)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{announcement ? 'Edit announcement' : 'New announcement'}</DialogTitle>
          <DialogDescription>Shown in the sliding strip on the website&apos;s home page and on its Announcements page.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ann-title">Title</Label>
            <Input id="ann-title" value={form.title} maxLength={200} placeholder="e.g. Admissions open for the new session" onChange={(e) => set({ title: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ann-body">Message <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Textarea id="ann-body" rows={4} value={form.body} maxLength={5000} placeholder="The details parents should know" onChange={(e) => set({ body: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label>For</Label>
              <Select value={form.campusId} onValueChange={(v) => set({ campusId: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === ALL ? 'Whole school' : campuses.find((c) => String(c.id) === v)?.name ?? 'Campus')}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Whole school</SelectItem>
                  {campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ann-from">Show from</Label>
              <Input id="ann-from" type="date" value={form.startsOn} onChange={(e) => set({ startsOn: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ann-to">Until <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input id="ann-to" type="date" value={form.endsOn} min={form.startsOn || undefined} onChange={(e) => set({ endsOn: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>Button to</Label>
              <Select value={form.link} onValueChange={(v) => set({ link: v })}>
                <SelectTrigger className="w-full">
                  <SelectValue>{(v) => (v === NONE ? 'No button' : v === OTHER ? 'Another web address' : SITE_PAGES.find((p) => p.value === v)?.label)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No button</SelectItem>
                  {SITE_PAGES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                  <SelectItem value={OTHER}>Another web address</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.link !== NONE && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ann-label">Button text</Label>
                <Input id="ann-label" value={form.linkLabel} maxLength={60} placeholder="Read more" onChange={(e) => set({ linkLabel: e.target.value })} />
              </div>
            )}
          </div>
          {form.link === OTHER && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ann-url">Web address</Label>
              <Input id="ann-url" value={form.linkUrl} maxLength={500} placeholder="https://..." onChange={(e) => set({ linkUrl: e.target.value })} />
            </div>
          )}
          <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 text-sm">
            <Checkbox checked={form.isPinned} onCheckedChange={(v) => set({ isPinned: Boolean(v) })} className="mt-0.5" />
            <span><span className="font-medium">Important</span><span className="block text-xs text-muted-foreground">Comes first and is marked “Important” in the strip.</span></span>
          </label>
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
            <span><span className="font-medium">Show on the website</span><span className="block text-xs text-muted-foreground">Switch off to keep it as a draft.</span></span>
            <Switch checked={form.isPublished} onCheckedChange={(v) => set({ isPublished: Boolean(v) })} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy} onClick={save}>{announcement ? 'Save' : 'Add announcement'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
