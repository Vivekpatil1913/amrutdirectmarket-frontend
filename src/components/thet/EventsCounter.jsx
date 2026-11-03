import { useEffect, useState } from 'react'
import Icon from '../ui/Icon'
import { useCountUp } from '../../hooks/useCountUp'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import { countVisit } from '../../services/thet'
import './thet.css'

const VISIT_KEY = 'ap_visit_counted'

function Counter({ value, label, hint, icon, testId }) {
  const { num } = useLanguage()
  const [ref, shown] = useCountUp(value)
  const fmt = n => num(Number(n).toLocaleString('en-IN'))
  return (
    <li className="tb-counter" ref={ref}>
      <span className="tb-counter__icon" aria-hidden="true">
        <Icon name={icon} size={24} />
      </span>
      {/* Screen readers get the final number, not every animation frame. */}
      <span className="tb-counter__value" aria-hidden="true" data-testid={testId}>
        {fmt(shown)}
      </span>
      <span className="sr-only">{fmt(value)}</span>
      <span className="tb-counter__label">{label}</span>
      <span className="tb-counter__hint">{hint}</span>
    </li>
  )
}

// Counts this browser session's visit once (the server limits it per
// connection) and returns the visitor total, or null until it is known.
function useVisitors(initial) {
  const [visitors, setVisitors] = useState(null)
  useEffect(() => {
    let counted = false
    try {
      counted = window.sessionStorage.getItem(VISIT_KEY) === '1'
    } catch {
      // Storage blocked: count the visit; the server's limit keeps it honest.
    }
    if (counted) return undefined
    let alive = true
    countVisit()
      .then(r => {
        if (!alive) return
        setVisitors(r.total_visitors)
        try {
          window.sessionStorage.setItem(VISIT_KEY, '1')
        } catch {
          // Not remembered; the next page load counts again, within the limit.
        }
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return visitors ?? initial ?? null
}

// Statistics: total events completed to date, total participants and total
// visitors (a counter that started at one million), counting up as they
// scroll into view.
export default function EventsCounter() {
  const { t } = useLanguage()
  const { stats } = useThetBajar()
  const visitors = useVisitors(stats?.total_visitors)
  if (!stats) return null
  const c = t.tbp.counter

  return (
    <section className="tb-counters" aria-label={c.label}>
      <ul className="container tb-counters__list">
        <Counter value={stats.total_events} label={c.events} hint={c.eventsHint} icon="calendar" testId="total-events" />
        <Counter value={stats.total_participants} label={c.participants} hint={c.participantsHint} icon="users" testId="total-participants" />
        <Counter value={Math.max(visitors ?? 0, stats.total_visitors ?? 0)} label={c.visitors} hint={c.visitorsHint} icon="globe" testId="total-visitors" />
      </ul>
    </section>
  )
}
