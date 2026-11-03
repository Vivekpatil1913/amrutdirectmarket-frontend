import Icon from '../ui/Icon'
import { useLanguage } from '../../i18n/LanguageContext'
import './thet.css'

// Real-time stall availability for the registration form. At zero free
// stalls it switches to the "Waitlist / Full" state.
export default function SlotCounter({ slots }) {
  const { t, num } = useLanguage()
  const ui = t.tbp.book
  if (!slots) return null
  const full = slots.state === 'waitlist'

  const row = (key, q) =>
    q.total > 0 && (
      <li className={`tb-slot${q.available === 0 ? ' is-full' : ''}`}>
        <span className="tb-slot__label">{ui[key]}</span>
        <span className="tb-slot__value" data-testid={`slots-${key}`}>{num(q.available)}</span>
        <span className="tb-slot__of">{ui.of(num(q.available), num(q.total))}</span>
      </li>
    )

  return (
    <section className={`tb-slots${full ? ' is-full' : ''}`} aria-labelledby="slots-title">
      <header className="tb-slots__head">
        <h2 id="slots-title" className="tb-slots__title">{ui.slotsTitle}</h2>
        <span className="tb-live" title={ui.live}>
          <span className="tb-live__dot" aria-hidden="true" />
          {ui.live}
        </span>
      </header>
      {/* Announced politely when another booking changes the count. */}
      <div aria-live="polite">
        {full ? (
          <p className="tb-slots__full" role="status">
            <Icon name="alert" size={18} />
            <strong>{ui.full}</strong>
          </p>
        ) : (
          <p className="tb-slots__total">
            <span className="tb-slots__big" data-testid="slots-available">{num(slots.available)}</span>
            <span>{ui.of(num(slots.available), num(slots.total))}</span>
          </p>
        )}
      </div>
      <ul className="tb-slots__list">
        {row('general', slots.quotas.general)}
        {row('ews', slots.quotas.ews)}
      </ul>
      {full && <p className="tb-slots__hint">{ui.fullHint}</p>}
    </section>
  )
}
