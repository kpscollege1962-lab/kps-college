import { useRef } from 'react'
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart,
  ArrowDownToLine, ArrowUpToLine, Bold, ChevronDown, ChevronUp, Copy, Italic, Lock, Plus, Trash2, Underline, Unlock, Upload, X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FONTS, KPS, SIZES, elementTitle, isCardSize, passportBox, resizeDesign, sheetFit, sizeKey, updateSide } from '../../utils/design'
import { ColorField, Field, Num, Section, Seg, Toggle } from './Controls'
import { ALL_FIELDS, TABLE_SOURCES, fieldDefault, setFieldDefault } from '../../utils/fields'
import { TEXT_CASES, caseOfText } from '../../utils/textCase'

const PICTURES = [
  { value: '/kps-logo.png', label: 'School crest' },
  { value: '{letterhead}', label: 'Campus letterhead (as on the timetable)' },
  { value: '{title_english}', label: 'Header: English title' },
  { value: '{title_urdu}', label: 'Header: Urdu title' },
  { value: '{title_combined}', label: 'Header: English + Urdu title' },
  { value: '{watermark}', label: 'Campus watermark' },
]
const pictureLabel = (src) => PICTURES.find((p) => p.value === src)?.label ?? (src ? 'Your picture' : 'None')

const WEIGHTS = [[300, 'Light'], [400, 'Normal'], [500, 'Medium'], [600, 'Semi-bold'], [700, 'Bold'], [800, 'Extra bold']]
const BACKGROUNDS = [
  ['#ffffff', 'White'],
  [KPS.paper, 'Cream'],
  ['linear-gradient(160deg, #ffffff 0%, #e0f2fe 100%)', 'Light sky'],
  [`linear-gradient(135deg, ${KPS.deep} 0%, ${KPS.indigo} 60%, ${KPS.sky} 100%)`, 'KPS blue'],
  ['linear-gradient(135deg, #fffdf6 0%, #f5e7c4 100%)', 'Gold paper'],
]

function UploadButton({ onUpload, onDone, label = 'Upload a picture' }) {
  const ref = useRef(null)
  return (
    <>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return
        const url = await onUpload(file)
        if (url) onDone(url)
      }} />
      <Button type="button" size="sm" variant="outline" className="h-7 w-full text-xs" onClick={() => ref.current?.click()}><Upload /> {label}</Button>
    </>
  )
}

