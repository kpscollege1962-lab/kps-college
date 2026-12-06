import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Facebook, LogIn, Mail, MapPin, Menu, Phone, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { publicSiteService } from '../services/website.service'
import { NAV_LINKS, telHref } from './siteUtils'
import './site.css'

const LOGO = '/kps-logo.png'

// The school's public website (no sign-in): header, the page, footer. The home bundle (page
// text, announcements, slideshow, campuses) is loaded once here and handed to the pages.
export default function PublicLayout() {
  const { pathname, hash } = useLocation()
  const site = useFeeQuery('public-site', () => publicSiteService())
  // the phone menu belongs to the page it was opened on: another page = closed
  const [menuFor, setMenuFor] = useState(null)
  const menuOpen = menuFor === pathname
  // signed in (looking at the website from the portal): Home keeps the website, the button goes back
  const signedIn = useSelector((state) => state.auth.isAuthenticated)
  const links = NAV_LINKS.map((l) => (signedIn && l.to === '/' ? { ...l, to: '/?view=site' } : l))
  const general = site.data?.content?.general
  const contact = site.data?.content?.contact

  // a new page starts at the top (a link to a part of a page, #..., is scrolled by that page)
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])

  return (
    <div className="kps-site flex min-h-dvh flex-col bg-white text-slate-800 antialiased">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link to={links[0].to} className="flex min-w-0 items-center gap-2.5">
            <img src={LOGO} alt="" className="size-10 shrink-0" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[15px] font-bold text-[#24275f] sm:text-base">
                <span className="hidden sm:inline">{general?.schoolName ?? 'Khyber Public School And College'}</span>
                <span className="sm:hidden">{general?.shortName || 'KPS'}</span>
              </span>
              {general?.tagline && <span className="hidden truncate text-[11px] text-slate-500 sm:block">{general.tagline}</span>}
            </span>
          </Link>

          <nav className="ml-auto hidden items-center gap-1 lg:flex" aria-label="Main">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) => cn(
                  'relative rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive ? 'text-[#3b3f98]' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )}
              >
                {({ isActive }) => (
                  <>
                    {l.label}
                    {isActive && <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-[#3b3f98]" />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <Link
            to={signedIn ? '/portal' : '/auth/login'}
            className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#3b3f98] px-3.5 py-2 text-sm font-semibold text-white shadow-sm shadow-[#3b3f98]/30 transition hover:bg-[#2f3280] lg:ml-2"
          >
            <LogIn className="size-4" /> <span>{signedIn ? 'Go to portal' : 'Portal login'}</span>
          </Link>
          <button
            type="button"
            onClick={() => setMenuFor(menuOpen ? null : pathname)}
            className="inline-flex size-10 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 lg:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        {menuOpen && (
          <nav className="border-t border-slate-200 bg-white px-4 py-2 lg:hidden" aria-label="Main">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                onClick={() => setMenuFor(null)}
                className={({ isActive }) => cn('block rounded-lg px-3 py-2.5 text-[15px] font-medium', isActive ? 'bg-[#3b3f98]/8 text-[#3b3f98]' : 'text-slate-700 hover:bg-slate-50')}
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet context={{ site: site.data, loading: site.loading, error: site.error }} />
      </main>

      <footer className="bg-[#1c1f52] text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-3">
              <img src={LOGO} alt="" className="size-12 rounded-full bg-white/95 p-1" />
              <div>
                <p className="text-lg font-bold text-white">{general?.schoolName ?? 'Khyber Public School And College'}</p>
                {general?.tagline && <p className="text-sm text-sky-300">{general.tagline}</p>}
              </div>
            </div>
            {site.data?.content?.about?.intro && <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">{site.data.content.about.intro}</p>}
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-white">Explore</p>
            <ul className="space-y-2 text-sm">
              {NAV_LINKS.slice(1).map((l) => <li key={l.to}><Link to={l.to} className="hover:text-white">{l.label}</Link></li>)}
              <li><Link to="/auth/login" className="hover:text-white">Portal login</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-white">Contact</p>
            <ul className="space-y-2.5 text-sm">
              {contact?.address && <li className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-sky-300" />{contact.address}</li>}
              {(contact?.phones ?? []).length > 0 && (
                <li className="flex gap-2">
                  <Phone className="mt-0.5 size-4 shrink-0 text-sky-300" />
                  <span className="flex flex-wrap gap-x-2">{contact.phones.map((p) => <a key={p} href={telHref(p)} className="hover:text-white">{p}</a>)}</span>
                </li>
              )}
              {contact?.email && <li className="flex gap-2"><Mail className="mt-0.5 size-4 shrink-0 text-sky-300" /><a href={`mailto:${contact.email}`} className="break-all hover:text-white">{contact.email}</a></li>}
              {contact?.facebook && <li className="flex gap-2"><Facebook className="mt-0.5 size-4 shrink-0 text-sky-300" /><a href={contact.facebook} target="_blank" rel="noopener noreferrer" className="hover:text-white">Facebook page</a></li>}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-7xl px-4 py-5 text-center text-xs text-slate-500 sm:px-6">
            © {new Date().getFullYear()} {general?.schoolName ?? 'Khyber Public School And College'}. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  )
}
