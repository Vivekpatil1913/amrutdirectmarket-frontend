import { useEffect, useRef, useState } from 'react'
import Icon from '../ui/Icon'
import SlotCounter from './SlotCounter'
import VendorRegistrationForm from './VendorRegistrationForm'
import { fmtDateRange } from './format'
import { useLanguage } from '../../i18n/LanguageContext'
import { useCollection } from '../../content/SiteContent'
import { fetchRegistrationForm } from '../../services/thet'
import { useSlots } from '../../hooks/useSlots'
import './thet.css'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// "Book a Stall" popup: the event's details, its live slot counter and the
// booking form. Keeps keyboard focus inside while open, closes on Escape or
// Cancel, and gives focus back to the button that opened it.
export default function BookingModal({ event, onClose, onBooked }) {
  const { t, lang } = useLanguage()
  const ui = t.tbp.book
  const categories = useCollection('categories')
  const { slots, refresh } = useSlots(event.id)
  const [form, setForm] = useState({ status: 'loading', fields: [] })
  const dialogRef = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const ctrl = new AbortController()
    fetchRegistrationForm(ctrl.signal)
      .then(def => setForm({ status: 'ready', fields: def.fields || [] }))
      .catch(err => err.name !== 'AbortError' && setForm({ status: 'error', fields: [] }))
    return () => ctrl.abort()
  }, [])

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
      const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null || el === document.activeElement)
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

  const where = [event.venue, event.city, event.district_name].filter(Boolean).join(', ')

  return (
    <div className="tb-modal" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="tb-modal__dialog" role="dialog" aria-modal="true" aria-labelledby="booking-title" tabIndex={-1} ref={dialogRef}>
        <header className="tb-modal__head">
          <div>
            <p className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              {ui.title}
            </p>
            <h2 id="booking-title" className="tb-modal__title">{event.title}</h2>
            <ul className="tb-modal__facts">
              <li><Icon name="calendar" size={16} /> {fmtDateRange(event.start_date, event.end_date, lang)}</li>
              {event.event_time && <li><Icon name="clock" size={16} /> {event.event_time}</li>}
              {where && <li><Icon name="mapPin" size={16} /> {where}</li>}
              {event.venue_map_link && (
                <li>
                  <a href={event.venue_map_link} target="_blank" rel="noopener noreferrer">
                    <Icon name="external" size={16} /> {ui.mapLink}
                  </a>
                </li>
              )}
            </ul>
          </div>
          <button type="button" className="icon-btn tb-modal__close" onClick={onClose} aria-label={ui.close}>
            <Icon name="close" size={20} />
          </button>
        </header>

        <div className="tb-modal__body">
          <SlotCounter slots={slots} compact />
          {form.status === 'loading' && <p className="tb-empty" role="status">{ui.loading}</p>}
          {form.status === 'error' && <p className="tb-empty" role="alert">{ui.loadFailed}</p>}
          {form.status === 'ready' && (
            slots && slots.state === 'closed' ? (
              <p className="tb-empty" role="status">{ui.closed}</p>
            ) : (
              <VendorRegistrationForm
                event={event}
                slots={slots}
                fields={form.fields}
                categories={categories}
                onCancel={onClose}
                onSubmitted={() => {
                  refresh()
                  onBooked?.()
                }}
              />
            )
          )}
        </div>
      </div>
    </div>
  )
}
