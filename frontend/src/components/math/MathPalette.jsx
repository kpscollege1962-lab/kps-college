import { memo, useState } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import 'katex/contrib/mhchem'
import { cn } from '@/lib/utils'
import { MATH_GROUPS, filledTex, itemKey } from './mathPalette'

const TAB_KEY = 'math.tab'
const RECENT_KEY = 'math.recent'
const readRecent = () => {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') } catch { return [] }
}
const ALL = MATH_GROUPS.flatMap((g) => g.items.map((item) => ({ item, group: g })))

// a button face drawn as the maths it writes
const Face = memo(function Face({ tex }) {
  let html = null
  try { html = katex.renderToString(tex, { throwOnError: true, strict: 'ignore', output: 'html' }) } catch { html = null }
  return html ? <span className="pointer-events-none" dangerouslySetInnerHTML={{ __html: html }} /> : <span>{tex}</span>
})

// Tabs of maths buttons (Basic, Algebra, Geometry, Trigonometry, Calculus, Sets, Greek, Chemistry)
// + Recent. onPick(item). `editor` = inside the formula editor (Chemistry left out: it is written
// into the text box). The open tab and the recently used buttons are remembered per browser.
export default function MathPalette({ onPick, editor = false, className }) {
  const groups = MATH_GROUPS.filter((g) => !(editor && g.textOnly))
  const [recent, setRecent] = useState(readRecent)
  const recentItems = recent.map((k) => ALL.find((x) => itemKey(x.item) === k)).filter((x) => x && !(editor && x.group.textOnly)).map((x) => x.item)
  const [tab, setTab] = useState(() => {
    const saved = localStorage.getItem(TAB_KEY)
    return saved === 'recent' || groups.some((g) => g.key === saved) ? saved : 'basic'
  })
  const open = tab === 'recent' && !recentItems.length ? 'basic' : tab
  const items = open === 'recent' ? recentItems : groups.find((g) => g.key === open)?.items ?? []
  const choose = (k) => { setTab(k); localStorage.setItem(TAB_KEY, k) }
  const pick = (item) => {
    const k = itemKey(item)
    const next = [k, ...recent.filter((x) => x !== k)].slice(0, 14)
    setRecent(next)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    onPick(item)
  }
  // keep the focus (and the selection) in the box being written
  const keep = (e) => e.preventDefault()
  const tabs = [...(recentItems.length ? [{ key: 'recent', label: 'Recent' }] : []), ...groups]
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex flex-wrap gap-1" role="tablist">
        {tabs.map((g) => (
          <button key={g.key} type="button" role="tab" aria-selected={open === g.key} onMouseDown={keep} onClick={() => choose(g.key)}
            className={cn('rounded-full px-2.5 py-0.5 text-xs transition-colors',
              open === g.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
            {g.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {items.map((item) => (
          <button key={itemKey(item)} type="button" title={item.title ?? item.char ?? ''} onMouseDown={keep} onClick={() => pick(item)}
            className="inline-flex h-9 min-w-9 items-center justify-center rounded-md border border-border bg-card px-1.5 text-[13px] hover:border-primary hover:bg-muted">
            <Face tex={filledTex(item)} />
          </button>
        ))}
      </div>
    </div>
  )
}
