import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAbility } from '@casl/react'
import { toast } from 'sonner'
import { Eye, EyeOff, ImagePlus, Images, Pencil, Star, Trash2 } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import GalleryUploadDialog from '../components/GalleryUploadDialog'
import { deletePhotoService, galleryService, renameAlbumService, updatePhotoService } from '../services/website.service'

const ALL = 'all'
const STARRED = '__slideshow'

// Portal → Website → Gallery (Super Admin, School Admin): albums of pictures for the website;
// a star = also in the home page slideshow; hidden pictures stay here but not on the website.
export default function WebsiteGalleryPage() {
  const ability = useAbility(AbilityContext)
  const canEdit = ability.can('update', 'WebsiteGallery')
  const [params, setParams] = useSearchParams()
  const q = useFeeQuery('web-gallery', () => galleryService())
  const [upload, setUpload] = useState(false)
  const [edit, setEdit] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [rename, setRename] = useState(null)

  if (q.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  const { photos, campuses } = q.data
  const albums = [...new Map(photos.map((p) => [p.album, 0])).keys()]
  const albumCount = (a) => photos.filter((p) => p.album === a).length
  const starred = photos.filter((p) => p.isFeatured).length
  const view = params.get('album') === STARRED || albums.includes(params.get('album')) ? params.get('album') : ALL
  const shown = view === ALL ? photos : view === STARRED ? photos.filter((p) => p.isFeatured) : photos.filter((p) => p.album === view)
  const pick = (v) => {
    const next = new URLSearchParams(params)
    if (v === ALL) next.delete('album'); else next.set('album', v)
    setParams(next, { replace: true })
  }
  const patch = async (p, body, msg) => {
    const r = await updatePhotoService(p.id, body)
    if (!r.success) { toast.error(r.message); return }
    if (msg) toast.success(msg)
    q.reload()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          <Chip active={view === ALL} onClick={() => pick(ALL)}>All pictures <span className="opacity-70">{photos.length}</span></Chip>
          <Chip active={view === STARRED} onClick={() => pick(STARRED)}><Star className="size-3" /> Home slideshow <span className="opacity-70">{starred}</span></Chip>
          {albums.map((a) => <Chip key={a} active={view === a} onClick={() => pick(a)}>{a} <span className="opacity-70">{albumCount(a)}</span></Chip>)}
        </div>
        <div className="ml-auto flex gap-2">
          {canEdit && view !== ALL && view !== STARRED && <Button variant="outline" size="sm" onClick={() => setRename({ from: view, to: view })}><Pencil className="size-3.5" /> Rename album</Button>}
          {ability.can('create', 'WebsiteGallery') && <Button onClick={() => setUpload(true)}><ImagePlus className="size-4" /> Add pictures</Button>}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-14 text-center text-sm text-muted-foreground">
          <Images className="size-8 opacity-40" />
          {photos.length ? 'No pictures here.' : 'No pictures yet. Add pictures of events, sports and the campuses: they appear on the website’s Gallery page.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {shown.map((p) => (
            <div key={p.id} className={cn('group overflow-hidden rounded-xl border bg-card', p.isPublished ? 'border-border' : 'border-dashed border-amber-400')}>
              <div className="relative aspect-[4/3] bg-muted">
                <img src={p.url} alt={p.caption ?? ''} loading="lazy" className={cn('h-full w-full object-cover', !p.isPublished && 'opacity-50')} />
                <div className="absolute left-2 top-2 flex gap-1">
                  {p.isFeatured && <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-semibold text-[#0b0b0b]"><Star className="size-3 fill-current" />Slideshow</span>}
                  {!p.isPublished && <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">Hidden</span>}
                </div>
                {canEdit && (
                  <div className="absolute right-2 top-2 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    <TileButton title={p.isFeatured ? 'Take out of the home slideshow' : 'Show in the home slideshow'} onClick={() => patch(p, { isFeatured: !p.isFeatured }, p.isFeatured ? 'Taken out of the slideshow' : 'Added to the slideshow')}>
                      <Star className={cn('size-3.5', p.isFeatured && 'fill-current text-amber-500')} />
                    </TileButton>
                    <TileButton title={p.isPublished ? 'Hide from the website' : 'Show on the website'} onClick={() => patch(p, { isPublished: !p.isPublished }, p.isPublished ? 'Hidden from the website' : 'Shown on the website')}>
                      {p.isPublished ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </TileButton>
                    <TileButton title="Edit" onClick={() => setEdit(p)}><Pencil className="size-3.5" /></TileButton>
                    {ability.can('delete', 'WebsiteGallery') && <TileButton title="Remove" onClick={() => setConfirm(p)}><Trash2 className="size-3.5" /></TileButton>}
                  </div>
                )}
              </div>
              <div className="px-3 py-2">
                <p className="truncate text-sm font-medium">{p.caption || <span className="text-muted-foreground">No caption</span>}</p>
                <p className="truncate text-xs text-muted-foreground">{p.album}{p.campusName ? ` · ${p.campusName}` : ''}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {upload && (
        <GalleryUploadDialog
          open
          onOpenChange={setUpload}
          albums={albums}
          campuses={campuses}
          defaultAlbum={view !== ALL && view !== STARRED ? view : ''}
          onDone={(a) => { pick(a); q.reload() }}
        />
      )}
      {edit && <EditPhotoDialog key={edit.id} photo={edit} albums={albums} campuses={campuses} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); q.reload() }} />}

      <Dialog open={Boolean(rename)} onOpenChange={(v) => !v && setRename(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Rename album</DialogTitle></DialogHeader>
          <Input value={rename?.to ?? ''} maxLength={80} onChange={(e) => setRename((r) => ({ ...r, to: e.target.value }))} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRename(null)}>Cancel</Button>
            <Button
              disabled={!rename?.to?.trim()}
              onClick={async () => {
                const r = await renameAlbumService({ from: rename.from, to: rename.to.trim() })
                if (!r.success) { toast.error(r.message); return }
                toast.success('Album renamed')
                const to = rename.to.trim()
                setRename(null)
                pick(to)
                q.reload()
              }}
            >
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(confirm)} onOpenChange={(v) => !v && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this picture?</AlertDialogTitle>
            <AlertDialogDescription>The picture is deleted from the website and the computer. To keep it, hide it instead.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                const r = await deletePhotoService(confirm.id)
                if (!r.success) { toast.error(r.message); return }
                toast.success('Picture removed')
                setConfirm(null)
                q.reload()
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium', active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground')}
    >
      {children}
    </button>
  )
}

function TileButton({ title, onClick, children }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} className="inline-flex size-7 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow hover:bg-white">
      {children}
    </button>
  )
}

