import { useFinanceAbility } from '../hooks/useFinanceAbility'
import CampusTag from '../components/CampusTag'
import { useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeftRight, Landmark, Pencil, Plus, Printer, Wallet } from 'lucide-react'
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
  listAccountsService, createAccountService, updateAccountService, dayBookService, addIncomeService, transferService, voidTxnService,
} from '../services/finance.service'
import { rupees, longDate, monthBounds, isDay } from '../utils/financeFormat'
import { Field, Empty } from '../components/Bits'
import ReasonDialog from '../components/ReasonDialog'
import { entryDateLimits } from '@/modules/fees/utils/payAccounts'
import ReportTitle from '@/components/print/ReportTitle'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'

// Finance → Cash & bank: every account with its balance, other income, transfers between accounts,
// and the day book (opening balance, every entry with a running balance, closing balance).
export default function AccountsPage() {
  const { campusId, canPick, brandCampusId } = useOutletContext() // canPick = Super Admin / School Admin
  const ability = useFinanceAbility()
  const [params, setParams] = useSearchParams()
  const month = monthBounds(0)
  const from = isDay(params.get('from')) ? params.get('from') : month.from
  const to = isDay(params.get('to')) ? params.get('to') : month.to
  const accountFilter = params.get('account') || 'all'
  const set = (changes) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) { if (v == null || v === 'all') next.delete(k); else next.set(k, v) }
    setParams(next, { replace: true })
  }

  const accounts = useFeeQuery(`${campusId}|accounts`, () => listAccountsService(campusId))
  const book = useFeeQuery(`${campusId}|book|${from}|${to}|${accountFilter}`,
    () => dayBookService(campusId, { from, to, ...(accountFilter !== 'all' ? { accountId: accountFilter } : {}) }))
  const [dialog, setDialog] = useState(null) // { kind: 'account' | 'income' | 'transfer', account? }
  const [voiding, setVoiding] = useState(null)
  const { print, portal } = usePrintJob()
  const branding = useSheetBranding(brandCampusId)
  const list = accounts.data?.accounts ?? []
  const active = list.filter((a) => a.isActive)
  const refresh = () => { accounts.reload(); book.reload() }

  const bookTable = (forPrint) => {
    const b = book.data
    const cell = cn('px-3 py-1.5', forPrint && 'border border-black px-1 py-0.5')
    return (
      <table className={cn('w-full', forPrint ? 'border-collapse text-[10.5px] text-black' : 'text-sm')}>
        <thead>
          <tr className={cn('text-left', !forPrint && 'border-b border-border text-xs text-muted-foreground')}>
            {['Date', 'Account', 'Entry', 'Details', 'In', 'Out', 'Balance'].map((h) => (
              <th key={h} className={cn(cell, 'font-medium', ['In', 'Out', 'Balance'].includes(h) && 'text-right')}>{h}</th>
            ))}
            {!forPrint && <th className={cell} />}
          </tr>
        </thead>
        <tbody className={forPrint ? '' : 'divide-y divide-border'}>
          <tr className="font-medium">
            <td className={cell} colSpan={6}>Opening balance on {longDate(b.from)}</td>
            <td className={cn(cell, 'text-right tabular-nums')}>{rupees(b.opening)}</td>
            {!forPrint && <td className={cell} />}
          </tr>
          {b.entries.map((e) => (
            <tr key={e.id} className={cn(e.voided && 'text-muted-foreground')}>
              <td className={cn(cell, 'whitespace-nowrap')}>{longDate(e.date)}</td>
              <td className={cell}>
                {e.accountName}<CampusTag row={e} />
                {e.rowCampusName && <span className="block text-[11px] text-muted-foreground">for {e.rowCampusName}</span>}
              </td>
              <td className={cell}>{e.sourceLabel}{e.category && e.sourceType === 'other_income' ? `: ${e.category}` : ''}</td>
              <td className={cell}>
                <span className={cn(e.voided && 'line-through')}>{e.description}</span>
                {e.referenceNo && <span className="text-[11px] text-muted-foreground"> · Ref {e.referenceNo}</span>}
                {e.voided && <span className="block text-[11px] text-destructive">Voided: {e.voidReason}{e.voidedByName ? ` (${e.voidedByName})` : ''}</span>}
                {!forPrint && e.createdByName && <span className="block text-[11px] text-muted-foreground">by {e.createdByName}</span>}
              </td>
              <td className={cn(cell, 'text-right tabular-nums text-emerald-700 dark:text-emerald-400', e.voided && 'line-through')}>{e.direction === 'in' ? rupees(e.amount) : ''}</td>
              <td className={cn(cell, 'text-right tabular-nums text-red-600 dark:text-red-400', e.voided && 'line-through')}>{e.direction === 'out' ? rupees(e.amount) : ''}</td>
              <td className={cn(cell, 'text-right tabular-nums')}>{e.balance == null ? '' : rupees(e.balance)}</td>
              {!forPrint && (
                <td className={cn(cell, 'text-right')}>
                  {e.canVoid && ability.can('void', 'FinanceTransaction') && (
                    <Button type="button" size="xs" variant="ghost" className="text-destructive" onClick={() => setVoiding(e)}>Void</Button>
                  )}
                </td>
              )}
            </tr>
          ))}
          <tr className="font-semibold">
            <td className={cell} colSpan={4}>Totals · closing balance on {longDate(b.to)}</td>
            <td className={cn(cell, 'text-right tabular-nums')}>{rupees(b.totalIn)}</td>
            <td className={cn(cell, 'text-right tabular-nums')}>{rupees(b.totalOut)}</td>
            <td className={cn(cell, 'text-right tabular-nums')}>{rupees(b.closing)}</td>
            {!forPrint && <td className={cell} />}
          </tr>
        </tbody>
      </table>
    )
  }

  return (
    <div className="space-y-4">
      {/* Accounts */}
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted-foreground">Balances include everything recorded up to today.</p>
        {ability.can('create', 'FinanceTransaction') && (
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => setDialog({ kind: 'income' })} disabled={!active.length}><Plus className="mr-1.5 size-3.5" />Other income</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setDialog({ kind: 'transfer' })} disabled={active.length < 2}><ArrowLeftRight className="mr-1.5 size-3.5" />Transfer</Button>
          </>
        )}
        {ability.can('create', 'FinanceAccount') && (
          <Button type="button" size="sm" onClick={() => setDialog({ kind: 'account' })}><Plus className="mr-1.5 size-3.5" />Add account</Button>
        )}
      </div>
      {accounts.loading && <Skeleton className="h-24 w-full rounded-2xl" />}
      {accounts.error && <Alert variant="destructive"><AlertDescription>{accounts.error}</AlertDescription></Alert>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {list.map((a) => (
          <div key={a.id} className={cn('rounded-2xl border border-border bg-card p-4', !a.isActive && 'opacity-60')}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {a.type === 'cash' ? <Wallet className="size-4 text-muted-foreground" /> : <Landmark className="size-4 text-muted-foreground" />}
                <span className="font-medium">{a.name}{a.shared && !a.campusName ? <AllCampusesTag /> : <CampusTag row={a} />}</span>
              </div>
              {ability.can('update', 'FinanceAccount') && (!a.shared || canPick) && (
                <Button type="button" size="icon-sm" variant="ghost" onClick={() => setDialog({ kind: 'account', account: a })} aria-label="Edit account"><Pencil className="size-3.5" /></Button>
              )}
            </div>
            <p className={cn('mt-2 text-2xl font-bold tabular-nums', a.balance < 0 && 'text-red-600 dark:text-red-400')}>{rupees(a.balance)}</p>
            <p className="text-[11px] text-muted-foreground">
              {a.type === 'bank' ? [a.bankName, a.accountNo].filter(Boolean).join(' · ') || 'Bank' : 'Cash'}
              {a.isDefault && ' · default'}{a.onChallan && ' · on challans'}{!a.isActive && ' · switched off'}{a.campusShare && " · this campus's part"}
            </p>
          </div>
        ))}
      </div>

      {/* Day book */}
      <div className="flex flex-wrap items-end gap-2 pt-2">
        <h2 className="mr-2 text-lg font-semibold">Day book</h2>
        <Field label="From"><Input type="date" value={from} onChange={(e) => e.target.value && set({ from: e.target.value, ...(to < e.target.value ? { to: e.target.value } : {}) })} className="h-8 w-40" /></Field>
        <Field label="To"><Input type="date" value={to} min={from} onChange={(e) => e.target.value && set({ to: e.target.value })} className="h-8 w-40" /></Field>
        <Field label="Account">
          <Select value={accountFilter} onValueChange={(v) => set({ account: v })}>
            <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => (v === 'all' ? 'All accounts' : list.find((a) => String(a.id) === v)?.name ?? 'Account')}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All accounts</SelectItem>
              {list.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Button type="button" size="sm" variant="ghost" onClick={() => set({ from: toLocalDateString(), to: toLocalDateString() })}>Today</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => set({ from: null, to: null })}>This month</Button>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!book.data}
          onClick={() => print(
            <div className="fee-page report-print space-y-2 text-black">
              <ReportTitle titleUrl={branding.titleUrl} branding={branding} />
              <h2 className="text-base font-bold">Day book · {accountFilter === 'all' ? 'all accounts' : list.find((a) => String(a.id) === accountFilter)?.name} · {longDate(from)} to {longDate(to)}</h2>
              {bookTable(true)}
            </div>,
          )}>
          <Printer className="mr-1.5 size-3.5" />Print
        </Button>
      </div>
      {book.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {book.error && <Alert variant="destructive"><AlertDescription>{book.error}</AlertDescription></Alert>}
      {book.data && (book.data.entries.length === 0
        ? <Empty>Nothing recorded in these dates. Opening and closing balance {rupees(book.data.opening)}.</Empty>
        : <div className="overflow-x-auto rounded-2xl border border-border bg-card">{bookTable(false)}</div>)}

      {dialog?.kind === 'account' && <AccountDialog campusId={campusId} canShare={canPick} account={dialog.account} onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog?.kind === 'income' && <IncomeDialog campusId={campusId} accounts={active} dates={entryDateLimits(ability.can('backdate', 'FinanceTransaction'))} onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog?.kind === 'transfer' && <TransferDialog campusId={campusId} accounts={active} canPick={canPick} dates={entryDateLimits(ability.can('backdate', 'FinanceTransaction'))} onClose={() => setDialog(null)} onSaved={refresh} />}
      <ReasonDialog
        open={Boolean(voiding)}
        title="Void this entry?"
        description={voiding && `${voiding.sourceLabel} of ${rupees(voiding.amount)} on ${longDate(voiding.date)} stops counting. It stays on record as voided.${voiding.sourceType === 'transfer' ? ' Both sides of the transfer are voided.' : ''}`}
        confirmLabel="Void"
        onClose={() => setVoiding(null)}
        onConfirm={async (reason) => {
          const r = await voidTxnService(campusId, voiding.id, { reason })
          if (r.success) { toast.success('Entry voided'); refresh() } else toast.error(r.message)
          return r
        }}
      />
      {portal}
    </div>
  )
}