function PicturePicker({ label, value, onChange, onUpload, allowNone }) {
  return (
    <Field label={label}>
      <Select value={PICTURES.some((p) => p.value === value) ? value : value ? 'own' : 'none'} onValueChange={(v) => v !== 'own' && onChange(v === 'none' ? '' : v)}>
        <SelectTrigger className="h-7 text-xs"><SelectValue>{() => pictureLabel(value)}</SelectValue></SelectTrigger>
        <SelectContent>
          {allowNone && <SelectItem value="none">None</SelectItem>}
          {PICTURES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
          {value && !PICTURES.some((p) => p.value === value) && <SelectItem value="own">Your picture</SelectItem>}
        </SelectContent>
      </Select>
      <UploadButton onUpload={onUpload} onDone={onChange} />
    </Field>
  )
}

// ── a table (printouts): which list, its columns, how it looks ──
function TableSettings({ el, set }) {
  const t = el.table
  const src = TABLE_SOURCES[t.source] ?? TABLE_SOURCES.papers
  const options = [...Object.entries(src.columns), ['blank', 'Empty column (signature …)']]
  const setT = (patch, group) => set({ table: { ...t, ...patch } }, group)
  const setCol = (i, patch, group) => setT({ columns: t.columns.map((c, j) => (j === i ? { ...c, ...patch } : c)) }, group)
  const moveCol = (i, d) => {
    const list = [...t.columns]
    const j = i + d
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    setT({ columns: list })
  }
  const unused = options.find(([k]) => k !== 'blank' && !t.columns.some((c) => c.key === k))
  return (
    <>
      <Section title="Table">
        {t.source === 'details'
          ? <DetailRows t={t} setT={setT} />
          : <p className="text-[11px] text-muted-foreground">One row per {({ papers: 'paper of the date sheet', marks: 'subject', months: 'month of the session', subjects: 'test subject', exams: 'examination of the session (the total row = the overall result)' })[t.source]}, filled when it is printed. Too many rows for the box: they shrink to fit.</p>}
        <Field label="Columns (heading, width)">
          <div className="space-y-1.5">
            {t.columns.map((c, i) => (
              <div key={i} className="space-y-1 rounded-md border p-1.5">
                <div className="flex items-center gap-1">
                  <Select value={c.key} onValueChange={(v) => setCol(i, { key: v, label: v === 'blank' ? (c.label || 'Signature') : src.columns[v] })}>
                    <SelectTrigger className="h-7 min-w-0 flex-1 text-xs"><SelectValue>{(v) => (v === 'blank' ? 'Empty column' : src.columns[v] ?? v)}</SelectValue></SelectTrigger>
                    <SelectContent>{options.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button size="icon-xs" variant="ghost" onClick={() => moveCol(i, -1)} disabled={i === 0} title="Move left"><ChevronUp /></Button>
                  <Button size="icon-xs" variant="ghost" onClick={() => moveCol(i, 1)} disabled={i === t.columns.length - 1} title="Move right"><ChevronDown /></Button>
                  <Button size="icon-xs" variant="ghost" className="text-destructive" disabled={t.columns.length < 2} onClick={() => setT({ columns: t.columns.filter((_, j) => j !== i) })} title="Remove column"><X /></Button>
                </div>
                <div className="flex items-center gap-1">
                  <Input className="h-7 min-w-0 flex-1 px-2 text-xs" value={c.label} maxLength={60} placeholder="Heading" onChange={(e) => setCol(i, { label: e.target.value }, `col${i}`)} />
                  <Input type="number" className="h-7 w-14 px-1.5 text-xs" value={c.width} min={1} max={100} title="Width (shares of the table)"
                    onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= 1) setCol(i, { width: Math.min(100, v) }, `colw${i}`) }} />
                  <Seg value={c.align} onChange={(v) => setCol(i, { align: v })} options={[
                    { value: 'left', icon: AlignLeft, title: 'Left' }, { value: 'center', icon: AlignCenter, title: 'Centre' }, { value: 'right', icon: AlignRight, title: 'Right' },
                  ]} />
                </div>
                {c.key !== 'blank' && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-muted-foreground">Letters</span>
                    <Seg value={c.case && c.case !== 'table' ? c.case : 'table'} onChange={(v) => setCol(i, { case: v })}
                      options={[{ value: 'table', label: 'Rows', title: "As the table's row letters" }, ...TEXT_CASES]} />
                    <span className="ml-auto" />
                    <Toggle on={Boolean(c.bold || t.bodyBold)} onChange={(v) => setCol(i, { bold: v })} icon={Bold}
                      title={t.bodyBold ? 'Bold (all rows are bold: Table look → Bold)' : 'Bold: this column\'s rows'} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </Field>
        {t.columns.length < 12 && (
          <Button size="sm" variant="outline" className="h-7 w-full text-xs" onClick={() => {
            const [key, label] = unused ?? ['blank', 'Signature']
            setT({ columns: [...t.columns, { key, label: key === 'blank' ? 'Signature' : label, width: 12, align: 'center' }] })
          }}><Plus /> Add a column</Button>
        )}
        {t.source !== 'details' && <label className="flex items-center justify-between gap-2 text-xs">
          <span>Total row <span className="block text-[11px] text-muted-foreground">{src.total ? 'sums at the bottom' : 'not used by this list'}</span></span>
          <Switch checked={t.total} onCheckedChange={(v) => setT({ total: v })} />
        </label>}
        {t.source !== 'details' && <label className="flex items-center justify-between gap-2 text-xs">
          <span>Leave out empty columns <span className="block text-[11px] text-muted-foreground">a column with nothing for this person is not printed</span></span>
          <Switch checked={Boolean(t.hideEmpty)} onCheckedChange={(v) => setT({ hideEmpty: v })} />
        </label>}
        {t.total && (
          <Field label="Total row label">
            <Input className="h-7 text-xs" value={t.totalLabel} maxLength={40} onChange={(e) => setT({ totalLabel: e.target.value }, 'tlabel')} />
          </Field>
        )}
      </Section>
      <Section title="Table look">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Font" className="col-span-2">
            <Select value={t.font} onValueChange={(v) => setT({ font: v })}>
              <SelectTrigger className="h-7 text-xs"><SelectValue>{(v) => FONTS.find((f) => f.key === v)?.label}</SelectValue></SelectTrigger>
              <SelectContent>{FONTS.map((f) => <SelectItem key={f.key} value={f.key}><span style={{ fontFamily: f.css }}>{f.label}</span></SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Num label="Text size" suffix="pt" value={t.size} step={0.5} min={3} max={40} onChange={(v) => setT({ size: v }, 'tsize')} />
          <Num label="Row height" suffix="mm, 0 = auto" value={t.rowHeight ?? 0} step={0.5} min={0} max={40} onChange={(v) => setT({ rowHeight: v }, 'trow')} />
        </div>
        <Field label="Bold">
          <div className="flex flex-wrap gap-1">
            {[['headBold', 'Headings', t.headBold !== false], ['bodyBold', 'All rows', Boolean(t.bodyBold)], ...(t.total ? [['totalBold', 'Total row', t.totalBold !== false]] : [])].map(([key, label, on]) => (
              <Button key={key} type="button" size="sm" variant={on ? 'default' : 'outline'} className="h-7 px-2 text-xs" aria-pressed={on}
                onClick={() => setT({ [key]: !on })}><Bold className="size-3" />{label}</Button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">One column only: the B button beside its letters.</p>
        </Field>
        <Field label="Heading letters"><Seg value={t.headCase ?? 'none'} onChange={(v) => setT({ headCase: v })} options={TEXT_CASES} /></Field>
        <Field label="Row letters (every column without its own)"><Seg value={t.bodyCase ?? 'none'} onChange={(v) => setT({ bodyCase: v })} options={TEXT_CASES} /></Field>
        <ColorField label="Text colour" value={t.color} onChange={(v) => setT({ color: v }, 'tcol')} />
        <ColorField label="Heading background" value={t.headFill} allowNone onChange={(v) => setT({ headFill: v }, 'thf')} />
        <ColorField label="Heading text" value={t.headColor} onChange={(v) => setT({ headColor: v }, 'thc')} swatches={false} />
        <ColorField label="Every other row" value={t.stripe} allowNone onChange={(v) => setT({ stripe: v }, 'tstr')} />
        <div className="grid grid-cols-2 gap-2">
          <Num label="Lines" suffix="mm" value={t.borderWidth} step={0.1} min={0} max={3} onChange={(v) => setT({ borderWidth: v }, 'tbw')} />
        </div>
        <ColorField label="Line colour" value={t.border} onChange={(v) => setT({ border: v }, 'tbc')} swatches={false} />
      </Section>
    </>
  )
}

// ── the chosen element ──
export function ElementInspector({ el, set, onRemove, onDuplicate, onOrder, fieldGroups, textRef, onUpload, cardSize }) {
  const t = el.text
  const isLine = el.type === 'shape' && el.shape === 'line'
  // where the cursor was in the text box (the box loses focus when the list opens)
  const caret = useRef(null)
  const insertField = (key) => {
    const content = t.content ?? ''
    if (caret.current) {
      const [from, to] = caret.current
      set({ text: { content: `${content.slice(0, from)}{${key}}${content.slice(to)}` } })
      caret.current = null
    } else {
      set({ text: { content: content ? `${content} {${key}}` : `{${key}}` } })
    }
  }

  return (
    <div>
      <Section
        title={elementTitle(el)}
        actions={(
          <div className="flex gap-1">
            <Toggle on={el.locked} onChange={(v) => set({ locked: v })} icon={el.locked ? Lock : Unlock} title={el.locked ? 'Locked: cannot be moved (click to unlock)' : 'Lock in place'} />
            <Button size="icon-sm" variant="outline" onClick={onDuplicate} title="Duplicate (Ctrl+D)"><Copy /></Button>
            <Button size="icon-sm" variant="outline" onClick={onRemove} title="Delete (Del)" className="text-destructive"><Trash2 /></Button>
          </div>
        )}
      >
        <Field label="Name in the layers list (optional)">
          <Input className="h-7 text-xs" value={el.name ?? ''} maxLength={60} onChange={(e) => set({ name: e.target.value }, 'name')} />
        </Field>
      </Section>

      {el.type === 'text' && (
        <Section title="Text">
          <Textarea
            ref={textRef}
            rows={3}
            className="min-h-16 text-xs"
            dir="auto"
            value={t.content}
            onChange={(e) => set({ text: { content: e.target.value } }, 'content')}
            onSelect={(e) => { caret.current = [e.target.selectionStart, e.target.selectionEnd] }}
          />
          {fieldDefault(t.content, 'remarks') !== null && (
            <Field label="Default remarks (printed when a student has none of their own)">
              <Textarea rows={2} className="min-h-12 text-xs" dir="auto" maxLength={500} value={fieldDefault(t.content, 'remarks')}
                placeholder="e.g. Hard working and well behaved. Keep it up."
                onChange={(e) => set({ text: { content: setFieldDefault(t.content, 'remarks', e.target.value) } }, 'remdef')} />
            </Field>
          )}
          <Select value="" onValueChange={(k) => k && insertField(k)}>
            <SelectTrigger className="h-7 text-xs"><SelectValue>{() => '+ Put in a detail (name, class …)'}</SelectValue></SelectTrigger>
            <SelectContent className="max-h-80">
              {fieldGroups.map((g) => (
                <SelectGroup key={g.label}>
                  <SelectLabel>{g.label}</SelectLabel>
                  {g.fields.map((f) => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">Words in {'{ }'} are filled with each person&apos;s details.</p>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Font" className="col-span-2">
              <Select value={t.font} onValueChange={(v) => set({ text: { font: v } })}>
                <SelectTrigger className="h-7 text-xs"><SelectValue>{(v) => FONTS.find((f) => f.key === v)?.label}</SelectValue></SelectTrigger>
                <SelectContent>{FONTS.map((f) => <SelectItem key={f.key} value={f.key}><span style={{ fontFamily: f.css }}>{f.label}</span></SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Num label="Size" suffix="pt" value={t.size} step={0.5} min={2} max={200} onChange={(v) => set({ text: { size: v } }, 'size')} />
            <Field label="Weight">
              <Select value={String(t.weight)} onValueChange={(v) => set({ text: { weight: Number(v) } })}>
                <SelectTrigger className="h-7 text-xs"><SelectValue>{(v) => WEIGHTS.find(([w]) => String(w) === v)?.[1]}</SelectValue></SelectTrigger>
                <SelectContent>{WEIGHTS.map(([w, l]) => <SelectItem key={w} value={String(w)}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Toggle on={t.weight >= 700} onChange={(v) => set({ text: { weight: v ? 700 : 400 } })} icon={Bold} title="Bold" />
            <Toggle on={t.italic} onChange={(v) => set({ text: { italic: v } })} icon={Italic} title="Italic" />
            <Toggle on={t.underline} onChange={(v) => set({ text: { underline: v } })} icon={Underline} title="Underline" />
          </div>
          <Field label="Letters (change case)">
            <Seg value={caseOfText(t)} onChange={(v) => set({ text: { textCase: v, upper: v === 'upper' } })} options={TEXT_CASES} />
          </Field>
          <div className="flex flex-wrap items-center gap-1.5">
            <Seg value={t.align} onChange={(v) => set({ text: { align: v } })} options={[
              { value: 'left', icon: AlignLeft, title: 'Left' }, { value: 'center', icon: AlignCenter, title: 'Centre' },
              { value: 'right', icon: AlignRight, title: 'Right' }, { value: 'justify', icon: AlignJustify, title: 'Justify' },
            ]} />
            <Seg value={t.valign} onChange={(v) => set({ text: { valign: v } })} options={[
              { value: 'top', icon: AlignVerticalJustifyStart, title: 'Top' }, { value: 'middle', icon: AlignVerticalJustifyCenter, title: 'Middle' },
              { value: 'bottom', icon: AlignVerticalJustifyEnd, title: 'Bottom' },
            ]} />
          </div>
          <ColorField label="Text colour" value={t.color} onChange={(v) => set({ text: { color: v } }, 'tcolor')} />
          <div className="grid grid-cols-2 gap-2">
            <Num label="Letter spacing" suffix="%" value={t.spacing ?? 0} step={1} min={-20} max={100} onChange={(v) => set({ text: { spacing: v } }, 'spacing')} />
            <Num label="Line height" value={t.lineHeight ?? 1.2} step={0.05} min={0.6} max={4} onChange={(v) => set({ text: { lineHeight: v } }, 'lh')} />
          </div>
          <label className="flex items-center justify-between gap-2 text-xs">
            <span>Shrink to fit the box <span className="block text-[11px] text-muted-foreground">for long names</span></span>
            <Switch checked={t.fit} onCheckedChange={(v) => set({ text: { fit: v } })} />
          </label>
        </Section>
      )}

      {el.type === 'image' && (
        <Section title="Picture">
          <PicturePicker label="Which picture" value={el.src} onChange={(v) => set({ src: v })} onUpload={onUpload} />
          <Field label="Fit">
            <Seg value={el.fit} onChange={(v) => set({ fit: v })} options={[{ value: 'contain', label: 'Whole picture' }, { value: 'cover', label: 'Fill the box' }]} />
          </Field>
        </Section>
      )}
      {el.type === 'photo' && (
        <Section title="Photo">
          <p className="text-[11px] text-muted-foreground">Each person&apos;s own photo goes here (Profile → Photos). Photos are passport size: 35 × 45 mm.</p>
          {(() => {
            const box = passportBox(cardSize)
            const exact = Math.abs(el.w - box.w) < 0.05 && Math.abs(el.h - box.h) < 0.05
            return (
              <Button type="button" size="sm" variant="outline" className="h-7 w-full text-xs" disabled={exact} onClick={() => set({ w: box.w, h: box.h })}>
                {exact ? 'Passport size' : `Make passport size (${box.w} × ${box.h} mm)`}
              </Button>
            )
          })()}
          <Field label="Fit">
            <Seg value={el.fit} onChange={(v) => set({ fit: v })} options={[{ value: 'cover', label: 'Fill the box' }, { value: 'contain', label: 'Whole photo' }]} />
          </Field>
        </Section>
      )}
      {el.type === 'qr' && (
        <Section title="QR code">
          <p className="text-[11px] text-muted-foreground">Scanning it opens the school&apos;s check page for this card (genuine, withdrawn or expired).</p>
          <ColorField label="Dots" value={el.color} onChange={(v) => set({ color: v }, 'qrc')} swatches={false} />
          <ColorField label="Background" value={el.fill} onChange={(v) => set({ fill: v }, 'fill')} swatches={false} />
        </Section>
      )}

      {el.type === 'table' && <TableSettings el={el} set={set} />}

      {el.type !== 'qr' && (
        <Section title={isLine ? 'Line' : 'Fill and border'}>
          <ColorField label={isLine ? 'Colour' : 'Fill'} value={el.fill} allowNone={!isLine} onChange={(v) => set({ fill: v }, 'fill')} />
          {!isLine && (
            <>
              <ColorField label="Border colour" value={el.stroke} allowNone onChange={(v) => set({ stroke: v }, 'stroke')} swatches={false} />
              <div className="grid grid-cols-2 gap-2">
                <Num label="Border" suffix="mm" value={el.strokeWidth} step={0.1} min={0} max={20} onChange={(v) => set({ strokeWidth: v }, 'sw')} />
                {!(el.type === 'shape' && el.shape === 'ellipse') && <Num label="Round corners" suffix="mm" value={el.radius} step={0.5} min={0} max={200} onChange={(v) => set({ radius: v }, 'radius')} />}
              </div>
            </>
          )}
        </Section>
      )}

      <Section title="Position">
        <div className="grid grid-cols-2 gap-2">
          <Num label="Left" suffix="mm" value={el.x} onChange={(v) => set({ x: v }, 'x')} />
          <Num label="Top" suffix="mm" value={el.y} onChange={(v) => set({ y: v }, 'y')} />
          <Num label="Width" suffix="mm" value={el.w} min={0.5} onChange={(v) => set(el.type === 'qr' ? { w: v, h: v } : { w: v }, 'w')} />
          <Num label={isLine ? 'Thickness' : 'Height'} suffix="mm" value={el.h} step={isLine ? 0.1 : 0.5} min={0.1} onChange={(v) => set(el.type === 'qr' ? { w: v, h: v } : { h: v }, 'h')} />
          <Num label="Turn" suffix="°" value={el.rotate ?? 0} step={1} min={-360} max={360} onChange={(v) => set({ rotate: v }, 'rot')} />
          <Num label="See-through" suffix="%" value={Math.round((1 - (el.opacity ?? 1)) * 100)} step={5} min={0} max={95} onChange={(v) => set({ opacity: 1 - v / 100 }, 'op')} />
        </div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onOrder('top')} title="Bring to front"><ArrowUpToLine /> Front</Button>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onOrder('up')} title="One up"><ChevronUp /></Button>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onOrder('down')} title="One down"><ChevronDown /></Button>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onOrder('bottom')} title="Send to back"><ArrowDownToLine /> Back</Button>
        </div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => onOrder('center-x')}>Centre across</Button>
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => onOrder('center-y')}>Centre down</Button>
        </div>
      </Section>
    </div>
  )
}

// ── nothing chosen: the card itself ──
export function CardInspector({ design, side, change, onUpload, onAddBack, onRemoveBack }) {
  const bg = design.sides[side]?.background ?? {}
  const setBg = (patch, group) => change((d) => updateSide(d, side, (s) => ({ ...s, background: { ...s.background, ...patch } })), group)
  const key = sizeKey(design.size)
  return (
    <div>
      <Section title="Card size">
        <Select value={key} onValueChange={(v) => {
          const s = SIZES.find((x) => x.key === v)
          if (s) change((d) => resizeDesign(d, s.w, s.h))
        }}>
          <SelectTrigger className="h-7 text-xs"><SelectValue>{(v) => SIZES.find((s) => s.key === v)?.label ?? 'Own size'}</SelectValue></SelectTrigger>
          <SelectContent>
            {SIZES.map((s) => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}
            {key === 'custom' && <SelectItem value="custom">Own size</SelectItem>}
          </SelectContent>
        </Select>
        <div className="grid grid-cols-2 gap-2">
          <Num label="Width" suffix="mm" value={design.size.w} min={20} max={420} step={1} onChange={(v) => change((d) => resizeDesign(d, v, d.size.h), 'sizew')} />
          <Num label="Height" suffix="mm" value={design.size.h} min={20} max={420} step={1} onChange={(v) => change((d) => resizeDesign(d, d.size.w, v), 'sizeh')} />
        </div>
        <p className="text-[11px] text-muted-foreground">Everything on the card is stretched with a new size.</p>
        <PrintFitNote size={design.size} />
      </Section>

      <Section title={`Background (${side === 0 ? 'front' : 'back'})`}>
        <div className="flex flex-wrap gap-1.5">
          {BACKGROUNDS.map(([c, l]) => (
            <button key={l} type="button" title={l} onClick={() => setBg({ color: c })} className="h-7 w-10 rounded border" style={{ background: c }} />
          ))}
        </div>
        <ColorField label="Colour (or a CSS gradient)" value={bg.color} onChange={(v) => setBg({ color: v }, 'bgc')} swatches={false} />
        <PicturePicker label="Background picture" value={bg.image} allowNone onChange={(v) => setBg({ image: v })} onUpload={onUpload} />
        {bg.image && (
          <div className="space-y-2.5">
            <Field label="Fit">
              <Select value={bg.imageFit || 'cover'} onValueChange={(v) => setBg({ imageFit: v, ...(v === 'free' && bg.imageSize == null ? { imageSize: 60, imageX: 50, imageY: 50 } : {}) })}>
                <SelectTrigger className="h-7 w-full text-xs"><SelectValue>{(v) => ({ cover: 'Fill the card', contain: 'Whole picture', free: 'Place it myself' })[v]}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cover">Fill the card</SelectItem>
                  <SelectItem value="contain">Whole picture</SelectItem>
                  <SelectItem value="free">Place it myself (move / size)</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Layer">
              <div className="grid grid-cols-2 rounded-md border p-0.5 text-xs">
                {[['back', 'Behind', 'Behind everything'], ['front', 'In front', 'In front of tables and boxes (watermark)']].map(([v, l, tip]) => (
                  <button key={v} type="button" title={tip} aria-pressed={(bg.imageLayer ?? 'back') === v} onClick={() => setBg({ imageLayer: v })}
                    className={`whitespace-nowrap rounded px-2 py-1 ${(bg.imageLayer ?? 'back') === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>{l}</button>
                ))}
              </div>
            </Field>
            <Slide label="Faded" suffix="%" value={Math.round((1 - (bg.imageOpacity ?? 1)) * 100)} min={0} max={95} onChange={(v) => setBg({ imageOpacity: 1 - v / 100 }, 'bgo')} />
            {(bg.imageLayer ?? 'back') === 'front' && (
              <p className="text-[11px] leading-snug text-muted-foreground">In front of tables and boxes, so coloured rows never cut it. Keep it faded (85–92 %) so the text stays readable.</p>
            )}
            {bg.imageFit === 'free' && (
              <div className="space-y-2 rounded-md border p-2">
                <Slide label="Size" suffix="%" value={bg.imageSize ?? 60} min={5} max={200} onChange={(v) => setBg({ imageSize: v }, 'bgs')} />
                <Slide label="Left ↔ right" suffix="%" value={bg.imageX ?? 50} min={-20} max={120} onChange={(v) => setBg({ imageX: v }, 'bgx')} />
                <Slide label="Up ↕ down" suffix="%" value={bg.imageY ?? 50} min={-20} max={120} onChange={(v) => setBg({ imageY: v }, 'bgy')} />
                <button type="button" className="w-full text-center text-[11px] text-primary hover:underline" onClick={() => setBg({ imageX: 50, imageY: 50 })}>Back to the middle</button>
              </div>
            )}
          </div>
        )}
      </Section>

      <Section title="Sides">
        {design.sides.length < 2
          ? <Button size="sm" variant="outline" className="h-7 w-full text-xs" onClick={onAddBack}>Add a back side</Button>
          : <Button size="sm" variant="outline" className="h-7 w-full text-xs text-destructive" onClick={onRemoveBack}>Remove the back side</Button>}
      </Section>
    </div>
  )
}

// a slider with its number (background picture: faded, size, position)
function Slide({ label, suffix, value, min, max, onChange }) {
  return (
    <label className="block text-xs">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-muted-foreground">{label}</span>
        <span className="whitespace-nowrap tabular-nums">{Math.round(value)}{suffix ? ` ${suffix}` : ''}</span>
      </span>
      <input type="range" className="mt-1 w-full accent-primary" min={min} max={max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

// Details table: its rows, each = a field of the design ({percentage}, {grade} …) with its label
const FIELD_GROUP_NAMES = [...new Set(ALL_FIELDS.map((f) => f.group))]
function DetailRows({ t, setT }) {
  const rows = t.rows ?? []
  const setRows = (list, group) => setT({ rows: list }, group)
  const move = (i, d) => {
    const list = [...rows]
    const j = i + d
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    setRows(list)
  }
  const fieldLabel = (k) => ALL_FIELDS.find((f) => f.key === k)?.label ?? k
  return (
    <Field label="Rows (what each row shows, and its label)">
      <div className="space-y-1.5">
        {rows.map((r, i) => (
          <div key={i} className="space-y-1 rounded-md border p-1.5">
            <div className="flex items-center gap-1">
              <Select value={r.key} onValueChange={(v) => v && setRows(rows.map((x, j) => (j === i ? { key: v, label: fieldLabel(v).replace(/\s*\(.*\)$/, '') } : x)))}>
                <SelectTrigger className="h-7 min-w-0 flex-1 text-xs"><SelectValue>{(v) => fieldLabel(v)}</SelectValue></SelectTrigger>
                <SelectContent>
                  {FIELD_GROUP_NAMES.map((g) => (
                    <SelectGroup key={g}>
                      <SelectLabel>{g}</SelectLabel>
                      {ALL_FIELDS.filter((f) => f.group === g).map((f) => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              <Button size="icon-xs" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} title="Move up"><ChevronUp /></Button>
              <Button size="icon-xs" variant="ghost" onClick={() => move(i, 1)} disabled={i === rows.length - 1} title="Move down"><ChevronDown /></Button>
              <Button size="icon-xs" variant="ghost" className="text-destructive" disabled={rows.length < 2} onClick={() => setRows(rows.filter((_, j) => j !== i))} title="Remove row"><X /></Button>
            </div>
            <Input className="h-7 px-2 text-xs" value={r.label} maxLength={60} placeholder="Label" onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)), `drow${i}`)} />
          </div>
        ))}
        {rows.length < 25 && (
          <Button size="sm" variant="outline" className="h-7 w-full text-xs" onClick={() => setRows([...rows, { key: 'name', label: 'Name' }])}><Plus /> Add a row</Button>
        )}
      </div>
    </Field>
  )
}

// how many copies go on one A4 sheet when printed (CardPrint)
function PrintFitNote({ size }) {
  if (isCardSize(size)) return null
  const fit = sheetFit(size)
  return fit.per > 1
    ? <p className="rounded-md bg-emerald-50 px-2 py-1 text-[11px] text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">Prints {fit.per} on one A4 page ({fit.orientation === 'landscape' ? 'lying' : 'standing'}), with cut lines.</p>
    : <p className="text-[11px] text-muted-foreground">Prints one per page. For two on an A4 page make it at most 297 × 105 mm (lying) or 210 × 148 mm (standing).</p>
}
