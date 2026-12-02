import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from '../ui/Icon'
import { mediaUrl } from '../../services/config'
import { fetchPastEvents } from '../../services/thet'
import { localize } from '../../content/SiteContent'
import { useReveal } from '../../hooks/useReveal'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import { fmtDateRange } from './format'
import stallImage from '../../assets/market-stall.jpg'
import produceImage from '../../assets/market-produce.jpg'
import spicesImage from '../../assets/market-spices.jpg'
import './thet.css'

// The AMRUT Bajar Peth banners shown for an event without its own photo.
const FALLBACKS = [stallImage, produceImage, spicesImage]
const ARCHIVE_PAGE = 12
const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'

const place = e => [e.city, e.district_name].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ')

// A concluded event: its photo with a "Completed" badge, name, district and
// city, venue, the dates it ran and what it drew. No booking: the event is over.
// Cards in the archive popup skip the scroll-in animation (the page's reveal
// observer never sees them).
export function PastEventCard({ event, index = 0, reveal = true }) {
  const { t, num, lang } = useLanguage()
  const ui = t.tbp.past
  const q = event.quotas ?? {}
  const stalls = ['general', 'ews', 'sponsored'].reduce((n, k) => n + (q[k]?.total ?? 0), 0)

  return (
    <article className="tb-pcard" data-reveal={reveal ? '' : undefined} aria-labelledby={`past-${event.id}`}>
      <div className="tb-pcard__media">
        <img
          src={event.cover_url ? mediaUrl(event.cover_url) : FALLBACKS[index % FALLBACKS.length]}
          alt=""
          loading="lazy"
          onError={e => {
            // A photo that cannot be shown falls back to the default banner.
            if (!e.currentTarget.dataset.fallback) {
              e.currentTarget.dataset.fallback = '1'
              e.currentTarget.src = FALLBACKS[index % FALLBACKS.length]
            }
          }}
        />
        <span className="tb-pcard__badge" data-testid={`completed-${event.id}`}>
          <Icon name="checkCircle" size={14} /> {ui.completed}
        </span>
      </div>
      <div className="tb-pcard__body">
        <h3 id={`past-${event.id}`} className="tb-ecard__title">{event.title}</h3>
        <dl className="tb-ecard__facts">
          <div>
            <dt><Icon name="mapPin" size={15} /> <span className="sr-only">{t.tbp.events.district}</span></dt>
            <dd>{place(event)}</dd>
          </div>
          {event.venue && (
            <div>
              <dt><Icon name="store" size={15} /> <span className="sr-only">{t.tbp.events.venue}</span></dt>
              <dd>{event.venue}</dd>
            </div>
          )}
          <div>
            <dt><Icon name="calendar" size={15} /> <span className="sr-only">{t.tbp.events.date}</span></dt>
            <dd>{fmtDateRange(event.start_date, event.end_date, lang)}</dd>
          </div>
        </dl>
        <ul className="tb-pcard__stats">
          {stalls > 0 && <li><Icon name="store" size={14} /> {ui.stalls(num(stalls))}</li>}
          {event.participants > 0 && <li><Icon name="users" size={14} /> {ui.participants(num(event.participants))}</li>}
          {event.sponsor_name && <li><Icon name="sparkle" size={14} /> {ui.sponsor}: {event.sponsor_name}</li>}
        </ul>
        <span className="tb-pcard__concluded">{ui.concluded}</span>
      </div>
    </article>
  )
}

// Every past event, newest first, loaded a page at a time. Keeps keyboard focus
// inside while open, closes on Escape or the close button, and gives focus back
// to the button that opened it.
function PastEventsArchive({ total, onClose }) {
  const { t, lang } = useLanguage()
  const ui = t.tbp.past
  const [state, setState] = useState({ rows: [], page: 0, status: 'loading', done: false })
  const dialogRef = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  const load = useCallback((page, signal) => {
    setState(s => ({ ...s, status: 'loading' }))
    return fetchPastEvents({ page, limit: ARCHIVE_PAGE }, signal)
      .then(rows => setState(s => {
        const all = page === 1 ? rows : [...s.rows, ...rows]
        return { rows: all, page, status: 'ready', done: rows.length < ARCHIVE_PAGE || all.length >= total }
      }))
      .catch(err => err.name !== 'AbortError' && setState(s => ({ ...s, status: 'error' })))
  }, [total])

  useEffect(() => {
    const ctrl = new AbortController()
    load(1, ctrl.signal)
    return () => ctrl.abort()
  }, [load])

  useEffect(() => {
    const opener = document.activeElement
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    const onKey = e => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab' || !dialogRef.current) return
      const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      if (opener && typeof opener.focus === 'function') opener.focus()
    }
  }, [])

  const rows = state.rows.map(e => localize(e, lang))

  return (
    <div className="tb-modal" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="tb-modal__dialog" role="dialog" aria-modal="true" aria-labelledby="past-archive-title" tabIndex={-1} ref={dialogRef}>
        <header className="tb-modal__head">
          <div>
            <p className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              {ui.badge}
            </p>
            <h2 id="past-archive-title" className="tb-modal__title">{ui.archiveTitle}</h2>
          </div>
          <button type="button" className="icon-btn tb-modal__close" onClick={onClose} aria-label={ui.close}>
            <Icon name="close" size={20} />
          </button>
        </header>
        <div className="tb-modal__body">
          {rows.length > 0 && (
            <ul className="tb-pcards tb-pcards--archive">
              {rows.map((e, i) => (
                <li key={e.id}><PastEventCard event={e} index={i} reveal={false} /></li>
              ))}
            </ul>
          )}
          {state.status === 'loading' && <p className="tb-empty" role="status">{ui.loading}</p>}
          {state.status === 'error' && <p className="tb-empty" role="alert">{ui.failed}</p>}
          {state.status !== 'loading' && !state.done && (
            <button type="button" className="btn btn--ghost btn--sm tb-past__more" onClick={() => load(state.page + 1)}>
              {ui.loadMore}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// Past events, right below the upcoming ones: the latest concluded events,
// most recent first, each marked "Completed" and without booking. An event
// moves here by itself once its to date has ended in IST. When there are more
// than fit, "View all past events" opens the full archive.
export default function PastEventsSection() {
  const { t, num } = useLanguage()
  const { pastEvents, pastTotal, status } = useThetBajar()
  const [archive, setArchive] = useState(false)
  const ui = t.tbp.past

  useReveal([pastEvents.length])

  if (status === 'error') return null

  return (
    <section id="past-events" className="section tb-past" aria-labelledby="past-title">
      <div className="container">
        <header className="section__head section__head--split" data-reveal>
          <div>
            <p className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              {ui.badge}
            </p>
            <h2 id="past-title" className="section__title">{ui.title}</h2>
          </div>
          <p className="section__lead">{ui.lead}</p>
        </header>

        {pastEvents.length === 0 ? (
          status === 'ready' && <p className="tb-empty">{ui.empty}</p>
        ) : (
          <ul className="tb-pcards">
            {pastEvents.map((e, i) => (
              <li key={e.id}><PastEventCard event={e} index={i} /></li>
            ))}
          </ul>
        )}

        {pastTotal > pastEvents.length && (
          <div className="tb-past__all">
            <button type="button" className="btn btn--primary btn--sm" onClick={() => setArchive(true)}>
              {ui.viewAll(num(pastTotal))} <Icon name="arrowRight" size={16} />
            </button>
          </div>
        )}
      </div>
      {archive && <PastEventsArchive total={pastTotal} onClose={() => setArchive(false)} />}
    </section>
  )
}
