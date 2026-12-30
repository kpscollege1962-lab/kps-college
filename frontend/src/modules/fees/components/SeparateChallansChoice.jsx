import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

// Generate challans: ticked fee heads that have their own challan group (Transport, Examination …,
// Fee heads → "Printed on") get a challan of their own, unless the office puts everything on one.
// groups = the group names among the ticked heads; nothing shown when there are none.
export default function SeparateChallansChoice({ groups, value, onChange }) {
  if (!groups.length) return null
  const names = groups.join(', ')
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">Challans</Label>
      <Select value={value ? 'separate' : 'one'} onValueChange={(v) => onChange(v === 'separate')}>
        <SelectTrigger className="w-full">
          <SelectValue>{(v) => (v === 'separate' ? `Main fee + separate: ${names}` : 'Everything on one challan')}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="separate">Main fee challan + a separate challan for {names}</SelectItem>
          <SelectItem value="one">Everything on one challan</SelectItem>
        </SelectContent>
      </Select>
      <p className="text-[11px] text-muted-foreground">
        {value
          ? `Each separate challan has its own number, due date, payment and receipt; its unpaid amount comes on the next ${names} challan.`
          : 'Every ticked fee goes on the main fee challan, as before.'}
      </p>
    </div>
  )
}
