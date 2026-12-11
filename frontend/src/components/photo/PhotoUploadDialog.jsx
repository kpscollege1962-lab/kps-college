import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Camera, ImagePlus, Loader2, Move, Trash2, Wand2, ZoomIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import {
  MAX_ZOOM, PASSPORT_PX, PHOTO_BACKGROUNDS, backgroundOf, canvasToFile, clampFrame, cropPassport, defaultFrame, drawFrame,
  fullFrameWidth, onBackground, preparePhoto, zoomFrame,
} from '@/lib/photoTools'

// the background colour last chosen in this browser (doing many photos one after another)
const BG_KEY = 'photo.background'
const savedBg = () => { try { return backgroundOf(localStorage.getItem(BG_KEY)).key } catch { return 'white' } }

// Choose a photo or take one with the camera → (background removed and made white or light blue, on by default) → framed to the
// passport shape (35 × 45 mm; drag to place the face, slider to zoom) → Save. Every saved photo is
// 420 × 540 pixels, so it looks the same on every printout.
// onSave(file) uploads it and returns { success, message }; onRemove() (optional) deletes the photo.
export default function PhotoUploadDialog({ open, onOpenChange, title = 'Photo', name, currentUrl, onSave, onRemove, successMessage = 'Photo saved' }) {
  const inputRef = useRef(null)
  const captureRef = useRef(null)
  const [camera, setCamera] = useState(false) // the live camera is showing
  const [file, setFile] = useState(null)
  const [prepared, setPrepared] = useState(null) // { original, alpha, error }
  const [frame, setFrame] = useState(null) // the passport-shaped part kept (photoTools)
  const [removeBg, setRemoveBg] = useState(true)
  const [bg, setBg] = useState(savedBg)
  const pickBg = (key) => { setBg(key); try { localStorage.setItem(BG_KEY, key) } catch { /* private mode */ } }
  const [working, setWorking] = useState(false)
  const [busy, setBusy] = useState(false)

  const reset = () => { setFile(null); setPrepared(null); setFrame(null); setRemoveBg(true); setWorking(false); setBusy(false); setCamera(false) }
  // Live camera in the browser needs https (or localhost); otherwise the phone's own camera app
  // opens through the file picker (capture), and a computer without a camera just picks a file.
  const liveCamera = typeof window !== 'undefined' && window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia)
  const takePhoto = () => (liveCamera ? setCamera(true) : captureRef.current?.click())
  const change = (o) => { if (busy) return; if (!o) reset(); onOpenChange(o) }

  const pick = async (f) => {
    if (!f) return
    if (!/^image\//.test(f.type)) { toast.error('Choose a picture (JPG, PNG or WebP)'); return }
    setFile(f)
    setPrepared(null)
    setFrame(null)
    setWorking(true)
    try {
      const r = await preparePhoto(f, { removeBackground: removeBg })
      setPrepared(r)
      setFrame(defaultFrame(r.original, r.alpha))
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

  const W = prepared?.original.width ?? 1
  const H = prepared?.original.height ?? 1
  const zoom = frame ? fullFrameWidth(W, H) / frame.w : 1

  const save = async () => {
    if (!chosen || !frame) return
    setBusy(true)
    const r = await onSave(await canvasToFile(cropPassport(chosen, frame), 'photo.jpg'))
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
            {name ? <>{name}: </> : null}a clear front photo (face and shoulders). It is saved as a passport photo (35 × 45 mm) with a plain background (white or blue).
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <Preview label={camera ? 'Camera' : prepared ? 'Picked' : 'Now'}>
            {camera ? (
              <CameraView onCapture={(f) => { setCamera(false); pick(f) }} onCancel={() => setCamera(false)} />
            ) : prepared ? <CanvasImg canvas={prepared.original} /> : currentUrl ? <img src={currentUrl} alt="" className="size-full object-contain" /> : <span className="text-xs text-muted-foreground">No photo</span>}
          </Preview>
          <Preview label={`Passport photo${removeBg ? ` · ${background.label}` : ''}`}>
            {working ? (
              <span className="flex flex-col items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-6 animate-spin" /> Removing background…</span>
            ) : chosen && frame ? (
              <FrameView canvas={chosen} frame={frame} onFrame={setFrame} />
            ) : <span className="px-3 text-center text-xs text-muted-foreground">Choose a photo to see it here</span>}
          </Preview>
        </div>
        {chosen && frame && !working && (
          <div className="flex items-center gap-3 text-sm">
            <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground"><Move className="size-3.5" /> Drag the photo to place the face</span>
            <ZoomIn className="ml-auto size-4 shrink-0 text-muted-foreground" />
            <input
              type="range"
              aria-label="Zoom"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              disabled={busy}
              onChange={(e) => setFrame((f) => zoomFrame(W, H, f, Number(e.target.value)))}
              className="w-40 accent-primary"
            />
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={busy}
              onClick={() => setFrame(defaultFrame(prepared.original, prepared.alpha))}>Reset</Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={working || busy} onClick={() => { setCamera(false); inputRef.current?.click() }}>
              <ImagePlus className="size-4" /> {file ? 'Choose another' : 'Upload photo'}
            </Button>
            <Button type="button" variant="outline" disabled={working || busy || camera} onClick={takePhoto}>
              <Camera className="size-4" /> {file ? 'Take again' : 'Take photo'}
            </Button>
          </div>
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
          {/* no live camera (plain http): a phone opens its camera app here */}
          <input
            ref={captureRef}
            type="file"
            accept="image/*"
            capture="user"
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
      <div className="flex aspect-[7/9] items-center justify-center overflow-hidden rounded-xl border border-border bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
        {children}
      </div>
    </div>
  )
}

// the framed passport photo, drawn live; drag it to move the frame
function FrameView({ canvas, frame, onFrame }) {
  const ref = useRef(null)
  const drag = useRef(null)
  useEffect(() => { if (ref.current) drawFrame(ref.current, canvas, frame) }, [canvas, frame])
  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { px: e.clientX, py: e.clientY, frame }
  }
  const move = (e) => {
    const d = drag.current
    if (!d) return
    const k = d.frame.w / e.currentTarget.clientWidth // screen pixels → picture pixels
    onFrame(clampFrame(canvas.width, canvas.height, { ...d.frame, x: d.frame.x - (e.clientX - d.px) * k, y: d.frame.y - (e.clientY - d.py) * k }))
  }
  const up = () => { drag.current = null }
  return (
    <canvas
      ref={ref}
      width={PASSPORT_PX.w}
      height={PASSPORT_PX.h}
      className="size-full cursor-grab touch-none active:cursor-grabbing"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    />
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

// The live camera inside the preview box: a 35:45 guide over the picture, Capture takes a still
// (mirrored like a mirror for the front camera, saved the right way round), Switch = front / back
// camera on phones. The camera is switched off as soon as the box closes.
function CameraView({ onCapture, onCancel }) {
  const videoRef = useRef(null)
  const [facing, setFacing] = useState('user')
  const [error, setError] = useState(null)
  const [ready, setReady] = useState(false)
  const [many, setMany] = useState(false) // more than one camera: offer Switch

  useEffect(() => {
    let stream = null
    let alive = true
    navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
      .then((s) => {
        if (!alive) { s.getTracks().forEach((t) => t.stop()); return }
        stream = s
        const v = videoRef.current
        if (v) { v.srcObject = s; v.play().catch(() => {}) }
        navigator.mediaDevices.enumerateDevices?.().then((d) => alive && setMany(d.filter((x) => x.kind === 'videoinput').length > 1)).catch(() => {})
      })
      .catch((err) => {
        if (!alive) return
        setError(err?.name === 'NotAllowedError' ? 'The camera is blocked: allow it in the browser (camera icon in the address bar)'
          : err?.name === 'NotFoundError' ? 'No camera found on this device' : 'The camera could not be started')
      })
    return () => { alive = false; stream?.getTracks().forEach((t) => t.stop()) }
  }, [facing])

  const capture = () => {
    const v = videoRef.current
    if (!v?.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    const ctx = c.getContext('2d')
    if (facing === 'user') { ctx.translate(c.width, 0); ctx.scale(-1, 1) } // as seen on screen
    ctx.drawImage(v, 0, 0)
    c.toBlob((b) => b && onCapture(new File([b], 'camera.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.92)
  }

  if (error) {
    return (
      <span className="flex flex-col items-center gap-2 px-3 text-center text-xs text-muted-foreground">
        {error}
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={onCancel}>Close camera</Button>
      </span>
    )
  }
  return (
    <span className="relative block size-full bg-black">
      <video ref={videoRef} playsInline muted onLoadedData={() => setReady(true)}
        className={cn('size-full object-cover', facing === 'user' && '-scale-x-100')} />
      {/* passport guide: where the head and shoulders go */}
      <span className="pointer-events-none absolute inset-x-[18%] top-[10%] bottom-[22%] rounded-[50%] border-2 border-dashed border-white/70" />
      <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-black/40 p-1.5">
        <Button type="button" size="sm" className="h-7 text-xs" disabled={!ready} onClick={capture}><Camera className="size-3.5" /> Capture</Button>
        {many && <Button type="button" size="sm" variant="secondary" className="h-7 text-xs" onClick={() => { setReady(false); setError(null); setFacing((f) => (f === 'user' ? 'environment' : 'user')) }}>Switch</Button>}
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs text-white hover:text-black" onClick={onCancel}>Cancel</Button>
      </span>
    </span>
  )
}
