import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { getFeeSettingsService, saveFeeSettingsService } from '../services/feeOffice.service'
import FeeClassesPage from './FeeClassesPage'

// Fees → Fee setup: the campus's fee settings (late fine, bank details printed on challans) and
// the fee amounts per class (with Fee heads).
export default function FeeSetupPage() {
  return (
    <div className="space-y-6">
      <FeeSettingsCard />
      <FeeClassesPage />
    </div>
  )
}

const FIELDS = ['lateFineAmount', 'fineGraceDays', 'bankName', 'bankAccountTitle', 'bankAccountNo', 'challanNote']

function FeeSettingsCard() {
  const { campusId } = useOutletContext()
  const ability = useAbility(AbilityContext)
  const canEdit = ability.can('update', 'FeeSettings')
  const settings = useFeeQuery(`${campusId}|settings`, () => getFeeSettingsService(campusId))
  const loaded = settings.data?.settings
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  if (loaded && formFor !== loaded) {
    setFormFor(loaded)
    setForm(Object.fromEntries(FIELDS.map((f) => [f, String(loaded[f] ?? '')])))
  }
  const [saving, setSaving] = useState(false)

  if (!form) return <Skeleton className="h-40 w-full rounded-2xl" />
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const dirty = FIELDS.some((f) => form[f] !== String(loaded[f] ?? ''))

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    const result = await saveFeeSettingsService(campusId, {
      ...form, lateFineAmount: Number(form.lateFineAmount) || 0, fineGraceDays: Number(form.fineGraceDays) || 0,
    })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Fee settings saved')
    settings.reload()
  }

  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <div>
        <h2 className="text-lg font-semibold">Fee settings{loaded.campus ? ` · ${loaded.campus.name}` : ''}</h2>
        <p className="text-sm text-muted-foreground">The late fine, and the bank details and note printed on every challan.</p>
      </div>
      <fieldset disabled={!canEdit || saving} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <F id="fine" label="Late fine (Rs)" hint="Added once to a challan paid after its due date. 0 = no fine.">
          <Input id="fine" type="number" min="0" step="any" value={form.lateFineAmount} onChange={(e) => set({ lateFineAmount: e.target.value })} />
        </F>
        <F id="grace" label="Grace days after the due date" hint="The fine starts this many days after the due date.">
          <Input id="grace" type="number" min="0" max="60" value={form.fineGraceDays} onChange={(e) => set({ fineGraceDays: e.target.value })} />
        </F>
        <F id="bank" label="Bank name">
          <Input id="bank" maxLength={120} value={form.bankName} onChange={(e) => set({ bankName: e.target.value })} placeholder="e.g. Meezan Bank, Saddar branch" />
        </F>
        <F id="title" label="Account title">
          <Input id="title" maxLength={150} value={form.bankAccountTitle} onChange={(e) => set({ bankAccountTitle: e.target.value })} />
        </F>
        <F id="acc" label="Account number">
          <Input id="acc" maxLength={60} value={form.bankAccountNo} onChange={(e) => set({ bankAccountNo: e.target.value })} />
        </F>
        <F id="note" label="Note on the challan">
          <Input id="note" maxLength={500} value={form.challanNote} onChange={(e) => set({ challanNote: e.target.value })} placeholder="e.g. Fee once paid is not refundable" />
        </F>
      </fieldset>
      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={saving || !dirty}>{saving ? 'Saving…' : 'Save settings'}</Button>
        </div>
      )}
    </form>
  )
}

const F = ({ id, label, hint, children }) => (
  <div className="space-y-1.5">
    <Label htmlFor={id}>{label}</Label>
    {children}
    {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
  </div>
)
