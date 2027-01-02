import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const NONE = 'none'

// Which printed question paper a student wrote on (step 74): its serial number, chosen from the
// numbers nobody has yet. Saved at once; "No number" gives it back.
export default function PaperSerialCell({ value, copies, disabled, onChange }) {
  const free = copies.filter((c) => !c.enrollmentId || c.serialNo === value)
  return (
    <Select value={value ?? ''} disabled={disabled} onValueChange={(v) => { const next = v === NONE ? null : v; if (next !== (value ?? null)) onChange(next) }}>
      <SelectTrigger size="sm" className="h-8 w-32 font-mono text-xs" aria-label="Serial number of the question paper">
        <SelectValue>{(v) => (v ? v : <span className="font-sans text-muted-foreground">Paper no.</span>)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {value && <SelectItem value={NONE}>No number</SelectItem>}
        {free.map((c) => <SelectItem key={c.serialNo} value={c.serialNo}><span className="font-mono">{c.serialNo}</span>{c.setLabel && c.setLabel !== 'A' ? ` · Set ${c.setLabel}` : ''}</SelectItem>)}
        {!free.length && <p className="px-2 py-1.5 text-xs text-muted-foreground">No printed paper is left</p>}
      </SelectContent>
    </Select>
  )
}
