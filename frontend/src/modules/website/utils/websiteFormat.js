// Labels for Portal → Website.

// An announcement's state on the website today.
export const announcementState = (a, today) => {
  if (!a.isPublished) return 'hidden'
  if (a.startsOn > today) return 'scheduled'
  if (a.endsOn && a.endsOn < today) return 'ended'
  return 'live'
}

export const STATE = {
  live: { label: 'On the website', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  scheduled: { label: 'Scheduled', className: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  ended: { label: 'Ended', className: 'bg-muted text-muted-foreground' },
  hidden: { label: 'Hidden', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
}

// Pages of the website an announcement can point to (or any https:// address).
export const SITE_PAGES = [
  { value: '/admissions', label: 'Admissions page' },
  { value: '/gallery', label: 'Gallery page' },
  { value: '/contact', label: 'Campuses & contact page' },
  { value: '/about', label: 'About page' },
]

export const todayIso = () => {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// "one per line" boxes ↔ lists
export const linesToList = (text) => String(text ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
export const listToLines = (list) => (list ?? []).join('\n')
