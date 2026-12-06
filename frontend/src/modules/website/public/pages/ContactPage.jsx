import { useOutletContext } from 'react-router'
import { Clock, Facebook, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import CampusCard from '../CampusCard'
import { Container, Failed, Loading, PageHeader, PageTitle, SectionTitle } from '../SiteParts'
import { telHref, waHref } from '../siteUtils'

// Campuses & contact: every campus (picture, address, phone, map) and the school office.
export default function ContactPage() {
  const { site, loading, error } = useOutletContext()
  if (loading) return <Loading />
  if (error || !site) return <Failed />
  const { general, contact } = site.content

  return (
    <>
      <PageTitle title="Campuses & contact" school={general.schoolName} />
      <PageHeader eyebrow="Visit us" title="Campuses & contact" text="Parents are always welcome at the school office." />

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {contact.phones.length > 0 && (
              <ContactCard icon={<Phone className="size-5" />} title="Call us">
                {contact.phones.map((p) => <a key={p} href={telHref(p)} className="block font-semibold text-slate-800 hover:text-[#3b3f98]">{p}</a>)}
              </ContactCard>
            )}
            {contact.whatsapp && (
              <ContactCard icon={<MessageCircle className="size-5" />} title="WhatsApp">
                <a href={waHref(contact.whatsapp)} target="_blank" rel="noopener noreferrer" className="font-semibold text-slate-800 hover:text-[#3b3f98]">{contact.whatsapp}</a>
              </ContactCard>
            )}
            {contact.email && (
              <ContactCard icon={<Mail className="size-5" />} title="Email">
                <a href={`mailto:${contact.email}`} className="break-all font-semibold text-slate-800 hover:text-[#3b3f98]">{contact.email}</a>
              </ContactCard>
            )}
            {contact.address && (
              <ContactCard icon={<MapPin className="size-5" />} title="Address">
                <p className="font-semibold text-slate-800">{contact.address}</p>
                {contact.mapUrl && <a href={contact.mapUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm font-semibold text-[#3b3f98] hover:underline">Open in Google Maps</a>}
              </ContactCard>
            )}
            {contact.officeHours && (
              <ContactCard icon={<Clock className="size-5" />} title="Office hours"><p className="font-semibold text-slate-800">{contact.officeHours}</p></ContactCard>
            )}
            {contact.facebook && (
              <ContactCard icon={<Facebook className="size-5" />} title="Facebook">
                <a href={contact.facebook} target="_blank" rel="noopener noreferrer" className="font-semibold text-slate-800 hover:text-[#3b3f98]">Follow our page</a>
              </ContactCard>
            )}
          </div>
        </Container>
      </section>

      {site.campuses.length > 0 && (
        <section className="bg-slate-50 py-16 sm:py-20">
          <Container>
            <SectionTitle eyebrow="Our campuses" title="Where to find us" />
            <div className={`grid gap-6 ${site.campuses.length > 1 ? 'md:grid-cols-2' : 'max-w-xl'}`}>
              {site.campuses.map((c) => <CampusCard key={c.id} campus={c} />)}
            </div>
          </Container>
        </section>
      )}
    </>
  )
}

function ContactCard({ icon, title, children }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <span className="flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#3b3f98] to-sky-500 text-white">{icon}</span>
      <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
      <div className="mt-1 space-y-1 text-[15px]">{children}</div>
    </div>
  )
}
