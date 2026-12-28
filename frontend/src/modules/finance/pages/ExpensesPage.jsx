import { useFinanceAbility } from '../hooks/useFinanceAbility'
import CampusTag from '../components/CampusTag'
import { useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Check, FileText, Plus, Printer, Tags } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import {
  listExpensesService, listCategoriesService, createCategoryService, updateCategoryService,
  createExpenseService, expenseActionService, listAccountsService,
} from '../services/finance.service'
import { EXPENSE_STATUS, rupees, longDate, monthBounds, isDay } from '../utils/financeFormat'
import { Field, Pill, Stat, Empty } from '../components/Bits'
import ReasonDialog from '../components/ReasonDialog'
import ReportTitle from '@/components/print/ReportTitle'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'

const STATUS_FILTERS = [
  { value: 'all', label: 'All' }, { value: 'pending', label: 'Waiting approval' }, { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' }, { value: 'cancelled', label: 'Cancelled' },
]

// Finance → Expenses: entered (waiting approval) → approved (the money leaves the account).
// An approver may approve while entering. Rejected / cancelled ones stay on record.
export default function ExpensesPage() {
  const { campusId, brandCampusId } = useOutletContext()
  const ability = useFinanceAbility()
  const [params, setParams] = useSearchParams()
  const month = monthBounds(0)
  const from = isDay(params.get('from')) ? params.get('from') : month.from
  const to = isDay(params.get('to')) ? params.get('to') : month.to
  const status = params.get('status') || 'all'
  const categoryId = params.get('category') || 'all'
  const set = (changes) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) { if (v == null || v === 'all') next.delete(k); else next.set(k, v) }
    setParams(next, { replace: true })
  }

  const list = useFeeQuery(`${campusId}|expenses|${from}|${to}|${status}|${categoryId}`, () => listExpensesService(campusId, {
    from, to, ...(status !== 'all' ? { status } : {}), ...(categoryId !== 'all' ? { categoryId } : {}),
  }))
  const cats = useFeeQuery(`${campusId}|expense-cats`, () => listCategoriesService(campusId))
  const accounts = useFeeQuery(`${campusId}|accounts`, () => listAccountsService(campusId))
  const [adding, setAdding] = useState(false)
  const [managing, setManaging] = useState(false)
  const [closing, setClosing] = useState(null) // { expense, action }
  const { print, portal } = usePrintJob()
  const branding = useSheetBranding(brandCampusId)

  const rows = list.data?.expenses ?? []
  const totals = list.data?.totals
  const categories = cats.data?.categories ?? []

  const approve = async (e) => {
    const r = await expenseActionService(campusId, e.id, 'approve')
    if (r.success) { toast.success(`${rupees(e.amount)} approved and paid from ${e.accountName}`); list.reload() } else toast.error(r.message)
  }

  const table = (forPrint) => {
    const cell = cn('px-3 py-2', forPrint && 'border border-black px-1 py-0.5')
    return (
      <table className={cn('w-full', forPrint ? 'border-collapse text-[10.5px] text-black' : 'text-sm')}>
        <thead>
          <tr className={cn('text-left', !forPrint && 'border-b border-border text-xs text-muted-foreground')}>
            {['Date', 'Category', 'Paid to / details', 'From', 'Amount', 'Status'].map((h) => <th key={h} className={cn(cell, 'font-medium', h === 'Amount' && 'text-right')}>{h}</th>)}
            {!forPrint && <th className={cell} />}
          </tr>
        </thead>
        <tbody className={forPrint ? '' : 'divide-y divide-border'}>
          {rows.map((e) => (
            <tr key={e.id} className={cn(['rejected', 'cancelled'].includes(e.status) && 'text-muted-foreground')}>
              <td className={cn(cell, 'whitespace-nowrap')}>{longDate(e.date)}</td>
              <td className={cell}>{e.categoryName}{e.isShared && <span className="ml-1 text-[11px] text-muted-foreground">(shared school cost)</span>}</td>
              <td className={cell}>
                <p className="font-medium">{e.paidTo}<CampusTag row={e} /></p>
                <p className="text-xs text-muted-foreground">{e.description}{e.referenceNo ? ` · Ref ${e.referenceNo}` : ''}</p>
                {!forPrint && <p className="text-[11px] text-muted-foreground">Entered by {e.createdByName}{e.approvedByName ? ` · approved by ${e.approvedByName}` : ''}{e.closedReason ? ` · ${e.status}: ${e.closedReason}` : ''}</p>}
              </td>
              <td className={cell}>{e.accountName}</td>
              <td className={cn(cell, 'text-right font-semibold tabular-nums', ['rejected', 'cancelled'].includes(e.status) && 'line-through')}>{rupees(e.amount)}</td>
              <td className={cell}>{forPrint ? EXPENSE_STATUS[e.status]?.label : <Pill meta={EXPENSE_STATUS[e.status]} />}</td>
              {!forPrint && (
                <td className={cn(cell, 'text-right')}>
                  <div className="flex justify-end gap-1">
                    {e.billUrl && (
                      <Button type="button" size="xs" variant="ghost" onClick={() => window.open(e.billUrl, '_blank', 'noopener')}><FileText className="size-3" />Bill</Button>
                    )}
                    {e.status === 'pending' && ability.can('approve', 'Expense') && (
                      <>
                        <Button type="button" size="xs" onClick={() => approve(e)}><Check className="size-3" />Approve</Button>
                        <Button type="button" size="xs" variant="ghost" className="text-destructive" onClick={() => setClosing({ expense: e, action: 'reject' })}>Reject</Button>
                      </>
                    )}
                    {e.status === 'approved' && ability.can('cancel', 'Expense') && (
                      <Button type="button" size="xs" variant="ghost" className="text-destructive" onClick={() => setClosing({ expense: e, action: 'cancel' })}>Cancel</Button>
                    )}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="From"><Input type="date" value={from} onChange={(e) => e.target.value && set({ from: e.target.value, ...(to < e.target.value ? { to: e.target.value } : {}) })} className="h-8 w-40" /></Field>
        <Field label="To"><Input type="date" value={to} min={from} onChange={(e) => e.target.value && set({ to: e.target.value })} className="h-8 w-40" /></Field>
        <Field label="Status">
          <Select value={status} onValueChange={(v) => set({ status: v })}>
            <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => STATUS_FILTERS.find((f) => f.value === v)?.label}</SelectValue></SelectTrigger>
            <SelectContent>{STATUS_FILTERS.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Category">
          <Select value={categoryId} onValueChange={(v) => set({ category: v })}>
            <SelectTrigger className="h-8 w-48"><SelectValue>{(v) => (v === 'all' ? 'All categories' : categories.find((c) => String(c.id) === v)?.name ?? 'Category')}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {categories.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Button type="button" size="sm" variant="ghost" onClick={() => set({ from: null, to: null })}>This month</Button>
        <div className="ml-auto flex gap-2">
          {ability.can('manage', 'ExpenseCategory') && <Button type="button" size="sm" variant="outline" onClick={() => setManaging(true)}><Tags className="mr-1.5 size-3.5" />Categories</Button>}
          <Button type="button" size="sm" variant="outline" disabled={!rows.length}
            onClick={() => print(<div className="fee-page report-print space-y-2 text-black"><ReportTitle titleUrl={branding.titleUrl} branding={branding} /><h2 className="text-base font-bold">Expenses · {longDate(from)} to {longDate(to)}</h2><p className="text-xs">Approved total {rupees(totals?.approved)}</p>{table(true)}</div>)}>
            <Printer className="mr-1.5 size-3.5" />Print
          </Button>
          {ability.can('create', 'Expense') && <Button type="button" size="sm" onClick={() => setAdding(true)}><Plus className="mr-1.5 size-3.5" />Add expense</Button>}
        </div>
      </div>

      {totals && (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat label="Approved (spent)" value={rupees(totals.approved)} tone="red" />
          <Stat label="Waiting approval" value={rupees(totals.pending)} sub={`${totals.pendingCount} expense(s)`} tone={totals.pendingCount ? 'amber' : null} />
          <div className="col-span-2 rounded-xl border border-border bg-card px-3 py-2">
            <p className="text-[11px] text-muted-foreground">Approved by category</p>
            {totals.byCategory.length === 0 ? <p className="text-sm text-muted-foreground">—</p> : (
              <div className="grid gap-x-4 sm:grid-cols-2">
                {totals.byCategory.slice(0, 6).map((c) => <p key={c.name} className="flex justify-between text-sm"><span className="truncate">{c.name}</span><span className="font-semibold tabular-nums">{rupees(c.amount)}</span></p>)}
              </div>
            )}
          </div>
        </div>
      )}

      {list.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {list.data && (rows.length === 0 ? <Empty>No expenses in these dates.</Empty> : <div className="overflow-x-auto rounded-2xl border border-border bg-card">{table(false)}</div>)}

      {adding && (
        <ExpenseDialog
          campusId={campusId}
          categories={categories.filter((c) => c.isActive)}
          accounts={(accounts.data?.accounts ?? []).filter((a) => a.isActive)}
          canApprove={ability.can('approve', 'Expense')}
          onClose={() => setAdding(false)}
          onSaved={() => { list.reload(); accounts.reload() }}
        />
      )}
      {managing && <CategoriesDialog campusId={campusId} categories={categories} onClose={() => setManaging(false)} onSaved={() => cats.reload()} />}
      <ReasonDialog
        open={Boolean(closing)}
        title={closing?.action === 'reject' ? 'Reject this expense?' : 'Cancel this approved expense?'}
        description={closing && (closing.action === 'reject'
          ? `${rupees(closing.expense.amount)} to ${closing.expense.paidTo ?? closing.expense.categoryName} will not be paid. It stays on record as rejected.`
          : `${rupees(closing.expense.amount)} goes back into ${closing.expense.accountName} (the ledger entry is voided). It stays on record as cancelled.`)}
        confirmLabel={closing?.action === 'reject' ? 'Reject' : 'Cancel expense'}
        onClose={() => setClosing(null)}
        onConfirm={async (reason) => {
          const r = await expenseActionService(campusId, closing.expense.id, closing.action, { reason })
          if (r.success) { toast.success(r.message); list.reload() } else toast.error(r.message)
          return r
        }}
      />
      {portal}
    </div>
  )
}

function ExpenseDialog({ campusId, categories, accounts, canApprove, onClose, onSaved }) {
  const [form, setForm] = useState({
    categoryId: categories[0]?.id ?? null, accountId: accounts.find((a) => a.type === 'cash')?.id ?? accounts[0]?.id ?? null,
    date: toLocalDateString(), amount: '', paidTo: '', description: '', referenceNo: '', isShared: false, approveNow: canApprove, bill: null,
  })
  const [saving, setSaving] = useState(false)
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const ok = Number(form.amount) > 0 && form.categoryId && form.accountId

  const submit = async (e) => {
    e.preventDefault()
    if (!ok) return
    const fd = new FormData()
    for (const k of ['categoryId', 'accountId', 'date', 'amount', 'paidTo', 'description', 'referenceNo']) if (form[k] !== '' && form[k] != null) fd.append(k, String(form[k]))
    fd.append('isShared', String(form.isShared))
    fd.append('approveNow', String(form.approveNow && canApprove))
    if (form.bill) fd.append('bill', form.bill)
    setSaving(true)
    const r = await createExpenseService(campusId, fd)
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(r.message)
    onClose()
    onSaved?.()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Add expense</DialogTitle>
            <DialogDescription>{canApprove ? 'Approved now, the money leaves the account at once.' : 'It waits for an admin to approve it before the money counts as paid.'}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category">
              <Select value={form.categoryId ? String(form.categoryId) : ''} onValueChange={(v) => set({ categoryId: Number(v) })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => categories.find((c) => String(c.id) === v)?.name ?? 'Choose'}</SelectValue></SelectTrigger>
                <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Amount (Rs)"><Input type="number" min="1" step="any" value={form.amount} onChange={(e) => set({ amount: e.target.value })} autoFocus /></Field>
            <Field label="Paid to"><Input value={form.paidTo} maxLength={150} onChange={(e) => set({ paidTo: e.target.value })} placeholder="e.g. WAPDA, Ali Stationers" /></Field>
            <Field label="Date"><Input type="date" max={toLocalDateString()} value={form.date} onChange={(e) => set({ date: e.target.value })} /></Field>
            <Field label="Paid from">
              <Select value={form.accountId ? String(form.accountId) : ''} onValueChange={(v) => set({ accountId: Number(v) })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => accounts.find((a) => String(a.id) === v)?.name ?? 'Choose'}</SelectValue></SelectTrigger>
                <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.name} · {rupees(a.balance)}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Bill / invoice no"><Input value={form.referenceNo} maxLength={100} onChange={(e) => set({ referenceNo: e.target.value })} /></Field>
            <Field label="Details" className="sm:col-span-2"><Input value={form.description} maxLength={255} onChange={(e) => set({ description: e.target.value })} placeholder="e.g. Electricity bill, October" /></Field>
            <Field label="Photo or PDF of the bill (optional)" className="sm:col-span-2">
              <Input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => set({ bill: e.target.files?.[0] ?? null })} />
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><Switch checked={form.isShared} onCheckedChange={(v) => set({ isShared: v })} />Shared school cost (for both campuses, e.g. head-office rent): shown apart in profit &amp; loss</label>
            {canApprove && <label className="flex items-center gap-2 text-sm sm:col-span-2"><Switch checked={form.approveNow} onCheckedChange={(v) => set({ approveNow: v })} />Approve now</label>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || !ok}>{saving ? 'Saving…' : 'Save expense'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function CategoriesDialog({ campusId, categories, onClose, onSaved }) {
  const [name, setName] = useState('')
  const add = async (e) => {
    e.preventDefault()
    const r = await createCategoryService(campusId, { name: name.trim() })
    if (r.success) { setName(''); onSaved() } else toast.error(r.message)
  }
  const toggle = async (c) => {
    const r = await updateCategoryService(campusId, c.id, { isActive: !c.isActive })
    if (r.success) onSaved(); else toast.error(r.message)
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Expense categories</DialogTitle><DialogDescription>Shared by both campuses. Switched off categories stay on old expenses.</DialogDescription></DialogHeader>
        <form onSubmit={add} className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="New category" />
          <Button type="submit" disabled={!name.trim()}>Add</Button>
        </form>
        <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
          {categories.map((c) => (
            <label key={c.id} className="flex items-center justify-between px-3 py-1.5 text-sm">
              <span className={cn(!c.isActive && 'text-muted-foreground line-through')}>{c.name}</span>
              <Switch checked={c.isActive} onCheckedChange={() => toggle(c)} />
            </label>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
