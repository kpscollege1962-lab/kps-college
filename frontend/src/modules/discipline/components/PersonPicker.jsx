import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import PersonPhoto from '@/components/photo/PersonPhoto'
import { peopleService } from '../services/discipline.service'

// Pick the student / staff member a record is about (people of this campus: students enrolled here,
// staff posted here), by name, GR No, father name or CNIC.
export default function PersonPicker({ campusId, kind, value, onChange }) {
  const [text, setText] = useState('')
  const [state, setState] = useState({ key: null, rows: [], error: null })
  const key = `${campusId}|${kind}|${text.trim()}`

  useEffect(() => {
    if (value || !campusId) return undefined
    let alive = true
    const id = setTimeout(async () => {
      const r = await peopleService(campusId, { kind, q: text.trim() || undefined })
      if (alive) setState({ key, rows: r.success ? r.data : [], error: r.success ? null : r.message })
    }, 300)
    return () => { alive = false; clearTimeout(id) }
  }, [campusId, kind, text, value, key])

  if (value) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5">
        <PersonPhoto url={value.photoUrl} name={value.fullName} className="size-8" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate font-medium">{value.fullName}</p>
          <p className="truncate text-[11px] text-muted-foreground">{describe(value)}</p>
        </div>
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Choose someone else" onClick={() => onChange(null)}><X className="size-3.5" /></Button>
      </div>
    )
  }
  const loading = state.key !== key
  return (
    <div className="space-y-1.5">
      <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'staff' ? 'Name or CNIC' : 'Name, GR No. or father name'} />
      <div className="max-h-56 overflow-y-auto rounded-lg border border-border">
        {state.error && <p className="p-2 text-xs text-destructive">{state.error}</p>}
        {!state.error && !loading && !state.rows.length && <p className="p-2 text-xs text-muted-foreground">Nobody found.</p>}
        {loading && !state.rows.length && <p className="p-2 text-xs text-muted-foreground">Searching…</p>}
        {state.rows.map((p) => (
          <button key={`${p.kind}-${p.id}`} type="button" onClick={() => onChange(p)} className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-accent/40">
            <PersonPhoto url={p.photoUrl} name={p.fullName} className="size-7" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{p.fullName}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{describe(p)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

function describe(p) {
  if (p.kind === 'staff') return [p.employeeNo && `Emp. ${p.employeeNo}`, p.cnic].filter(Boolean).join(' · ')
  return (
    <>
      GR {p.grNo}{p.fatherName ? ` · s/o ${p.fatherName}` : ''} · <RichText text={classLabelText(p.className, p.sectionName)} ordinal />
      {p.left ? ' · left' : ''}
    </>
  )
}
