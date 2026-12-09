import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { listCampusesService } from '@/modules/assignments/services/assignments.service'

// Which campus a page works on.
//   Campus accounts (Campus Admin, Teacher...): always their own campus, no choice.
//   Global accounts (Super Admin, School Admin): the page's campus filter (CampusFilter). The
//   choice is in the URL (?campus=<id>|all) and remembered in this browser, so the next page opens
//   on the same campus. "Both campuses" (all) only on pages that show both together (allowAll);
//   saving always happens on ONE campus (a page in "Both campuses" asks for one first).
// -> { campusId (number | null when all), value (number | 'all' | null), isAll, canPick, campuses,
//      allowAll, setCampus(value, { reset }), campusName(id) }

const LAST = 'portal.campus' // last choice: id or 'all'
const LAST_ONE = 'portal.campusOne' // last single campus
const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }

// the campus list, loaded once per page load and shared by every page
let cached = null
let pending = null
const loadCampuses = () => {
  if (!pending) {
    pending = listCampusesService().then((r) => {
      const payload = r.success ? r.data : null
      const list = Array.isArray(payload) ? payload : (payload?.data ?? payload?.campuses ?? [])
      if (r.success) cached = list
      else pending = null // try again next time
      return list
    })
  }
  return pending
}
// a page that keeps its campus elsewhere (e.g. in the path) remembers it for the next page
export const rememberCampus = (v) => {
  if (!v) return
  write(LAST, String(v))
  if (v !== 'all') write(LAST_ONE, String(v))
}

// a campus was added / renamed (Campus settings): load the list again
export const refreshCampusList = () => { cached = null; pending = null }

const EMPTY = []
export const useCampusList = (enabled = true) => {
  const [list, setList] = useState(cached ?? EMPTY)
  useEffect(() => {
    if (!enabled || cached) return undefined
    let alive = true
    loadCampuses().then((l) => { if (alive) setList(l) })
    return () => { alive = false }
  }, [enabled])
  return enabled ? (cached ?? list) : EMPTY
}

export const useCampusScope = ({ allowAll = false, defaultAll = false } = {}) => {
  const { activeRole } = useRoleContext()
  const [params, setParams] = useSearchParams()
  const canPick = activeRole?.layer === 'global'
  const campuses = useCampusList(canPick)
  // a campus that came in the URL (e.g. a link to the other campus's record) is remembered too
  const urlCampus = params.get('campus')
  useEffect(() => {
    if (!canPick || !urlCampus) return
    if (urlCampus === 'all') { if (allowAll) write(LAST, 'all') } else if (Number(urlCampus)) {
      write(LAST, urlCampus)
      write(LAST_ONE, urlCampus)
    }
  }, [canPick, urlCampus, allowAll])

  if (!canPick) {
    const own = activeRole?.campusId ?? null
    return {
      campusId: own, value: own, isAll: false, canPick: false, campuses: EMPTY, allowAll: false,
      setCampus: () => {}, campusName: () => activeRole?.campusName ?? '',
    }
  }

  // a stored value is used only when it still makes sense here
  const valid = (v) => {
    if (!v) return null
    if (v === 'all') return allowAll ? 'all' : null
    const id = Number(v)
    if (!id) return null
    return !campuses.length || campuses.some((c) => c.id === id) ? id : null
  }
  const fromUrl = valid(params.get('campus'))
  const value = fromUrl ?? valid(read(LAST)) ?? valid(read(LAST_ONE))
    ?? (allowAll && defaultAll ? 'all' : campuses[0]?.id ?? null)

  // reset: start the page afresh (its other filters belong to the old campus)
  const setCampus = (v, { reset = false } = {}) => {
    const next = reset ? new URLSearchParams() : new URLSearchParams(params)
    next.set('campus', String(v))
    write(LAST, String(v))
    if (v !== 'all') write(LAST_ONE, String(v))
    setParams(next, { replace: !reset })
  }

  return {
    campusId: value === 'all' ? null : value,
    value,
    isAll: value === 'all',
    canPick: true,
    campuses,
    allowAll,
    setCampus,
    campusName: (id) => campuses.find((c) => c.id === Number(id))?.name ?? '',
  }
}
