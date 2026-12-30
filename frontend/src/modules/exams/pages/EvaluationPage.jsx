import { useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { analysisService } from '../services/exams.service'
import { Empty } from '../components/Bits'
import { subjectGroups, teacherGroups } from '../utils/evaluationGroups'
import ReportTitle from '@/components/print/ReportTitle'

const tone = (pct) => (pct === null || pct === undefined ? '' : pct >= 80 ? 'text-emerald-700 dark:text-emerald-400' : pct < 50 ? 'text-red-600 dark:text-red-400' : '')

const VIEWS = [['class', 'Class-wise'], ['subject', 'Subject-wise'], ['teacher', 'Teacher-wise']]
const VIEW_TITLE = { class: 'Class-wise', subject: 'Subject-wise', teacher: 'Teacher-wise' }

// Examination → Evaluation: appeared, absent, average, highest, lowest, pass %, grade spread.
// Class-wise = each class with its subjects (and sections with their teachers); Subject-wise =
// each subject across the classes; Teacher-wise = each teacher's papers and sections (timetable
// teachers), with a line for the teacher as a whole. Printable. URL `view`.
export default function EvaluationPage() {
  const { campusId, exam, printer, branding } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const view = VIEW_TITLE[params.get('view')] ? params.get('view') : 'class'
  const setView = (v) => setParams((p) => { const n = new URLSearchParams(p); if (v === 'class') n.delete('view'); else n.set('view', v); return n }, { replace: true })
  const [classId, setClassId] = useState('all')
  const q = useFeeQuery(exam ? `${campusId}|ana|${exam.id}|${classId}` : null,
    () => analysisService(campusId, exam.id, classId === 'all' ? {} : { classGroupId: classId }))
  const classes = (exam?.classes ?? []).filter((c) => c.papers.length)
  if (!exam) return null

  const print = () => printer.print(
    <div className="fee-page report-print bg-white text-black" style={{ width: '281mm' }}>
      <ReportTitle titleUrl={branding.titleUrl} maxHeight="26mm" className="mb-2" />
      <h1 className="mb-2 text-center text-lg font-bold uppercase">{VIEW_TITLE[view]} Evaluation Report · {exam.name}</h1>
      {view === 'class' ? <Tables data={q.data} printing /> : <GroupTables data={q.data} view={view} printing />}
    </div>,
    'landscape',
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-border p-0.5">
          {VIEWS.map(([v, label]) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
              className={cn('rounded-md px-2.5 py-1 text-sm', view === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
              {label}
            </button>
          ))}
        </div>
        <Select value={String(classId)} onValueChange={(v) => setClassId(v === 'all' ? 'all' : Number(v))}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === 'all' ? 'All classes' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name ?? '')} ordinal />)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!q.data?.classes?.length} onClick={print}>
          <Printer className="mr-1 size-3.5" />Print
        </Button>
      </div>
      {q.loading && <Skeleton className="h-64 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data?.mineOnly && <p className="text-xs text-muted-foreground">Your own subjects and sections: how your students did in the papers you teach.</p>}
      {q.data && !q.data.classes.length && <Empty>{q.data.mineOnly ? 'You teach none of the papers of this exam.' : 'No papers in this exam yet.'}</Empty>}
      {q.data && (view === 'class' ? <Tables data={q.data} /> : <GroupTables data={q.data} view={view} />)}
    </div>
  )
}

