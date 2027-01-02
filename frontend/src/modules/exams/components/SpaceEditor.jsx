import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SPACE_KINDS, autoSpace, spaceLabel } from '../utils/answerSpace'

// Room to write under one question of a paper answered on the paper (step 74). `value` null =
// automatic (by the kind of question, subject, class and marks).
export default function SpaceEditor({ question, paper, value, disabled, onChange }) {
  const auto = autoSpace(question, paper)
  const unit = SPACE_KINDS.find((k) => k.value === value?.kind)?.unit
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <span>Room to answer</span>
      <Select value={value?.kind ?? 'auto'} disabled={disabled}
        onValueChange={(v) => onChange(v === 'auto' ? null : { kind: v, rows: v === 'none' ? 0 : value?.rows || auto.rows || 2 })}>
        <SelectTrigger className="h-7 w-56 text-xs"><SelectValue>{(v) => (v === 'auto' ? `Automatic: ${spaceLabel(auto)}` : SPACE_KINDS.find((k) => k.value === v)?.label)}</SelectValue></SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">Automatic: {spaceLabel(auto)}</SelectItem>
          {SPACE_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}
        </SelectContent>
      </Select>
      {value && value.kind !== 'none' && (
        <>
          <Input className="h-7 w-16 text-xs" type="number" min="1" max={value.kind === 'box' ? 24 : 60} value={value.rows} disabled={disabled} aria-label="How much room"
            onChange={(e) => onChange({ ...value, rows: e.target.value })} />
          <span>{unit}</span>
        </>
      )}
    </div>
  )
}
