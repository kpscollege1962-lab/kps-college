import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ImagePlus, Loader2, Trash2, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { PHOTO_BACKGROUNDS, backgroundOf, canvasToFile, onBackground, preparePhoto } from '@/lib/photoTools'

// the background colour last chosen in this browser (doing many photos one after another)
const BG_KEY = 'photo.background'
const savedBg = () => { try { return backgroundOf(localStorage.getItem(BG_KEY)).key } catch { return 'white' } }

// Choose a photo → (background removed and made white or light blue, on by default) → preview → Save.
// onSave(file) uploads it and returns { success, message }; onRemove() (optional) deletes the photo.
export default function PhotoUploadDialog({ open, onOpenChange, title = 'Photo', name, currentUrl, onSave, onRemove, successMessage = 'Photo saved' }) {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [prepared, setPrepared] = useState(null) // { original, alpha, error }
  const [removeBg, setRemoveBg] = useState(true)
  const [bg, setBg] = useState(savedBg)
  const pickBg = (key) => { setBg(key); try { localStorage.setItem(BG_KEY, key) } catch { /* private mode */ } }
  const [working, setWorking] = useState(false)
  const [busy, setBusy] = useState(false)

  const reset = () => { setFile(null); setPrepared(null); setRemoveBg(true); setWorking(false); setBusy(false) }
  const change = (o) => { if (busy) return; if (!o) reset(); onOpenChange(o) }

  const pick = async (f) => {
    if (!f) return
    if (!/^image\//.test(f.type)) { toast.error('Choose a picture (JPG, PNG or WebP)'); return }
    setFile(f)
    setPrepared(null)
    setWorking(true)
    try {
      const r = await preparePhoto(f, { removeBackground: removeBg })
      setPrepared(r)
      if (r.error) toast.warning(`${r.error}. The original picture will be saved.`)
    } catch (err) {
      toast.error(err?.message || 'This picture could not be opened')
      setFile(null)
    }
    setWorking(false)
  }

  // switching the cut-out on later: do it now
  const toggleBg = async (on) => {
    setRemoveBg(on)
    if (on && file && prepared && !prepared.alpha && !prepared.error) {
      setWorking(true)
      const r = await preparePhoto(file, { removeBackground: true })
      setPrepared(r)
      if (r.error) toast.warning(`${r.error}. The original picture will be saved.`)
      setWorking(false)
    }
  }

  const background = backgroundOf(bg)
  // the cut-out is done once; changing the colour only repaints it
  const painted = useMemo(
    () => (prepared?.alpha ? onBackground(prepared.original, prepared.alpha, background.rgb) : null),
    [prepared, background],
  )
  const chosen = prepared ? (removeBg && painted ? painted : prepared.original) : null

  const save = async () => {
    if (!chosen) return
    setBusy(true)
    const r = await onSave(await canvasToFile(chosen, 'photo.jpg'))
    setBusy(false)
    if (!r?.success) { toast.error(r?.message || 'The photo could not be saved'); return }
    toast.success(successMessage)
    reset()
    onOpenChange(false)
  }

  const remove = async () => {
    setBusy(true)
    const r = await onRemove()
    setBusy(false)
    if (!r?.success) { toast.error(r?.message || 'The photo could not be removed'); return }
    toast.success('Photo removed')
    reset()
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {name ? <>{name}: </> : null}a clear front photo (face and shoulders). The background is made plain (white or light blue) for cards and roll number slips.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <Preview label={prepared ? 'Picked' : 'Now'}>
            {prepared ? <CanvasImg canvas={prepared.original} /> : currentUrl ? <img src={currentUrl} alt="" className="size-full object-contain" /> : <span className="text-xs text-muted-foreground">No photo</span>}
          </Preview>
          <Preview label={removeBg ? `${background.label} background` : 'Will be saved'}>
            {working ? (
              <span className="flex flex-col items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-6 animate-spin" /> Removing background…</span>
            ) : chosen ? <CanvasImg canvas={chosen} /> : <span className="px-3 text-center text-xs text-muted-foreground">Choose a photo to see it here</span>}
          </Preview>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" disabled={working || busy} onClick={() => inputRef.current?.click()}>
            <ImagePlus className="size-4" /> {file ? 'Choose another' : 'Choose photo'}
          </Button>
          <Label className="flex cursor-pointer items-center gap-2 text-sm font-normal">
            <Switch checked={removeBg} onCheckedChange={toggleBg} disabled={working || busy} />
            <Wand2 className="size-4 text-primary" /> Remove background
          </Label>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }}
          />
        </div>
        {removeBg && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Background colour</span>
            {PHOTO_BACKGROUNDS.map((b) => (
              <button
                key={b.key}
                type="button"
                aria-pressed={bg === b.key}
                disabled={working || busy}
                onClick={() => pickBg(b.key)}
                className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm', bg === b.key ? 'border-primary bg-primary/10 font-medium text-primary' : 'border-border text-muted-foreground hover:bg-muted')}
              >
                <span className="size-4 rounded-full border border-slate-300" style={{ background: b.hex }} />
                {b.label}
              </button>
            ))}
          </div>
        )}
        {prepared?.error && removeBg && <p className="text-xs text-amber-700 dark:text-amber-400">{prepared.error}: the original picture will be saved.</p>}

        <DialogFooter className="gap-2 sm:justify-between">
          {onRemove && currentUrl && !file ? (
            <Button type="button" variant="ghost" className="text-destructive" disabled={busy} onClick={remove}><Trash2 className="size-4" /> Remove photo</Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => change(false)}>Cancel</Button>
            <Button type="button" disabled={!chosen || working || busy} onClick={save}>{busy ? <Loader2 className="size-4 animate-spin" /> : null} Save photo</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Preview({ label, children }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl border border-border bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
        {children}
      </div>
    </div>
  )
}

// show a canvas as a picture
function CanvasImg({ canvas }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let url = null
    let alive = true
    canvas.toBlob((b) => {
      if (!b || !alive) return
      url = URL.createObjectURL(b)
      setSrc(url)
    }, 'image/jpeg', 0.9)
    return () => { alive = false; if (url) URL.revokeObjectURL(url) }
  }, [canvas])
  return src ? <img src={src} alt="" className="size-full object-contain" /> : null
}
