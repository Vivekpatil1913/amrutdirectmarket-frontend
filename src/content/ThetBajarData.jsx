import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { fetchThetBajar } from '../services/thet'
import { useLanguage } from '../i18n/LanguageContext'
import { localize } from './SiteContent'

// Live Bajar Peth data for the home page (statistics, past-event stories, event highlights,
// upcoming and past events, districts, sponsors). Unlike the CMS content it is not
// cached: availability changes by the minute, so a stale copy would mislead.
const ThetContext = createContext(null)

const EMPTY = { stats: null, stories: [], highlights: [], events: [], past_events: [], past_total: 0, districts: [], sponsors: [] }

export function ThetBajarProvider({ children }) {
  const [state, setState] = useState({ data: EMPTY, status: 'loading' })

  const load = useCallback(signal =>
    fetchThetBajar(signal)
      .then(data => setState({ data: { ...EMPTY, ...data }, status: 'ready' }))
      .catch(err => {
        if (err.name !== 'AbortError') setState(s => ({ ...s, status: s.status === 'ready' ? 'ready' : 'error' }))
      }), [])

  useEffect(() => {
    const ctrl = new AbortController()
    load(ctrl.signal)
    return () => ctrl.abort()
  }, [load])

  // Re-fetched after a booking so the cards show the new stall counts.
  const value = useMemo(() => ({ ...state, reload: () => load() }), [state, load])
  return <ThetContext.Provider value={value}>{children}</ThetContext.Provider>
}

// The district filtering the events, from ?district=<code> so a filtered list
// can be linked to.
export function useDistrictFilter() {
  const { districts } = useThetBajar()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const code = params.get('district')
  return {
    district: districts.find(d => d.code === code) ?? null,
    clear: () => navigate({ pathname: '/', hash: '#upcoming-events' }, { replace: true }),
  }
}

// The data, localised for the active language.
export function useThetBajar() {
  const ctx = useContext(ThetContext)
  if (!ctx) throw new Error('useThetBajar must be used inside ThetBajarProvider')
  const { lang } = useLanguage()
  return useMemo(
    () => ({
      status: ctx.status,
      reload: ctx.reload,
      stats: ctx.data.stats,
      stories: ctx.data.stories.map(e => localize(e, lang)),
      highlights: ctx.data.highlights.map(e => localize(e, lang)),
      events: ctx.data.events.map(e => localize(e, lang)),
      pastEvents: ctx.data.past_events.map(e => localize(e, lang)),
      pastTotal: ctx.data.past_total,
      districts: ctx.data.districts.map(d => localize(d, lang)),
      sponsors: ctx.data.sponsors.map(s => localize(s, lang)),
    }),
    [ctx, lang]
  )
}
