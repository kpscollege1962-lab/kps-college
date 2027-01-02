import { useState } from 'react'
import { toast } from 'sonner'
import { Printer } from 'lucide-react'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { listAccountsService } from '@/modules/finance/services/finance.service'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { receivePaymentsBatchService } from '../services/feeOffice.service'
import { accountLabel, allowedAccounts, entryDateLimits } from '../utils/payAccounts'
import { METHODS, longDate, methodLabel, periodOf, rupees } from '../utils/feeFormat'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import ReportTitle from '@/components/print/ReportTitle'

const r2 = (n) => Math.round(n * 100) / 100
const owedOf = (c) => r2(c.balance + (c.pendingFine || 0))
const classKey = (c) => `${c.class?.className ?? ''}|${c.class?.sectionName ?? ''}`

// One row per STUDENT (all their unpaid months together), in class order.
const groupByStudent = (challans) => {
  const map = new Map()
  for (const c of challans) {
    if (!(c.balance > 0)) continue
    const s = map.get(c.enrollmentId) ?? { enrollmentId: c.enrollmentId, student: c.student, class: c.class, challans: [] }
    s.challans.push(c)
    map.set(c.enrollmentId, s)
  }
  const rows = [...map.values()]
  for (const s of rows) {
    s.challans.sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    s.owed = r2(s.challans.reduce((t, c) => t + owedOf(c), 0))
    s.months = s.challans.map((c) => periodOf(c))
    s.dueDate = s.challans[0]?.dueDate ?? null // the oldest unpaid month's due date
  }
  return rows.sort((a, b) => classKey(a).localeCompare(classKey(b), undefined, { numeric: true })
    || (a.class?.classNo ?? 0) - (b.class?.classNo ?? 0))
}

// the unpaid month(s) when every student listed owes the same ones (shown once above the list,
// client 29 Dec 2026), else null (each row then names its months under the due date)
const commonMonths = (rows) => {
  const first = rows[0]?.months.join(', ')
  return first && rows.every((s) => s.months.join(', ') === first) ? first : null
}
const todayIso = () => toLocalDateString()

