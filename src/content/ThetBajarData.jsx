import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { fetchThetBajar } from '../services/thet'
import { useLanguage } from '../i18n/LanguageContext'
import { localize } from './SiteContent'

// Live Thet Bajar Peth data for the home page (events, counts, districts,
// sponsors). Unlike the CMS content it is not cached: availability changes
// by the minute, so a stale copy would mislead.
const ThetContext = createContext(null)

const EMPTY = { stats: null, events: [], districts: [], sponsors: [] }

export function ThetBajarProvider({ children }) {
  const [state, setState] = useState({ data: EMPTY, status: 'loading' })

  useEffect(() => {
    const ctrl = new AbortController()
    fetchThetBajar(ctrl.signal)
      .then(data => setState({ data: { ...EMPTY, ...data }, status: 'ready' }))
      .catch(err => {
        if (err.name !== 'AbortError') setState(s => ({ ...s, status: 'error' }))
      })
    return () => ctrl.abort()
  }, [])

  return <ThetContext.Provider value={state}>{children}</ThetContext.Provider>
}

// The data, localised for the active language.
export function useThetBajar() {
  const ctx = useContext(ThetContext)
  if (!ctx) throw new Error('useThetBajar must be used inside ThetBajarProvider')
  const { lang } = useLanguage()
  return useMemo(
    () => ({
      status: ctx.status,
      stats: ctx.data.stats,
      events: ctx.data.events.map(e => localize(e, lang)),
      districts: ctx.data.districts.map(d => localize(d, lang)),
      sponsors: ctx.data.sponsors.map(s => localize(s, lang)),
    }),
    [ctx, lang]
  )
}
