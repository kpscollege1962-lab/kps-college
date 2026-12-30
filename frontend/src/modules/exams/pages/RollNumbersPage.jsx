import { useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Printer, Search, Wand2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { candidatesService, rollNumbersService, setRollNumberService } from '../services/exams.service'
import { createSchoolExamService } from '../services/schoolExams.service'
import { Empty } from '../components/Bits'
import { ROLL_MODES } from '../utils/rollModes'
import { AdmitCardsPrint } from '../components/PrintSheets'
import CardPrint from '@/modules/cards/components/CardPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { admitCardData } from '@/modules/cards/utils/printoutData'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

const LEVELS = [
  { value: 'pre_primary', label: 'Pre-Primary' }, { value: 'primary', label: 'Primary' }, { value: 'middle', label: 'Middle' },
  { value: 'secondary', label: 'Secondary' }, { value: 'higher_secondary', label: 'Higher Secondary' },
]
const levelLabel = (v) => LEVELS.find((l) => l.value === v)?.label ?? v

// Examination → Roll numbers & admit cards: every student of the exam's classes with a roll
// number (generated in class order, editable), and admit cards printed two per page.
export default function RollNumbersPage() {
  const { campusId, sessionId, exam, canManage, can, printer, branding, reloadAll } = useOutletContext()
  const canBoth = can('manage', 'SchoolExam') // Super Admin, School Admin
  const bothCampuses = Boolean(exam?.schoolExamId) && canBoth
  const navigate = useNavigate()
  const [linkOpen, setLinkOpen] = useState(false)
  const [linking, setLinking] = useState(false)
  // a one-campus exam → one exam for both campuses (the other campus gets a copy of its settings
  // and date sheet setup), then the combined roll numbers open
  const makeBoth = async () => {
    setLinking(true)
    const r = await createSchoolExamService({ sessionId, fromExamId: exam.id })
    setLinking(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Now one exam for both campuses')
    setLinkOpen(false)
    reloadAll()
    navigate(`/portal/school-exams?id=${r.data.schoolExam.id}&tab=roll-numbers`)
  }
  // the admit card design chosen in Cards & certificates → Printouts (null = built-in)
  const admitTpl = usePrintDesign(campusId, 'admit_card')
  const [params, setParams] = useSearchParams()
  const [genOpen, setGenOpen] = useState(false)
  const [q, setQ] = useState('')
  // students ticked for printing: kept while the filters change, so several classes can be picked
  const [picked, setPicked] = useState(() => new Set())
  const list = useFeeQuery(exam ? `${campusId}|cand|${exam.id}` : null, () => candidatesService(campusId, exam.id, {}))
  const all = useMemo(() => list.data?.candidates ?? [], [list.data])
  const groups = useMemo(() => {
    const m = new Map()
    for (const c of all) {
      const k = `${c.classGroupId}-${c.sectionId}`
      if (!m.has(k)) m.set(k, { key: k, label: classLabelText(c.className, c.sectionName), rows: [] })
      m.get(k).rows.push(c)
    }
    return [...m.values()]
  }, [all])
  // level filter (Primary, Middle, ...) narrows the class list and the students
  const levelOf = useMemo(() => new Map((exam?.classes ?? []).map((c) => [c.id, c.academicLevel])), [exam])
  const levels = LEVELS.filter((l) => all.some((c) => levelOf.get(c.classGroupId) === l.value))
  const level = levels.some((l) => l.value === params.get('level')) ? params.get('level') : 'all'
  const inLevel = (c) => level === 'all' || levelOf.get(c.classGroupId) === level
  const levelGroups = groups.filter((g) => inLevel(g.rows[0]))
  const groupKey = params.get('section') && levelGroups.some((g) => g.key === params.get('section')) ? params.get('section') : 'all'
  const rows = groupKey === 'all' ? all.filter(inLevel) : groups.find((g) => g.key === groupKey)?.rows ?? []
  const papersByClass = useMemo(() => new Map((exam?.classes ?? []).map((c) => [c.id, c.papers])), [exam])
  const without = all.filter((c) => !c.rollNo).length
  // search: name, father's name, roll no. or GR No. (titles like "Mr." are ignored)
  const needle = q.trim().toLowerCase().replace(/^(mr|miss)\.?\s+/, '')
  const shown = needle
    ? rows.filter((c) => [c.student.fullName, c.student.fatherName, c.rollNo, c.student.grNo].some((v) => String(v ?? '').toLowerCase().includes(needle)))
    : rows
  const sort = useTableSort(shown, {
    roll: (c) => c.rollNo, cls: (c) => `${c.className} ${c.sectionName ?? ''}`, no: (c) => Number(c.classNo) || null,
    name: (c) => c.student.fullName, father: (c) => c.student.fatherName, gr: (c) => c.student.grNo,
  })

  const pickedRows = all.filter((c) => picked.has(c.enrollmentId)) // in roll order
  const allShownPicked = shown.length > 0 && shown.every((c) => picked.has(c.enrollmentId))
  const togglePick = (id) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const toggleShown = () => setPicked((p) => {
    const n = new Set(p)
    for (const c of shown) { if (allShownPicked) n.delete(c.enrollmentId); else n.add(c.enrollmentId) }
    return n
  })

  if (!exam) return null
  const setGroup = (v) => {
    const next = new URLSearchParams(params)
    if (v === 'all') next.delete('section'); else next.set('section', v)
    setParams(next, { replace: true })
  }
  // prints the admit cards of the students shown (filters + search), or of one student
  const printCards = (list = shown) => {
    if (list.some((r) => !r.rollNo)) toast.warning(list.length === 1 ? 'This student has no roll number yet' : 'Some students have no roll number yet')
    if (admitTpl.design) {
      printer.print(<CardPrint design={admitTpl.design} cards={list.map((c) => ({ key: c.enrollmentId, data: admitCardData(admitTpl.common, exam, c, papersByClass.get(c.classGroupId) ?? []) }))} />)
      return
    }
    printer.print(<AdmitCardsPrint exam={exam} candidates={list} papersByClass={papersByClass} titleUrl={branding.titleUrl} signs={admitTpl.common} />, 'portrait')
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={level} onValueChange={(v) => { const next = new URLSearchParams(params); next.delete('section'); if (v === 'all') next.delete('level'); else next.set('level', v); setParams(next, { replace: true }) }}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === 'all' ? 'All levels' : levelLabel(v))}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All levels</SelectItem>
            {levels.map((l) => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={groupKey} onValueChange={setGroup}>
          <SelectTrigger className="h-8 w-48">
            <SelectValue>{(v) => (v === 'all' ? (level === 'all' ? 'All classes' : `All ${levelLabel(level)} classes`) : <RichText text={groups.find((g) => g.key === v)?.label} ordinal />)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {levelGroups.map((g) => <SelectItem key={g.key} value={g.key}><RichText text={g.label} ordinal /> ({g.rows.length})</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, roll no. or GR No." className="h-8 w-56 pl-7" aria-label="Find a student" />
        </div>
        <p className="text-sm text-muted-foreground">
          {needle ? `${shown.length} of ${rows.length} student(s)` : `${all.length} student(s)`}{without ? ` · ${without} without a roll number` : ''}
        </p>
        <div className="ml-auto flex gap-1">
          {canManage && (
            <Button type="button" size="sm" variant={without ? 'default' : 'outline'} onClick={() => setGenOpen(true)} disabled={!all.length}>
              <Wand2 className="mr-1 size-3.5" />Give roll numbers
            </Button>
          )}
          {pickedRows.length > 0 ? (
            <>
              <Button type="button" size="sm" onClick={() => printCards(pickedRows)} title="Print the admit cards of the ticked students">
                <Printer className="mr-1 size-3.5" />Print ticked ({pickedRows.length})
              </Button>
              <Button type="button" size="sm" variant="ghost" className="px-2" onClick={() => setPicked(new Set())} title="Untick everyone">
                <X className="size-3.5" /><span className="sr-only">Clear the ticks</span>
              </Button>
            </>
          ) : (
            <Button type="button" size="sm" variant="outline" disabled={!shown.length} onClick={() => printCards()} title="Tick students in the list to print only them">
              <Printer className="mr-1 size-3.5" />Print admit cards ({shown.length})
            </Button>
          )}
          {bothCampuses && (
            <Link to={`/portal/school-exams?id=${exam.schoolExamId}&tab=roll-numbers`} title="Roll numbers and admit cards of both campuses together"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-primary/40 px-2.5 text-xs font-medium text-primary hover:bg-primary/10">
              <Printer className="size-3.5" />Both campuses
            </Link>
          )}
          {canBoth && !exam.schoolExamId && (
            <Button type="button" size="sm" variant="outline" className="border-primary/40 text-primary" onClick={() => setLinkOpen(true)}
              title="Roll numbers and admit cards for both campuses together">
              <Printer className="mr-1 size-3.5" />Both campuses
            </Button>
          )}
        </div>
      </div>

      {list.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {list.data && !all.length && <Empty>No students yet: add the date sheet (papers) for the classes first.</Empty>}

      {rows.length > 0 && !shown.length && <Empty>No student matches “{q.trim()}”.</Empty>}
      {shown.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="w-8 py-2 pl-3">
                  <Checkbox checked={allShownPicked} onCheckedChange={toggleShown}
                    aria-label={allShownPicked ? 'Untick the students shown' : 'Tick every student shown'} />
                </th>
                {[['roll', 'Roll No.'], ['cls', 'Class'], ['no', '#'], ['name', 'Student'], ['father', "Father's name"], ['gr', 'GR No.'], ['', '']].map(([k, h]) => <SortHead key={k || 'x'} sort={sort} k={k} className="px-3 py-2 font-medium">{h}</SortHead>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((c) => (
                <tr key={c.enrollmentId} className={picked.has(c.enrollmentId) ? 'bg-primary/5' : ''}>
                  <td className="py-1.5 pl-3">
                    <Checkbox checked={picked.has(c.enrollmentId)} onCheckedChange={() => togglePick(c.enrollmentId)} aria-label={`Tick ${c.student.fullName} for printing`} />
                  </td>
                  <td className="px-3 py-1.5">
                    {canManage ? <RollInput campusId={campusId} examId={exam.id} c={c} onSaved={list.reload} /> : <span className="font-mono">{c.rollNo ?? '—'}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5"><RichText text={classLabelText(c.className, c.sectionName)} ordinal /></td>
                  <td className="px-3 py-1.5 text-muted-foreground">{c.classNo}</td>
                  <td className="px-3 py-1.5 font-medium">{c.student.fullName}</td>
                  <td className="px-3 py-1.5">{c.student.fatherName}</td>
                  <td className="px-3 py-1.5 font-mono text-xs">{c.student.grNo}</td>
                  <td className="px-2 py-1 text-right">
                    <Button type="button" size="sm" variant="ghost" className="h-7 px-2" title={`Print the admit card of ${c.student.fullName}`} onClick={() => printCards([c])}>
                      <Printer className="size-3.5" /><span className="sr-only sm:not-sr-only sm:ml-1">Admit card</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <GenerateDialog open={genOpen} onClose={() => setGenOpen(false)} campusId={campusId} exam={exam} without={without} total={all.length}
        classes={[...new Map(all.map((c) => [c.classGroupId, { id: c.classGroupId, name: c.className, academicLevel: levelOf.get(c.classGroupId) }])).values()]}
        levels={levels} counts={{ byLevel: (v) => all.filter((c) => levelOf.get(c.classGroupId) === v) }} onDone={list.reload} />
      <Dialog open={linkOpen} onOpenChange={(o) => !linking && setLinkOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Roll numbers for both campuses</DialogTitle>
            <DialogDescription>
              “{exam.name}” is an exam of this campus only. Make it one exam for both campuses? The other campus gets the same exam
              (name, dates, grades); then roll numbers, the date sheet by class, results and the gazette can be done for both campuses
              together. This campus&apos;s roll numbers and marks stay as they are. It can be separated again from Edit.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={linking} onClick={() => setLinkOpen(false)}>Cancel</Button>
            <Button type="button" disabled={linking} onClick={makeBoth}>{linking ? 'Working…' : 'Make it for both campuses'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function RollInput({ campusId, examId, c, onSaved }) {
  const [value, setValue] = useState(c.rollNo ?? '')
  const [saving, setSaving] = useState(false)
  const [seen, setSeen] = useState(c.rollNo)
  if (seen !== c.rollNo) { setSeen(c.rollNo); setValue(c.rollNo ?? '') }
  const save = async () => {
    if ((value.trim() || null) === (c.rollNo ?? null)) return
    setSaving(true)
    const result = await setRollNumberService(campusId, examId, c.enrollmentId, value.trim() || null)
    setSaving(false)
    if (!result.success) { toast.error(result.message); setValue(c.rollNo ?? ''); return }
    onSaved()
  }
  return (
    <Input className="h-7 w-28 font-mono text-xs" value={value} maxLength={20} disabled={saving}
      onChange={(e) => setValue(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
  )
}

// scope: 'all' | 'level:<academic level>' | '<classGroupId>'
function GenerateDialog({ open, onClose, campusId, exam, without, total, classes, levels = [], counts, onDone }) {
  const [mode, setMode] = useState('classwise')
  const [scope, setScope] = useState('all')
  const [start, setStart] = useState('1001')
  const [saving, setSaving] = useState(false)
  const scopeLevel = scope.startsWith('level:') ? scope.slice(6) : null
  const inScope = scope === 'all' || scopeLevel ? null : classes.find((c) => String(c.id) === scope)
  const levelRows = scopeLevel ? counts.byLevel(scopeLevel) : null
  const run = async (overwrite) => {
    setSaving(true)
    const result = await rollNumbersService(campusId, exam.id, {
      overwrite, mode, ...(mode === 'running' ? { start: Number(start) || 1001 } : {}),
      ...(scopeLevel ? { academicLevel: scopeLevel } : scope !== 'all' ? { classGroupId: Number(scope) } : {}),
    })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    const clashes = result.data.clashes ?? []
    toast.success(`${result.data.made} roll number(s) given`)
    if (clashes.length) toast.warning(`Already used by another student, left empty: ${clashes.slice(0, 5).join(', ')}${clashes.length > 5 ? ' …' : ''}`)
    onClose()
    onDone()
  }
  const sample = mode === 'grno' ? 'their GR No.' : mode === 'classwise' ? `${exam.rollPrefix ?? ''}${/^\d+$/.test(inScope?.name ?? classes[0]?.name ?? '') ? (inScope?.name ?? classes[0]?.name) : '3'}01` : `${exam.rollPrefix ?? ''}${start || 1001}`
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Give roll numbers</DialogTitle>
          <DialogDescription>{exam.rollPrefix ? `Numbers start with “${exam.rollPrefix}”. ` : ''}e.g. {sample}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            {ROLL_MODES.map((m) => (
              <label key={m.value} className={`flex cursor-pointer gap-2 rounded-lg border px-3 py-2 text-sm ${mode === m.value ? 'border-primary bg-primary/5' : 'border-border'}`}>
                <input type="radio" name="roll-mode" className="mt-1" checked={mode === m.value} onChange={() => setMode(m.value)} />
                <span><b>{m.label}</b><span className="block text-xs text-muted-foreground">{m.hint}</span></span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>For</span>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger className="h-8 w-52"><SelectValue>{(v) => (v === 'all' ? 'All classes' : v.startsWith('level:') ? `All ${levelLabel(v.slice(6))} classes` : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name)} ordinal />)}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All classes</SelectItem>
                {levels.map((l) => <SelectItem key={l.value} value={`level:${l.value}`}>All {l.label} classes</SelectItem>)}
                {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
              </SelectContent>
            </Select>
            {mode === 'running' && (
              <>
                <span>first number</span>
                <Input className="h-8 w-24" type="number" min="1" value={start} onChange={(e) => setStart(e.target.value)} />
              </>
            )}
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={saving || total === 0} onClick={() => run(true)} title="Gives everyone (in the chosen classes) a new number">
            Renumber {scope === 'all' ? `all (${total})` : levelRows ? `${levelLabel(scopeLevel)} (${levelRows.length})` : 'the class'}
          </Button>
          <Button type="button" disabled={saving || (scope === 'all' && without === 0) || (levelRows && !levelRows.some((c) => !c.rollNo))} onClick={() => run(false)}>
            Only students without one{scope === 'all' ? ` (${without})` : levelRows ? ` (${levelRows.filter((c) => !c.rollNo).length})` : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
