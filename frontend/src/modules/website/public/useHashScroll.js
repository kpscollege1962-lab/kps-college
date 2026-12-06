import { useEffect } from 'react'
import { useLocation } from 'react-router'

// Scrolls to the element named in the address (#a-12, #principal) once the page has its data.
export const useHashScroll = (ready) => {
  const { hash } = useLocation()
  useEffect(() => {
    if (!ready || !hash) return
    const el = document.getElementById(decodeURIComponent(hash.slice(1)))
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [ready, hash])
}
