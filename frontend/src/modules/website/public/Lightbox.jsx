import { useEffect } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

// Gallery picture viewer: big picture, caption, previous / next (arrow keys), Esc closes.
export default function Lightbox({ photos, index, onIndex, onClose }) {
  const photo = photos[index]
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') onIndex((index + 1) % photos.length)
      if (e.key === 'ArrowLeft') onIndex((index - 1 + photos.length) % photos.length)
    }
    window.addEventListener('keydown', key)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', key)
      document.body.style.overflow = overflow
    }
  }, [index, photos.length, onIndex, onClose])
  if (!photo) return null

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0b0c24]/95" role="dialog" aria-modal="true" aria-label="Picture">
      <div className="flex items-center justify-between px-4 py-3 text-sm text-white/80">
        <span>{index + 1} / {photos.length} · {photo.album}</span>
        <button type="button" onClick={onClose} className="inline-flex size-10 items-center justify-center rounded-full hover:bg-white/10" aria-label="Close">
          <X className="size-5" />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16" onClick={onClose}>
        <img src={photo.url} alt={photo.caption ?? ''} className="max-h-full max-w-full rounded-lg object-contain shadow-2xl" onClick={(e) => e.stopPropagation()} />
        {photos.length > 1 && (
          <>
            <button type="button" onClick={(e) => { e.stopPropagation(); onIndex((index - 1 + photos.length) % photos.length) }} className="absolute left-2 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:left-4" aria-label="Previous picture">
              <ChevronLeft className="size-6" />
            </button>
            <button type="button" onClick={(e) => { e.stopPropagation(); onIndex((index + 1) % photos.length) }} className="absolute right-2 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:right-4" aria-label="Next picture">
              <ChevronRight className="size-6" />
            </button>
          </>
        )}
      </div>
      <p className="min-h-12 px-4 py-3 text-center text-sm text-white/85">{photo.caption}</p>
    </div>
  )
}
