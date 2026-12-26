import { useRef, useState } from 'react'
import { X, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useDragScroll } from '../hooks/useDragScroll'

// Teacher-wise EDITING (Timetable page → Teacher-wise): a row per teacher (Available for
// Timetable), a column per teaching period; each cell lists the classes the teacher takes then.
// Click a cell: add a class + subject for that teacher (replacing what the class has in that
// period, or as its alternate), or take a class away. Swap mode: two periods of ONE teacher =
// that class row swaps the two periods (a shared lesson moves with all its classes).
// Writes go through the same slot calls as the class grid, so Undo covers them too.

const short = (t) => {
  if (!t) return null
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')}`
}
const hasContent = (s) => Boolean(s && (s.label || s.subject_id_1 || s.subject_id_2 || s.staff_id_1 || s.staff_id_2))
const initials = (x) => x?.name_initials || x?.name || x?.full_name || ''

// The lessons of a teacher in a period: [{ slot, row, role: 'primary' | 'alternate' | 'both', subject }]
const lessonsOf = (period, staffId, rows) => (period.slots ?? [])
  .filter((s) => s.staff_id_1 === staffId || s.staff_id_2 === staffId)
  .map((s) => {
    const row = rows.find((r) => r.classGroupId === s.class_group_id && r.sectionId === s.section_id)
    const both = s.staff_id_1 === staffId && (s.staff_id_2 === staffId || s.staff_id_2 == null)
    const role = both ? 'both' : s.staff_id_1 === staffId ? 'primary' : 'alternate'
    const subjects = role === 'both' ? [s.subject1, s.subject2] : role === 'primary' ? [s.subject1] : [s.subject2]
    return { slot: s, row, role, subjectText: subjects.filter(Boolean).map(initials).join(' / ') || s.label || '' }
  })
  .filter((l) => l.row)
  .sort((a, b) => (a.row.classGroupLevel ?? 0) - (b.row.classGroupLevel ?? 0))

const rowName = (row) => `${row.classGroupName}${row.sectionName ? ` ${row.sectionName}` : ''}`

