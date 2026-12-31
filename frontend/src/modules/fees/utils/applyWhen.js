import { MONTH_NAMES } from './feeFormat'

// "Put on" (components/ApplyWhen.jsx): the month shown and the toast line of the answer
export const thisMonthText = () => {
  const d = new Date()
  return `${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`
}

// the toast line for the answer's `now` part
export const appliedText = (now) => {
  if (!now) return ''
  const parts = []
  if (now.applied?.length) parts.push(`${now.applied.length} challan(s) of ${now.month} changed`)
  if (now.kept?.length) {
    const noChallan = now.kept.filter((k) => /no challan/.test(k.reason)).length
    if (noChallan) parts.push(`${noChallan} have no ${now.month} challan yet (charged when it is made)`)
    const other = now.kept.filter((k) => !/no challan/.test(k.reason))
    for (const k of other.slice(0, 3)) parts.push(`${k.name ? `${k.name}: ` : ''}${k.reason}`)
  }
  return parts.join(' · ')
}
