import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ImagePlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { addPhotosService } from '../services/website.service'

const MAX_FILES = 20
const MAX_BYTES = 8 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const ALL = 'all'

// Add pictures to the website gallery: up to 20 at a time into one album (new or existing).
export default function GalleryUploadDialog({ open, onOpenChange, albums, campuses, defaultAlbum, onDone }) {
  const [files, setFiles] = useState([])
  const [album, setAlbum] = useState(defaultAlbum ?? '')
  const [caption, setCaption] = useState('')
  const [campusId, setCampusId] = useState(ALL)
  const [featured, setFeatured] = useState(false)
  const [busy, setBusy] = useState(false)
  const previews = useMemo(() => files.map((f) => ({ f, url: URL.createObjectURL(f) })), [files])
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews])

  const add = (list) => {
    const picked = [...list]
    const bad = picked.filter((f) => !TYPES.includes(f.type))
    const big = picked.filter((f) => TYPES.includes(f.type) && f.size > MAX_BYTES)
    if (bad.length) toast.error(`${bad.length} file(s) skipped: only JPG, PNG or WebP pictures`)
    if (big.length) toast.error(`${big.length} picture(s) skipped: each must be under 8 MB`)
    const ok = picked.filter((f) => TYPES.includes(f.type) && f.size <= MAX_BYTES)
    setFiles((cur) => {
      const next = [...cur, ...ok]
      if (next.length > MAX_FILES) toast.error(`Up to ${MAX_FILES} pictures at a time`)
      return next.slice(0, MAX_FILES)
    })
  }

  const upload = async () => {
    if (!files.length) { toast.error('Choose one or more pictures'); return }
    setBusy(true)
    const r = await addPhotosService({ files, album: album.trim() || 'General', caption: caption.trim(), campusId: campusId === ALL ? null : Number(campusId), isFeatured: featured })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(`${r.data.added} picture(s) added`)
    onDone?.(album.trim() || 'General')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add pictures</DialogTitle>
          <DialogDescription>JPG, PNG or WebP, up to 8 MB each, {MAX_FILES} at a time. They appear on the website&apos;s Gallery page.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
          <label
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border p-6 text-center text-sm text-muted-foreground hover:border-primary/50 hover:bg-primary/5"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files) }}
          >
            <ImagePlus className="size-8 text-primary" />
            <span><span className="font-medium text-foreground">Choose pictures</span> or drop them here</span>
            <input type="file" accept={TYPES.join(',')} multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = '' }} />
          </label>
          {previews.length > 0 && (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {previews.map((p, i) => (
                <div key={p.url} className="group relative aspect-square overflow-hidden rounded-lg bg-muted">
                  <img src={p.url} alt="" className="h-full w-full object-cover" />
                  <button type="button" onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white" aria-label="Remove">
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="g-album">Album</Label>
              <Input id="g-album" list="g-albums" value={album} maxLength={80} placeholder="e.g. Annual Day 2026" onChange={(e) => setAlbum(e.target.value)} />
              <datalist id="g-albums">{albums.map((a) => <option key={a} value={a} />)}</datalist>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Campus</Label>
              <Select value={campusId} onValueChange={setCampusId}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === ALL ? 'Whole school' : campuses.find((c) => String(c.id) === v)?.name)}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Whole school</SelectItem>
                  {campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="g-caption">Caption <span className="font-normal text-muted-foreground">(optional, for all of these pictures)</span></Label>
            <Input id="g-caption" value={caption} maxLength={200} onChange={(e) => setCaption(e.target.value)} />
          </div>
          <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 text-sm">
            <Checkbox checked={featured} onCheckedChange={(v) => setFeatured(Boolean(v))} className="mt-0.5" />
            <span><span className="font-medium">Show in the home page slideshow</span><span className="block text-xs text-muted-foreground">Wide (landscape) pictures look best there.</span></span>
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy || !files.length} onClick={upload}>{busy ? 'Uploading…' : `Add ${files.length || ''} picture${files.length === 1 ? '' : 's'}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