function Tables({ data, printing = false }) {
  if (!data) return null
  const grades = data.gradeScale.map((g) => g.grade)
  const cell = printing ? 'border border-black px-1.5 py-0.5' : 'px-2 py-1.5'
  return (
    <div className={printing ? 'space-y-3' : 'space-y-4'}>
      {data.classes.map((c) => (
        <div key={c.classInfo.id} className={printing ? '' : 'overflow-hidden rounded-2xl border border-border bg-card'}>
          <div className={cn('flex flex-wrap items-baseline gap-x-4 gap-y-1', printing ? 'mb-1 text-sm' : 'border-b border-border px-4 py-2')}>
            <p className="font-semibold"><RichText text={classNameText(c.classInfo.name)} ordinal /> class</p>
            {c.summary && (
              <p className="text-xs">
                {c.summary.students} students · passed {c.summary.passed} · failed {c.summary.failed}
                {c.summary.pending ? ` · pending ${c.summary.pending}` : ''} · pass {c.summary.passPercent ?? '—'}% · average {c.summary.average ?? '—'}%
              </p>
            )}
          </div>
          <div className={printing ? '' : 'overflow-x-auto'}>
            <table className={cn('w-full', printing ? 'border-collapse text-[10px]' : 'text-sm')}>
              <thead>
                <tr className={printing ? '' : 'border-b border-border text-left text-xs text-muted-foreground'}>
                  {['Subject', 'Section / teacher', 'Appeared', 'Absent', 'Average', 'Highest', 'Lowest', 'Pass %', ...grades].map((h) => (
                    <th key={h} className={cn(cell, 'font-medium')}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className={printing ? '' : 'divide-y divide-border'}>
                {c.papers.map((p) => [
                  <tr key={p.id} className={printing ? 'font-semibold' : 'bg-muted/40 font-medium'}>
                    <td className={cell}>{p.subject} <span className="font-normal">/{p.totalMarks}</span></td>
                    <td className={cell}>All sections</td>
                    <td className={cell}>{p.appeared}</td>
                    <td className={cell}>{p.absent}</td>
                    <td className={cell}>{p.average ?? '—'}{p.averagePercent !== null ? ` (${p.averagePercent}%)` : ''}</td>
                    <td className={cell}>{p.highest ?? '—'}</td>
                    <td className={cell}>{p.lowest ?? '—'}</td>
                    <td className={cn(cell, !printing && tone(p.passPercent))}>{p.passPercent ?? '—'}</td>
                    {grades.map((g) => <td key={g} className={cell}>{p.grades[g] || ''}</td>)}
                  </tr>,
                  ...(p.sections.length > 1 || printing ? p.sections : []).map((s) => (
                    <tr key={`${p.id}-${s.sectionId}`}>
                      <td className={cell} />
                      <td className={cell}>{s.sectionName}{s.teachers.length ? <> · <RichText text={s.teachers.join(', ')} /></> : ''}</td>
                      <td className={cell}>{s.appeared}</td>
                      <td className={cell}>{s.absent}</td>
                      <td className={cell}>{s.average ?? '—'}{s.averagePercent !== null ? ` (${s.averagePercent}%)` : ''}</td>
                      <td className={cell}>{s.highest ?? '—'}</td>
                      <td className={cell}>{s.lowest ?? '—'}</td>
                      <td className={cn(cell, !printing && tone(s.passPercent))}>{s.passPercent ?? '—'}</td>
                      {grades.map((g) => <td key={g} className={cell}>{s.grades[g] || ''}</td>)}
                    </tr>
                  )),
                ])}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  )
}

function SectionTeachers({ l }) {
  return <>{l.sectionName}{l.teachers?.length ? <> · <RichText text={l.teachers.join(', ')} /></> : ''}</>
}

function GroupTables({ data, view, printing = false }) {
  if (!data) return null
  const grades = data.gradeScale.map((g) => g.grade)
  const groups = view === 'teacher' ? teacherGroups(data) : subjectGroups(data)
  const cell = printing ? 'border border-black px-1.5 py-0.5' : 'px-2 py-1.5'
  const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`)
  const muted = (t) => <span className="font-normal text-muted-foreground"> {t}</span>
  // a row's figures: marks of one paper (several sections of one paper too), or percent for a
  // line that puts different papers together
  const figures = (line) => {
    if (line.percentOnly && line.raw) return [line.raw.average === null ? '—' : `${line.raw.average} (${line.averagePercent}%)`, line.raw.highest ?? '—', line.raw.lowest ?? '—']
    if (line.percentOnly) return [pct(line.averagePercent), pct(line.highestPercent), pct(line.lowestPercent)]
    return [line.average === null ? '—' : `${line.average}${line.averagePercent !== null ? ` (${line.averagePercent}%)` : ''}`, line.highest ?? '—', line.lowest ?? '—']
  }
  // the two label cells of a row
  const labels = (r) => {
    if (r.kind === 'all') return [view === 'teacher' ? 'All papers' : 'All classes', '']
    if (r.kind === 'class') return [<><RichText text={classNameText(r.line.classInfo?.name ?? r.classInfo.name)} ordinal />{muted(`/${r.totalMarks}`)}</>, r.several ? 'All sections' : <SectionTeachers l={r.line} />]
    if (r.kind === 'section') return ['', <SectionTeachers l={r.line} />]
    return [<><RichText text={classNameText(r.line.classInfo.name)} ordinal /> {r.line.sectionName}</>, <>{r.line.subject}{muted(`/${r.line.totalMarks}`)}</>]
  }
  const row = (r) => {
    const [a, b] = labels(r)
    const [avg, hi, lo] = figures(r.line)
    return (
      <tr key={r.key} className={cn(r.strong && (printing ? 'font-semibold' : 'bg-muted/40 font-medium'))}>
        <td className={cell}>{a}</td>
        <td className={cell}>{b}</td>
        <td className={cell}>{r.line.appeared}</td>
        <td className={cell}>{r.line.absent}</td>
        <td className={cell}>{avg}</td>
        <td className={cell}>{hi}</td>
        <td className={cell}>{lo}</td>
        <td className={cn(cell, !printing && tone(r.line.passPercent))}>{r.line.passPercent ?? '—'}</td>
        {grades.map((g) => <td key={g} className={cell}>{r.line.grades?.[g] || ''}</td>)}
      </tr>
    )
  }
  if (!groups.length) return null
  return (
    <div className={printing ? 'space-y-3' : 'space-y-4'}>
      {view === 'teacher' && (
        <p className={cn('text-xs', printing ? '' : 'text-muted-foreground')}>
          Teachers from the timetable (the subject teacher of each section). A teacher&apos;s own line puts all their papers together in percent (papers have different totals).
        </p>
      )}
      {groups.map((g) => (
        <div key={g.key} className={printing ? 'break-inside-avoid' : 'overflow-hidden rounded-2xl border border-border bg-card'}>
          <div className={cn('flex flex-wrap items-baseline gap-x-4 gap-y-1', printing ? 'mb-1 text-sm' : 'border-b border-border px-4 py-2')}>
            <p className="font-semibold">{view === 'teacher' ? <RichText text={g.title} /> : g.title}</p>
            <p className="text-xs">
              {g.sub} · appeared {g.summary.appeared} · passed {g.summary.passed} · pass {g.summary.passPercent ?? '—'}% · average {pct(g.summary.averagePercent)}
            </p>
          </div>
          <div className={printing ? '' : 'overflow-x-auto'}>
            <table className={cn('w-full', printing ? 'border-collapse text-[10px]' : 'text-sm')}>
              <thead>
                <tr className={printing ? '' : 'border-b border-border text-left text-xs text-muted-foreground'}>
                  {[...(view === 'teacher' ? ['Class / section', 'Subject'] : ['Class', 'Section / teacher']), 'Appeared', 'Absent', 'Average', 'Highest', 'Lowest', 'Pass %', ...grades]
                    .map((h) => <th key={h} className={cn(cell, 'font-medium')}>{h}</th>)}
                </tr>
              </thead>
              <tbody className={printing ? '' : 'divide-y divide-border'}>
                {row({ key: 'all', kind: 'all', line: g.summary, strong: true })}
                {g.rows.map(row)}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  )
}
