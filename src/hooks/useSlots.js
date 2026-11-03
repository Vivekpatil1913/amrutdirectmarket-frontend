import { useCallback, useEffect, useState } from 'react'
import { fetchSlots } from '../services/thet'

// Live stall availability for one event, re-polled every `interval` ms while
// the tab is visible so the counter follows other people's bookings.
export function useSlots(eventId, { interval = 10000 } = {}) {
  const [slots, setSlots] = useState(null)
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    if (!eventId) return null
    try {
      const data = await fetchSlots(eventId)
      setSlots(data)
      setError(null)
      return data
    } catch (err) {
      setError(err)
      return null
    }
  }, [eventId])

  useEffect(() => {
    refresh()
    if (!interval) return undefined
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') refresh()
    }, interval)
    return () => window.clearInterval(timer)
  }, [refresh, interval])

  return { slots, error, refresh }
}
