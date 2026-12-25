import { useEffect, useRef, useState } from 'react'
import { Check, ImagePlus, Loader2, SwitchCamera, X, Zap, ZapOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { findPaper } from '@/lib/docScan'

const AUTO_KEY = 'scan.autoCapture'
const near = (a, b, d) => a && b && a.every((p, i) => Math.abs(p.x - b[i].x) < d && Math.abs(p.y - b[i].y) < d)

// The document camera: back camera, a live outline of the paper when it is found (smoothed,
// kept for a moment when one look misses it), one tap per page or Auto (takes the photo by
// itself once the paper is held still), flash light when the phone has one. Each shot goes to
// onShot(file, outline) and is scanned while the next page is taken; Done.
export default function ScanCamera({ count, lastUrl, scanning, full, onShot, onGallery, onDone, onCancel }) {
  const area = useRef(null)
  const videoRef = useRef(null)
  const probe = useRef(null)
  const [facing, setFacing] = useState('environment')
  const [many, setMany] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(null)
  const [box, setBox] = useState({ w: 0, h: 0 }) // the video's size on screen
  const [quad, setQuad] = useState(null) // the paper, 0..1, when found
  const [flash, setFlash] = useState(false)
  const [steady, setSteady] = useState(0) // looks in a row with the paper still
  const [auto, setAuto] = useState(() => { try { return localStorage.getItem(AUTO_KEY) === '1' } catch { return false } })
  const [torch, setTorch] = useState(null) // null = the camera has no light
  const track = useRef(null)
  const live = useRef({ quad: null, misses: 0, armed: true, steady: 0, auto: false, full: false })

  useEffect(() => {
    let stream = null
    let alive = true
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 2560 }, height: { ideal: 1920 } },
      audio: false,
    }).then((s) => {
      if (!alive) { s.getTracks().forEach((t) => t.stop()); return }
      stream = s
      const t = s.getVideoTracks()[0]
      track.current = t
      const caps = t?.getCapabilities?.() ?? {}
      setTorch(caps.torch ? false : null)
      if (caps.focusMode?.includes?.('continuous')) t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {})
      const v = videoRef.current
      if (v) { v.srcObject = s; v.play().catch(() => {}) }
      navigator.mediaDevices.enumerateDevices?.()
        .then((d) => alive && setMany(d.filter((x) => x.kind === 'videoinput').length > 1)).catch(() => {})
    }).catch((err) => {
      if (!alive) return
      setError(err?.name === 'NotAllowedError' ? 'The camera is blocked: allow it in the browser (camera icon in the address bar).'
        : err?.name === 'NotFoundError' ? 'No camera found on this device.' : 'The camera could not be started.')
    })
    return () => { alive = false; stream?.getTracks().forEach((t) => t.stop()) }
  }, [facing])

  // fit the video into the area (keeps its shape) so the outline sits exactly on it
  useEffect(() => {
    const el = area.current
    if (!el) return undefined
    const fit = () => {
      const v = videoRef.current
      if (!v?.videoWidth) return
      const k = Math.min(el.clientWidth / v.videoWidth, el.clientHeight / v.videoHeight)
      setBox({ w: Math.round(v.videoWidth * k), h: Math.round(v.videoHeight * k) })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ready])

  const shoot = () => {
    const v = videoRef.current
    if (!v?.videoWidth || full) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d').drawImage(v, 0, 0)
    setFlash(true)
    setTimeout(() => setFlash(false), 150)
    const seen = live.current.quad
    live.current.armed = false // no auto shot of this page again: wait for the next page
    c.toBlob((b) => b && onShot(new File([b], `page-${Date.now()}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }), seen), 'image/jpeg', 0.9)
  }
  const shootRef = useRef(shoot)
  useEffect(() => {
    shootRef.current = shoot
    live.current.auto = auto
    live.current.full = full
  })

  // look for the paper a few times a second
  useEffect(() => {
    if (!ready) return undefined
    const id = setInterval(() => {
      const v = videoRef.current
      if (!v?.videoWidth) return
      if (!probe.current) probe.current = document.createElement('canvas')
      const c = probe.current
      const k = 360 / Math.max(v.videoWidth, v.videoHeight)
      c.width = Math.round(v.videoWidth * k)
      c.height = Math.round(v.videoHeight * k)
      c.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, c.width, c.height)
      const found = findPaper(c, { fast: true })
      const L = live.current
      const real = found && found.some((p, i) => Math.abs(p.x - [0, 1, 1, 0][i]) > 0.01 || Math.abs(p.y - [0, 0, 1, 1][i]) > 0.01) ? found : null
      if (real) {
        // smooth small shakes; a big change = a new page in view
        const still = near(real, L.quad, 0.03)
        L.quad = still ? real.map((p, i) => ({ x: L.quad[i].x * 0.5 + p.x * 0.5, y: L.quad[i].y * 0.5 + p.y * 0.5 })) : real
        L.misses = 0
        if (!still) L.armed = true // another page (or moved): may be taken
        L.steady = still ? L.steady + 1 : 0
      } else if (L.quad && ++L.misses <= 2) {
        // keep the outline through a missed look
      } else {
        L.quad = null
        L.armed = true
        L.steady = 0
      }
      // Auto: the paper held still for about a second = take it
      if (L.auto && L.steady >= 3 && L.armed && !L.full) { L.steady = 0; shootRef.current() }
      setSteady(L.steady)
      setQuad(L.quad)
    }, 330)
    return () => clearInterval(id)
  }, [ready])

  const toggleAuto = () => setAuto((a) => {
    try { localStorage.setItem(AUTO_KEY, a ? '0' : '1') } catch { /* private mode */ }
    return !a
  })
  const toggleTorch = () => {
    const t = track.current
    if (!t || torch === null) return
    t.applyConstraints({ advanced: [{ torch: !torch }] }).then(() => setTorch(!torch)).catch(() => setTorch(null))
  }

  if (error) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
        <p>{error}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" variant="outline" onClick={onGallery}><ImagePlus className="mr-1.5 size-4" />Choose photos instead</Button>
          <Button type="button" variant="ghost" onClick={count ? onDone : onCancel}>{count ? 'Back to the pages' : 'Close'}</Button>
        </div>
      </div>
    )
  }

  const points = quad?.map((p) => `${p.x},${p.y}`).join(' ')
  return (
    <div className="flex size-full flex-col bg-black">
      <div ref={area} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <div className="relative" style={box.w ? { width: box.w, height: box.h } : undefined}>
          <video ref={videoRef} playsInline muted onLoadedMetadata={() => setReady(true)} className="block size-full" />
          {points && (
            <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
              <polygon points={points} fill={steady >= 2 ? 'rgb(16 185 129 / 0.2)' : 'rgb(14 165 233 / 0.18)'} stroke={steady >= 2 ? '#10b981' : '#0ea5e9'} strokeWidth="3" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          {flash && <div className="absolute inset-0 bg-white/70" />}
        </div>
        {!ready && <Loader2 className="absolute size-7 animate-spin text-white" />}
        <span className="absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-xs text-white">
          {full ? 'Page limit reached' : !quad ? 'Hold the page flat, in good light' : auto ? (steady >= 2 ? 'Hold still…' : 'Paper found: hold still') : 'Paper found: take the photo'}
        </span>
        <div className="absolute right-2 top-2 flex gap-1.5">
          {torch !== null && (
            <button type="button" onClick={toggleTorch} aria-pressed={torch} aria-label={torch ? 'Light off' : 'Light on'}
              className={cn('rounded-full p-2 text-white', torch ? 'bg-amber-500/80' : 'bg-black/55')}>
              {torch ? <Zap className="size-4" /> : <ZapOff className="size-4" />}
            </button>
          )}
          <button type="button" onClick={toggleAuto} aria-pressed={auto} title="Take the photo by itself when the page is held still"
            className={cn('rounded-full px-3 py-1.5 text-xs font-semibold text-white', auto ? 'bg-emerald-600/90' : 'bg-black/55')}>
            Auto {auto ? 'on' : 'off'}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 bg-black/90 px-3 py-3">
        <div className="flex w-28 items-center gap-2">
          <Button type="button" size="icon" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={onCancel} aria-label="Close the camera"><X className="size-5" /></Button>
          <Button type="button" size="icon" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={onGallery} aria-label="Choose photos from the gallery"><ImagePlus className="size-5" /></Button>
        </div>
        <button type="button" onClick={shoot} disabled={!ready || full} aria-label="Take the photo"
          className={cn('size-16 rounded-full border-4 border-white bg-white/25 transition active:scale-95 disabled:opacity-40', quad && 'bg-sky-500/60')} />
        <div className="flex w-28 items-center justify-end gap-2">
          {many && (
            <Button type="button" size="icon" variant="ghost" className="text-white hover:bg-white/10 hover:text-white" aria-label="Switch camera"
              onClick={() => { setReady(false); setQuad(null); setFacing((f) => (f === 'environment' ? 'user' : 'environment')) }}>
              <SwitchCamera className="size-5" />
            </Button>
          )}
          <button type="button" onClick={onDone} disabled={!count} aria-label={`Done: ${count} page(s)`}
            className="relative size-12 overflow-hidden rounded-lg border-2 border-white bg-white/10 disabled:opacity-40">
            {lastUrl ? <img src={lastUrl} alt="" className="size-full object-cover" /> : <Check className="m-auto size-5 text-white" />}
            {scanning && <Loader2 className="absolute inset-0 m-auto size-5 animate-spin text-white" />}
            {count > 0 && <span className="absolute -right-0 -top-0 rounded-bl bg-sky-500 px-1 text-[11px] font-semibold text-white">{count}</span>}
          </button>
        </div>
      </div>
      <p className="bg-black/90 pb-2 text-center text-[11px] text-white/70">{auto ? 'Auto: hold each page still, it is taken by itself · tap the last page when done' : 'Tap the button for each page · tap the last page when done'}</p>
    </div>
  )
}
