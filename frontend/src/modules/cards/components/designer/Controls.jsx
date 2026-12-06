import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { KPS } from '../../utils/design'

// Small inputs for the designer's side panels.

export function Field({ label, children, className }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1', className)}>
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

export function Num({ label, value, onChange, step = 0.5, min, max, className, suffix }) {
  return (
    <Field label={suffix ? `${label} (${suffix})` : label} className={className}>
      <Input
        type="number"
        className="h-7 px-2 text-xs"
        value={Number.isFinite(value) ? value : ''}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          if (e.target.value === '') return
          let v = Number(e.target.value)
          if (!Number.isFinite(v)) return
          if (min !== undefined) v = Math.max(min, v)
          if (max !== undefined) v = Math.min(max, v)
          onChange(v)
        }}
      />
    </Field>
  )
}

const SWATCHES = ['#ffffff', '#000000', KPS.ink, KPS.deep, KPS.indigo, KPS.sky, KPS.gold, '#64748b', '#dc2626', '#16a34a', KPS.paper, '#e0f2fe']
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v ?? '')

// a colour: picker + typed value (any CSS colour; backgrounds also take a gradient) + school colours
export function ColorField({ label, value, onChange, allowNone = false, swatches = true }) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          className="h-7 w-8 shrink-0 cursor-pointer rounded border bg-transparent p-0.5"
          value={isHex(value) ? value : '#ffffff'}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${label}: pick`}
        />
        <Input className="h-7 px-2 font-mono text-[11px]" value={value ?? ''} placeholder={allowNone ? 'none' : ''} onChange={(e) => onChange(e.target.value)} />
      </div>
      {swatches && (
        <div className="mt-0.5 flex flex-wrap gap-1">
          {allowNone && (
            <button type="button" title="None" onClick={() => onChange('')} className="relative size-4 overflow-hidden rounded-full border bg-white">
              <span className="absolute left-1/2 top-[-2px] h-5 w-px -translate-x-1/2 rotate-45 bg-red-500" />
            </button>
          )}
          {SWATCHES.map((c) => (
            <button key={c} type="button" title={c} onClick={() => onChange(c)} className={cn('size-4 rounded-full border', value === c && 'ring-2 ring-sky-500 ring-offset-1')} style={{ background: c }} />
          ))}
        </div>
      )}
    </Field>
  )
}

// a row of toggle buttons (alignment, …): options [{ value, icon: Icon, title }]
export function Seg({ value, options, onChange, className }) {
  return (
    <div className={cn('inline-flex rounded-md border p-0.5', className)}>
      {options.map(({ value: v, icon: Icon, title, label }) => (
        <button
          key={v}
          type="button"
          title={title}
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cn('flex h-6 min-w-6 items-center justify-center rounded px-1 text-xs', value === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}
        >
          {Icon ? <Icon className="size-3.5" /> : label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ on, onChange, icon, title }) {
  const Icon = icon
  return (
    <button
      type="button"
      title={title}
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={cn('flex size-7 items-center justify-center rounded-md border', on ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}
    >
      <Icon className="size-3.5" />
    </button>
  )
}

export function Section({ title, children, actions }) {
  return (
    <div className="space-y-2 border-b px-3 py-3 last:border-b-0">
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2">
          {title && <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>}
          {actions}
        </div>
      )}
      {children}
    </div>
  )
}
