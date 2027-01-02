import { useState, useCallback, useRef, useEffect } from 'react'
import {
  emptyPeriodService,
  setSlotsService,
  getCampusTimetableService,
  createPeriodService,
  deletePeriodService,
  upsertSlotService,
  clearSlotService,
  updatePeriodBreaksService,
  batchUpdateTimingsService,
  swapSlotsService,
} from '../services/timetable.service'

export const useTimetable = () => {
  const [periods, setPeriods] = useState([])
  const [rows, setRows] = useState([])
  // Classes of the other running session (held back at promotion): a teacher may be busy there. Their
  // lessons come inside periods[].slots too; the grid only draws `rows`.
  const [others, setOthers] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const [saving, setSaving] = useState(false)
  const [createPeriodError, setCreatePeriodError] = useState(null)
  const [recalcError, setRecalcError] = useState(null)

  const [savingSlot, setSavingSlot] = useState(null) // { periodId, classGroupId, sectionId } | null
  const [upsertSlotError, setUpsertSlotError] = useState(null)
  const [clearSlotError, setClearSlotError] = useState(null)

  const [breaksError, setBreaksError] = useState(null)

  const [swapSlotsError, setSwapSlotsError] = useState(null)

  const [deleting, setDeleting] = useState(false)
  const [deletePeriodError, setDeletePeriodError] = useState(null)

  const campusIdRef  = useRef(null)
  const sessionIdRef = useRef(null)
  const tempIdRef    = useRef(0) // 0 = the normal timetable, else a temporary timetable (step 59)

  // Undo history: each step = the cells it changed, as they were BEFORE it
  // ({ periodId, classGroupId, sectionId, content | null }). Lessons only (not periods, times, breaks).
  const [history, setHistory] = useState([])
  const [undoing, setUndoing] = useState(false)
  const periodsRef = useRef(periods)
  useEffect(() => { periodsRef.current = periods }, [periods])
  const rowsRef = useRef(rows)
  useEffect(() => { rowsRef.current = rows }, [rows])
  const inThisSession = (s) => rowsRef.current.some((r) => r.classGroupId === s.class_group_id && r.sectionId === s.section_id)
  // A period answered by the server carries every session's lessons: this session's ones are taken from
  // it, the rest stays as it was.
  const takePeriod = (fresh) => setPeriods((prev) => prev.map((p) => (p.id !== fresh.id ? p : {
    ...fresh,
    slots: [...(p.slots ?? []).filter((s) => !inThisSession(s)), ...(fresh.slots ?? []).filter(inThisSession)],
  })))

  const contentAt = (periodId, classGroupId, sectionId) => {
    const slot = periodsRef.current.find((p) => p.id === periodId)?.slots
      ?.find((s) => s.class_group_id === classGroupId && s.section_id === sectionId)
    if (!slot || !(slot.label || slot.subject_id_1 || slot.subject_id_2 || slot.staff_id_1 || slot.staff_id_2)) return null
    return {
      label: slot.label ?? null,
      subjectId1: slot.subject_id_1 ?? null, subjectId2: slot.subject_id_2 ?? null,
      staffId1: slot.staff_id_1 ?? null, staffId2: slot.staff_id_2 ?? null,
    }
  }
  const remember = (label, cells) => {
    if (!cells.length) return
    setHistory((h) => [...h.slice(-49), {
      label,
      cells: cells.map((c) => ({ ...c, content: contentAt(c.periodId, c.classGroupId, c.sectionId) })),
    }])
  }
  // Put server answers [{ periodId, classGroupId, sectionId, slot | null }] into the grid.
  const applyCells = (list) => {
    setPeriods((prev) => prev.map((period) => {
      const mine = list.filter((c) => c.periodId === period.id)
      if (!mine.length) return period
      let slots = period.slots ?? []
      for (const c of mine) {
        slots = slots.filter((s) => !(s.class_group_id === c.classGroupId && s.section_id === c.sectionId))
        if (c.slot) slots = [...slots, c.slot]
      }
      return { ...period, slots }
    }))
  }

  // ── Full fetch (used on initial load, createPeriod, deletePeriod) ─────────────

  const fetchTimetable = useCallback(async (campusId, sessionId, tempId = tempIdRef.current) => {
    campusIdRef.current  = campusId
    sessionIdRef.current = sessionId
    tempIdRef.current    = tempId ?? 0
    setLoading(true)
    setError(null)
    setHistory([]) // a fresh load starts a fresh undo history

    const result = await getCampusTimetableService(campusId, sessionId, tempIdRef.current)

    setLoading(false)

    if (result.success) {
      setPeriods(result.data.periods)
      setRows(result.data.rows ?? [])
      setOthers(result.data.others ?? [])
    } else {
      setError(result.message)
    }
  }, [])

  // ── createPeriod — full refetch (new period column added) ─────────────────────

  const createPeriod = useCallback(async (campusId, data) => {
    setSaving(true)
    setCreatePeriodError(null)

    const result = await createPeriodService(campusId, data, tempIdRef.current)

    setSaving(false)

    if (result.success) {
      await fetchTimetable(campusIdRef.current, sessionIdRef.current)
    } else {
      const fieldErrors = result.data?.errors?.fieldErrors
      setCreatePeriodError(
        fieldErrors && Object.keys(fieldErrors).length > 0
          ? Object.values(fieldErrors).join('; ')
          : result.message
      )
    }

    return { success: result.success, message: result.message, data: result.data }
  }, [fetchTimetable])

  // ── recalculateTimings — batch save chain-calculated timings ──────────────────
  // Receives the full pre-computed array of { periodId, config, startTime, endTime }
  // for ALL periods of a given config. Saves in one request. Patches periods state
  // with returned updated timings.

  const recalculateTimings = useCallback(async (campusId, timings) => {
    setSaving(true)
    setRecalcError(null)

    const result = await batchUpdateTimingsService(campusId, { timings })

    setSaving(false)

    if (result.success) {
      const updatedTimings = result.data.timings
      setPeriods((prev) =>
        prev.map((period) => {
          const newTimings = updatedTimings.filter((t) => t.period_id === period.id)
          if (!newTimings.length) return period
          return {
            ...period,
            timings: period.timings.map((t) => {
              const updated = newTimings.find((nt) => nt.config === t.config)
              return updated ? { ...t, ...updated } : t
            }),
          }
        })
      )
    } else {
      const fieldErrors = result.data?.errors?.fieldErrors
      setRecalcError(
        fieldErrors && Object.keys(fieldErrors).length > 0
          ? Object.values(fieldErrors).join('; ')
          : result.message
      )
    }

    return { success: result.success, message: result.message }
  }, [])

  // ── updateBreaks — patch full period in local state ───────────────────────────

  const updateBreaks = useCallback(async (campusId, periodId, data) => {
    setSaving(true)
    setBreaksError(null)

    const result = await updatePeriodBreaksService(campusId, periodId, { ...data, sessionId: sessionIdRef.current })

    setSaving(false)

    if (result.success) {
      takePeriod(result.data.period)
    } else {
      const fieldErrors = result.data?.errors?.fieldErrors
      setBreaksError(
        fieldErrors && Object.keys(fieldErrors).length > 0
          ? Object.values(fieldErrors).join('; ')
          : result.message
      )
    }

    return { success: result.success, message: result.message, data: result.data }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── deletePeriod — full refetch (period column removed) ───────────────────────

  const deletePeriod = useCallback(async (campusId, periodId) => {
    setDeleting(true)
    setDeletePeriodError(null)

    const result = await deletePeriodService(campusId, periodId)

    setDeleting(false)

    if (result.success) {
      await fetchTimetable(campusIdRef.current, sessionIdRef.current)
    } else {
      setDeletePeriodError(result.message)
    }

    return { success: result.success, message: result.message }
  }, [fetchTimetable])

  // ── upsertSlot — patch local state with returned slot ────────────────────────

  const upsertSlot = useCallback(async (campusId, periodId, classGroupId, sectionId, data, { record = true } = {}) => {
    if (record) remember('Change a lesson', [{ periodId, classGroupId, sectionId }])
    setSaving(true)
    setUpsertSlotError(null)
    setSavingSlot({ periodId, classGroupId, sectionId })

    const result = await upsertSlotService(campusId, periodId, classGroupId, sectionId, data)

    setSaving(false)
    setSavingSlot(null)

    if (!result.success && record) setHistory((h) => h.slice(0, -1))
    if (result.success) {
      const updatedSlot = result.data.slot
      setPeriods((prev) =>
        prev.map((period) => {
          if (period.id !== periodId) return period
          const existingSlots = period.slots ?? []
          const slotIndex = existingSlots.findIndex(
            (s) => s.class_group_id === classGroupId && s.section_id === sectionId
          )
          let newSlots
          if (slotIndex !== -1) {
            newSlots = existingSlots.map((s, i) => (i === slotIndex ? updatedSlot : s))
          } else {
            newSlots = [...existingSlots, updatedSlot]
          }
          return { ...period, slots: newSlots }
        })
      )
    } else {
      const fieldErrors = result.data?.errors?.fieldErrors
      setUpsertSlotError(
        fieldErrors && Object.keys(fieldErrors).length > 0
          ? Object.values(fieldErrors).join('; ')
          : result.message
      )
    }

    return { success: result.success, message: result.message, data: result.data }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── clearSlot — patch local state with returned cleared slot ─────────────────

  const clearSlot = useCallback(async (campusId, periodId, classGroupId, sectionId) => {
    remember('Clear a lesson', [{ periodId, classGroupId, sectionId }])
    setSaving(true)
    setClearSlotError(null)
    setSavingSlot({ periodId, classGroupId, sectionId })

    const result = await clearSlotService(campusId, periodId, classGroupId, sectionId)

    setSaving(false)
    setSavingSlot(null)

    if (result.success) {
      // The server keeps the row when the class has a break side (only the break remains);
      // otherwise the row is gone.
      const remaining = result.data?.slot ?? null
      setPeriods((prev) =>
        prev.map((period) => {
          if (period.id !== periodId) return period
          const others = (period.slots ?? []).filter(
            (s) => !(s.class_group_id === classGroupId && s.section_id === sectionId)
          )
          return { ...period, slots: remaining ? [...others, remaining] : others }
        })
      )
    } else {
      setHistory((h) => h.slice(0, -1))
      setClearSlotError(result.message)
    }

    return { success: result.success, message: result.message, data: result.data }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── swapSlots — atomic swap (possibly cross-period), patches both slots in local state ─
  const swapSlots = useCallback(async (campusId, slotA, slotB) => {
    setSaving(true)
    setSwapSlotsError(null)
    const result = await swapSlotsService(campusId, slotA, slotB)
    setSaving(false)
    if (result.success) {
      // A shared lesson moves with all its classes: the answer lists every cell that changed.
      const list = result.data.slots ?? []
      remember('Swap', list.map(({ periodId, classGroupId, sectionId }) => ({ periodId, classGroupId, sectionId })))
      applyCells(list)
    } else {
      const fieldErrors = result.data?.errors?.fieldErrors
      setSwapSlotsError(
        fieldErrors && Object.keys(fieldErrors).length > 0
          ? Object.values(fieldErrors).join('; ')
          : result.message
      )
    }
    return { success: result.success, message: result.message, moved: result.data?.moved ?? 0 }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── emptyPeriod — remove every lesson of a column (period, times, break sides stay) ─
  const emptyPeriod = useCallback(async (campusId, periodId) => {
    const period = periodsRef.current.find((p) => p.id === periodId)
    const cells = (period?.slots ?? [])
      .filter((s) => inThisSession(s) && (s.label || s.subject_id_1 || s.subject_id_2 || s.staff_id_1 || s.staff_id_2))
      .map((s) => ({ periodId, classGroupId: s.class_group_id, sectionId: s.section_id }))
    remember('Empty a column', cells)
    setSaving(true)
    const result = await emptyPeriodService(campusId, periodId, sessionIdRef.current)
    setSaving(false)
    if (result.success) {
      takePeriod(result.data.period)
    } else {
      setHistory((h) => h.slice(0, -1))
      setDeletePeriodError(result.message)
    }
    return { success: result.success, message: result.message, removed: result.data?.removed ?? 0 }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Undo / Reset ─────────────────────────────────────────────────────────────
  const restore = async (campusId, cells) => {
    setUndoing(true)
    const result = await setSlotsService(campusId, cells)
    setUndoing(false)
    if (result.success) applyCells(result.data.slots ?? [])
    else setSwapSlotsError(result.message)
    return result
  }
  // One step back.
  const undo = useCallback(async (campusId) => {
    const last = history[history.length - 1]
    if (!last) return { success: false }
    const result = await restore(campusId, last.cells)
    if (result.success) setHistory((h) => h.slice(0, -1))
    return { success: result.success, label: last.label }
  }, [history]) // eslint-disable-line react-hooks/exhaustive-deps
  // Every lesson back as it was when the page was opened (each cell's first remembered state).
  const resetAll = useCallback(async (campusId) => {
    if (!history.length) return { success: false }
    const first = new Map()
    for (const step of history) {
      for (const c of step.cells) {
        const key = `${c.periodId}-${c.classGroupId}-${c.sectionId}`
        if (!first.has(key)) first.set(key, c)
      }
    }
    const result = await restore(campusId, [...first.values()])
    if (result.success) setHistory([])
    return { success: result.success, steps: history.length }
  }, [history]) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    periods,
    rows,
    others,
    loading,
    error,
    saving,
    createPeriodError,
    recalcError,
    breaksError,
    upsertSlotError,
    clearSlotError,
    swapSlotsError,
    savingSlot,
    deleting,
    deletePeriodError,
    fetchTimetable,
    createPeriod,
    recalculateTimings,
    updateBreaks,
    deletePeriod,
    upsertSlot,
    clearSlot,
    swapSlots,
    emptyPeriod,
    history,
    undoing,
    undo,
    resetAll,
  }
}
