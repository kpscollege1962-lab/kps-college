import { useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Ban, ChevronDown, ChevronRight, FilePlus2, Printer, ReceiptText, Wallet } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import ParentContacts from '@/modules/attendance/components/ParentContacts'
import { useCampusPrintBranding } from '@/modules/timetable/hooks/useCampusPrintBranding'
import { useFeeQuery } from '../hooks/useFeeQuery'
import {
  studentFeeAccountService, getFeeSettingsService, waiveFeeFineService, cancelFeeChallanService, generateFeeChallansService,
  getFamilyService, leaveFamilyChallanService,
} from '../services/feeOffice.service'
import { CHALLAN_STATUS, concessionText, kindLabel, longDate, methodLabel, monthRangeText, periodOf, rupees } from '../utils/feeFormat'
import ChallanPrintMenu from '../components/ChallanPrintMenu'
import StudentSearch from '../components/StudentSearch'
import UnpaidList from '../components/UnpaidList'
import MultiPayPanel from '../components/MultiPayPanel'
import StudentsPayTable, { ClassWiseFeeSheet } from '../components/StudentsPayTable'
import SiblingsCard from '../components/SiblingsCard'
import OwnFeesCard from '../components/OwnFeesCard'
import ClearanceCard from '../components/ClearanceCard'
import PaymentDialog from '../components/PaymentDialog'
import VoidPaymentDialog from '../components/VoidPaymentDialog'
import { usePrintJob } from '../components/FeePrint'
import { useFeeCards } from '../hooks/useFeeCards'
import { useFeePrintouts } from '../hooks/useFeePrintouts'

