import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Icon from '../ui/Icon'
import BookingModal from './BookingModal'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import { fmtDateRange, publicAvailability } from './format'
import './thet.css'

// A small event card: name, district, city, venue and date, the stalls
// still free, and the "Book a Stall" button.
export function EventCard({ event, onBook }) {
  const { t, num, lang } = useLanguage()
  const ui = t.tbp.events
  const { available, total } = publicAvailability(event.quotas)
  const full = total > 0 && available === 0

  return (
    <article className="tb-ecard" data-reveal>
      <header className="tb-ecard__head">
        <span className={`tb-pill tb-pill--${event.phase}`}>{event.phase === 'live' ? ui.live : ui.upcoming}</span>
        {total > 0 && (
          <span className={full ? 'tb-full' : 'tb-left'} data-testid={`stalls-${event.id}`}>
            {full ? ui.full : ui.stallsLeft(num(available))}
          </span>
        )}
      </header>
      <h3 className="tb-ecard__title">{event.title}</h3>
      <dl className="tb-ecard__facts">
        <div>
          <dt><Icon name="mapPin" size={15} /> <span className="sr-only">{ui.district}</span></dt>
          <dd>{[event.city, event.district_name].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ')}</dd>
        </div>
        <div>
          <dt><Icon name="store" size={15} /> <span className="sr-only">{ui.venue}</span></dt>
          <dd>{event.venue}</dd>
        </div>
        <div>
          <dt><Icon name="calendar" size={15} /> <span className="sr-only">{ui.date}</span></dt>
          <dd>{fmtDateRange(event.start_date, event.end_date, lang)}</dd>
        </div>
      </dl>
      {event.bookable ? (
        <button type="button" className={`btn ${full ? 'btn--ghost' : 'btn--primary'} btn--sm tb-ecard__cta`} onClick={() => onBook(event)}>
          <Icon name="store" size={16} />
          {full ? ui.waitlist : ui.book}
        </button>
      ) : (
        <span className="tb-event__closed">{ui.closed}</span>
      )}
    </article>
  )
}

// Upcoming events (approved by a super admin) as small cards. Booking opens
// the stall booking popup; /book/:eventId links open it directly. When a
// district is picked on the map, only its events are listed.
export default function EventsSection({ district, onClearDistrict }) {
  const { t } = useLanguage()
  const { events, status, reload } = useThetBajar()
  const { eventId } = useParams()
  const navigate = useNavigate()
  const [booking, setBooking] = useState(null)
  const ui = t.tbp.events
  const shown = district ? events.filter(e => e.district_id === district.id) : events

  // A /book/:eventId link opens that event's booking once the events are in.
  useEffect(() => {
    if (!eventId || status !== 'ready') return
    const e = events.find(x => String(x.id) === eventId)
    if (e?.bookable) setBooking(e.id)
    else navigate({ pathname: '/', hash: '#upcoming-events' }, { replace: true })
    // Only when the link or the data changes, not on every language switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, status])

  const close = () => {
    setBooking(null)
    if (eventId) navigate({ pathname: '/', hash: '#upcoming-events' }, { replace: true })
  }
  const open = events.find(e => e.id === booking)

  if (status === 'error') return null

  return (
    <section id="upcoming-events" className="section tb-events" aria-labelledby="events-title">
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
          <ul className="tb-ecards">
            {shown.map(e => (
              <li key={e.id}>
                <EventCard event={e} onBook={ev => setBooking(ev.id)} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {open && <BookingModal event={open} onClose={close} onBooked={reload} />}
    </section>
  )
}