function EditPhotoDialog({ photo, albums, campuses, onClose, onSaved }) {
  const [form, setForm] = useState({ caption: photo.caption ?? '', album: photo.album, campusId: photo.campusId ? String(photo.campusId) : ALL, sortOrder: String(photo.sortOrder ?? 0) })
  const [busy, setBusy] = useState(false)
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const save = async () => {
    setBusy(true)
    const r = await updatePhotoService(photo.id, {
      caption: form.caption.trim() || null,
      album: form.album.trim() || 'General',
      campusId: form.campusId === ALL ? null : Number(form.campusId),
      sortOrder: Number(form.sortOrder) || 0,
    })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Picture saved')
    onSaved()
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Edit picture</DialogTitle></DialogHeader>
        <img src={photo.url} alt="" className="max-h-48 w-full rounded-lg object-cover" />
        <div className="space-y-3">
          <div className="flex flex-col gap-1.5"><Label htmlFor="e-cap">Caption</Label><Input id="e-cap" value={form.caption} maxLength={200} onChange={(e) => set({ caption: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="e-album">Album</Label>
              <Input id="e-album" list="e-albums" value={form.album} maxLength={80} onChange={(e) => set({ album: e.target.value })} />
              <datalist id="e-albums">{albums.map((a) => <option key={a} value={a} />)}</datalist>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Campus</Label>
              <Select value={form.campusId} onValueChange={(v) => set({ campusId: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === ALL ? 'Whole school' : campuses.find((c) => String(c.id) === v)?.name)}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Whole school</SelectItem>
                  {campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="e-order">Order in the album <span className="font-normal text-muted-foreground">(smaller first)</span></Label>
            <Input id="e-order" type="number" className="w-32" value={form.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
