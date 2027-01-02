import { useCallback, useEffect, useState } from 'react'

// Loads `load()` whenever `key` changes (null key = nothing to load). Results are tied to the key,
// so an answer for an old key never shows under a new one. `reload()` fetches the same key again
// quietly; `setData` replaces the current answer (e.g. with what a save returned); given a function,
// it gets the current answer (several saves one after another).
export const useFeeQuery = (key, load) => {
  const [state, setState] = useState({ key: null, data: null, error: null })
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!key) return undefined
    let alive = true
    load().then((result) => {
      if (!alive) return
      setState(result.success
        ? { key, data: result.data, error: null }
        : { key, data: null, error: result.message })
    })
    return () => { alive = false }
    // `load` is a new function each render; the key says when to load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce])

  const current = state.key === key
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: Boolean(key) && !current,
    reload: useCallback(() => setNonce((n) => n + 1), []),
    setData: useCallback((data) => setState((s) => ({ ...s, data: typeof data === 'function' ? data(s.data) : data, error: null })), []),
  }
}
