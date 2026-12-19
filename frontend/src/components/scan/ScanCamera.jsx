import { useEffect, useRef, useState } from 'react'
import { Check, ImagePlus, Loader2, SwitchCamera, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { findPaper } from '@/lib/docScan'

// The document camera: back camera, a live outline of the paper when it is found, one tap per
// page (each shot goes to onShot(file) and is scanned while the next page is taken), Done.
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

  useEffect(() => {
    let stream = null
    let alive = true
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 2560 }, height: { ideal: 1920 } },
      audio: false,
    }).then((s) => {
      if (!alive) { s.getTracks().forEach((t) => t.stop()); return }
      stream = s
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

  // look for the paper a few times a second
  useEffect(() => {
    if (!ready) return undefined
    const id = setInterval(() => {
      const v = videoRef.current
      if (!v?.videoWidth) return
      if (!probe.current) probe.current = document.createElement('canvas')
      const c = probe.current
      const k = 320 / Math.max(v.videoWidth, v.videoHeight)
      c.width = Math.round(v.videoWidth * k)
      c.height = Math.round(v.videoHeight * k)
      c.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, c.width, c.height)
      setQuad(findPaper(c))
    }, 400)
    return () => clearInterval(id)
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
    c.toBlob((b) => b && onShot(new File([b], `page-${Date.now()}.jpg`, { type: 'image/jpeg' })), 'image/jpeg', 0.92)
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
              <polygon points={points} fill="rgb(14 165 233 / 0.18)" stroke="#0ea5e9" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          {flash && <div className="absolute inset-0 bg-white/70" />}
        </div>
        {!ready && <Loader2 className="absolute size-7 animate-spin text-white" />}
        <span className="absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-xs text-white">
          {full ? 'Page limit reached' : quad ? 'Paper found: take the photo' : 'Hold the page flat, in good light'}
        </span>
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
      <p className="bg-black/90 pb-2 text-center text-[11px] text-white/70">Tap the button for each page · tap the last page when done</p>
    </div>
  )
}
