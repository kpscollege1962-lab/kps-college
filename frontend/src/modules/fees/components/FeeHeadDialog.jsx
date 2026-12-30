import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { CHALLAN_GROUP_SUGGESTIONS, FREQUENCIES } from '../utils/feeFormat'

const CATEGORY_OPTIONS = [
  { value: 'fees',       label: 'Fees' },
  { value: 'facilities', label: 'Facilities Charges' },
  { value: 'fines',      label: 'Fines' },
]

export default function FeeHeadDialog({
  open,
  onOpenChange,
  initialData,
  onSubmit,
  saving,
  error,
  fieldErrors,
  groups = [], // challan groups already used on this campus
}) {
  const [name, setName]         = useState('')
  const [category, setCategory] = useState('fees')
  const [frequency, setFrequency] = useState('monthly')
  const [group, setGroup] = useState('')
  const isEdit = !!initialData

  useEffect(() => {
    if (open) {
      setName(initialData?.name ?? '')
      setCategory(initialData?.category ?? 'fees')
      setFrequency(initialData?.frequency ?? 'monthly')
      setGroup(initialData?.challan_group ?? '')
    }
  }, [open, initialData])

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({ name, category, frequency: category === 'fines' ? 'once' : frequency, challan_group: group.trim() || null })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Fee Head' : 'Add Fee Head'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="fee-head-name">Name</Label>
            <Input
              id="fee-head-name"
              placeholder="e.g. Tuition Fee"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={saving}
              autoFocus
            />
            {fieldErrors?.name && (
              <p className="text-xs text-destructive">{fieldErrors.name}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fee-head-category">Category</Label>
            <Select value={category} onValueChange={(v) => { setCategory(v); if (v === 'fines') setFrequency('once') }} disabled={saving}>
              <SelectTrigger id="fee-head-category">
                <SelectValue>{(v) => CATEGORY_OPTIONS.find((o) => o.value === v)?.label ?? 'Select category'}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CATEGORY_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldErrors?.category && (
              <p className="text-xs text-destructive">{fieldErrors.category}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fee-head-frequency">Charged</Label>
            <Select value={category === 'fines' ? 'once' : frequency} onValueChange={setFrequency} disabled={saving || category === 'fines'}>
              <SelectTrigger id="fee-head-frequency">
                <SelectValue>{(v) => FREQUENCIES.find((f) => f.value === v)?.label ?? 'Every month'}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {FREQUENCIES.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              {category === 'fines'
                ? 'Fines are always one time: charged on the next challan only, never brought again on later challans.'
                : 'Use "once a year" for Admission, Annual or Exam charges; "one time" is charged on the next challan only.'}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fee-head-group">Printed on</Label>
            <Input
              id="fee-head-group"
              placeholder="Main fee challan"
              value={group}
              maxLength={40}
              onChange={(e) => setGroup(e.target.value)}
              disabled={saving}
            />
            <div className="flex flex-wrap gap-1">
              <Button type="button" size="xs" variant={group.trim() ? 'outline' : 'secondary'} onClick={() => setGroup('')} disabled={saving}>Main fee challan</Button>
              {[...new Set([...CHALLAN_GROUP_SUGGESTIONS, ...groups])].map((g) => (
                <Button key={g} type="button" size="xs" variant={group.trim().toLowerCase() === g.toLowerCase() ? 'secondary' : 'outline'} onClick={() => setGroup(g)} disabled={saving}>{g} challan</Button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Empty = on the main fee challan. A name (Transport, Examination …) gives this fee its own challan:
              its own number, due date, payment and receipt. Fee heads with the same name share that challan.
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !name.trim()}>
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Fee Head'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}