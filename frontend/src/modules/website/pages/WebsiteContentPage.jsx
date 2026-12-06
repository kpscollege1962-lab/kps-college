import { useState } from 'react'
import { toast } from 'sonner'
import { Building2, Camera, GraduationCap, Info, Phone, Plus, School, Trash2, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import PhotoUploadDialog from '@/components/photo/PhotoUploadDialog'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import {
  contentService, galleryService, removePrincipalPhotoService, saveSectionService, savePrincipalPhotoService,
} from '../services/website.service'
import { linesToList, listToLines } from '../utils/websiteFormat'

// Portal → Website → Page content (Super Admin): the text of the website's pages, section by
// section. Empty boxes hide their part of the website.
export default function WebsiteContentPage() {
  const q = useFeeQuery('web-content', () => contentService())
  if (q.loading) return <Skeleton className="h-96 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  const { content, campuses } = q.data
  // each section keeps its own form: saving one never resets what is being typed in another

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <GeneralCard data={content.general} onSaved={q.reload} />
      <AboutCard data={content.about} onSaved={q.reload} />
      <PrincipalCard data={content.principal} onSaved={q.reload} />
      <AdmissionsCard data={content.admissions} onSaved={q.reload} />
      <ContactCard data={content.contact} onSaved={q.reload} />
      <CampusesCard data={content.campuses} campuses={campuses} onSaved={q.reload} />
    </div>
  )
}

// ── shared bits ────────────────────────────────────────────────────────────────────────────
function Section({ icon, title, description, children, onSave, busy }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">{icon}{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">
        {children}
        {onSave && <div className="flex justify-end"><Button disabled={busy} onClick={onSave}>{busy ? 'Saving…' : 'Save'}</Button></div>}
      </CardContent>
    </Card>
  )
}

function Field({ label, hint, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-sm">{label}{hint && <span className="ml-1 font-normal text-muted-foreground">({hint})</span>}</Label>
      {children}
    </div>
  )
}

const useSection = (section, initial, onSaved) => {
  const [form, setForm] = useState(initial)
  const [busy, setBusy] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const save = async (data = form) => {
    setBusy(true)
    const r = await saveSectionService(section, data)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Saved: the website shows it now')
    onSaved()
  }
  return { form, set, save, busy }
}

