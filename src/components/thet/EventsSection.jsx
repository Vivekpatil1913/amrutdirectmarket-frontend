import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Icon from '../ui/Icon'
import BookingModal from './BookingModal'
import { useReveal } from '../../hooks/useReveal'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import { fmtDateRange, publicAvailability } from './format'
import './thet.css'

const PAGE_SIZE = 8

// A small event card: name, district, city, venue, dates and time, the
// stalls still free, and the "Book a Stall" button.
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
        {event.event_time && (
          <div>
            <dt><Icon name="clock" size={15} /> <span className="sr-only">{ui.time}</span></dt>
            <dd>{event.event_time}</dd>
          </div>
        )}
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

// Upcoming events (approved by a super admin) as small cards, eight to a page,
// soonest first. An event that has started stays here, marked "Live now" and
// bookable, until its to date has ended (in IST); then it moves to the past
// events. The list is the same set of events the district map counts. Booking
// opens the stall booking popup; /book/:eventId links open it directly. When a
// district is picked on the map, only its events are listed.
export default function EventsSection({ district, onClearDistrict, booking, onBook }) {
  const { t, num } = useLanguage()
  const { events, status, reload } = useThetBajar()
  const { eventId } = useParams()
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const ui = t.tbp.events
  const upcoming = events.filter(e => e.phase === 'upcoming' || e.phase === 'live')
  const shown = district ? upcoming.filter(e => e.district_id === district.id) : upcoming
  const pages = Math.ceil(shown.length / PAGE_SIZE)
  const current = Math.min(page, Math.max(pages, 1))
  const pageEvents = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  useEffect(() => setPage(1), [district?.id])

  // Cards on a newly opened page still need revealing.
  useReveal([current])

  const goToPage = n => {
    setPage(n)
    document.getElementById('upcoming-events')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // A /book/:eventId link opens that event's booking once the events are in.
  useEffect(() => {
    if (!eventId || status !== 'ready') return
    const e = events.find(x => String(x.id) === eventId)
    if (e?.bookable) onBook(e.id)
    else navigate({ pathname: '/', hash: '#upcoming-events' }, { replace: true })
    // Only when the link or the data changes, not on every language switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, status])

  const close = () => {
    onBook(null)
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
            {pageEvents.map(e => (
              <li key={e.id}>
                <EventCard event={e} onBook={ev => onBook(ev.id)} />
              </li>
            ))}
          </ul>
        )}

        {pages > 1 && (
          <nav className="tb-pages" aria-label={ui.pages}>
            {Array.from({ length: pages }, (_, i) => i + 1).map(n => (
              <button
                key={n}
                type="button"
                className={`tb-round${n === current ? ' is-active' : ''}`}
                aria-label={ui.page(num(n))}
                aria-current={n === current ? 'page' : undefined}
                onClick={() => goToPage(n)}
              >
                {num(n)}
              </button>
            ))}
          </nav>
        )}
      </div>
      {open && <BookingModal event={open} onClose={close} onBooked={reload} />}
    </section>
  )
}
