import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Icon from '../components/ui/Icon'
import SlotCounter from '../components/thet/SlotCounter'
import VendorRegistrationForm from '../components/thet/VendorRegistrationForm'
import { fmtDateRange } from '../components/thet/format'
import { useLanguage } from '../i18n/LanguageContext'
import { localize, useCollection } from '../content/SiteContent'
import { fetchEvent, fetchRegistrationForm } from '../services/thet'
import { useSlots } from '../hooks/useSlots'
import { mediaUrl } from '../services/config'
import '../components/thet/thet.css'

// /book/:eventId — one event's stall registration with its live slot counter.
export default function BookStall() {
  const { eventId } = useParams()
  const { t, lang } = useLanguage()
  const ui = t.tbp.book
  const categories = useCollection('categories')
  const [state, setState] = useState({ status: 'loading', event: null, fields: [] })
  const { slots, refresh } = useSlots(state.event ? eventId : null)

  useEffect(() => {
    const ctrl = new AbortController()
    setState({ status: 'loading', event: null, fields: [] })
    Promise.all([fetchEvent(eventId, ctrl.signal), fetchRegistrationForm(ctrl.signal).catch(() => ({ fields: [] }))])
      .then(([event, form]) => setState({ status: 'ready', event, fields: form.fields || [] }))
      .catch(err => err.name !== 'AbortError' && setState({ status: 'missing', event: null, fields: [] }))
    return () => ctrl.abort()
  }, [eventId])

  const event = useMemo(() => localize(state.event, lang), [state.event, lang])

  return (
    <section className="section tb-book" aria-labelledby="book-title">
      <div className="container">
        <Link to={{ pathname: '/', hash: '#events' }} className="tb-back">
          <Icon name="chevronLeft" size={18} /> {ui.back}
        </Link>

        {state.status === 'loading' && <p className="tb-empty" role="status">{ui.loading}</p>}
        {state.status === 'missing' && <p className="tb-empty" role="alert">{ui.notFound}</p>}

        {event && (
          <>
            <header className="tb-book__head">
              {event.cover_url && <img className="tb-book__cover" src={mediaUrl(event.cover_url)} alt="" />}
              <div>
                <p className="eyebrow">
                  <span className="eyebrow__dot" aria-hidden="true" />
                  {ui.title}
                </p>
                <h1 id="book-title" className="section__title">{event.title}</h1>
                <p className="tb-event__meta"><Icon name="calendar" size={16} /> {fmtDateRange(event.start_date, event.end_date, lang)}</p>
                <p className="tb-event__meta"><Icon name="mapPin" size={16} /> {[event.venue, event.district_name].filter(Boolean).join(', ')}</p>
                {event.description && <p className="tb-book__desc">{event.description}</p>}
              </div>
            </header>

            {event.gallery?.length > 0 && (
              <ul className="tb-gallery" aria-label={event.title}>
                {event.gallery.map(p => (
                  <li key={p.id}>
                    <img src={mediaUrl(p.url)} alt={p.caption} loading="lazy" />
                  </li>
                ))}
              </ul>
            )}

            <div className="tb-book__grid">
              <div className="register__panel">
                {event.bookable ? (
                  <VendorRegistrationForm
                    event={event}
                    slots={slots}
                    categories={categories}
                    customFields={state.fields}
                    onSubmitted={refresh}
                  />
                ) : (
                  <p className="tb-empty" role="status">{ui.closed}</p>
                )}
              </div>
              <aside className="tb-book__side">
                <SlotCounter slots={slots} />
              </aside>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
