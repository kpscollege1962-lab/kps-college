import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ImageUp, PenLine, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import SignaturePad from './SignaturePad'
import { drawnSignature, photoSignature } from '../utils/signatureImage'
import { mySignatureService, removeMySignatureService, saveMySignatureService } from '../services/signatures.service'

// Settings → My signature (step 52): for the form masters, the Controller of Examinations, the
// Accountant and the Campus Admin (Principal). Printed by itself on the documents their campus signs
// Digitally (Campus settings → Signatures, step 66), on nothing else.
export default function MySignatureCard() {
  const [state, setState] = useState(null) // { image, isSigner }
  const [mode, setMode] = useState(null) // null | 'draw' | 'photo'
  const [color, setColor] = useState('blue')
  const [hasInk, setHasInk] = useState(false)
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const pad = useRef(null)
  const file = useRef(null)

  useEffect(() => {
    let alive = true
    mySignatureService().then((r) => { if (alive && r.success) setState(r.data) })
    return () => { alive = false }
  }, [])

  if (!state || (!state.isSigner && !state.image)) return null

  const close = () => { setMode(null); setPreview(null); setError(null); setHasInk(false) }
  const save = async (image) => {
    if (!image) { setError('Sign in the box first'); return }
    setBusy(true)
    const r = await saveMySignatureService(image)
    setBusy(false)
    if (!r.success) { setError(r.message); return }
    setState(r.data)
    toast.success('Signature saved')
    close()
  }
  const remove = async () => {
    setBusy(true)
    const r = await removeMySignatureService()
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    setState(r.data)
    toast.success('Signature removed: your line prints empty from now on')
  }
  const onPhoto = async (f) => {
    setError(null)
    setMode('photo')
    try {
      setPreview(await photoSignature(f))
    } catch (e) {
      setPreview(null)
      setError(e.message)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><PenLine className="size-4" />My signature</CardTitle>
        <CardDescription>
          Printed by itself on your line of the documents your campus signs digitally (DMCs, certificates, exam office or fee papers: Campus settings → Signatures), and on nothing else. Every print uses the signature saved here, so a change shows on the next print.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!mode && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-24 w-72 items-center justify-center rounded-lg border bg-white">
              {state.image ? <img src={state.image} alt="My signature" className="max-h-20 max-w-64 object-contain" /> : <span className="text-xs text-gray-500">No signature yet</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => setMode('draw')}><PenLine className="mr-1 size-3.5" />Draw</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => file.current?.click()}><ImageUp className="mr-1 size-3.5" />Photo of my signature</Button>
              {state.image && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={remove}><Trash2 className="mr-1 size-3.5" />Remove</Button>}
            </div>
          </div>
        )}
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPhoto(f) }} />

        {mode === 'draw' && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Sign in the box. Ink:</span>
              {['blue', 'black'].map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)}
                  className={cn('rounded-full border px-2 py-0.5', color === c && 'border-primary bg-primary/10 text-foreground')}>{c === 'blue' ? 'Blue' : 'Black'}</button>
              ))}
            </div>
            <SignaturePad ref={pad} color={color} onChange={setHasInk} />
          </div>
        )}
        {mode === 'photo' && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Sign on plain white paper with a dark pen, then take or choose a clear photo. The paper is removed; only the ink is kept.</p>
            <div className="flex h-28 items-center justify-center rounded-lg border bg-white">
              {preview ? <img src={preview} alt="Signature from the photo" className="max-h-24 max-w-full object-contain" /> : <span className="text-xs text-gray-500">…</span>}
            </div>
          </div>
        )}
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        {mode && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
            {mode === 'draw' && <Button type="button" size="sm" variant="outline" disabled={busy || !hasInk} onClick={() => pad.current?.clear()}>Clear</Button>}
            {mode === 'photo' && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => file.current?.click()}>Another photo</Button>}
            <Button type="button" size="sm" disabled={busy || (mode === 'draw' ? !hasInk : !preview)}
              onClick={() => save(mode === 'draw' ? drawnSignature(pad.current.canvas) : preview)}>
              {busy ? 'Saving…' : 'Save signature'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
