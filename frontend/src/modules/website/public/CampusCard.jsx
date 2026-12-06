import { ArrowRight, Building2, MapPin, Phone } from 'lucide-react'
import { telHref } from './siteUtils'

// A campus on the website: picture (chosen in Page content) or school colours, address, phone, map.
export default function CampusCard({ campus: c }) {
  const hasDetails = Boolean(c.description || c.address || c.phone || c.mapUrl)
  return (
    <article className="group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:shadow-xl hover:shadow-[#3b3f98]/10">
      <div className="relative h-48 overflow-hidden bg-gradient-to-br from-[#3b3f98] to-sky-500">
        {c.photoUrl
          ? <img src={c.photoUrl} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
          : <Building2 aria-hidden className="absolute bottom-4 right-4 size-24 text-white/20" />}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
        <h3 className="absolute bottom-4 left-5 text-2xl font-bold text-white">{c.name}</h3>
      </div>
      {hasDetails && (
        <div className="space-y-3 p-6 text-sm text-slate-600">
          {c.description && <p className="leading-relaxed">{c.description}</p>}
          {c.address && <p className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-[#3b3f98]" />{c.address}</p>}
          {c.phone && <p className="flex gap-2"><Phone className="mt-0.5 size-4 shrink-0 text-[#3b3f98]" /><a href={telHref(c.phone)} className="hover:text-[#3b3f98]">{c.phone}</a></p>}
          {c.mapUrl && (
            <a href={c.mapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-[#3b3f98] hover:underline">
              Directions on Google Maps <ArrowRight className="size-4" />
            </a>
          )}
        </div>
      )}
    </article>
  )
}
