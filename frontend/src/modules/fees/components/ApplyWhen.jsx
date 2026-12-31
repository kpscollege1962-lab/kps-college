import { thisMonthText } from '../utils/applyWhen'

// "Put on": the next challan generated (as before) or this month's challan already made too.
// value 'next' | 'now'. Used by Student fees, Collect fee → own amounts, Old dues.
export default function ApplyWhen({ value, onChange, disabled, what = 'these amounts' }) {
  const opts = [
    { v: 'next', label: 'Next challan', hint: `Challans generated from now on carry ${what}; challans already made stay as they are.` },
    { v: 'now', label: `This month's challan (${thisMonthText()})`, hint: `Also put on the ${thisMonthText()} challan already made (or the challan it went into), and on later challans. A student with no ${thisMonthText()} challan yet gets it when that challan is made.` },
  ]
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Put on:</span>
        <div className="inline-flex rounded-lg border border-border p-0.5">
          {opts.map((o) => (
            <button key={o.v} type="button" disabled={disabled} aria-pressed={value === o.v} onClick={() => onChange(o.v)}
              className={`rounded-md px-2.5 py-1 text-xs ${value === o.v ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">{opts.find((o) => o.v === value)?.hint}</p>
    </div>
  )
}
