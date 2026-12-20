import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'

// Tick students of the exam (candidates): class filter + search; `picked` = Set of enrollment ids.
export default function StudentPicker({ candidates, picked, onChange, height = 'max-h-72' }) {
  const [classId, setClassId] = useState('all')
  const [q, setQ] = useState('')
  const classes = useMemo(() => {
    const m = new Map()
    for (const c of candidates) if (!m.has(c.classGroupId)) m.set(c.classGroupId, { id: c.classGroupId, name: c.className, level: c.level ?? 0 })
    return [...m.values()].sort((a, b) => a.level - b.level)
  }, [candidates])
  const shown = candidates.filter((c) => (classId === 'all' || c.classGroupId === classId)
    && (!q.trim() || [c.student.fullName, c.student.grNo, c.rollNo, c.student.fatherName].some((x) => String(x ?? '').toLowerCase().includes(q.trim().toLowerCase()))))
  const toggle = (id, on) => {
    const next = new Set(picked)
    if (on) next.add(id); else next.delete(id)
    onChange(next)
  }
  const allOn = shown.length > 0 && shown.every((c) => picked.has(c.enrollmentId))
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Select value={String(classId)} onValueChange={(v) => setClassId(v === 'all' ? 'all' : Number(v))}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === 'all' ? 'All classes' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name ?? '')} ordinal />)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
          </SelectContent>
        </Select>
        <div className="relative min-w-40 flex-1">
          <Search className="absolute left-2 top-2 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, GR No, roll no" className="h-8 pl-8" />
        </div>
      </div>
      <div className={`${height} overflow-y-auto rounded-xl border border-border`}>
        <label className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs font-medium">
          <Checkbox checked={allOn} onCheckedChange={(v) => { const next = new Set(picked); for (const c of shown) { if (v) next.add(c.enrollmentId); else next.delete(c.enrollmentId) } onChange(next) }} />
          Every student shown ({shown.length})
        </label>
        {shown.map((c) => (
          <label key={c.enrollmentId} className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted/40">
            <Checkbox checked={picked.has(c.enrollmentId)} onCheckedChange={(v) => toggle(c.enrollmentId, v)} />
            <span className="min-w-0 flex-1 truncate"><span className="font-medium">{c.student.fullName}</span> <span className="text-xs text-muted-foreground">{c.student.fatherName}</span></span>
            <span className="shrink-0 text-xs text-muted-foreground"><RichText text={classLabelText(c.className, c.sectionName)} ordinal />{c.rollNo ? ` · ${c.rollNo}` : ''}{c.student.grNo ? ` · GR ${c.student.grNo}` : ''}</span>
          </label>
        ))}
        {!shown.length && <p className="px-3 py-6 text-center text-sm text-muted-foreground">No students.</p>}
      </div>
      <p className="text-xs text-muted-foreground">{picked.size} chosen</p>
    </div>
  )
}