// ── sections ───────────────────────────────────────────────────────────────────────────────
function GeneralCard({ data, onSaved }) {
  const { form, set, save, busy } = useSection('general', data, onSaved)
  const setHighlight = (i, patch) => set({ highlights: form.highlights.map((h, j) => (j === i ? { ...h, ...patch } : h)) })
  return (
    <Section icon={<School className="size-4" />} title="School and home page" description="Name, the big text on the home page and the “Why us” boxes." onSave={() => save()} busy={busy}>
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <Field label="School name"><Input value={form.schoolName} maxLength={150} onChange={(e) => set({ schoolName: e.target.value })} /></Field>
        <Field label="Short name"><Input value={form.shortName} maxLength={30} onChange={(e) => set({ shortName: e.target.value })} /></Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <Field label="Motto / tagline"><Input value={form.tagline} maxLength={200} onChange={(e) => set({ tagline: e.target.value })} /></Field>
        <Field label="Established" hint="year"><Input value={form.established} maxLength={10} placeholder="e.g. 1962" onChange={(e) => set({ established: e.target.value })} /></Field>
      </div>
      <Field label="Home page heading" hint="empty = school name"><Input value={form.heroTitle} maxLength={150} onChange={(e) => set({ heroTitle: e.target.value })} /></Field>
      <Field label="Home page text"><Textarea rows={3} value={form.heroText} maxLength={600} onChange={(e) => set({ heroText: e.target.value })} /></Field>
      <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
        <span><span className="font-medium">Show the numbers</span><span className="block text-xs text-muted-foreground">Students, teachers and staff, campuses: counted from the portal.</span></span>
        <Switch checked={form.showNumbers} onCheckedChange={(v) => set({ showNumbers: Boolean(v) })} />
      </label>
      <div className="space-y-2">
        <p className="text-sm font-medium">“Why us” boxes</p>
        {form.highlights.map((h, i) => (
          <div key={i} className="flex gap-2 rounded-lg border border-border p-2">
            <div className="flex-1 space-y-1.5">
              <Input value={h.title} maxLength={80} placeholder="Title" onChange={(e) => setHighlight(i, { title: e.target.value })} />
              <Textarea rows={2} value={h.text} maxLength={300} placeholder="One or two lines" onChange={(e) => setHighlight(i, { text: e.target.value })} />
            </div>
            <Button size="icon-sm" variant="ghost" title="Remove" onClick={() => set({ highlights: form.highlights.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></Button>
          </div>
        ))}
        {form.highlights.length < 8 && <Button variant="outline" size="sm" onClick={() => set({ highlights: [...form.highlights, { title: '', text: '' }] })}><Plus className="size-3.5" /> Add a box</Button>}
      </div>
    </Section>
  )
}

function AboutCard({ data, onSaved }) {
  const { form, set, save, busy } = useSection('about', { ...data, values: listToLines(data.values) }, onSaved)
  return (
    <Section icon={<Info className="size-4" />} title="About page" description="A blank line starts a new paragraph." onSave={() => save({ ...form, values: linesToList(form.values) })} busy={busy}>
      <Field label="Introduction"><Textarea rows={3} value={form.intro} onChange={(e) => set({ intro: e.target.value })} /></Field>
      <Field label="Our story" hint="history"><Textarea rows={5} value={form.history} onChange={(e) => set({ history: e.target.value })} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Vision"><Textarea rows={3} value={form.vision} onChange={(e) => set({ vision: e.target.value })} /></Field>
        <Field label="Mission"><Textarea rows={3} value={form.mission} onChange={(e) => set({ mission: e.target.value })} /></Field>
      </div>
      <Field label="Values" hint="one per line"><Textarea rows={4} value={form.values} onChange={(e) => set({ values: e.target.value })} /></Field>
    </Section>
  )
}

function PrincipalCard({ data, onSaved }) {
  const { form, set, save, busy } = useSection('principal', data, onSaved)
  const [photoOpen, setPhotoOpen] = useState(false)
  return (
    <Section icon={<UserRound className="size-4" />} title="Principal's message" description="Shown on the home page and the About page. No message = not shown." onSave={() => save({ name: form.name, designation: form.designation, message: form.message })} busy={busy}>
      <div className="flex gap-4">
        <button type="button" onClick={() => setPhotoOpen(true)} className="group relative size-24 shrink-0 overflow-hidden rounded-xl border border-border bg-muted" title="Add / change the photo">
          {data.photoUrl ? <img src={data.photoUrl} alt="" className="h-full w-full object-cover" /> : <UserRound className="m-auto size-10 text-muted-foreground" />}
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/55 py-1 text-[11px] text-white"><Camera className="size-3" />Photo</span>
        </button>
        <div className="grid flex-1 gap-3">
          <Field label="Name"><Input value={form.name} maxLength={120} placeholder="e.g. Mr. ..." onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label="Title"><Input value={form.designation} maxLength={80} placeholder="Principal" onChange={(e) => set({ designation: e.target.value })} /></Field>
        </div>
      </div>
      <Field label="Message"><Textarea rows={7} value={form.message} onChange={(e) => set({ message: e.target.value })} /></Field>
      <PhotoUploadDialog
        open={photoOpen}
        onOpenChange={setPhotoOpen}
        title="Principal's photo"
        name={form.name}
        currentUrl={data.photoUrl}
        onSave={async (file) => { const r = await savePrincipalPhotoService(file); if (r.success) onSaved(); return r }}
        onRemove={data.photoUrl ? async () => { const r = await removePrincipalPhotoService(); if (r.success) onSaved(); return r } : undefined}
      />
    </Section>
  )
}

function AdmissionsCard({ data, onSaved }) {
  const { form, set, save, busy } = useSection('admissions', { ...data, steps: listToLines(data.steps), documents: listToLines(data.documents) }, onSaved)
  return (
    <Section icon={<GraduationCap className="size-4" />} title="Admissions page" description="The open entry test (date, fee, classes) comes from Examination → Entry tests by itself." onSave={() => save({ intro: form.intro, steps: linesToList(form.steps), documents: linesToList(form.documents) })} busy={busy}>
      <Field label="Introduction"><Textarea rows={3} value={form.intro} onChange={(e) => set({ intro: e.target.value })} /></Field>
      <Field label="How admission works" hint="one step per line"><Textarea rows={4} value={form.steps} onChange={(e) => set({ steps: e.target.value })} /></Field>
      <Field label="Documents to bring" hint="one per line"><Textarea rows={4} value={form.documents} onChange={(e) => set({ documents: e.target.value })} /></Field>
    </Section>
  )
}

function ContactCard({ data, onSaved }) {
  const { form, set, save, busy } = useSection('contact', { ...data, phones: listToLines(data.phones) }, onSaved)
  return (
    <Section icon={<Phone className="size-4" />} title="Contact" description="On every page (footer) and on Campuses & contact." onSave={() => save({ ...form, phones: linesToList(form.phones) })} busy={busy}>
      <Field label="Address"><Input value={form.address} maxLength={300} onChange={(e) => set({ address: e.target.value })} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Phone numbers" hint="one per line"><Textarea rows={3} value={form.phones} onChange={(e) => set({ phones: e.target.value })} /></Field>
        <div className="grid gap-3">
          <Field label="WhatsApp number"><Input value={form.whatsapp} maxLength={30} placeholder="03xx-xxxxxxx" onChange={(e) => set({ whatsapp: e.target.value })} /></Field>
          <Field label="Email"><Input value={form.email} maxLength={150} onChange={(e) => set({ email: e.target.value })} /></Field>
        </div>
      </div>
      <Field label="Facebook page" hint="https://..."><Input value={form.facebook} maxLength={500} onChange={(e) => set({ facebook: e.target.value })} /></Field>
      <Field label="Google Maps link" hint="https://..."><Input value={form.mapUrl} maxLength={500} placeholder="Share → Copy link in Google Maps" onChange={(e) => set({ mapUrl: e.target.value })} /></Field>
      <Field label="Office hours"><Input value={form.officeHours} maxLength={200} placeholder="e.g. Monday to Saturday, 8:00 AM to 2:00 PM" onChange={(e) => set({ officeHours: e.target.value })} /></Field>
    </Section>
  )
}

const NO_PHOTO = 'none'

function CampusesCard({ data, campuses, onSaved }) {
  const initial = Object.fromEntries(campuses.map((c) => [c.id, { description: '', address: '', phone: '', mapUrl: '', photoId: null, ...(data[c.id] ?? {}) }]))
  const { form, set, save, busy } = useSection('campuses', initial, onSaved)
  const gallery = useFeeQuery('web-gallery-pick', () => galleryService())
  const photos = (gallery.data?.photos ?? []).filter((p) => p.isPublished)
  const setCampus = (id, patch) => set({ [id]: { ...form[id], ...patch } })
  return (
    <Section icon={<Building2 className="size-4" />} title="Campuses" description="Each campus card on the website. The picture comes from the Gallery." onSave={() => save()} busy={busy}>
      {campuses.map((c) => {
        const f = form[c.id]
        return (
          <div key={c.id} className="space-y-3 rounded-xl border border-border p-3">
            <p className="font-semibold">{c.name}</p>
            <Field label="About this campus"><Textarea rows={2} value={f.description} maxLength={1500} onChange={(e) => setCampus(c.id, { description: e.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Address"><Input value={f.address} maxLength={300} placeholder={c.address || ''} onChange={(e) => setCampus(c.id, { address: e.target.value })} /></Field>
              <Field label="Phone"><Input value={f.phone} maxLength={30} placeholder={c.phone || ''} onChange={(e) => setCampus(c.id, { phone: e.target.value })} /></Field>
            </div>
            <Field label="Google Maps link"><Input value={f.mapUrl} maxLength={500} placeholder="https://..." onChange={(e) => setCampus(c.id, { mapUrl: e.target.value })} /></Field>
            <Field label="Picture">
              <Select value={f.photoId ? String(f.photoId) : NO_PHOTO} onValueChange={(v) => setCampus(c.id, { photoId: v === NO_PHOTO ? null : Number(v) })}>
                <SelectTrigger className="w-full">
                  <SelectValue>{(v) => (v === NO_PHOTO ? 'No picture (school colours)' : (() => { const p = photos.find((x) => String(x.id) === v); return p ? `${p.album}${p.caption ? ` · ${p.caption}` : ''}` : 'Picture' })())}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PHOTO}>No picture (school colours)</SelectItem>
                  {photos.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      <span className="flex items-center gap-2"><img src={p.url} alt="" className="size-8 rounded object-cover" />{p.album}{p.caption ? ` · ${p.caption}` : ''}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
        )
      })}
    </Section>
  )
}