export default function StaffEditGrid({
  periods, rows, subjects, staffList, canManage, saving,
  swapMode, onSwap, onUpsert, onClear,
}) {
  const scrollRef = useRef(null)
  useDragScroll(scrollRef)
  const [first, setFirst] = useState(null) // swap: { staffId, periodId }

  const teaching = periods.filter((p) => !p.is_assembly)

  const clickInSwap = (staffId, period) => {
    if (!first) { setFirst({ staffId, periodId: period.id }); return }
    if (first.staffId === staffId && first.periodId === period.id) { setFirst(null); return }
    if (first.staffId !== staffId) { toast.error('Pick two periods of the same teacher'); return }
    const pA = periods.find((p) => p.id === first.periodId)
    const lessonsA = lessonsOf(pA, staffId, rows)
    const lessonsB = lessonsOf(period, staffId, rows)
    const row = lessonsA[0]?.row ?? lessonsB[0]?.row
    setFirst(null)
    if (!row) { toast.error('This teacher has no class in either period'); return }
    onSwap(
      { periodId: pA.id, classGroupId: row.classGroupId, sectionId: row.sectionId },
      { periodId: period.id, classGroupId: row.classGroupId, sectionId: row.sectionId },
    )
  }

  return (
    <div ref={scrollRef} className="h-full cursor-grab overflow-auto">
      <table className="w-full border-separate border-spacing-0 text-xs">
        <thead className="sticky top-0 z-20 bg-muted">
          <tr>
            <th className="sticky left-0 z-30 min-w-[160px] border border-border bg-muted px-3 py-1.5 text-left font-semibold">Teacher</th>
            {teaching.map((p) => {
              const fd = p.timings?.find((t) => t.config === 'full_day')
              return (
                <th key={p.id} className="min-w-[110px] border border-border bg-muted px-2 py-1.5 text-center">
                  <div className="font-semibold text-foreground">P{p.period_number}</div>
                  {fd?.start_time && <div className="text-[10px] font-normal text-muted-foreground">{short(fd.start_time)} – {short(fd.end_time)}</div>}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {staffList.map((t) => {
            const count = teaching.reduce((n, p) => n + (lessonsOf(p, t.id, rows).length ? 1 : 0), 0)
            return (
              <tr key={t.id}>
                <td className="sticky left-0 z-10 whitespace-nowrap border border-border bg-muted px-3 py-2 align-top">
                  <div className="font-medium text-foreground">{t.full_name}</div>
                  <div className="text-[10px] text-muted-foreground">{t.name_initials ? `${t.name_initials} · ` : ''}{count} period{count === 1 ? '' : 's'}</div>
                </td>
                {teaching.map((p) => (
                  <StaffCell
                    key={p.id}
                    teacher={t}
                    period={p}
                    lessons={lessonsOf(p, t.id, rows)}
                    rows={rows}
                    subjects={subjects}
                    staffList={staffList}
                    canManage={canManage}
                    saving={saving}
                    swapMode={swapMode}
                    swapSelected={first?.staffId === t.id && first?.periodId === p.id}
                    onSwapClick={() => clickInSwap(t.id, p)}
                    onUpsert={onUpsert}
                    onClear={onClear}
                  />
                ))}
              </tr>
            )
          })}
          {staffList.length === 0 && (
            <tr><td colSpan={teaching.length + 1} className="py-12 text-center text-sm italic text-muted-foreground">No teachers marked “Available for Timetable” at this campus.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function StaffCell({
  teacher, period, lessons, rows, subjects, staffList, canManage, saving,
  swapMode, swapSelected, onSwapClick, onUpsert, onClear,
}) {
  const [open, setOpen] = useState(false)
  const click = !canManage || saving ? undefined : swapMode ? onSwapClick : () => setOpen(true)
  return (
    <td
      onClick={click}
      className={cn(
        'relative border border-border px-1.5 py-1.5 align-top',
        canManage && !saving && (swapMode ? 'cursor-pointer hover:bg-amber-500/10' : 'cursor-pointer hover:bg-accent/30'),
        swapSelected && 'bg-amber-500/10 ring-2 ring-inset ring-amber-500',
      )}
    >
      <div className="min-h-[40px] space-y-0.5">
        {lessons.map((l) => (
          <p key={l.slot.id} className="leading-tight">
            <span className="font-medium text-foreground">{rowName(l.row)}</span>
            {l.subjectText && <span className="text-muted-foreground"> · {l.subjectText}</span>}
            {l.role === 'alternate' && <span className="text-[9px] text-muted-foreground"> (alt.)</span>}
          </p>
        ))}
      </div>
      {canManage && !swapMode && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger nativeButton={false} render={<div className="pointer-events-none absolute inset-0" aria-hidden="true" />} />
          <PopoverContent className="w-80 p-3" side="bottom" align="start">
            {open && (
              <StaffCellEditor
                teacher={teacher} period={period} lessons={lessons} rows={rows}
                subjects={subjects} staffList={staffList} saving={saving}
                onUpsert={onUpsert} onClear={onClear} onDone={() => setOpen(false)}
              />
            )}
          </PopoverContent>
        </Popover>
      )}
    </td>
  )
}

function StaffCellEditor({ teacher, period, lessons, rows, subjects, staffList, saving, onUpsert, onClear, onDone }) {
  const [classKey, setClassKey] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [asAlternate, setAsAlternate] = useState(false)

  const row = rows.find((r) => `${r.classGroupId}-${r.sectionId}` === classKey) ?? null
  const current = row ? (period.slots ?? []).find((s) => s.class_group_id === row.classGroupId && s.section_id === row.sectionId) : null
  const busy = hasContent(current)
  const canAlternate = busy && current.staff_id_1 && current.staff_id_1 !== teacher.id && !current.staff_id_2
  const staffName = (id) => staffList.find((s) => s.id === id)?.full_name ?? 'a teacher'
  const nowText = busy
    ? [current.label, [current.subject1, current.subject2].filter(Boolean).map(initials).join(' / '),
      [current.staff_id_1, current.staff_id_2].filter(Boolean).map(staffName).join(' / ')].filter(Boolean).join(' · ')
    : null

  const add = async () => {
    if (!row || !subjectId) return
    const sid = Number(subjectId)
    const payload = asAlternate && canAlternate
      ? { label: current.label ?? null, subjectId1: current.subject_id_1 ?? null, staffId1: current.staff_id_1, subjectId2: sid, staffId2: teacher.id }
      : { label: null, subjectId1: sid, subjectId2: null, staffId1: teacher.id, staffId2: null }
    await onUpsert(period.id, row.classGroupId, row.sectionId, payload)
    onDone()
  }

  // Take this teacher off a class: the whole lesson when they are its only teacher, else only
  // their half (the other teacher stays, as the primary).
  const remove = async (l) => {
    const s = l.slot
    if (l.role === 'both') await onClear(period.id, s.class_group_id, s.section_id)
    else if (l.role === 'primary') {
      await onUpsert(period.id, s.class_group_id, s.section_id, { label: s.label ?? null, subjectId1: s.subject_id_2 ?? null, staffId1: s.staff_id_2, subjectId2: null, staffId2: null })
    } else {
      await onUpsert(period.id, s.class_group_id, s.section_id, { label: s.label ?? null, subjectId1: s.subject_id_1 ?? null, staffId1: s.staff_id_1, subjectId2: null, staffId2: null })
    }
  }

  const subjectName = (v) => subjects.find((s) => String(s.id) === v)?.name ?? 'Subject'

  return (
    <div className="space-y-3 text-xs" onClick={(e) => e.stopPropagation()}>
      <p className="font-semibold text-foreground">{teacher.full_name} · P{period.period_number}</p>
      {lessons.length > 0 ? (
        <ul className="space-y-1">
          {lessons.map((l) => (
            <li key={l.slot.id} className="flex items-center justify-between gap-2 rounded-md border px-2 py-1">
              <span><span className="font-medium">{rowName(l.row)}</span>{l.subjectText ? ` · ${l.subjectText}` : ''}{l.role === 'alternate' ? ' (alternate)' : ''}</span>
              <button type="button" disabled={saving} onClick={() => remove(l)} className="text-destructive disabled:opacity-40" title="Take this class away from the teacher">
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">Free in this period.</p>
      )}

      <div className="space-y-1.5 border-t pt-2">
        <p className="font-medium text-muted-foreground">Give a class</p>
        <Select value={classKey} onValueChange={(v) => { setClassKey(v); setAsAlternate(false) }}>
          <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Class">{(v) => rowName(rows.find((r) => `${r.classGroupId}-${r.sectionId}` === v) ?? { classGroupName: 'Class' })}</SelectValue></SelectTrigger>
          <SelectContent>
            {rows.map((r) => <SelectItem key={`${r.classGroupId}-${r.sectionId}`} value={`${r.classGroupId}-${r.sectionId}`}>{rowName(r)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={subjectId} onValueChange={setSubjectId}>
          <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Subject">{subjectName}</SelectValue></SelectTrigger>
          <SelectContent>
            {subjects.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {busy && (
          <p className="rounded-md bg-amber-500/10 px-2 py-1 text-amber-800 dark:text-amber-300">
            Now: {nowText}. {asAlternate && canAlternate ? 'This teacher becomes the alternate (second half).' : 'It will be replaced.'}
          </p>
        )}
        {canAlternate && (
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={asAlternate} onChange={(e) => setAsAlternate(e.target.checked)} />
            Add as the alternate (second) teacher instead
          </label>
        )}
        <Button size="sm" className="h-7 w-full text-xs" disabled={!row || !subjectId || saving} onClick={add}>
          {saving && <Loader2 className="size-3 animate-spin" />} Give {row ? rowName(row) : 'the class'}
        </Button>
      </div>
    </div>
  )
}
