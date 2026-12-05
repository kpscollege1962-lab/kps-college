import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { compact } from './format'

// Small dependency-free charts for the Home dashboards (SVG / HTML). Colours come from the
// --viz-* variables in index.css (validated categorical slots + status colours, light and dark).
// Mark specs: columns at most 24px wide, 4px rounded top and square base, 2px gaps between touching
// marks, hairline grid, legend for 2+ series, hover tooltip per column, a hidden table for screen
// readers. Text always uses the text colours, never the series colour.

const useWidth = () => {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

// clean axis steps: 1, 2, 2.5, 5 × 10^n
const niceMax = (max, ticks = 4) => {
  if (max <= 0) return { top: ticks, step: 1 }
  const raw = max / ticks
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)
  return { top: step * ticks, step }
}

// a column with a 4px rounded top and a square base
const columnPath = (x, y, w, h, r = 4) => {
  if (h <= 0) return ''
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

export function ChartCard({ title, subtitle, action, children, className }) {
  return (
    <section className={cn('flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4', className)}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="flex flex-1 flex-col justify-center">{children}</div>
    </section>
  )
}

export function ChartEmpty({ children }) {
  return <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>
}

function Legend({ items, className }) {
  return (
    <p className={cn('flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground', className)}>
      {items.map((it) => (
        <span key={it.key} className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-[3px]" style={{ background: it.color }} />
          {it.name}{it.extra != null && <span className="font-medium text-foreground">{it.extra}</span>}
        </span>
      ))}
    </p>
  )
}

// Columns over categories (months, days). series = [{ key, name, color }]; data = [{ label, values: { key: n } }].
// stacked = one column per category split into its series (2px gap between parts).
export function ColumnChart({ data, series, stacked = false, height = 170, format = compact, axisFormat = compact, fixedMax, tooltipExtra }) {
  const [ref, width] = useWidth()
  const [hover, setHover] = useState(null)
  const left = 36
  const bottom = 20
  const top = 8
  const plotW = Math.max(0, width - left - 4)
  const plotH = height - top - bottom
  const totals = data.map((d) => (stacked ? series.reduce((s, x) => s + (Number(d.values[x.key]) || 0), 0) : Math.max(0, ...series.map((x) => Number(d.values[x.key]) || 0))))
  const { top: yTop, step } = fixedMax ? { top: fixedMax, step: fixedMax / 4 } : niceMax(Math.max(0, ...totals))
  const y = (v) => top + plotH - (v / yTop) * plotH
  const band = data.length ? plotW / data.length : 0
  const k = stacked ? 1 : series.length
  const colW = Math.max(2, Math.min(24, (band * 0.62 - 2 * (k - 1)) / k))
  const groupW = colW * k + 2 * (k - 1)
  const every = band >= 38 ? 1 : band >= 20 ? 2 : 3
  const ticks = []
  for (let v = 0; v <= yTop + 1e-9; v += step) ticks.push(v)

  return (
    <div className="relative">
      <div ref={ref} className="w-full">
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={series.map((s) => s.name).join(', ')} className="overflow-visible">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={width - 4} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" strokeWidth="1" />
                <text x={left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[10px] tabular-nums">{axisFormat(t)}</text>
              </g>
            ))}
            <line x1={left} x2={width - 4} y1={y(0)} y2={y(0)} stroke="var(--viz-axis)" strokeWidth="1" />
            {data.map((d, i) => {
              const x0 = left + band * i + (band - groupW) / 2
              const shown = series.filter((s) => Number(d.values[s.key]) > 0)
              let cum = 0
              return (
                <g key={d.label} opacity={hover == null || hover === i ? 1 : 0.55}>
                  {hover === i && <rect x={left + band * i} y={top} width={band} height={plotH} fill="var(--viz-hover)" rx="4" />}
                  {stacked
                    ? shown.map((s, j) => {
                      const v = Number(d.values[s.key])
                      const yBottom = y(cum) - (j > 0 ? 2 : 0) // 2px gap between parts
                      const yTopSeg = y(cum + v)
                      cum += v
                      const h = yBottom - yTopSeg
                      if (h <= 0) return null
                      const path = j === shown.length - 1
                        ? columnPath(x0, yTopSeg, colW, h)
                        : `M${x0},${yBottom}V${yTopSeg}H${x0 + colW}V${yBottom}Z`
                      return <path key={s.key} d={path} fill={s.color} />
                    })
                    : series.map((s, j) => {
                      const v = Number(d.values[s.key]) || 0
                      if (v <= 0) return null
                      const h = (v / yTop) * plotH
                      return <path key={s.key} d={columnPath(x0 + j * (colW + 2), y(0) - h, colW, h)} fill={s.color} />
                    })}
                  {i % every === 0 && (
                    <text x={left + band * i + band / 2} y={height - 5} textAnchor="middle" className="fill-muted-foreground text-[10px]">{d.label}</text>
                  )}
                  <rect
                    x={left + band * i} y={top} width={band} height={plotH + bottom} fill="transparent"
                    tabIndex={0}
                    aria-label={`${d.title ?? d.label}: ${series.map((s) => `${s.name} ${format(d.values[s.key] ?? 0)}`).join(', ')}`}
                    onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                    className="outline-none"
                  />
                </g>
              )
            })}
          </svg>
        )}
      </div>
      {hover != null && data[hover] && (
        <div
          className="pointer-events-none absolute z-10 min-w-28 -translate-x-1/2 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: Math.min(Math.max(left + band * hover + band / 2, 60), width - 60), top: 0 }}
        >
          <p className="mb-0.5 text-[11px] text-muted-foreground">{data[hover].title ?? data[hover].label}</p>
          {series.map((s) => (
            <p key={s.key} className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3 rounded" style={{ background: s.color }} />
              <span className="font-semibold tabular-nums">{format(data[hover].values[s.key] ?? 0)}</span>
              <span className="text-muted-foreground">{s.name}</span>
            </p>
          ))}
          {tooltipExtra?.(data[hover])}
        </div>
      )}
      {series.length > 1 && <Legend className="mt-1 pl-9" items={series} />}
      <table className="sr-only">
        <thead><tr><th>Period</th>{series.map((s) => <th key={s.key}>{s.name}</th>)}</tr></thead>
        <tbody>{data.map((d) => <tr key={d.label}><td>{d.title ?? d.label}</td>{series.map((s) => <td key={s.key}>{format(d.values[s.key] ?? 0)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

// One whole split into parts (tall segmented bar): each part's share printed on it where it fits,
// legend with names and counts. parts = [{ key, name, value, color, dark }] (dark = near-black ink).
export function SegmentedBar({ parts, format = compact }) {
  const [ref, width] = useWidth()
  const shown = parts.filter((p) => Number(p.value) > 0)
  const total = shown.reduce((s, p) => s + Number(p.value), 0)
  return (
    <div>
      <div ref={ref} className="flex h-7 w-full gap-[2px]" role="img" aria-label={shown.map((p) => `${p.name} ${format(p.value)}`).join(', ')}>
        {shown.map((p) => {
          const share = Math.round((Number(p.value) / total) * 100)
          const w = (width * Number(p.value)) / total
          return (
            <div
              key={p.key}
              title={`${p.name}: ${format(p.value)} (${share}%)`}
              className="flex min-w-[3px] items-center rounded px-1.5 text-[11px] font-semibold"
              style={{ flexGrow: Number(p.value), flexBasis: 0, background: p.color, color: p.dark ? '#0b0b0b' : '#ffffff' }}
            >
              {w >= 36 ? `${share}%` : ''}
            </div>
          )
        })}
      </div>
      <Legend className="mt-2" items={parts.map((p) => ({ ...p, extra: format(p.value ?? 0) }))} />
    </div>
  )
}

// A name, a bar and a figure per row (bars aligned). rows = [{ key, label, value, max, display, note }]
export function MeterList({ rows, color = 'var(--viz-1)', track = 'var(--viz-track)', limit }) {
  const list = limit ? rows.slice(0, limit) : rows
  return (
    <div className="space-y-1.5">
      {list.map((r) => {
        const frac = r.max > 0 ? Math.min(1, Math.max(0, r.value / r.max)) : 0
        return (
          <div key={r.key} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2 text-xs" title={r.title}>
            <span className="truncate">{r.label}</span>
            <span className="h-2 overflow-hidden rounded-full" style={{ background: track }}>
              <span className="block h-full rounded-full" style={{ width: `${frac * 100}%`, background: r.color ?? color }} />
            </span>
            <span className="min-w-10 text-right font-semibold tabular-nums">{r.display}{r.note && <span className="ml-1 font-normal text-muted-foreground">{r.note}</span>}</span>
          </div>
        )
      })}
      {limit && rows.length > limit && <p className="text-[11px] text-muted-foreground">and {rows.length - limit} more</p>}
    </div>
  )
}
