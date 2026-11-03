import Icon from '../ui/Icon'
import { useCountUp } from '../../hooks/useCountUp'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import './thet.css'

function Counter({ value, label, icon, big }) {
  const { num } = useLanguage()
  const [ref, shown] = useCountUp(value)
  return (
    <li className={`tb-counter${big ? ' tb-counter--big' : ''}`} ref={ref}>
      <span className="tb-counter__icon" aria-hidden="true">
        <Icon name={icon} size={big ? 24 : 20} />
      </span>
      {/* Screen readers get the final number, not every animation frame. */}
      <span className="tb-counter__value" aria-hidden="true" data-testid={big ? 'total-events' : undefined}>
        {num(shown)}
      </span>
      <span className="sr-only">{num(value)}</span>
      <span className="tb-counter__label">{label}</span>
    </li>
  )
}

// Headline numbers under the hero; "Total events" counts up as it appears.
export default function EventsCounter() {
  const { t } = useLanguage()
  const { stats } = useThetBajar()
  if (!stats) return null
  const c = t.tbp.counter

  return (
    <section className="tb-counters" aria-label={c.events}>
      <ul className="container tb-counters__list">
        <Counter big value={stats.total_events} label={c.events} icon="calendar" />
        <Counter value={stats.live_events} label={c.live} icon="sparkle" />
        <Counter value={stats.upcoming_events} label={c.upcoming} icon="clock" />
        <Counter value={stats.districts_covered} label={c.districts} icon="mapPin" />
        <Counter value={stats.vendors} label={c.vendors} icon="store" />
      </ul>
    </section>
  )
}