function useSave(onSaved, onClose) {
  const [saving, setSaving] = useState(false)
  const run = async (fn, okMessage) => {
    setSaving(true)
    const r = await fn()
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(okMessage)
    onClose()
    onSaved?.()
  }
  return [saving, run]
}

const AllCampusesTag = () => (
  <span className="ml-1.5 inline-block rounded bg-primary/10 px-1.5 py-0 align-middle text-[10px] font-medium text-primary">All campuses</span>
)

// canShare (Super Admin / School Admin): a bank account can be for THIS campus or for ALL campuses.
// An account for all campuses is offered at every campus (fee challans, payments, expenses,
// salaries); the admin picks which account to use each time. Money keeps its own campus.
function AccountDialog({ campusId, account, canShare, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    shared: account?.shared ?? false,
    name: account?.name ?? '', type: account?.type ?? 'bank', bankName: account?.bankName ?? '', accountNo: account?.accountNo ?? '',
    openingBalance: String(account?.openingBalance ?? 0), openingDate: account?.openingDate ?? toLocalDateString(),
    isDefault: account?.isDefault ?? false, isActive: account?.isActive ?? true, onChallan: account?.onChallan ?? false,
  }))
  const [saving, run] = useSave(onSaved, onClose)
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const submit = (e) => {
    e.preventDefault()
    // a bank account without a title is called by its bank name
    const { shared, ...rest } = form
    const body = { ...rest, name: form.name.trim() || form.bankName.trim(), openingBalance: Number(form.openingBalance) || 0,
      ...(!account && shared && form.type === 'bank' ? { shared: true, isDefault: false } : {}) }
    if (account?.shared) delete body.isDefault
    run(() => (account ? updateAccountService(campusId, account.id, body) : createAccountService(campusId, body)), account ? 'Account saved' : 'Account added')
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{account ? 'Edit account' : 'Add account'}</DialogTitle>
            <DialogDescription>Cash in hand or a bank account. The opening balance is what it held on the opening date.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {!account && (
              <Field label="Account type" className="sm:col-span-2">
                <Select value={form.type} onValueChange={(v) => set({ type: v })}>
                  <SelectTrigger className="w-full"><SelectValue>{(v) => (v === 'cash' ? 'Cash (money kept at school)' : 'Bank account')}</SelectValue></SelectTrigger>
                  <SelectContent><SelectItem value="bank">Bank account</SelectItem><SelectItem value="cash">Cash (money kept at school)</SelectItem></SelectContent>
                </Select>
              </Field>
            )}
            {form.type === 'bank' && canShare && !account && (
              <Field label="Use at" className="sm:col-span-2">
                <div className="flex rounded-lg border border-border p-0.5">
                  {[[false, 'This campus only'], [true, 'All campuses']].map(([v, label]) => (
                    <button key={label} type="button" aria-pressed={form.shared === v} onClick={() => set({ shared: v, ...(v ? { isDefault: false } : {}) })}
                      className={cn('flex-1 rounded-md px-3 py-1 text-sm', form.shared === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
                      {label}
                    </button>
                  ))}
                </div>
              </Field>
            )}
            {account?.shared && <p className="text-xs text-muted-foreground sm:col-span-2">A bank account for all campuses: every campus can use it.</p>}
            {form.type === 'bank' ? (
              <>
                <Field label="Bank name"><Input value={form.bankName} maxLength={120} onChange={(e) => set({ bankName: e.target.value })} placeholder="e.g. Meezan Bank" autoFocus /></Field>
                <Field label="Account number"><Input value={form.accountNo} maxLength={60} onChange={(e) => set({ accountNo: e.target.value })} placeholder="e.g. 0123-4567890" /></Field>
                <Field label="Account title / branch" className="sm:col-span-2"><Input value={form.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. KPS College, Saddar branch" /></Field>
              </>
            ) : (
              <Field label="Name" className="sm:col-span-2"><Input value={form.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Cash in hand, Petty cash" autoFocus /></Field>
            )}
            <Field label="Opening balance (Rs)"><Input type="number" step="any" value={form.openingBalance} onChange={(e) => set({ openingBalance: e.target.value })} /></Field>
            <Field label="Opening date"><Input type="date" value={form.openingDate} onChange={(e) => set({ openingDate: e.target.value })} /></Field>
            {!(form.shared && form.type === 'bank') && <label className="flex items-center gap-2 text-sm sm:col-span-2"><Switch checked={form.isDefault} onCheckedChange={(v) => set({ isDefault: v })} />Default {form.type} account (fee {form.type === 'cash' ? 'cash' : 'bank / online'} payments go here)</label>}
            {form.shared && form.type === 'bank' && <p className="text-[11px] text-muted-foreground sm:col-span-2">Each campus keeps its own default bank account; this one is used when it is chosen (or when a campus has no bank account of its own).</p>}
            {form.type === 'bank' && <label className="flex items-center gap-2 text-sm sm:col-span-2"><Switch checked={form.onChallan} onCheckedChange={(v) => set({ onChallan: v })} />Print on fee challans (tick one or more bank accounts)</label>}
            {account && <label className="flex items-center gap-2 text-sm sm:col-span-2"><Switch checked={form.isActive} onCheckedChange={(v) => set({ isActive: v })} />In use</label>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || !(form.name.trim() || (form.type === 'bank' && form.bankName.trim()))}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AccountSelect({ accounts, value, onChange, exclude }) {
  return (
    <Select value={value ? String(value) : ''} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger className="w-full"><SelectValue>{(v) => accounts.find((a) => String(a.id) === v)?.name ?? 'Choose account'}</SelectValue></SelectTrigger>
      <SelectContent>
        {accounts.filter((a) => a.id !== exclude).map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.name} · {rupees(a.balance)}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

const INCOME_HINTS = ['Canteen rent', 'Donation', 'Uniform & books sale', 'Admission forms', 'Bank profit']

function IncomeDialog({ campusId, accounts, dates, onClose, onSaved }) {
  const [form, setForm] = useState({ accountId: accounts.find((a) => a.type === 'cash')?.id ?? accounts[0]?.id, date: toLocalDateString(), amount: '', category: '', description: '', referenceNo: '' })
  const [saving, run] = useSave(onSaved, onClose)
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const ok = Number(form.amount) > 0 && form.category.trim() && form.accountId
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); if (ok) run(() => addIncomeService(campusId, { ...form, amount: Number(form.amount) }), 'Income recorded') }} className="space-y-4">
          <DialogHeader><DialogTitle>Other income</DialogTitle><DialogDescription>Money received that is not a student fee.</DialogDescription></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="For" className="sm:col-span-2">
              <Input value={form.category} maxLength={100} onChange={(e) => set({ category: e.target.value })} placeholder="e.g. Canteen rent" autoFocus />
              <div className="flex flex-wrap gap-1 pt-1">{INCOME_HINTS.map((h) => <button key={h} type="button" onClick={() => set({ category: h })} className="rounded-full border border-border px-2 py-0.5 text-[11px] hover:bg-muted">{h}</button>)}</div>
            </Field>
            <Field label="Amount (Rs)"><Input type="number" min="1" step="any" value={form.amount} onChange={(e) => set({ amount: e.target.value })} /></Field>
            <Field label="Date"><Input type="date" max={dates?.max} min={dates?.min} value={form.date} onChange={(e) => set({ date: e.target.value })} /></Field>
            <Field label="Into" className="sm:col-span-2"><AccountSelect accounts={accounts} value={form.accountId} onChange={(v) => set({ accountId: v })} /></Field>
            <Field label="Details (optional)"><Input value={form.description} maxLength={255} onChange={(e) => set({ description: e.target.value })} /></Field>
            <Field label="Reference (optional)"><Input value={form.referenceNo} maxLength={100} onChange={(e) => set({ referenceNo: e.target.value })} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || !ok}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// canPick = Super Admin / School Admin: only they take money OUT of a bank account for all campuses
// (the server refuses it for anyone else); cash cannot go below zero (server checked).
function TransferDialog({ campusId, accounts, canPick, dates, onClose, onSaved }) {
  const fromList = canPick ? accounts : accounts.filter((a) => !a.shared)
  const cash = fromList.find((a) => a.type === 'cash')
  const bank = accounts.find((a) => a.type === 'bank' && a.id !== cash?.id)
  const [form, setForm] = useState({ fromAccountId: cash?.id ?? fromList[0]?.id, toAccountId: bank?.id ?? accounts.find((a) => a.id !== (cash?.id ?? fromList[0]?.id))?.id, date: toLocalDateString(), amount: '', description: '', referenceNo: '' })
  const fromAcc = fromList.find((a) => a.id === form.fromAccountId)
  const overCash = fromAcc?.type === 'cash' && Number(form.amount) > fromAcc.balance
  const [saving, run] = useSave(onSaved, onClose)
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const ok = Number(form.amount) > 0 && form.fromAccountId && form.toAccountId && form.fromAccountId !== form.toAccountId && !overCash
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); if (ok) run(() => transferService(campusId, { ...form, amount: Number(form.amount) }), 'Transfer recorded') }} className="space-y-4">
          <DialogHeader><DialogTitle>Transfer</DialogTitle><DialogDescription>Money moved between accounts, e.g. cash deposited in the bank.</DialogDescription></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="From"><AccountSelect accounts={fromList} value={form.fromAccountId} onChange={(v) => set({ fromAccountId: v })} /></Field>
            <Field label="To"><AccountSelect accounts={accounts} value={form.toAccountId} exclude={form.fromAccountId} onChange={(v) => set({ toAccountId: v })} /></Field>
            <Field label="Amount (Rs)">
              <Input type="number" min="1" step="any" value={form.amount} onChange={(e) => set({ amount: e.target.value })} autoFocus />
              {overCash && <p className="text-[11px] text-destructive">More than the cash in {fromAcc.name} ({rupees(fromAcc.balance)}).</p>}
            </Field>
            <Field label="Date"><Input type="date" max={dates?.max} min={dates?.min} value={form.date} onChange={(e) => set({ date: e.target.value })} /></Field>
            {!canPick && accounts.some((a) => a.shared) && (
              <p className="text-[11px] text-muted-foreground sm:col-span-2">Money is taken out of a bank account for all campuses only by the Super Admin / School Admin.</p>
            )}
            <Field label="Details (optional)"><Input value={form.description} maxLength={255} onChange={(e) => set({ description: e.target.value })} placeholder="e.g. Cash deposited" /></Field>
            <Field label="Deposit slip / ref"><Input value={form.referenceNo} maxLength={100} onChange={(e) => set({ referenceNo: e.target.value })} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || !ok}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
