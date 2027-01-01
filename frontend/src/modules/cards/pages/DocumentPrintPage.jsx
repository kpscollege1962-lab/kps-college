import { useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeft, Pencil, Printer, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import PersonPhoto from '@/components/photo/PersonPhoto'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { documentPrintService, peopleService, personService, templateService } from '../services/cards.service'
import { useCardSample } from '../hooks/useCardSample'
import { isCardSize, isDocumentKind } from '../utils/design'
import { dmy, longDay, todayIso } from '../utils/fields'
import CardThumb from '../components/CardThumb'
import CardPrint from '../components/CardPrint'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'

const ALL = 'all'

// Cards & certificates → Printouts → one of the school's own documents → Print: pick students
// (class / section / search) or staff, tick them, set the date and an optional line for everyone,
// Print. Each copy is filled with that person's details as they are today. Nothing is kept.
export default function DocumentPrintPage() {
  const { campusId, canDesign, withCampus } = useOutletContext()
  const { templateId } = useParams()
  const q = useFeeQuery(`card-template:${campusId}:${templateId}`, () => templateService(campusId, templateId))
  const tpl = q.data?.template
  if (q.loading) return <Skeleton className="h-96 rounded-xl" />
  if (q.error) return <p className="text-sm text-destructive">{q.error}</p>
  if (!tpl || !isDocumentKind(tpl.kind)) return <p className="text-sm text-muted-foreground">This design is not one of the school&apos;s documents.</p>
  return <DocumentPrint key={tpl.id} tpl={tpl} campusId={campusId} canDesign={canDesign} withCampus={withCampus} />
}

function DocumentPrint({ tpl, campusId, canDesign, withCampus }) {
  const navigate = useNavigate()
  const sample = useCardSample(campusId)
  const printJob = usePrintJob()
  const [audience, setAudience] = useState(tpl.audience === 'staff' ? 'staff' : 'student')
  const [classId, setClassId] = useState(ALL)
  const [sectionId, setSectionId] = useState(ALL)
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState(() => new Set())
  const [date, setDate] = useState(todayIso())
  const [extra, setExtra] = useState('')
  const [preview, setPreview] = useState(null) // { id, data }
  const [busy, setBusy] = useState(false)

  // the whole campus once; class, section and search filter in the browser (the class list
  // never empties while a new list loads)
  const { activeSession } = useSessionContext() // the sidebar session: whose students are listed
  const people = useFeeQuery(`card-people:${campusId}:${audience}:${activeSession?.id ?? ''}`, () => peopleService(campusId, { type: audience, sessionId: activeSession?.id }))
  const classes = people.data?.classes ?? []
  const sections = classes.find((c) => String(c.id) === classId)?.sections ?? []
  const needle = search.trim().toLowerCase()
  const rows = useMemo(() => (people.data?.rows ?? []).filter((r) => (
    (audience !== 'student' || classId === ALL || String(r.classGroupId) === classId)
    && (audience !== 'student' || sectionId === ALL || String(r.sectionId) === sectionId)
    && (!needle || [r.name, r.fatherName, r.code].some((v) => String(v ?? '').toLowerCase().includes(needle)))
  )), [people.data, needle, audience, classId, sectionId])
  const allShown = rows.length > 0 && rows.every((r) => picked.has(r.id))

  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const tickShown = (on) => setPicked((s) => { const n = new Set(s); for (const r of rows) { if (on) n.add(r.id); else n.delete(r.id) } return n })
  const switchAudience = (v) => { setAudience(v); setPicked(new Set()); setClassId(ALL); setSectionId(ALL); setPreview(null) }
  const showPerson = async (r) => {
    const res = await personService(campusId, audience, r.id)
    if (!res.success) { toast.error(res.message); return }
    setPreview({ id: r.id, data: res.data.data })
  }
  const filled = { title: tpl.name, issue_date: dmy(date), issue_date_long: longDay(date), extra: extra || sample.extra, code: '', valid_until: '' }
  const previewData = { ...sample, ...(preview?.data ?? {}), ...filled }

  // the ticked people in the order of the list on screen (ticked ones no longer shown come last)
  const ordered = () => {
    const shownIds = (people.data?.rows ?? []).map((r) => r.id).filter((id) => picked.has(id))
    return [...shownIds, ...[...picked].filter((id) => !shownIds.includes(id))]
  }
  const print = async (ids = ordered()) => {
    if (!ids.length) { toast.error('Tick who to print it for'); return }
    setBusy(true)
    const r = await documentPrintService(campusId, tpl.id, { audience, ids, date, extraText: extra.trim() || null })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    printJob.print(<CardPrint design={r.data.design} cards={r.data.items.map((it) => ({ key: it.id, data: it.data }))} />)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Link to={withCampus('/portal/cards/printouts')} className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3" /> Printouts</Link>
          <h2 className="text-base font-semibold">Print: {tpl.name}</h2>
          <p className="text-xs text-muted-foreground">Tick the {audience === 'staff' ? 'staff' : 'students'} to print it for. Each copy carries that person&apos;s details as they are today.</p>
        </div>
        {canDesign && <Button size="sm" variant="outline" onClick={() => navigate(withCampus(`/portal/cards/templates/${tpl.id}`))}><Pencil /> Edit design</Button>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          <div className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor="doc-date">Date on it ({'{issue_date}'})</Label>
              <Input id="doc-date" type="date" value={date} onChange={(e) => setDate(e.target.value || todayIso())} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="doc-extra">A line for everyone ({'{extra}'}, optional)</Label>
              <Input id="doc-extra" value={extra} maxLength={300} placeholder="e.g. For the annual sports day" onChange={(e) => setExtra(e.target.value)} />
            </div>
          </div>

          <div className="rounded-xl border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b p-2">
              {tpl.audience === 'any' && (
                <Select value={audience} onValueChange={switchAudience}>
                  <SelectTrigger className="h-8 w-28"><SelectValue>{(v) => (v === 'staff' ? 'Staff' : 'Students')}</SelectValue></SelectTrigger>
                  <SelectContent><SelectItem value="student">Students</SelectItem><SelectItem value="staff">Staff</SelectItem></SelectContent>
                </Select>
              )}
              {audience === 'student' && (
                <>
                  <Select value={classId} onValueChange={(v) => { setClassId(v); setSectionId(ALL) }}>
                    <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => (v === ALL ? 'All classes' : classNameText(classes.find((c) => String(c.id) === v)?.name))}</SelectValue></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>All classes</SelectItem>
                      {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}>{classNameText(c.name)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {classId !== ALL && sections.length > 1 && (
                    <Select value={sectionId} onValueChange={setSectionId}>
                      <SelectTrigger className="h-8 w-32"><SelectValue>{(v) => (v === ALL ? 'All sections' : sections.find((s) => String(s.id) === v)?.name)}</SelectValue></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL}>All sections</SelectItem>
                        {sections.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                </>
              )}
              <div className="relative min-w-40 flex-1">
                <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input className="h-8 pl-7" placeholder={audience === 'student' ? 'Name, father, GR No' : 'Name, father, employee no'} value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <Button size="sm" variant="outline" disabled={!rows.length} onClick={() => tickShown(!allShown)}>{allShown ? 'Untick these' : `Tick all ${rows.length}`}</Button>
            </div>
            <div className="max-h-[56vh] overflow-y-auto">
              {people.loading ? (
                <div className="space-y-1 p-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10" />)}</div>
              ) : people.error ? (
                <p className="p-3 text-sm text-destructive">{people.error}</p>
              ) : !rows.length ? (
                <p className="p-3 text-sm text-muted-foreground">Nobody here.</p>
              ) : rows.map((r) => (
                <div key={r.id} className={`flex items-center gap-2 border-b px-2 py-1.5 last:border-b-0 ${preview?.id === r.id ? 'bg-primary/5' : ''}`}>
                  <Checkbox checked={picked.has(r.id)} onCheckedChange={() => toggle(r.id)} aria-label={`Print for ${r.name}`} />
                  <PersonPhoto url={r.photoUrl} name={r.name} className="size-8" />
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => showPerson(r)} title="See their copy">
                    <span className="block truncate text-sm font-medium">{r.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[r.className && classLabelText(r.className, r.sectionName), r.code && (audience === 'student' ? `GR ${r.code}` : r.code), r.fatherName && `s/o ${r.fatherName}`].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                  <Button size="xs" variant="ghost" disabled={busy || printJob.printing} onClick={() => print([r.id])} title={`Print only for ${r.name}`}><Printer className="size-3.5" /></Button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-xl border bg-card p-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">{preview ? 'Their copy' : 'Preview (click a name to see their copy)'}</p>
            <div className="flex justify-center rounded-lg bg-muted/40 p-3">
              <CardThumb design={tpl.design} data={previewData} box={isCardSize(tpl.design.size) ? 150 : 300} sides={isCardSize(tpl.design.size) ? 'both' : 'front'} />
            </div>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-sm"><span className="text-2xl font-semibold tabular-nums">{picked.size}</span> {audience === 'staff' ? 'staff' : 'students'} ticked</p>
            <p className="mt-1 text-xs text-muted-foreground">Printed straight away; nothing is saved or sent to their portal.</p>
            <Button className="mt-3 w-full" disabled={busy || printJob.printing || !picked.size} onClick={() => print()}>
              <Printer /> {busy ? 'Preparing…' : picked.size ? `Print for ${picked.size}` : 'Print'}
            </Button>
          </div>
        </div>
      </div>
      {printJob.portal}
    </div>
  )
}
