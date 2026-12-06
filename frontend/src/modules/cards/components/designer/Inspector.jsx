import { useRef } from 'react'
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart,
  ArrowDownToLine, ArrowUpToLine, Bold, ChevronDown, ChevronUp, Copy, Italic, Lock, Trash2, Underline, Unlock, Upload,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FONTS, KPS, SIZES, elementTitle, resizeDesign, sizeKey, updateSide } from '../../utils/design'
import { ColorField, Field, Num, Section, Seg, Toggle } from './Controls'

const PICTURES = [
  { value: '/kps-logo.png', label: 'School crest' },
  { value: '{letterhead}', label: 'Campus letterhead (title)' },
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

// ── the chosen element ──
export function ElementInspector({ el, set, onRemove, onDuplicate, onOrder, fieldGroups, textRef, onUpload }) {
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
            <button type="button" onClick={() => set({ text: { upper: !t.upper } })} aria-pressed={t.upper} title="CAPITAL LETTERS"
              className={`h-7 rounded-md border px-2 text-[11px] font-semibold ${t.upper ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>AA</button>
          </div>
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
          <p className="text-[11px] text-muted-foreground">Each person&apos;s own photo goes here (Profile → Photos).</p>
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
          <div className="grid grid-cols-2 gap-2">
            <Field label="Fit">
              <Select value={bg.imageFit || 'cover'} onValueChange={(v) => setBg({ imageFit: v })}>
                <SelectTrigger className="h-7 text-xs"><SelectValue>{(v) => ({ cover: 'Fill', contain: 'Whole picture' })[v]}</SelectValue></SelectTrigger>
                <SelectContent><SelectItem value="cover">Fill</SelectItem><SelectItem value="contain">Whole picture</SelectItem></SelectContent>
              </Select>
            </Field>
            <Num label="Faded" suffix="%" value={Math.round((1 - (bg.imageOpacity ?? 1)) * 100)} step={5} min={0} max={95} onChange={(v) => setBg({ imageOpacity: 1 - v / 100 }, 'bgo')} />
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
