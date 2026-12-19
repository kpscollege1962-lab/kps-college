import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { librarySettingsService, saveLibrarySettingsService } from '../api/library.api'

const FIELDS = [
  ['loanDaysStudent', 'Students keep a book (days)'], ['loanDaysStaff', 'Staff keep a book (days)'],
  ['maxBooksStudent', 'Books a student may have at once'], ['maxBooksStaff', 'Books a staff member may have at once'],
  ['finePerDay', 'Fine per late day (Rs)'], ['graceDays', 'Grace days before the fine starts'], ['maxRenewals', 'Renewals allowed per loan'],
]

// The library rules of the campus (who may change them: Librarian, Campus Admin, admins)
export default function RulesPage() {
  const { campusId, canSetRules: canWrite } = useOutletContext()
  const q = useFeeQuery(`${campusId}|lib-rules`, () => librarySettingsService(campusId))
  const [f, setF] = useState(null)
  const [busy, setBusy] = useState(false)
  if (q.data && !f) setF(Object.fromEntries(FIELDS.map(([k]) => [k, String(q.data.settings[k])])))
  if (!f) return <Skeleton className="h-48 w-full rounded-2xl" />
  const save = async () => {
    setBusy(true)
    const r = await saveLibrarySettingsService(campusId, Object.fromEntries(FIELDS.map(([k]) => [k, Number(f[k])])))
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Library rules saved')
  }
  return (
    <div className="max-w-2xl space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(([k, label]) => (
          <div key={k} className="space-y-1"><Label htmlFor={`lr-${k}`} className="text-xs">{label}</Label>
            <Input id={`lr-${k}`} type="number" min="0" step={k === 'finePerDay' ? 'any' : 1} value={f[k]} disabled={!canWrite} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>
        ))}
      </div>
      {!canWrite && <p className="text-xs text-muted-foreground">Set by the librarian or the school office.</p>}
      <p className="text-xs text-muted-foreground">A late return pays the fine per day for every late day once the grace days are over. A lost book costs its price; a damaged one what the librarian decides. A student with books out or an unpaid fine gets no school leaving certificate.</p>
      {canWrite && <Button type="button" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save rules'}</Button>}
    </div>
  )
}
