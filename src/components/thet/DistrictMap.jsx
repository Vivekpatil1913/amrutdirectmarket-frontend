import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../ui/Icon'
import MaharashtraSvgMap from '../maps/MaharashtraSvgMap'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import './thet.css'

// A shareable link to the upcoming events of one district.
const listing = code => ({ pathname: '/', search: `?district=${code}`, hash: '#upcoming-events' })

// Map of Maharashtra's districts, with those that have upcoming or ongoing
// approved events highlighted. Hovering or tapping one shows that count (the
// same events the upcoming list shows for it), how many it has organised in
// all, and a link to its events. The links below are another route to the same listings, and the
// easy way to reach districts too small to tap, such as Mumbai City.
export default function DistrictMap({ selected }) {
  const { t, num } = useLanguage()
  const { districts } = useThetBajar()
  const ui = t.tbp.map

  const items = useMemo(
    () =>
      districts.map(d => ({
        code: d.code,
        label: d.name,
        tooltip: `${d.name}: ${d.event_count ? ui.events(num(d.event_count)) : ui.noEvents}`,
        active: d.event_count > 0,
      })),
    [districts, ui, num]
  )
  const organised = districts.filter(d => d.event_count > 0)

  if (!districts.length) return null

  const popover = (code, close) => {
    const d = districts.find(x => x.code === code)
    return (
      <aside className="tb-map__info" aria-live="polite" aria-labelledby="map-info-title">
        <button type="button" className="icon-btn tb-map__info-close" onClick={close} aria-label={ui.close}>
          <Icon name="close" size={16} />
        </button>
        <h3 id="map-info-title"><Icon name="mapPin" size={18} /> {d.name}</h3>
        <p className="tb-map__count">
          <strong data-testid="district-count">{num(d.event_count)}</strong> {ui.organised}
        </p>
        <p className="tb-map__upcoming">{ui.total(num(d.organised_count ?? d.event_count))}</p>
        <Link className="btn btn--primary btn--sm" to={listing(d.code)} onClick={close}>
          {ui.seeDistrict(d.name)} <Icon name="arrowRight" size={16} />
        </Link>
      </aside>
    )
  }

  return (
    <section id="events-by-district" className="section tb-map" aria-labelledby="map-title">
      <div className="container">
        <header className="section__head section__head--split" data-reveal>
          <div>
            <p className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              {ui.badge}
            </p>
            <h2 id="map-title" className="section__title">{ui.title}</h2>
          </div>
          <p className="section__lead">{ui.lead}</p>
        </header>

        <MaharashtraSvgMap
          items={items}
          selectedCode={selected?.code}
          renderPopover={popover}
          labels={{ map: ui.title, zoomIn: ui.zoomIn, zoomOut: ui.zoomOut }}
        />
        <p className="tb-map__note">{ui.note}</p>

        {organised.length > 0 && (
          <nav className="tb-map__list" aria-label={ui.list}>
            <span className="tb-map__list-label">{ui.list}:</span>
            {organised.map(d => (
              <Link
                key={d.id}
                to={listing(d.code)}
                className={`tb-chip${selected?.id === d.id ? ' is-active' : ''}`}
                aria-current={selected?.id === d.id ? 'true' : undefined}
              >
                {d.name} <span className="tb-chip__n">{num(d.event_count)}</span>
              </Link>
            ))}
          </nav>
        )}
      </div>
    </section>
  )
}
