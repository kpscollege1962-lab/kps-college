import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ImageUp, Stamp, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { photoSignature } from '../utils/signatureImage'
import { removeStampService, saveStampService, stampService } from '../services/signatures.service'

// Settings → Campus settings → School stamp (step 53; Super Admin only). Printed next to the
// Principal's signature on the DMCs and certificates the Principal signs from now on; documents
// already signed keep the stamp they were signed with.
export default function CampusStampCard({ campusId }) {
  const file = useRef(null)
  const [stamp, setStamp] = useState(undefined) // undefined = loading, null = none
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    stampService(campusId).then((r) => {
      if (!alive) return
      if (r.success) setStamp(r.data.image ?? null)
      else { setStamp(null); setError(r.message) }
    })
    return () => { alive = false }
  }, [campusId])

  const pick = async (f) => {
    setError(null)
    try {
      setPreview(await photoSignature(f, { keepColour: true }))
    } catch (e) {
      setPreview(null)
      setError(e.message)
    }
  }
  const run = async (fn, okText) => {
    setBusy(true)
    const r = await fn()
    setBusy(false)
    if (!r.success) { setError(r.message); return }
    setStamp(r.data.image ?? null)
    setPreview(null)
    setError(null)
    toast.success(okText)
  }

  const shown = preview ?? stamp
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-6">
      <div>
        <p className="flex items-center gap-2 font-semibold"><Stamp className="size-4" />School stamp</p>
        <p className="text-xs text-muted-foreground">
          Printed next to the Principal&apos;s signature (the Campus Admin signs as Principal) on the DMCs and certificates signed digitally. Stamp on plain white paper and choose a clear photo: the paper is removed, the stamp keeps its colour. Changing it later never changes documents already signed.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex size-28 items-center justify-center rounded-lg border bg-white">
          {stamp === undefined ? <span className="text-xs text-gray-500">…</span>
            : shown ? <img src={shown} alt="School stamp" className="max-h-24 max-w-24 object-contain" />
              : <span className="text-xs text-gray-500">No stamp yet</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {preview ? (
            <>
              <Button type="button" size="sm" disabled={busy} onClick={() => run(() => saveStampService(campusId, preview), 'Stamp saved')}>{busy ? 'Saving…' : 'Save stamp'}</Button>
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setPreview(null)}>Cancel</Button>
            </>
          ) : (
            <>
              <Button type="button" size="sm" variant="outline" disabled={stamp === undefined} onClick={() => file.current?.click()}>
                <ImageUp className="mr-1 size-3.5" />{stamp ? 'Change stamp' : 'Photo of the stamp'}
              </Button>
              {stamp && (
                <Button type="button" size="sm" variant="ghost" disabled={busy}
                  onClick={() => run(() => removeStampService(campusId), 'Stamp removed (documents already signed keep it)')}>
                  <Trash2 className="mr-1 size-3.5" />Remove
                </Button>
              )}
            </>
          )}
        </div>
      </div>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pick(f) }} />
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    </div>
  )
}