// Fees → Collect fee: the counter. Find a student, see what they owe, receive a payment (receipt
// printed), print the challan, waive a late fine, cancel a challan or void a receipt. The student
// is in the URL (?student=<enrollmentId>).
export default function FeeCollectPage() {
  const { campusId, sessionId } = useOutletContext()
  const ability = useAbility(AbilityContext)
  const [params, setParams] = useSearchParams()
  const enrollmentId = Number(params.get('student')) || null

  const account = useFeeQuery(
    enrollmentId ? `${campusId}|${sessionId}|${enrollmentId}` : null,
    () => studentFeeAccountService(campusId, enrollmentId, { sessionId }),
  )
  const settings = useFeeQuery(`${campusId}|settings`, () => getFeeSettingsService(campusId))
  const branding = useCampusPrintBranding(campusId)
  const { print, portal } = usePrintJob()
  const feeCards = useFeeCards(campusId)
  const printouts = useFeePrintouts(campusId)

  const [paying, setPaying] = useState(null)
  const [payingFamily, setPayingFamily] = useState(null)
  const [voiding, setVoiding] = useState(null)
  const [confirm, setConfirm] = useState(null) // { kind: 'waive' | 'cancel', challan }
  const [busy, setBusy] = useState(false)
  const [openHistory, setOpenHistory] = useState(() => new Set())

  const pick = (s) => {
    const next = new URLSearchParams(params)
    next.set('student', String(s.enrollmentId))
    setParams(next)
  }

  const acc = account.data
  const feeSettings = settings.data?.settings
  // variant: 'bank' (3 copies) | 'cash' (school copy + fee card), from the print menu
  const printChallan = async (challan, variant) => {
    const node = await printouts.challanOrFamily({ ...challan, student: acc.student, class: acc.class }, feeSettings, branding.titleUrl, variant, sessionId)
    if (node) print(node, 'landscape')
  }
  const printReceipt = (challan, payment) => print(
    printouts.receipts([{ challan: { ...challan, student: acc.student, class: acc.class }, payment }], feeSettings, branding.titleUrl),
  )

  const afterPayment = (result, { printReceipt: wantsReceipt }) => {
    account.reload()
    if (wantsReceipt && result?.challan) {
      const payment = result.challan.payments.find((p) => p.id === result.paymentId)
      if (payment) printReceipt(result.challan, payment)
    }
  }

  const afterMultiPay = (results, { printReceipt: wants }) => {
    account.reload()
    if (!wants) return
    const pairs = results.map((r) => {
      const payment = r.challan.payments.find((p) => p.id === r.paymentId)
      return payment && { challan: { ...r.challan, student: acc.student, class: acc.class }, payment }
    }).filter(Boolean)
    if (pairs.length) print(printouts.receipts(pairs, feeSettings, branding.titleUrl))
  }

  // the challans shown in the list on the left (nobody picked)
  const [listRows, setListRows] = useState(null)
  const [listInfo, setListInfo] = useState(null)
  const onListRows = (rows, info) => { setListRows(rows); setListInfo(info ?? null) }
  const [listStamp, setListStamp] = useState(0)
  const afterListPay = (results, { printReceipt: wants }) => {
    setListStamp((n) => n + 1)
    if (!wants) return
    const pairs = results.map((r) => {
      const payment = r.challan.payments.find((p) => p.id === r.paymentId)
      return payment && { challan: { ...r.challan, student: r.challan.student ?? r.row.student, class: r.challan.class ?? r.row.class }, payment }
    }).filter(Boolean)
    if (pairs.length) print(printouts.receipts(pairs, feeSettings, branding.titleUrl))
  }

  const runConfirm = async () => {
    setBusy(true)
    const { kind, challan } = confirm
    const result = kind === 'waive'
      ? await waiveFeeFineService(campusId, challan.id)
      : await cancelFeeChallanService(campusId, challan.id)
    setBusy(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(kind === 'waive' ? result.message || 'Late fine waived' : `${challan.challanNo} cancelled`)
    setConfirm(null)
    account.reload()
  }

  const makeThisMonth = async () => {
    const now = new Date()
    setBusy(true)
    const result = await generateFeeChallansService(campusId, {
      sessionId, month: now.getMonth() + 1, year: now.getFullYear(), enrollmentId,
    })
    setBusy(false)
    if (!result.success) { toast.error(result.message); return }
    const r = result.data
    if (r.created) toast.success('Challan made for this month')
    else if (r.skippedExisting) toast.info('This month\'s challan already exists')
    else toast.error('No fee amounts are set for this class: set them in Fee setup')
    account.reload()
  }

  // A family challan: load the family (all the children's challans) and take one payment.
  // group: the challan group of that challan (the family's Transport challans are paid apart)
  const openFamily = async (familyNo, group) => {
    setBusy(true)
    const result = await getFamilyService(campusId, familyNo, { sessionId, group: group || 'main' })
    setBusy(false)
    if (!result.success) { toast.error(result.message); return }
    setPayingFamily(result.data)
  }
  // take this student off the family challan (the family ends when one child is left)
  const leaveFamily = async () => {
    setBusy(true)
    const result = await leaveFamilyChallanService(campusId, enrollmentId, { sessionId })
    setBusy(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Taken off the family challan: pays separately now')
    account.reload()
  }
  const reloadAccount = () => account.reload()
  const afterFamilyPayment = (result) => {
    account.reload()
    toast.success(`Receipts: ${(result?.receipts ?? []).map((r) => r.receiptNo).filter(Boolean).join(', ')}`)
  }

  const toggleHistory = (id) => setOpenHistory((s) => {
    const next = new Set(s)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  // Nobody picked and something to collect: one page = search + filters on top, the table below.
  const tableMode = !enrollmentId && Boolean(listRows?.some((c) => c.balance > 0)) && ability.can('create', 'FeePayment')
  return (
    <div className={tableMode ? 'space-y-4' : 'grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]'}>
      <div className={tableMode ? 'flex flex-wrap items-start gap-2 [&>*:first-child]:w-full [&>*:first-child]:sm:w-80' : 'space-y-2'}>
        <StudentSearch campusId={campusId} sessionId={sessionId} onPick={pick} selectedId={enrollmentId} autoFocus={!enrollmentId} />
        <UnpaidList campusId={campusId} sessionId={sessionId} onPick={pick} selectedId={enrollmentId} onRows={onListRows} refresh={listStamp}
          hideRows={tableMode} />
      </div>

      <div className="min-w-0 space-y-4">
        {/* Nobody picked: receive from many students of the list at once (owed, paid amount, balance) */}
        {tableMode && (
          <StudentsPayTable
            key={listRows.map((c) => c.id).join(',')}
            campusId={campusId}
            challans={listRows}
            showClass={listInfo?.classId === 'all' || !listInfo}
            onDone={afterListPay}
            onOpenStudent={(id) => pick({ enrollmentId: id })}
            onPrint={(rows) => print(
              <ClassWiseFeeSheet rows={rows} titleUrl={branding.titleUrl} campusName={feeSettings?.campus?.name}
                caption={[listInfo?.className ? `Class ${listInfo.className}` : 'All classes', listInfo?.periodLabel ?? 'every month', 'not paid'].join(' · ')} />,
            )}
          />
        )}
        {!enrollmentId && !listRows?.some((c) => c.balance > 0) && (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">
            <Wallet className="size-8" />
            Search a student, or pick one from the list, to see their fee and receive a payment.
          </div>
        )}
        {account.loading && <Skeleton className="h-64 w-full rounded-2xl" />}
        {account.error && <Alert variant="destructive"><AlertDescription>{account.error}</AlertDescription></Alert>}

        {acc && (
          <>
            {/* Student */}
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="min-w-0">
                <p className="text-lg font-semibold">{acc.student.fullName}</p>
                <p className="text-sm text-muted-foreground">
                  {acc.student.fatherName && <>{acc.student.fatherName} · </>}
                  GR <span className="font-mono">{acc.student.grNo}</span> ·{' '}
                  <RichText text={classLabelText(acc.class.className, acc.class.sectionName)} ordinal />
                  {acc.class.classNo ? ` · Roll ${acc.class.classNo}` : ''}
                  {acc.enrollmentStatus !== 'active' && <span className="text-amber-600"> · {acc.enrollmentStatus}</span>}
                </p>
                <div className="mt-2"><ParentContacts contacts={acc.student.contacts} fatherName={acc.student.fatherName} /></div>
                {acc.concessions.filter((c) => c.state === 'active').length > 0 && (
                  <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
                    Concession: {acc.concessions.filter((c) => c.state === 'active').map((c) => `${kindLabel(c.kind)}, ${concessionText(c)}${c.duration === 'temporary' ? ` (${monthRangeText(c.fromMonth, c.toMonth)})` : ''}`).join(' · ')}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Owed now</p>
                <p className={cn('text-2xl font-bold', acc.totals.balance > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600')}>
                  {rupees(acc.totals.balance)}
                </p>
                <p className="text-[11px] text-muted-foreground">Paid this session {rupees(acc.totals.paid)}</p>
                <Button type="button" size="xs" variant="outline" className="mt-2" disabled={feeCards.busy}
                  onClick={() => feeCards.printFeeCards(print, { sessionId, enrollmentId })} title="The session's fees month by month (design: Cards & certificates → Printouts)">
                  <Printer className="mr-1 size-3" />Fee card
                </Button>
              </div>
            </div>

            <OwnFeesCard campusId={campusId} sessionId={sessionId} enrollmentId={enrollmentId} studentName={acc.student.fullName} />
            {/* fee clearance: close the account when the student leaves (needed for the SLC) */}
            <ClearanceCard campusId={campusId} studentId={acc.student.id} stamp={`${acc.totals.balance}|${acc.totals.paid}`}
              campusName={feeSettings?.campus?.name} onChanged={account.reload} />
            <SiblingsCard campusId={campusId} sessionId={sessionId} enrollmentId={enrollmentId} onOpen={(id) => pick({ enrollmentId: id })} onFamilyChanged={reloadAccount} />

            {/* Several challans paid at once: owed, paid amount, balance */}
            {acc.openChallans.length > 0 && ability.can('create', 'FeePayment') && (
              <MultiPayPanel campusId={campusId} challans={acc.openChallans} onDone={afterMultiPay} />
            )}

            {/* What is owed */}
            {acc.openChallans.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
                <p className="text-sm text-muted-foreground">Nothing is owed right now.</p>
                {ability.can('create', 'FeeChallan') && (
                  <Button type="button" size="sm" variant="outline" onClick={makeThisMonth} disabled={busy}>
                    <FilePlus2 className="mr-1.5 size-3.5" />Make this month&apos;s challan
                  </Button>
                )}
              </div>
            ) : acc.openChallans.map((ch) => (
              <div key={ch.id} className="rounded-2xl border-2 border-primary/30 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{periodOf(ch)} <span className="font-mono text-xs text-muted-foreground">{ch.challanNo}</span></p>
                    <p className={cn('text-xs', ch.isOverdue ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}>
                      Due {longDate(ch.dueDate)}{ch.isOverdue ? ' · overdue' : ''}
                    </p>
                  </div>
                  <StatusBadge status={ch.status} />
                </div>
                <ChallanLines challan={ch} />
                {ch.familyNo && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
                    <span>Family challan <b>{ch.familyNo}</b>: brothers / sisters pay together.</span>
                    <span className="flex flex-wrap gap-1">
                      {ability.can('create', 'FeePayment') && (
                        <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => openFamily(ch.familyNo, ch.group)}>Receive family payment</Button>
                      )}
                      {ability.can('create', 'FeeChallan') && (
                        <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={leaveFamily}>Separate</Button>
                      )}
                    </span>
                  </div>
                )}
                {ch.pendingFine > 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    <span>Late fine of {rupees(ch.pendingFine)} is added when this is paid.</span>
                    {ability.can('waiveFine', 'FeeChallan') && (
                      <Button type="button" size="xs" variant="outline" onClick={() => setConfirm({ kind: 'waive', challan: ch })}>Waive fine</Button>
                    )}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {ability.can('create', 'FeePayment') && (
                    <Button type="button" onClick={() => setPaying(ch)}>
                      <Wallet className="mr-1.5 size-4" />Receive payment
                    </Button>
                  )}
                  <ChallanPrintMenu size="default" align="start" label="Print challan" usual={printouts.defaultVariant}
                    onPrint={(v) => printChallan(ch, v)} disabled={!feeSettings} />
                  {ch.items.some((i) => i.kind === 'fine') && ability.can('waiveFine', 'FeeChallan') && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setConfirm({ kind: 'waive', challan: ch })}>Waive fine</Button>
                  )}
                  {ability.can('cancel', 'FeeChallan') && ch.paid === 0 && (
                    <Button type="button" variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => setConfirm({ kind: 'cancel', challan: ch })}>
                      <Ban className="mr-1.5 size-3.5" />Cancel challan
                    </Button>
                  )}
                </div>
              </div>
            ))}

            {/* History */}
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <p className="border-b border-border px-4 py-2 text-sm font-semibold">Challans this session</p>
              {acc.challans.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted-foreground">No challans yet.</p>}
              <ul className="divide-y divide-border">
                {acc.challans.map((ch) => {
                  const isOpen = openHistory.has(ch.id)
                  return (
                    <li key={ch.id}>
                      <button type="button" onClick={() => toggleHistory(ch.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-accent/30">
                        {isOpen ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
                        <span className="w-20 shrink-0 font-medium">{periodOf(ch)}</span>
                        <span className="hidden w-24 shrink-0 font-mono text-xs text-muted-foreground sm:inline">{ch.challanNo}</span>
                        <span className="flex-1 text-xs text-muted-foreground">
                          {rupees(ch.total)} · paid {rupees(ch.paid)}{ch.carriedToChallanNo ? ` · carried to ${ch.carriedToChallanNo}` : ''}
                        </span>
                        <StatusBadge status={ch.status} />
                      </button>
                      {isOpen && (
                        <div className="space-y-3 bg-muted/30 px-4 py-3">
                          <ChallanLines challan={ch} />
                          {ch.payments.length > 0 && (
                            <div className="space-y-1">
                              <p className="text-xs font-semibold">Payments</p>
                              {ch.payments.map((p) => (
                                <div key={p.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', p.voided && 'text-muted-foreground')}>
                                  <span className={cn('font-mono', p.voided && 'line-through')}>{p.receiptNo}</span>
                                  <span className={cn('font-semibold', p.voided && 'line-through')}>{rupees(p.amount)}</span>
                                  <span>{longDate(p.paymentDate)} · {methodLabel(p.method)}{p.referenceNo ? ` · ${p.referenceNo}` : ''}</span>
                                  {p.accountName && <span>into {p.accountName}</span>}
                                  {p.receivedByName && <span>by {p.receivedByName}</span>}
                                  {p.voided && <span className="text-destructive">Void: {p.voidReason} ({p.voidedByName})</span>}
                                  <span className="ml-auto flex gap-1">
                                    <Button type="button" size="xs" variant="ghost" onClick={() => printReceipt(ch, p)} disabled={!feeSettings}>
                                      <ReceiptText className="mr-1 size-3" />Receipt
                                    </Button>
                                    {!p.voided && ability.can('void', 'FeePayment') && (
                                      <Button type="button" size="xs" variant="ghost" className="text-destructive" onClick={() => setVoiding({ challan: ch, payment: p })}>
                                        Void
                                      </Button>
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                          <ChallanPrintMenu size="xs" align="start" label="Print challan" usual={printouts.defaultVariant}
                            onPrint={(v) => printChallan(ch, v)} disabled={!feeSettings} />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          </>
        )}
      </div>

      <PaymentDialog open={Boolean(paying)} onOpenChange={(o) => !o && setPaying(null)} campusId={campusId} challan={paying} onDone={afterPayment} />
      <PaymentDialog open={Boolean(payingFamily)} onOpenChange={(o) => !o && setPayingFamily(null)} campusId={campusId} sessionId={sessionId}
        family={payingFamily} onDone={afterFamilyPayment} />
      <VoidPaymentDialog target={voiding} onClose={() => setVoiding(null)} campusId={campusId} onDone={() => account.reload()} />
      <AlertDialog open={Boolean(confirm)} onOpenChange={(o) => !o && !busy && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.kind === 'waive' ? 'Waive the late fine?' : `Cancel ${confirm?.challan.challanNo}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === 'waive'
                ? 'The fine is removed from this challan and will not be added again.'
                : 'The challan no longer counts. Any earlier months it carried become owed again on their own challans. It can be made again from Challans → Generate.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Back</AlertDialogCancel>
            <AlertDialogAction onClick={runConfirm} disabled={busy}>{busy ? 'Working…' : confirm?.kind === 'waive' ? 'Waive fine' : 'Cancel challan'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {portal}
    </div>
  )
}

export function StatusBadge({ status, overdue = false }) {
  const meta = CHALLAN_STATUS[overdue ? 'overdue' : status] ?? { label: status, className: 'bg-muted' }
  return <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', meta.className)}>{meta.label}</span>
}

function ChallanLines({ challan }) {
  return (
    <div className="mt-2 text-sm">
      {challan.items.map((i) => (
        <div key={i.id} className={cn('flex justify-between py-0.5', i.kind === 'concession' && 'text-emerald-700 dark:text-emerald-400', i.kind === 'fine' && 'text-red-600 dark:text-red-400', i.kind === 'arrears' && 'text-amber-700 dark:text-amber-400')}>
          <span>{i.label}</span><span className="tabular-nums">{rupees(i.amount)}</span>
        </div>
      ))}
      <div className="mt-1 flex justify-between border-t border-border pt-1 font-semibold">
        <span>Total</span><span className="tabular-nums">{rupees(challan.total)}</span>
      </div>
      {challan.paid > 0 && (
        <div className="flex justify-between text-muted-foreground"><span>Paid</span><span className="tabular-nums">{rupees(challan.paid)}</span></div>
      )}
      {challan.balance > 0 && (
        <div className="flex justify-between font-semibold text-red-600 dark:text-red-400"><span>Balance</span><span className="tabular-nums">{rupees(challan.balance)}</span></div>
      )}
    </div>
  )
}
