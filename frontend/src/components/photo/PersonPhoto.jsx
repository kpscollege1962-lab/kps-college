import { useState } from 'react'
import { stripNameTitle } from '@/lib/personName'
import { cn } from '@/lib/utils'

// A person's photo (students, staff …), or their initials when there is none / it does not load.
// The name title is skipped for the initials ("Mr. ALI KHAN" -> "AK").
export default function PersonPhoto({ url, name, className, rounded = 'rounded-lg' }) {
  const [failed, setFailed] = useState(null)
  const words = stripNameTitle(String(name ?? '')).split(/\s+/).filter(Boolean)
  const initials = `${words[0]?.[0] ?? ''}${words.length > 1 ? words[words.length - 1][0] : ''}`.toUpperCase() || '?'
  if (url && failed !== url) {
    return <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} className={cn('shrink-0 bg-white object-cover', rounded, className)} />
  }
  return (
    <span className={cn('flex shrink-0 select-none items-center justify-center bg-muted font-semibold text-muted-foreground', rounded, className)}>
      {initials}
    </span>
  )
}