// Collect fee, nobody picked: the students of the list with what they owe (every unpaid month
// together), the amount paid now and the balance. One "Receive" takes them all: each student's
// amount goes to their oldest month first, a payment + receipt per challan. `showClass` = all
// classes listed (with one class chosen the class is not repeated on every row).
export default function StudentsPayTable({ campusId, challans, showClass, onDone, onOpenStudent, onPrint }) {
  const ability = useAbility(AbilityContext)
  const canSeeAccounts = ability.can('read', 'FinanceAccount')
  const accountsQ = useFeeQuery(canSeeAccounts ? `${campusId}|fin-accounts` : null, () => listAccountsService(campusId))
  const accounts = (accountsQ.data?.accounts ?? []).filter((a) => a.isActive)
  const rows = groupByStudent(challans)
  const [paid, setPaid] = useState({}) // enrollmentId -> text
  const [form, setForm] = useState({ method: 'cash', accountId: 'auto', paymentDate: toLocalDateString(), referenceNo: '', printReceipt: true })
  const [saving, setSaving] = useState(false)
  const sort = useTableSort(rows, {
    name: (s) => s.student?.fullName, gr: (s) => s.student?.grNo, father: (s) => s.student?.fatherName,
    cls: (s) => `${s.class?.className ?? ''} ${s.class?.sectionName ?? ''}`, due: (s) => s.dueDate, owed: (s) => s.owed,
  })

  const amountOf = (s) => (paid[s.enrollmentId] === undefined || paid[s.enrollmentId] === '' ? 0 : Number(paid[s.enrollmentId]))
  const bad = rows.some((s) => !(amountOf(s) >= 0) || amountOf(s) > s.owed + 0.001)
  const total = r2(rows.reduce((t, s) => t + (amountOf(s) || 0), 0))
  const owedAll = r2(rows.reduce((t, s) => t + s.owed, 0))
  const sameMonths = commonMonths(rows)
  const today = todayIso()
  const set = (p) => setForm((f) => ({ ...f, ...p }))

  // each student's amount goes to their oldest month first; ONE request: all saved or none
  const plan = () => {
    const items = []
    for (const s of rows) {
      let left = amountOf(s)
      for (const c of s.challans) {
        if (!(left > 0)) break
        const amount = r2(Math.min(left, owedOf(c)))
        if (amount > 0) items.push({ challanId: c.id, amount, row: c })
        left = r2(left - amount)
      }
    }
    return items
  }
  const planned = plan()
  // (an old due of another campus goes into that campus's own account, whatever is chosen here)
  const options = allowedAccounts(accounts, form.method, planned.map((i) => i.row).filter((c) => !c.otherCampus))
  const dates = entryDateLimits(ability.can('backdate', 'FinanceTransaction'))

  const receive = async () => {
    if (!planned.length) return
    setSaving(true)
    const r = await receivePaymentsBatchService(campusId, {
      items: planned.map(({ challanId, amount }) => ({ challanId, amount })),
      method: form.method, paymentDate: form.paymentDate,
      referenceNo: form.referenceNo.trim() || undefined,
      ...(form.accountId !== 'auto' ? { accountId: Number(form.accountId) } : {}),
    })
    setSaving(false)
    if (!r.success) { toast.error(`Nothing was saved: ${r.message}`); return }
    const results = r.data.results.map((x) => ({ ...x, row: planned.find((i) => i.challanId === x.challanId)?.row }))
    toast.success(`${rupees(total)} received · ${results.length} receipt(s)`)
    setPaid({})
    onDone?.(results, { printReceipt: form.printReceipt })
  }

  return (
    <div className="space-y-3 rounded-2xl border-2 border-primary/30 bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">Receive payments{sameMonths && <span className="ml-1.5 rounded-md bg-primary/10 px-2 py-0.5 text-sm text-primary">{sameMonths}</span>} <span className="text-sm font-normal text-muted-foreground">(type what each student paid; click a name to open the student)</span></p>
        <Button type="button" size="sm" variant="outline" onClick={() => onPrint(rows)}><Printer className="mr-1.5 size-3.5" />Print class-wise</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-1.5 pr-2 font-medium">#</th>
              <SortHead sort={sort} k="name" className="py-1.5 pr-2 font-medium">Student</SortHead>
              <SortHead sort={sort} k="gr" className="py-1.5 pr-2 font-medium">GR No</SortHead>
              <SortHead sort={sort} k="father" className="py-1.5 pr-2 font-medium">Father name</SortHead>
              {showClass && <SortHead sort={sort} k="cls" className="py-1.5 pr-2 font-medium">Class</SortHead>}
              <SortHead sort={sort} k="due" className="py-1.5 pr-2 font-medium">Due date</SortHead>
              <SortHead sort={sort} k="owed" className="py-1.5 text-right font-medium">Owed</SortHead>
              <th className="py-1.5 text-right font-medium">Paid amount</th>
              <th className="py-1.5 text-right font-medium">Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sort.rows.map((s, i) => {
              const a = amountOf(s)
              const over = a > s.owed + 0.001
              const fine = s.challans.reduce((t, c) => t + (c.pendingFine || 0), 0)
              return (
                <tr key={s.enrollmentId}>
                  <td className="py-1.5 pr-2 text-xs text-muted-foreground">{i + 1}</td>
                  <td className="py-1.5 pr-2">
                    <button type="button" className="text-left font-medium hover:text-primary hover:underline" onClick={() => onOpenStudent(s.enrollmentId)}>{s.student?.fullName}</button>
                  </td>
                  <td className="py-1.5 pr-2 font-mono text-xs">{s.student?.grNo ?? ''}</td>
                  <td className="py-1.5 pr-2 text-xs">{s.student?.fatherName ?? ''}</td>
                  {showClass && <td className="py-1.5 pr-2 text-xs"><RichText text={classLabelText(s.class?.className, s.class?.sectionName)} ordinal /></td>}
                  <td className="py-1.5 pr-2 text-xs">
                    <span className={s.dueDate && s.dueDate < today ? 'text-red-600 dark:text-red-400' : ''} title={s.dueDate && s.dueDate < today ? 'Overdue' : undefined}>{s.dueDate ? longDate(s.dueDate) : '—'}</span>
                    {!sameMonths && <span className="block text-[11px] text-muted-foreground">{s.months.join(', ')}</span>}
                    {fine > 0 && <span className="block text-[11px] text-amber-700 dark:text-amber-400">incl. late fine {rupees(fine)}</span>}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    <button type="button" title="Paid in full" className="underline decoration-dotted hover:text-primary" onClick={() => setPaid((p) => ({ ...p, [s.enrollmentId]: String(s.owed) }))}>{rupees(s.owed)}</button>
                  </td>
                  <td className="py-1.5 text-right">
                    <Input type="number" min="0" step="any" className={`ml-auto h-8 w-28 text-right ${over ? 'border-destructive' : ''}`}
                      value={paid[s.enrollmentId] ?? ''} onChange={(e) => setPaid((p) => ({ ...p, [s.enrollmentId]: e.target.value }))} />
                  </td>
                  <td className={`py-1.5 text-right font-semibold tabular-nums ${over ? 'text-destructive' : s.owed - a > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600'}`}>
                    {over ? 'too much' : rupees(r2(s.owed - (a || 0)))}
                  </td>
                </tr>
              )
            })}
            <tr className="font-semibold">
              <td className="py-1.5" colSpan={showClass ? 6 : 5}>Total ({rows.length} student{rows.length === 1 ? '' : 's'})</td>
              <td className="py-1.5 text-right tabular-nums">{rupees(owedAll)}</td>
              <td className="py-1.5 text-right tabular-nums">{rupees(total)}</td>
              <td className="py-1.5 text-right tabular-nums">{rupees(r2(owedAll - total))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Select value={form.method} onValueChange={(v) => set({ method: v, accountId: 'auto' })}>
          <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => methodLabel(v)}</SelectValue></SelectTrigger>
          <SelectContent>{METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
        </Select>
        {canSeeAccounts && accounts.length > 0 && (
          <Select value={form.accountId} onValueChange={(v) => set({ accountId: v })}>
            <SelectTrigger className="h-8 w-56"><SelectValue>{(v) => (v === 'auto' ? (form.method === 'cash' ? 'Default cash account' : "Each challan's printed bank") : (() => { const x = options.find((o) => String(o.id) === v); return x ? accountLabel(x) : 'Account' })())}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">{form.method === 'cash' ? 'Default cash account' : "Each challan's printed bank (else default bank)"}</SelectItem>
              {options.map((x) => <SelectItem key={x.id} value={String(x.id)}>{accountLabel(x)}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Input type="date" className="h-8 w-40" max={dates.max} min={dates.min} value={form.paymentDate} onChange={(e) => set({ paymentDate: e.target.value })} title={dates.min ? 'Up to 3 days back' : undefined} />
        {form.method !== 'cash' && <Input className="h-8 w-40" placeholder="Slip / cheque no" value={form.referenceNo} onChange={(e) => set({ referenceNo: e.target.value })} />}
        <label className="flex items-center gap-1.5 text-xs"><Checkbox checked={form.printReceipt} onCheckedChange={(v) => set({ printReceipt: Boolean(v) })} />Print receipts</label>
        <Button type="button" className="ml-auto" disabled={saving || !(total > 0) || bad} onClick={receive}>
          {saving ? 'Saving…' : `Receive ${total > 0 ? rupees(total) : ''}`}
        </Button>
      </div>
    </div>
  )
}

// Printed report: the same list grouped class by class, with totals per class and overall.
export function ClassWiseFeeSheet({ rows, titleUrl, campusName, caption }) {
  const groups = []
  for (const s of rows) {
    const k = classKey(s)
    const g = groups.at(-1)
    if (g && g.key === k) g.rows.push(s)
    else groups.push({ key: k, cls: s.class, rows: [s] })
  }
  const cell = 'border border-black px-1 py-0.5'
  const grand = r2(rows.reduce((t, s) => t + s.owed, 0))
  const sameMonths = commonMonths(rows)
  return (
    <div className="fee-page report-print text-[11px] text-black">
      <ReportTitle titleUrl={titleUrl} campusName={campusName} maxHeight="22mm" className="mb-1" />
      <p className="my-1 text-center text-sm font-bold">FEE COLLECTION LIST (CLASS-WISE)</p>
      <p className="mb-2 text-center">{caption}{sameMonths ? ` · Month: ${sameMonths}` : ''} · Printed {new Date().toLocaleDateString('en-GB')}</p>
      {groups.map((g) => {
        const sub = r2(g.rows.reduce((t, s) => t + s.owed, 0))
        // the month(s) owed in this class, once in the heading (client 30 Dec 2026: no due date /
        // months column); a student owing more than the class's month says how many
        const months = [...new Set(g.rows.flatMap((s) => s.months))]
        const classMonths = commonMonths(g.rows)
        return (
          <div key={g.key} className="mb-3" style={{ breakInside: 'avoid-page' }}>
            <p className="mb-0.5 font-bold">
              <RichText text={classLabelText(g.cls?.className, g.cls?.sectionName)} ordinal /> · Month: {months.join(', ')} · {g.rows.length} student(s) · owed {rupees(sub)}
            </p>
            <table className="w-full border-collapse">
              <thead><tr>{['#', 'Student', 'GR No', 'Father name', 'Owed', 'Paid', 'Date received', 'Signature'].map((h) => <th key={h} className={`${cell} text-left`}>{h}</th>)}</tr></thead>
              <tbody>
                {g.rows.map((s, i) => (
                  <tr key={s.enrollmentId}>
                    <td className={cell}>{i + 1}</td>
                    <td className={cell}>{s.student?.fullName}</td>
                    <td className={cell}>{s.student?.grNo ?? ''}</td>
                    <td className={cell}>{s.student?.fatherName ?? ''}</td>
                    <td className={`${cell} whitespace-nowrap text-right`}>
                      {rupees(s.owed)}
                      {!classMonths && s.months.length > 1 && <span className="block text-[9px]">{s.months.join(', ')}</span>}
                    </td>
                    <td className={`${cell} w-20`} />
                    <td className={`${cell} w-24`} />
                    <td className={`${cell} w-24`} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
      <p className="text-right text-sm font-bold">Total owed: {rupees(grand)} · {rows.length} student(s)</p>
    </div>
  )
}
