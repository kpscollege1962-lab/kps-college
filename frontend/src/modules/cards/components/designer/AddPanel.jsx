import { useRef } from 'react'
import { Circle, Eye, EyeOff, Image, Lock, Minus, PenLine, QrCode, Square, Stamp, Table2, Type, Upload, UserRound } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ELEMENT_LABEL, SIGNATURE_SRC, elementTitle } from '../../utils/design'
import { Section } from './Controls'

// Left side of the designer: add things, the person's details, the layers (top first).
function Tile({ icon, label, onClick, title }) {
  const Icon = icon
  return (
  <button type="button" onClick={onClick} title={title ?? label}
    className="flex flex-col items-center gap-1 rounded-lg border bg-background px-1 py-2 text-[11px] text-muted-foreground hover:border-primary hover:text-foreground">
    <Icon className="size-4" />
    {label}
  </button>
  )
}

// tableSource: printout designs can add a table (the papers / marks / fee months list)
export default function AddPanel({ onAdd, onUpload, fieldGroups, onField, elements, selectedId, onSelect, onToggle, tableSource, extraSources = [], signatures = [] }) {
  const file = useRef(null)
  const layers = [...elements].reverse()
  return (
    <div className="text-sm">
      <Section title="Add">
        <div className="grid grid-cols-3 gap-1.5">
          <Tile icon={Type} label="Text" onClick={() => onAdd('text')} />
          <Tile icon={UserRound} label="Photo" onClick={() => onAdd('photo')} title="The person's photo" />
          <Tile icon={QrCode} label="QR code" onClick={() => onAdd('qr')} title="Scan to check the card is genuine" />
          <Tile icon={Square} label="Box" onClick={() => onAdd('rect')} />
          <Tile icon={Circle} label="Circle" onClick={() => onAdd('ellipse')} />
          <Tile icon={Minus} label="Line" onClick={() => onAdd('line')} />
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <Tile icon={Image} label="Crest" onClick={() => onAdd('image', '/kps-logo.png')} title="School crest" />
          <Tile icon={Image} label="Letterhead" onClick={() => onAdd('image', '{letterhead}')} title="The campus letterhead (the title chosen for the timetable)" />
          {/* header / title of the campus to choose (Campus settings → titles); changeable later in the picture's settings */}
          <Tile icon={Image} label="English title" onClick={() => onAdd('image', '{title_english}')} title="Header: the campus's English title picture" />
          <Tile icon={Image} label="Urdu title" onClick={() => onAdd('image', '{title_urdu}')} title="Header: the campus's Urdu title picture" />
          <Tile icon={Image} label="Both titles" onClick={() => onAdd('image', '{title_combined}')} title="Header: the campus's English + Urdu title picture" />
          <Tile icon={Upload} label="Picture" onClick={() => file.current?.click()} title="Upload a picture (signature, stamp, logo …)" />
          {tableSource && <Tile icon={Table2} label="Table" onClick={() => onAdd('table')} title="The list of this printout (papers, marks, fee months …)" />}
          {extraSources.map((x) => <Tile key={x.source} icon={Table2} label={x.label} onClick={() => onAdd('table', x.source)} title={x.title} />)}
          {signatures.map((src) => (
            src === '{stamp}' ? (
              <Tile key={src} icon={Stamp} label="School stamp" onClick={() => onAdd('image', src)}
                title="The campus's school stamp: printed next to the Principal's signature once the Principal has signed (empty before)" />
            ) : (
              <Tile key={src} icon={PenLine} label={`Sign: ${SIGNATURE_SRC[src] === 'Controller of Examinations' ? 'Controller' : SIGNATURE_SRC[src]}`} onClick={() => onAdd('image', src)}
                title={`The ${SIGNATURE_SRC[src]}'s saved signature: printed when this kind of document is set to Digital (Campus settings → Signatures), empty when Manual`} />
            )
          ))}
          <Tile icon={Table2} label="Details" onClick={() => onAdd('details')} title="A small table: one row per detail you choose (percentage, grade, result, positions …)" />
        </div>
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          const url = await onUpload(f)
          if (url) onAdd('image', url)
        }} />
      </Section>

      <Section title="Details">
        <p className="text-[11px] text-muted-foreground">Click to add; goes into the chosen text when one is chosen.</p>
        <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
          {fieldGroups.map((g) => (
            <div key={g.label}>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</p>
              <div className="flex flex-wrap gap-1">
                {g.fields.map((f) => (
                  <button key={f.key} type="button" onClick={() => onField(f.key)} title={`{${f.key}} e.g. ${f.sample}`}
                    className="rounded-full border px-2 py-0.5 text-[11px] hover:border-primary hover:bg-primary/5">
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title={`Layers (${elements.length})`}>
        {!layers.length && <p className="text-[11px] text-muted-foreground">Nothing on this side yet.</p>}
        <ul className="max-h-72 space-y-0.5 overflow-y-auto pr-1">
          {layers.map((e) => (
            <li key={e.id}>
              <div className={cn('group flex items-center gap-1 rounded-md px-1.5 py-1 text-xs', e.id === selectedId ? 'bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-muted')}>
                <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => onSelect(e.id)} title={ELEMENT_LABEL[e.type]}>
                  <span className={cn(e.hidden && 'line-through opacity-60')}>{elementTitle(e)}</span>
                </button>
                {e.locked && <Lock className="size-3 shrink-0" />}
                <button type="button" onClick={() => onToggle(e.id, { hidden: !e.hidden })} title={e.hidden ? 'Show' : 'Hide'} className="shrink-0 rounded p-0.5 hover:bg-background">
                  {e.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5 opacity-50 group-hover:opacity-100" />}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
