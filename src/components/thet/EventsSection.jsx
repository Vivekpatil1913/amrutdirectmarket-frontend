import { Link } from 'react-router-dom'
import Icon from '../ui/Icon'
import { mediaUrl } from '../../services/config'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import { fmtDateRange, publicAvailability } from './format'
import './thet.css'

export function EventCard({ event }) {
  const { t, num, lang } = useLanguage()
  const ui = t.tbp.events
  const { available, total } = publicAvailability(event.quotas)
  const full = total > 0 && available === 0
  const pct = total ? Math.round(((total - available) / total) * 100) : 0

  return (
    <article className="tb-event" data-reveal>
      <div className="tb-event__media">
        {event.cover_url ? <img src={mediaUrl(event.cover_url)} alt="" loading="lazy" /> : <span className="tb-event__placeholder" aria-hidden="true"><Icon name="store" size={34} /></span>}
        <span className={`tb-pill tb-pill--${event.phase}`}>{event.phase === 'live' ? ui.live : ui.upcoming}</span>
      </div>
      <div className="tb-event__body">
        <h3 className="tb-event__title">{event.title}</h3>
        <p className="tb-event__meta">
          <Icon name="calendar" size={16} /> {fmtDateRange(event.start_date, event.end_date, lang)}
        </p>
        <p className="tb-event__meta">
          <Icon name="mapPin" size={16} /> {[event.venue, event.district_name].filter(Boolean).join(', ')}
        </p>
        {total > 0 && (
          <div className="tb-event__slots">
            <div className="tb-meter" role="img" aria-label={full ? ui.full : ui.stallsLeft(available)}>
              <span style={{ width: `${pct}%` }} />
            </div>
            <span className={full ? 'tb-full' : 'tb-left'}>{full ? ui.full : ui.stallsLeft(num(available))}</span>
          </div>
        )}
        {event.bookable ? (
          <Link to={`/book/${event.id}`} className={`btn ${full ? 'btn--ghost' : 'btn--primary'} tb-event__cta`}>
            <Icon name="store" size={18} />
            {full ? ui.waitlist : ui.book}
          </Link>
        ) : (
          <span className="tb-event__closed">{ui.closed}</span>
        )}
      </div>
    </article>
  )
}

// Live & upcoming events with the "Book a Stall" call to action. When a
// district is picked on the map, only its events are listed.
export default function EventsSection({ district, onClearDistrict }) {
  const { t } = useLanguage()
  const { events, status } = useThetBajar()
  const ui = t.tbp.events
  const shown = district ? events.filter(e => e.district_id === district.id) : events

  if (status === 'error') return null

  return (
    <section id="events" className="section tb-events" aria-labelledby="events-title">
      <div className="container">
        <header className="section__head section__head--split" data-reveal>
          <div>
            <p className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              {ui.badge}
            </p>
            <h2 id="events-title" className="section__title">
              {district ? ui.filtered(district.name) : ui.title}
            </h2>
          </div>
          <p className="section__lead">{ui.lead}</p>
        </header>

        {district && (
          <button type="button" className="btn btn--ghost btn--sm tb-events__clear" onClick={onClearDistrict}>
            <Icon name="close" size={16} /> {ui.clear}
          </button>
        )}

        {shown.length === 0 ? (
          status === 'ready' && <p className="tb-empty">{district ? ui.noneInDistrict : ui.empty}</p>
        ) : (
          <ul className="tb-events__grid">
            {shown.map(e => (
              <li key={e.id}>
                <EventCard event={e} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
