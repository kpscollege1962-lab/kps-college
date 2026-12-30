import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ImageUp, PenLine, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import SignaturePad from './SignaturePad'
import { drawnSignature, photoSignature } from '../utils/signatureImage'
import { removeUserSignatureService, saveUserSignatureService, userSignatureService } from '../services/signatures.service'

// Users' profile → an account → Signature (Super Admin only, step 54): keep the signature of any
// account (a form master, the Controller, the Accountant, the Principal …): it prints on that
// person's line of the documents signed Digitally (step 66).
export default function AccountSignature({ userId }) {
  const [image, setImage] = useState(undefined) // undefined = loading
  const [mode, setMode] = useState(null) // null | 'draw' | 'photo'
  const [hasInk, setHasInk] = useState(false)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const pad = useRef(null)
  const file = useRef(null)

  useEffect(() => {
    let alive = true
    userSignatureService(userId).then((r) => { if (alive) setImage(r.success ? r.data.image ?? null : null) })
    return () => { alive = false }
  }, [userId])

  const close = () => { setMode(null); setPreview(null); setHasInk(false) }
  const run = async (fn, okText) => {
    setBusy(true)
    const r = await fn()
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    setImage(r.data.image ?? null)
    toast.success(okText)
    close()
  }
  const onPhoto = async (f) => {
    setMode('photo')
    try { setPreview(await photoSignature(f)) } catch (e) { setPreview(null); toast.error(e.message) }
  }

  return (
    <section className="space-y-2 rounded-xl border border-border p-3">
      <p className="text-sm font-semibold">Signature</p>
      <p className="text-[11px] text-muted-foreground">
        Used when this person signs DMCs / certificates, and by the Super Admin to sign for them. Documents already signed keep the signature they were signed with.
      </p>
      {!mode && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-16 w-48 items-center justify-center rounded-lg border bg-white">
            {image === undefined ? <span className="text-xs text-gray-500">…</span>
              : image ? <img src={image} alt="Signature" className="max-h-14 max-w-44 object-contain" />
                : <span className="text-xs text-gray-500">No signature</span>}
          </div>
          <Button type="button" size="xs" onClick={() => setMode('draw')}><PenLine className="mr-1 size-3" />Draw</Button>
          <Button type="button" size="xs" variant="outline" onClick={() => file.current?.click()}><ImageUp className="mr-1 size-3" />Photo</Button>
          {image && <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={() => run(() => removeUserSignatureService(userId), 'Signature removed')}><Trash2 className="mr-1 size-3" />Remove</Button>}
        </div>
      )}
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPhoto(f) }} />
      {mode === 'draw' && <SignaturePad ref={pad} color="blue" onChange={setHasInk} />}
      {mode === 'photo' && (
        <div className="flex h-24 items-center justify-center rounded-lg border bg-white">
          {preview ? <img src={preview} alt="Signature from the photo" className="max-h-20 max-w-full object-contain" /> : <span className="text-xs text-gray-500">…</span>}
        </div>
      )}
      {mode && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
          {mode === 'draw' && <Button type="button" size="xs" variant="outline" disabled={busy || !hasInk} onClick={() => pad.current?.clear()}>Clear</Button>}
          <Button type="button" size="xs" disabled={busy || (mode === 'draw' ? !hasInk : !preview)}
            onClick={() => run(() => saveUserSignatureService(userId, mode === 'draw' ? drawnSignature(pad.current.canvas) : preview), 'Signature saved')}>
            {busy ? 'Saving…' : 'Save signature'}
          </Button>
        </div>
      )}
    </section>
  )
}
