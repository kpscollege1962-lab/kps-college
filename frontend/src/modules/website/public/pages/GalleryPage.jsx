import { useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { Images } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { publicGalleryService } from '../../services/website.service'
import Lightbox from '../Lightbox'
import { Container, Failed, Loading, PageHeader, PageTitle } from '../SiteParts'
import { hideTileOnError } from '../siteUtils'

// Gallery: album chips (newest album first) and the pictures; a click opens the viewer.
// The chosen album is in the address (?album=...).
export default function GalleryPage() {
  const { site } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const q = useFeeQuery('public-gallery', () => publicGalleryService())
  const [open, setOpen] = useState(null)
  if (q.loading) return <Loading />
  if (q.error || !q.data) return <Failed />
  const { albums, photos } = q.data
  const album = albums.some((a) => a.name === params.get('album')) ? params.get('album') : null
  const shown = album ? photos.filter((p) => p.album === album) : photos
  const pick = (name) => {
    const next = new URLSearchParams(params)
    if (name) next.set('album', name); else next.delete('album')
    setParams(next, { replace: true })
  }

  return (
    <>
      <PageTitle title={album ? `${album} · Gallery` : 'Gallery'} school={site?.content?.general?.schoolName} />
      <PageHeader eyebrow="Gallery" title="Life at school" text="Events, celebrations, sports and everyday moments." />
      <section className="py-12 sm:py-16">
        <Container>
          {photos.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center text-slate-500">
              <Images className="size-10 text-slate-300" />
              Pictures will be added here soon.
            </div>
          ) : (
            <>
              {albums.length > 1 && (
                <div className="mb-8 flex flex-wrap gap-2">
                  <Chip active={!album} onClick={() => pick(null)}>All pictures <span className="opacity-60">{photos.length}</span></Chip>
                  {albums.map((a) => <Chip key={a.name} active={album === a.name} onClick={() => pick(a.name)}>{a.name} <span className="opacity-60">{a.count}</span></Chip>)}
                </div>
              )}
              <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
                {shown.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    data-tile
                    onClick={() => setOpen(i)}
                    className="group relative mb-3 block w-full overflow-hidden rounded-2xl bg-slate-100 text-left [break-inside:avoid]"
                  >
                    <img src={p.url} alt={p.caption ?? ''} loading="lazy" onError={hideTileOnError} className="w-full transition duration-500 group-hover:scale-105" />
                    {(p.caption || !album) && (
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                        {p.caption || p.album}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}
        </Container>
      </section>
      {open != null && <Lightbox photos={shown} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </>
  )
}

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full px-4 py-2 text-sm font-medium transition',
        active ? 'bg-[#3b3f98] text-white shadow-md shadow-[#3b3f98]/25' : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
      )}
    >
      {children}
    </button>
  )
}
