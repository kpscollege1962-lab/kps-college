import { toLocalDateString } from '@/lib/dateUtils'

// The same rules as the server (fees/services/feePayments.service.js pickAccount, finance ledger
// postTxn), so the screens only offer what will be accepted:
//   cash -> cash accounts; bank / online / cheque -> bank accounts, and when the challan(s) carry
//   the banks printed on them, only those (every challan paid in one go must have it printed).
export const BACKDATE_DAYS = 3

export const accountTypeFor = (method) => (!method || method === 'cash' ? 'cash' : 'bank')

export function allowedAccounts(accounts, method, challans = []) {
  const type = accountTypeFor(method)
  const list = (accounts ?? []).filter((a) => a.isActive && a.type === type)
  if (type !== 'bank') return list
  const printedSets = challans
    .map((c) => (Array.isArray(c?.bankAccounts) ? c.bankAccounts.map((b) => Number(b.accountId)).filter(Boolean) : []))
    .map((ids) => ids.filter((id) => list.some((a) => a.id === id)))
    .filter((ids) => ids.length)
  if (!printedSets.length) return list
  return list.filter((a) => printedSets.every((ids) => ids.includes(a.id)))
}

// Dates a person may give a payment / entry: never the future; without the right to back-date
// (Accountant) at most BACKDATE_DAYS days back.
export function entryDateLimits(canBackdate) {
  const max = toLocalDateString()
  if (canBackdate) return { max, min: undefined }
  const d = new Date()
  d.setDate(d.getDate() - BACKDATE_DAYS)
  return { max, min: toLocalDateString(d) }
}

export const accountLabel = (a) => `${a.name}${a.bankName && a.bankName !== a.name ? ` · ${a.bankName}` : ''}${a.accountNo ? ` · ${a.accountNo}` : ''}${a.shared ? ' (all campuses)' : ''}`
