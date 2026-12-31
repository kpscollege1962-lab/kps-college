import { useEffect, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Search } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useClasses } from '@/modules/classes/hooks/useClasses'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { listFeeHeadsService } from '../services/feeHeads.service'
import { listStudentFeesService, saveStudentFeesService } from '../services/feeOffice.service'
import { rupees } from '../utils/feeFormat'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import ApplyWhen from '../components/ApplyWhen'
import { appliedText } from '../utils/applyWhen'

const ALL = 'all'
const CAT = { fees: 'Fees', facilities: 'Facilities', fines: 'Fines' }

// Fees → Student fees: a student's own amount for one fee head (e.g. Transport by route).
// Blank = the class amount; 0 = not charged; any other amount replaces the class amount on
// challans generated after saving. A head the class has no amount for is charged only to the
// students with their own amount. URL: head, class, section, own (1 = only students with their own amount).
export default function StudentFeesPage() {
  const { campusId, sessionId } = useOutletContext()
  const ability = useAbility(AbilityContext)
  const canEdit = ability.can('manage', 'FeeStructure')
  const [params, setParams] = useSearchParams()
  const update = (patch) => setParams((p) => {
    const next = new URLSearchParams(p)
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === '' || v === undefined) next.delete(k); else next.set(k, v) }
    return next
  }, { replace: true })

  const headsQ = useFeeQuery(`${campusId}|heads-active`, () => listFeeHeadsService(campusId, { isActive: true, limit: 100 }))
  const heads = headsQ.data?.data ?? []
  const { classes, fetchClasses } = useClasses(campusId, sessionId)
  useEffect(() => { if (campusId && sessionId) fetchClasses() }, [campusId, sessionId]) // eslint-disable-line react-hooks/exhaustive-deps

  // the head: from the URL, else Transport (the usual one), else the first head
  const urlHead = params.get('head')
  const defaultHead = heads.find((h) => /transport/i.test(h.name)) ?? heads[0]
  const headId = urlHead && heads.some((h) => String(h.id) === urlHead) ? urlHead : defaultHead ? String(defaultHead.id) : ''
  const classId = params.get('class') ?? ''
  const sectionId = params.get('section') ?? ''
  const onlyOwn = params.get('own') === '1'
  const cls = classes.find((c) => String(c.id) === classId)
  const [stamp, setStamp] = useState(0)

  const q = useFeeQuery(headId ? `${campusId}|${sessionId}|student-fees|${headId}|${classId}|${sectionId}|${onlyOwn}|${stamp}` : null,
    () => listStudentFeesService(campusId, { sessionId, feeHeadId: headId, classGroupId: classId || undefined, sectionId: sectionId || undefined, onlyOwn: onlyOwn || undefined }))
  const data = q.data
  // the form: { [enrollmentId]: { amount: '' | '1500', note } }
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  const [ticked, setTicked] = useState([])
  if (data && formFor !== data) {
    setFormFor(data)
    setForm(Object.fromEntries(data.students.map((s) => [s.enrollmentId, { amount: s.ownAmount === null ? '' : String(s.ownAmount), note: s.note ?? '' }])))
    setTicked([])
  }
  const [search, setSearch] = useState('')
  const [bulk, setBulk] = useState('')
  const [saving, setSaving] = useState(false)

  const shown = Boolean(form) && formFor === data && data
  const students = shown ? data.students : []
  const needle = search.trim().toLowerCase()
  const visible = needle
    ? students.filter((s) => [s.student.fullName, s.student.fatherName, s.student.grNo].some((x) => String(x ?? '').toLowerCase().includes(needle)))
    : students
  const original = (s) => ({ amount: s.ownAmount === null ? '' : String(s.ownAmount), note: s.note ?? '' })
  const isChanged = (s) => {
    const f = form?.[s.enrollmentId]
    if (!f) return false
    const o = original(s)
    const same = (f.amount === '' && o.amount === '') || (f.amount !== '' && o.amount !== '' && Number(f.amount) === Number(o.amount))
    return !same || (f.amount !== '' && f.note.trim() !== o.note) || Boolean(f.again)
  }
  const changed = students.filter(isChanged)
  // sort by No / name / GR No / class / class amount (not by the own amount being typed)
  const sort = useTableSort(visible, {
    no: (s) => s.classNo, name: (s) => s.student.fullName, gr: (s) => s.student.grNo,
    cls: (s) => `${s.className ?? ''} ${s.sectionName ?? ''}`, amount: (s) => s.classAmount, note: (s) => s.note,
  })
  const charged = (s) => {
    const f = form?.[s.enrollmentId]
    if (f && f.amount !== '') return Number(f.amount) || 0
    return s.classAmount ?? 0
  }
  const monthly = students.reduce((t, s) => t + charged(s), 0)
  const head = heads.find((h) => String(h.id) === headId)

  const setRow = (id, patch) => setForm((f) => ({ ...f, [id]: { ...f[id], ...patch } }))
  const setTickedRows = (amount) => {
    setForm((f) => {
      const next = { ...f }
      for (const id of ticked) next[id] = { ...next[id], amount }
      return next
    })
  }
  const allTicked = visible.length > 0 && visible.every((s) => ticked.includes(s.enrollmentId))
  const toggleAll = () => setTicked(allTicked ? ticked.filter((id) => !visible.some((s) => s.enrollmentId === id)) : [...new Set([...ticked, ...visible.map((s) => s.enrollmentId)])])
  const toggle = (id) => setTicked((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))

  const [apply, setApply] = useState('next')
  const save = async () => {
    setSaving(true)
    const result = await saveStudentFeesService(campusId, {
      sessionId, feeHeadId: Number(headId), apply,
      items: changed.map((s) => {
        const f = form[s.enrollmentId]
        return { enrollmentId: s.enrollmentId, amount: f.amount === '' ? null : Number(f.amount) || 0, note: f.note.trim() || null }
      }),
    })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(`Saved for ${changed.length} student(s).`
      + (apply === 'now' ? ` ${appliedText(result.data?.now)}` : ' Challans generated from now on use these amounts.'), { duration: 8000 })
    setStamp((n) => n + 1)
  }

  const sections = cls?.sections ?? []
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        A student&apos;s own amount for one fee head, e.g. a different transport charge per route. Blank = the class amount,
        0 = not charged. Challans generated from now on use these amounts; challans already made are not changed.
      </p>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-3">
        <div className="space-y-1.5">
          <Label>Fee head</Label>
          <Select value={headId} onValueChange={(v) => update({ head: v })}>
            <SelectTrigger className="w-52">
              <SelectValue>{(v) => heads.find((h) => String(h.id) === v)?.name ?? 'Choose a fee head'}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {['fees', 'facilities', 'fines'].map((cat) => heads.filter((h) => h.category === cat).map((h) => (
                <SelectItem key={h.id} value={String(h.id)}>{h.name} <span className="text-xs text-muted-foreground">· {CAT[cat]}</span></SelectItem>
              )))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Class</Label>
          <Select value={classId || ALL} onValueChange={(v) => update({ class: v === ALL ? null : v, section: null })}>
            <SelectTrigger className="w-44">
              <SelectValue>{(v) => (v === ALL ? 'All classes' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name)} ordinal />)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All classes</SelectItem>
              {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {sections.length > 1 && (
          <div className="space-y-1.5">
            <Label>Section</Label>
            <Select value={sectionId || ALL} onValueChange={(v) => update({ section: v === ALL ? null : v })}>
              <SelectTrigger className="w-36">
                <SelectValue>{(v) => (v === ALL ? 'All sections' : sections.find((s) => String(s.id) === v)?.name)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All sections</SelectItem>
                {sections.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="relative min-w-48 flex-1 space-y-1.5">
          <Label>Search</Label>
          <Search className="pointer-events-none absolute bottom-2.5 left-2.5 size-3.5 text-muted-foreground" />
          <Input className="pl-8" placeholder="Name, father or GR No" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <label className="flex h-8 items-center gap-2 text-sm">
          <Switch checked={onlyOwn} onCheckedChange={(v) => update({ own: v ? '1' : null })} /> Only students with their own amount
        </label>
      </div>

      {(headsQ.loading || q.loading) && <Skeleton className="h-64 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {headsQ.data && !heads.length && (
        <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No fee heads yet: add them in Fee setup.</div>
      )}

      {shown && (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span><b>{students.length}</b> student(s)</span>
            <span><b>{students.filter((s) => form[s.enrollmentId]?.amount !== '').length}</b> with their own amount</span>
            <span><b>{students.filter((s) => charged(s) > 0).length}</b> charged {head?.name ?? ''}</span>
            <span>Total {head?.frequency === 'yearly' ? 'once a year' : head?.frequency === 'once' ? '(one time)' : 'a month'}: <b>{rupees(monthly)}</b></span>
          </div>

          {canEdit && ticked.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 px-3 py-2 text-sm">
              <span className="font-medium">{ticked.length} ticked:</span>
              <Input type="number" min="0" step="any" className="h-8 w-28" placeholder="Amount" value={bulk} onChange={(e) => setBulk(e.target.value)} />
              <Button type="button" size="sm" disabled={bulk === '' || Number(bulk) < 0} onClick={() => setTickedRows(String(Number(bulk)))}>Set this amount</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setTickedRows('0')}>Not charged (0)</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setTickedRows('')}>Back to class amount</Button>
              <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={() => setTicked([])}>Clear ticks</Button>
            </div>
          )}

          {visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
              {onlyOwn ? 'No student has their own amount for this fee head.' : 'No students found.'}
            </div>
          ) : (
            <div className="max-h-[62vh] overflow-auto rounded-2xl border border-border bg-card">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-card">
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    {canEdit && <th className="w-8 px-3 py-2"><Checkbox checked={allTicked} onCheckedChange={toggleAll} aria-label="Tick all" /></th>}
                    <SortHead sort={sort} k="no" className="px-3 py-2 font-medium">No</SortHead>
                    <SortHead sort={sort} k="name" className="px-3 py-2 font-medium">Student</SortHead>
                    <SortHead sort={sort} k="gr" className="px-3 py-2 font-medium">GR No</SortHead>
                    {!classId && <SortHead sort={sort} k="cls" className="px-3 py-2 font-medium">Class</SortHead>}
                    <SortHead sort={sort} k="amount" className="px-3 py-2 text-right font-medium">Class amount</SortHead>
                    <th className="w-36 px-3 py-2 font-medium">Own amount (Rs)</th>
                    <SortHead sort={sort} k="note" className="px-3 py-2 font-medium">Note</SortHead>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sort.rows.map((s) => {
                    const f = form[s.enrollmentId]
                    const own = f.amount !== ''
                    return (
                      <tr key={s.enrollmentId} className={cn(isChanged(s) && 'bg-amber-50 dark:bg-amber-950/30')}>
                        {canEdit && <td className="px-3 py-1.5"><Checkbox checked={ticked.includes(s.enrollmentId)} onCheckedChange={() => toggle(s.enrollmentId)} aria-label="Tick" /></td>}
                        <td className="px-3 py-1.5 font-mono text-xs">{s.classNo ?? '—'}</td>
                        <td className="px-3 py-1.5">
                          <div className="font-medium">{s.student.fullName}</div>
                          {s.student.fatherName && <div className="text-xs text-muted-foreground">{s.student.fatherName}</div>}
                        </td>
                        <td className="px-3 py-1.5 font-mono text-xs">{s.student.grNo ?? '—'}</td>
                        {!classId && <td className="px-3 py-1.5"><RichText text={classLabelText(s.className, s.sectionName)} ordinal /></td>}
                        <td className={cn('px-3 py-1.5 text-right tabular-nums', own && 'text-muted-foreground line-through')}>
                          {s.classAmount === null ? <span className="text-xs text-muted-foreground no-underline">none</span> : rupees(s.classAmount)}
                        </td>
                        <td className="px-3 py-1.5">
                          {canEdit ? (
                            <Input
                              type="number" min="0" step="any" className="h-8 text-right"
                              placeholder={s.classAmount === null ? 'none' : 'class'}
                              value={f.amount} disabled={saving}
                              onChange={(e) => setRow(s.enrollmentId, { amount: e.target.value })}
                            />
                          ) : (
                            <span className="tabular-nums">{own ? rupees(f.amount) : '—'}</span>
                          )}
                          {own && Number(f.amount) === 0 && <div className="mt-0.5 text-[11px] text-muted-foreground">Not charged</div>}
                          {/* one-time head (fine): charged once on the next challan, never fetched again */}
                          {head?.frequency === 'once' && own && Number(f.amount) > 0 && (
                            s.chargedOn && !f.again && !isChanged(s) ? (
                              <div className="mt-0.5 text-[11px] text-muted-foreground">
                                Charged on {s.chargedOn.challanNo}
                                {canEdit && <button type="button" className="ml-1 font-medium text-primary hover:underline" onClick={() => setRow(s.enrollmentId, { again: true })}>Charge again</button>}
                              </div>
                            ) : <div className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400">On the next challan (one time)</div>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          {canEdit ? (
                            <Input className="h-8" placeholder={own ? 'e.g. Route 3' : ''} disabled={saving || !own} maxLength={120}
                              value={f.note} onChange={(e) => setRow(s.enrollmentId, { note: e.target.value })} />
                          ) : (f.note || '')}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {canEdit && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <div className="mr-auto"><ApplyWhen value={apply} onChange={setApply} disabled={saving} /></div>
              {changed.length > 0 && <span className="text-sm text-muted-foreground">{changed.length} change(s) not saved</span>}
              <Button type="button" variant="outline" disabled={saving || !changed.length} onClick={() => { setFormFor(null) }}>Undo changes</Button>
              <Button type="button" disabled={saving || !changed.length} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
