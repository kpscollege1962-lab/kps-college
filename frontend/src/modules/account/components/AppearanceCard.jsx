import { Check, Moon, Palette, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { PALETTES, STYLES } from '@/ui/appearance'
import { useAppearance } from '@/ui/useAppearance'

// Settings → Appearance: style (glass / soft / classic), colours, light / dark.
// Saved on the person's own account: it follows them to any computer.
export default function AppearanceCard() {
  const { theme, style, palette, change } = useAppearance()
  const colours = PALETTES.find((p) => p.id === palette) ?? PALETTES[0]
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Palette className="size-4" />Appearance</CardTitle>
        <CardDescription>Your own look, saved on your account: it follows you to any computer. Printed sheets always stay plain white.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <Section title="Style">
          <div className="grid gap-3 sm:grid-cols-3">
            {STYLES.map((s) => (
              <Tile key={s.id} selected={style === s.id} onClick={() => change({ style: s.id })} title={s.name} note={s.note}>
                <StylePreview styleId={s.id} swatch={colours.swatch} dark={theme === 'dark'} />
              </Tile>
            ))}
          </div>
        </Section>

        <Section title="Colours" hint={style === 'classic' ? 'Classic is always plain white and black.' : null}>
          <div className={cn('grid grid-cols-2 gap-3 sm:grid-cols-4', style === 'classic' && 'pointer-events-none opacity-50')}>
            {PALETTES.map((p) => (
              <Tile key={p.id} selected={palette === p.id} onClick={() => change({ palette: p.id })} title={p.name} note={p.note} compact>
                <span className="flex h-9 overflow-hidden rounded-lg">
                  {p.swatch.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}
                </span>
              </Tile>
            ))}
          </div>
        </Section>

        <Section title="Light or dark">
          <div className="inline-flex rounded-lg border border-border p-0.5">
            {[['light', 'Light', <Sun key="i" className="size-3.5" />], ['dark', 'Dark', <Moon key="i" className="size-3.5" />]].map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => change({ theme: id })}
                className={cn('flex items-center gap-1.5 rounded-md px-3 py-1 text-sm', theme === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent')}
              >
                {icon} {label}
              </button>
            ))}
          </div>
        </Section>
      </CardContent>
    </Card>
  )
}

function Section({ title, hint, children }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{title}{hint && <span className="ml-2 text-xs font-normal text-muted-foreground">{hint}</span>}</p>
      {children}
    </div>
  )
}

function Tile({ selected, onClick, title, note, compact, children }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'rounded-xl border bg-card p-2 text-left transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected ? 'border-primary ring-2 ring-primary/30' : 'border-border',
      )}
    >
      {children}
      <span className={cn('flex items-center gap-1 font-medium', compact ? 'mt-1 text-xs' : 'mt-2 text-sm')}>
        {title}
        {selected && <Check className="size-3.5 text-primary" />}
      </span>
      <span className="block text-[11px] leading-tight text-muted-foreground">{note}</span>
    </button>
  )
}

// a tiny drawing of each style in the chosen colours
function StylePreview({ styleId, swatch, dark }) {
  const [light, mid, deep] = swatch
  const page = dark ? '#151a33' : styleId === 'neu' ? '#e4e8f1' : styleId === 'classic' ? '#ffffff' : `linear-gradient(135deg, ${light}, ${mid}66)`
  const panel = {
    glass: { background: dark ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.65)', boxShadow: '0 6px 14px -8px rgba(30,40,90,.45)', outline: '1px solid rgba(255,255,255,.6)' },
    neu: { background: dark ? '#1f2540' : '#e4e8f1', boxShadow: dark ? '3px 3px 6px #0d1022, -3px -3px 6px #2f3760' : '3px 3px 6px #b8c0d3, -3px -3px 6px #ffffff' },
    classic: { background: dark ? '#262626' : '#ffffff', border: `1px solid ${dark ? '#3f3f46' : '#e5e5e5'}` },
  }[styleId]
  const accent = styleId === 'classic' ? (dark ? '#e5e5e5' : '#171717') : deep
  return (
    <span className="flex h-20 gap-1.5 rounded-lg p-1.5" style={{ background: page }}>
      <span className="w-5 rounded-md" style={panel} />
      <span className="flex flex-1 flex-col gap-1.5">
        <span className="h-3 rounded-md" style={panel} />
        <span className="flex flex-1 items-end rounded-md p-1" style={panel}>
          <span className="h-2 w-7 rounded" style={{ background: accent }} />
        </span>
      </span>
    </span>
  )
}
