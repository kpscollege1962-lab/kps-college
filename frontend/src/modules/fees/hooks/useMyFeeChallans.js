import { useState, useCallback } from 'react'
import { listMyFeeChallansService } from '../services/myFees.service'

export const useMyFeeChallans = () => {
  const [challans, setChallans] = useState([])
  const [settings, setSettings] = useState(null) // for printing a challan (campus, late fine, banks)
  const [campusId, setCampusId] = useState(null)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState(null)

  const fetchMyChallans = useCallback(async () => {
    setLoading(true)
    setError(null)
    const result = await listMyFeeChallansService()
    setLoading(false)
    if (result.success) { setChallans(result.data.data); setSettings(result.data.settings ?? null); setCampusId(result.data.campusId ?? null) }
    else setError(result.message)
  }, [])

  return { challans, settings, campusId, loading, error, fetchMyChallans }
}