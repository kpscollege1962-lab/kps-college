import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Search, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import PersonPhoto from '@/components/photo/PersonPhoto'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { createIssueService, peopleService, personService, templatesService } from '../services/cards.service'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import ROLES from '@/constants/roles'
import { useCardSample } from '../hooks/useCardSample'
import { AUDIENCES, KINDS, isCardSize, isIssuedKind } from '../utils/design'
import { dmy, hasValidity, longDay, todayIso } from '../utils/fields'
import CardThumb from '../components/CardThumb'

const ALL = 'all'
const usesExtra = (design) => design.sides.some((s) => s.elements.some((e) => e.type === 'text' && /\{extra\}/.test(e.text?.content ?? '')))

// Cards & certificates → Issue cards: one design → many people. Each person gets their own card
// with their details, a card number and QR code; they download it from their portal (My cards).
export default function IssuePage() {
  const { campusId, withCampus } = useOutletContext()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const sample = useCardSample(campusId)
  const templateId = params.get('template') ?? ''
  const templates = useFeeQuery(`card-templates:${campusId}:false`, () => templatesService(campusId, false))
  // printout designs (admit card, fee card …) and the school's documents are printed, never issued
  const list = (templates.data?.templates ?? []).filter((t) => isIssuedKind(t.kind))
  const tpl = list.find((t) => String(t.id) === templateId) ?? null

  const pickTemplate = (id) => {
    const next = new URLSearchParams(params)
    next.set('template', id)
    setParams(next, { replace: true })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3">
        <div className="grid min-w-64 gap-1.5">
          <Label>Design</Label>
          {templates.loading ? <Skeleton className="h-9 w-64" /> : (
            <Select value={templateId} onValueChange={pickTemplate}>
              <SelectTrigger className="w-72"><SelectValue>{() => tpl?.name ?? 'Choose a template'}</SelectValue></SelectTrigger>
              <SelectContent>
                {list.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name} · {KINDS[t.kind]} · {AUDIENCES[t.audience]}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </div>
        {!templates.loading && !list.length && (
          <p className="text-sm text-muted-foreground">No templates yet: make one under Templates first.</p>
        )}
      </div>
      {tpl && <IssueForm key={tpl.id} tpl={tpl} campusId={campusId} sample={sample} startStudent={Number(params.get('student')) || null} onDone={(id, sign) => navigate(withCampus(`/portal/cards/issued/${id}`, sign ? { sign: '1' } : {}))} />}
    </div>
  )
}

// `startStudent` (from the SLC status report's "Issue SLC"): that student is ticked and shown
function IssueForm({ tpl, campusId, sample, startStudent = null, onDone }) {
  const [audience, setAudience] = useState(tpl.audience === 'staff' ? 'staff' : 'student')
  const [classId, setClassId] = useState(ALL)
  const [sectionId, setSectionId] = useState(ALL)
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState(() => new Map()) // id → extra text
  const [sameExtra, setSameExtra] = useState('')
  const [form, setForm] = useState({ title: tpl.name, issueDate: todayIso(), validUntil: '' })
  const [preview, setPreview] = useState(null) // { id, data }
  const [busy, setBusy] = useState(false)
  const extra = usesExtra(tpl.design)

  // the whole campus once (rows carry classGroupId / sectionId); class, section and search filter
  // in the browser, so the class list never empties while a new list loads
  const people = useFeeQuery(`card-people:${campusId}:${tpl.id}:${audience}`, () => peopleService(campusId, {
    type: audience,
    templateId: tpl.id, // rows say who already has this card in force
  }))
  const classes = people.data?.classes ?? []
  const sections = classes.find((c) => String(c.id) === classId)?.sections ?? []
  const needle = q.trim().toLowerCase()
  // a leaving certificate also lists the students who left (marked Left school / Transferred):
  // Left the school (default) | Current students | All
  const leaving = Boolean(people.data?.leaving)
  const [who, setWho] = useState('left')
  const whoNow = leaving ? who : 'current'
  const leftCount = (people.data?.rows ?? []).filter((r) => r.left).length
  const rows = useMemo(() => (people.data?.rows ?? []).filter((r) => (
    (whoNow === 'all' || (whoNow === 'left') === Boolean(r.left))
    && (audience !== 'student' || whoNow === 'left' || classId === ALL || String(r.classGroupId) === classId)
    && (audience !== 'student' || whoNow === 'left' || sectionId === ALL || String(r.sectionId) === sectionId)
    && (!needle || [r.name, r.fatherName, r.code].some((v) => String(v ?? '').toLowerCase().includes(needle)))
  )), [people.data, needle, audience, classId, sectionId, whoNow])
  // an ID card still in force cannot be given again: withdraw it first, or wait until it expires
  const tickable = rows.filter((r) => !r.liveCard?.blocked)
  const blockedCount = rows.length - tickable.length
  const allShown = tickable.length > 0 && tickable.every((r) => picked.has(r.id))

  // a student who left: their own line starts with the reason marked when they left
  const lineFor = (id) => (people.data?.rows ?? []).find((r) => r.id === id)?.left?.reason ?? ''
  const toggle = (id) => setPicked((m) => {
    const next = new Map(m)
    if (next.has(id)) next.delete(id)
    else next.set(id, lineFor(id))
    return next
  })
  const tickShown = (on) => setPicked((m) => {
    const next = new Map(m)
    for (const r of rows) {
      if (on && r.liveCard?.blocked) continue
      if (on && !next.has(r.id)) next.set(r.id, r.left?.reason ?? '')
      if (!on) next.delete(r.id)
    }
    return next
  })
  const setLine = (id, text) => setPicked((m) => new Map(m).set(id, text))
  const switchAudience = (v) => { setAudience(v); setPicked(new Map()); setClassId(ALL); setSectionId(ALL); setPreview(null) }

  const showPerson = async (r) => {
    const res = await personService(campusId, audience, r.id)
    if (!res.success) { toast.error(res.message); return }
    setPreview({ id: r.id, data: res.data.data })
  }
  // "Issue SLC" from the SLC status report: tick and show that student once the list is here
  const [started, setStarted] = useState(false)
  const startRow = startStudent ? (people.data?.rows ?? []).find((x) => x.id === startStudent) ?? null : null
  if (!started && startStudent && people.data) {
    setStarted(true)
    if (startRow) {
      if (!startRow.left) setWho('current')
      setPicked((m) => new Map(m).set(startRow.id, startRow.left?.reason ?? ''))
    }
  }
  useEffect(() => {
    if (!started || !startStudent) return undefined
    if (!startRow) { toast.error('That student is not in this list (left from another campus, or active again?)'); return undefined }
    let alive = true
    personService(campusId, 'student', startRow.id).then((res) => { if (alive && res.success) setPreview({ id: startRow.id, data: res.data.data }) })
    return () => { alive = false }
  }, [started]) // eslint-disable-line react-hooks/exhaustive-deps
  const previewData = {
    ...sample,
    ...(preview?.data ?? {}),
    title: form.title,
    issue_date: dmy(form.issueDate),
    issue_date_long: longDay(form.issueDate),
    valid_until: dmy(form.validUntil),
    extra: (preview && picked.get(preview.id)) || sameExtra || sample.extra,
  }

  // certificates: the Principal (or the Super Admin) may sign at once (step 54): the issued page
  // opens with the Sign dialog; without it the certificate waits for the signature
  const { hasRole } = useRoleContext()
  const maySign = tpl.kind === 'certificate' && (hasRole(ROLES.PRINCIPAL) || hasRole(ROLES.SUPER_ADMIN))
  const [signNow, setSignNow] = useState(true)
  const issue = async () => {
    if (!picked.size) { toast.error('Tick who gets it'); return }
    if (form.validUntil && form.validUntil < form.issueDate) { toast.error('"Valid until" cannot be before the issue date'); return }
    setBusy(true)
    const r = await createIssueService(campusId, {
      templateId: tpl.id,
      title: form.title.trim() || tpl.name,
      audience,
      issueDate: form.issueDate,
      validUntil: hasValidity(tpl.kind) ? form.validUntil || null : null,
      people: [...picked].map(([id, text]) => ({ id, extraText: extra ? (text.trim() || sameExtra.trim() || null) : null })),
    })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(tpl.kind === 'certificate'
      ? `Prepared for ${picked.size} ${picked.size === 1 ? 'person' : 'people'}: it reaches them once it is signed`
      : `Issued to ${picked.size} ${picked.size === 1 ? 'person' : 'people'}: they can download it from their portal`)
    onDone(r.data.issue.id, maySign && signNow)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-3">
        <div className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-3">
          <div className="grid gap-1.5 sm:col-span-3">
            <Label htmlFor="iss-title">Title (shown to everyone in their portal; {'{title}'} on the design)</Label>
            <Input id="iss-title" value={form.title} maxLength={150} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="iss-date">Issue date</Label>
            <Input id="iss-date" type="date" value={form.issueDate} onChange={(e) => setForm((f) => ({ ...f, issueDate: e.target.value || todayIso() }))} />
          </div>
          {hasValidity(tpl.kind) && (
            <div className="grid gap-1.5">
              <Label htmlFor="iss-until">Valid until (optional)</Label>
              <Input id="iss-until" type="date" value={form.validUntil} min={form.issueDate} onChange={(e) => setForm((f) => ({ ...f, validUntil: e.target.value }))} />
            </div>
          )}
          {extra && (
            <div className="grid gap-1.5">
              <Label htmlFor="iss-extra">Their own line, same for all</Label>
              <Input id="iss-extra" value={sameExtra} maxLength={300} placeholder="e.g. Annual Sports Day 2026" onChange={(e) => setSameExtra(e.target.value)} />
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-center gap-2 border-b p-2">
            {tpl.audience === 'any' && (
              <Select value={audience} onValueChange={switchAudience}>
                <SelectTrigger className="h-8 w-28"><SelectValue>{(v) => (v === 'staff' ? 'Staff' : 'Students')}</SelectValue></SelectTrigger>
                <SelectContent><SelectItem value="student">Students</SelectItem><SelectItem value="staff">Staff</SelectItem></SelectContent>
              </Select>
            )}
            {leaving && (
              <div className="flex gap-1">
                {[['left', `Left the school (${leftCount})`], ['current', 'Current students'], ['all', 'All']].map(([v, label]) => (
                  <button key={v} type="button" onClick={() => setWho(v)} aria-pressed={who === v}
                    className={`rounded-full border px-2.5 py-1 text-xs ${who === v ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted'}`}>{label}</button>
                ))}
              </div>
            )}
            {audience === 'student' && whoNow !== 'left' && (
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
              <Input className="h-8 pl-7" placeholder={audience === 'student' ? 'Name, father, GR No' : 'Name, father, employee no'} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Button size="sm" variant="outline" disabled={!tickable.length} onClick={() => tickShown(!allShown)}>{allShown ? 'Untick these' : `Tick all ${tickable.length}`}</Button>
          </div>
          {blockedCount > 0 && (
            <p className="border-b bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              {blockedCount} already {blockedCount === 1 ? 'has' : 'have'} an ID card in force and cannot get another one. Withdraw the old card first (Issued → open it → Withdraw), or issue again after it expires.
            </p>
          )}

          <div className="max-h-[56vh] overflow-y-auto">
            {people.loading ? (
              <div className="space-y-1 p-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10" />)}</div>
            ) : people.error ? (
              <p className="p-3 text-sm text-destructive">{people.error}</p>
            ) : !rows.length ? (
              <p className="p-3 text-sm text-muted-foreground">Nobody here.</p>
            ) : rows.map((r) => {
              const on = picked.has(r.id)
              const live = r.liveCard
              return (
                <div key={r.id} className={`flex items-center gap-2 border-b px-2 py-1.5 last:border-b-0 ${preview?.id === r.id ? 'bg-primary/5' : ''} ${live?.blocked ? 'opacity-70' : ''}`}>
                  <Checkbox checked={on} disabled={live?.blocked && !on} onCheckedChange={() => toggle(r.id)} aria-label={`Give to ${r.name}`} />
                  <PersonPhoto url={r.photoUrl} name={r.name} className="size-8" />
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => showPerson(r)} title="See their card">
                    <span className="block truncate text-sm font-medium">{r.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[r.className && classLabelText(r.className, r.sectionName), r.code && (audience === 'student' ? `GR ${r.code}` : r.code), r.fatherName && `s/o ${r.fatherName}`, !r.photoUrl && 'no photo'].filter(Boolean).join(' · ')}
                    </span>
                    {r.left && (
                      <span className="mt-0.5 block truncate text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        {r.left.status === 'transferred' ? 'Transferred' : r.left.status === 'passed_out' ? 'Passed out' : 'Left school'}{r.left.on ? ` on ${dmy(r.left.on)}` : ''}{r.left.reason ? ` · ${r.left.reason}` : ''}
                      </span>
                    )}
                    {live && (
                      <span className={`mt-0.5 block truncate text-[11px] font-medium ${live.blocked ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground'}`}>
                        {live.blocked ? 'Has an ID card in force' : 'Already has this'}: {live.code}{live.validUntil ? ` · valid until ${dmy(live.validUntil)}` : ' · no end date'}{!live.blocked && live.extraText ? ` · “${live.extraText}”` : ''}
                      </span>
                    )}
                  </button>
                  {extra && on && (
                    <Input className="h-7 w-56 text-xs" placeholder={sameExtra || 'Their own line'} value={picked.get(r.id)} maxLength={300} onChange={(e) => setLine(r.id, e.target.value)} />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-xl border bg-card p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">{preview ? 'Their card' : 'Preview (click a name to see their card)'}</p>
          <div className="flex justify-center rounded-lg bg-muted/40 p-3">
            <CardThumb design={tpl.design} data={previewData} box={isCardSize(tpl.design.size) ? 150 : 300} sides={isCardSize(tpl.design.size) ? 'both' : 'front'} />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3">
          <p className="text-sm"><span className="text-2xl font-semibold tabular-nums">{picked.size}</span> {audience === 'staff' ? 'staff' : 'students'} ticked</p>
          <p className="mt-1 text-xs text-muted-foreground">Each gets their own card number and QR code. Their details are saved as they are today; "Re-issue" later brings in changes.</p>
          {tpl.kind === 'certificate' && (
            maySign ? (
              <label className="mt-3 flex items-start gap-2 text-xs">
                <Checkbox checked={signNow} onCheckedChange={(v) => setSignNow(Boolean(v))} />
                <span>Sign it now (Principal). Without signing, the certificate waits: it reaches the student and prints only once signed.</span>
              </label>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">The certificate reaches the student and prints only once the Principal (or the Super Admin) signs it; they are told.</p>
            )
          )}
          <Button className="mt-3 w-full" disabled={busy || !picked.size} onClick={issue}><Send /> {busy ? 'Issuing…' : picked.size ? `Issue to ${picked.size}` : 'Issue'}</Button>
        </div>
      </div>
    </div>
  )
}
