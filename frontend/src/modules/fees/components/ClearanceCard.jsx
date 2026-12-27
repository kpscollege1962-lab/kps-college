import { useState } from 'react'
import { useAbility } from '@casl/react'
import { BadgeCheck, LockKeyhole, Printer, Unlock } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useCampusPrintBranding } from '@/modules/timetable/hooks/useCampusPrintBranding'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { clearanceStatusService } from '../services/feeOffice.service'
import { longDate, rupees } from '../utils/feeFormat'
import { usePrintJob } from './FeePrint'
import { useFeePrintouts } from '../hooks/useFeePrintouts'
import { CloseAccountDialog, ReopenAccountDialog } from './ClearanceDialogs'

const when = (iso) => (iso ? longDate(String(iso).slice(0, 10)) : '')

// A student's fee account: open (what is still owed) or closed (fee clearance for the SLC), with
// Close account / Print slip / Reopen. `stamp` changes after a payment so the card reloads.
// `emphasis` (a student who left): shown in full even while the account is open.
export default function ClearanceCard({ campusId, studentId, stamp = '', campusName, emphasis = false, onChanged }) {
  const ability = useAbility(AbilityContext)
  const canRead = ability.can('read', 'FeeClearance')
  const q = useFeeQuery(canRead && studentId ? `${campusId}|clearance|${studentId}|${stamp}` : null, () => clearanceStatusService(campusId, studentId))
  const branding = useCampusPrintBranding(campusId)
  const { print, portal } = usePrintJob()
  const printouts = useFeePrintouts(campusId)
  const [closing, setClosing] = useState(null)
  const [reopening, setReopening] = useState(null)
  if (!canRead || !q.data) return null
  const s = q.data
  const c = s.clearance
  const left = s.student.enrollmentStatus !== 'active'
  const done = () => { q.reload(); onChanged?.() }
  const printSlip = (cl = c) => print(printouts.clearanceSlip(s.student, cl, campusName, branding.titleUrl))

  const dialogs = (
    <>
      <CloseAccountDialog target={closing} campusId={campusId} onClose={() => setClosing(null)} onDone={(cl) => { done(); if (cl) printSlip(cl) }} />
      <ReopenAccountDialog target={reopening} campusId={campusId} onClose={() => setReopening(null)} onDone={done} />
      {portal}
    </>
  )

  if (c) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm dark:border-emerald-800 dark:bg-emerald-950/30">
        <div className="flex min-w-0 items-start gap-2">
          <LockKeyhole className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <div className="min-w-0">
            <p className="font-semibold text-emerald-900 dark:text-emerald-200">Fee account closed (fee clearance)</p>
            <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80">
              {when(c.closedAt)}{c.closedByName ? ` by ${c.closedByName}` : ''} · billed up to {c.lastMonth ?? '—'} · paid {rupees(c.paidTotal)}
              {c.note ? ` · ${c.note}` : ''}. No new challans are made.
            </p>
            {s.closedButOwes && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                Rs {s.owed} is owed on this closed account (a challan made after it was closed): no SLC until it is paid.
              </p>
            )}
            {s.library && !s.library.clear && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                The SLC still needs library clearance: {[s.library.books ? `${s.library.books} book(s) out` : null, s.library.fines ? `fine ${rupees(s.library.fines)}` : null].filter(Boolean).join(', ')}.
              </p>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <Button type="button" size="xs" variant="outline" onClick={() => printSlip()}><Printer className="mr-1 size-3" />Clearance slip</Button>
          {ability.can('reopen', 'FeeClearance') && (
            <Button type="button" size="xs" variant="outline" onClick={() => setReopening(s)}><Unlock className="mr-1 size-3" />Reopen</Button>
          )}
        </div>
        {dialogs}
      </div>
    )
  }

  // open account: a quiet line for a current student, a full box for one who left
  const owes = s.owed > 0
  const canClose = ability.can('create', 'FeeClearance')
  if (!left && !emphasis) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
        <span>Fee account open{owes ? ` · ${rupees(s.owed)} owed in all` : ' · nothing owed'}. Close it when the student leaves (needed for the SLC).</span>
        {canClose && (
          <Button type="button" size="xs" variant="ghost" disabled={!s.canClose} onClick={() => setClosing(s)}
            title={owes ? 'Everything must be paid first' : 'Close the fee account (fee clearance)'}>
            <BadgeCheck className="mr-1 size-3" />Close account
          </Button>
        )}
        {dialogs}
      </div>
    )
  }
  return (
    <div className={cn('space-y-2 rounded-2xl border px-4 py-3 text-sm', owes ? 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30' : 'border-border bg-card')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">
            Fee clearance{left ? ` · ${s.student.enrollmentStatus === 'transferred' ? 'transferred' : s.student.enrollmentStatus === 'passed_out' ? 'passed out' : 'left school'}${s.student.leftOn ? ` on ${longDate(s.student.leftOn)}` : ''}` : ''}
          </p>
          <p className="text-xs text-muted-foreground">
            {owes ? `${rupees(s.owed)} still owed: the account can be closed once it is paid.` : 'Nothing is owed: the account can be closed now.'}
          </p>
        </div>
        {canClose && (
          <Button type="button" size="sm" disabled={!s.canClose} onClick={() => setClosing(s)}>
            <BadgeCheck className="mr-1.5 size-3.5" />Close account
          </Button>
        )}
      </div>
      {owes && (
        <ul className="space-y-0.5 text-xs">
          {s.challans.map((ch) => (
            <li key={ch.id}>{ch.period} <span className="font-mono text-muted-foreground">{ch.challanNo}</span>{ch.campusName ? ` · ${ch.campusName}` : ''}: <b>{rupees(ch.balance)}</b>{ch.fine ? ` (incl. late fine ${rupees(ch.fine)})` : ''}</li>
          ))}
          {s.oldDues > 0 && <li>Old dues not yet on a challan: <b>{rupees(s.oldDues)}</b></li>}
        </ul>
      )}
      {s.library && !s.library.clear && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Library (for the SLC too): {[s.library.books ? `${s.library.books} book(s) not returned` : null, s.library.fines ? `fine ${rupees(s.library.fines)} unpaid` : null].filter(Boolean).join(', ')}.
        </p>
      )}
      {s.history.some((h) => h.status === 'reopened') && (
        <p className="text-[11px] text-muted-foreground">
          Reopened before: {s.history.filter((h) => h.status === 'reopened').map((h) => `${when(h.reopenedAt)}${h.reopenedByName ? ` by ${h.reopenedByName}` : ''} (${h.reopenReason})`).join(' · ')}
        </p>
      )}
      {dialogs}
    </div>
  )
}
