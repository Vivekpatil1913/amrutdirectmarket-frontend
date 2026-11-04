import { useMemo } from 'react'
import Icon from '../ui/Icon'
import MaharashtraMap from '../maps/MaharashtraMap'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import './thet.css'

// Interactive map of Maharashtra with a pointer per district. Hovering a
// pointer shows how many events were organised there; clicking it selects
// the district and shows the same count with a link to its upcoming events.
// The button list below is the keyboard / screen-reader route to the same
// selection, and the fallback if the map tiles cannot load.
export default function DistrictMap({ selected, onSelect }) {
  const { t, num } = useLanguage()
  const { districts } = useThetBajar()
  const ui = t.tbp.map

  const points = useMemo(
    () =>
      districts.map(d => ({
        id: d.id,
        lat: d.lat,
        lng: d.lng,
        label: d.name,
        sub: d.event_count ? ui.events(num(d.event_count)) : ui.noEvents,
        active: d.event_count > 0,
        radius: d.event_count ? 8 + Math.min(8, d.event_count * 2) : 5,
      })),
    [districts, ui, num]
  )
  const organised = districts.filter(d => d.event_count > 0)
  const current = selected && districts.find(d => d.id === selected.id)

  if (!districts.length) return null

  const pick = id => onSelect(districts.find(d => d.id === id) ?? null)
  const seeUpcoming = () => document.getElementById('upcoming-events')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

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

        <div className="tb-map__wrap">
          <MaharashtraMap
            points={points}
            selectedId={selected?.id}
            onSelect={pick}
            ariaLabel={ui.title}
            loadingText={ui.loading}
            failedText={ui.failed}
          />

          {current && (
            <aside className="tb-map__info" aria-live="polite" aria-labelledby="map-info-title">
              <button type="button" className="icon-btn tb-map__info-close" onClick={() => onSelect(null)} aria-label={ui.close}>
                <Icon name="close" size={16} />
              </button>
              <h3 id="map-info-title"><Icon name="mapPin" size={18} /> {current.name}</h3>
              <p className="tb-map__count">
                <strong data-testid="district-count">{num(current.event_count)}</strong> {ui.organised}
              </p>
              {current.event_ids.length > 0 && (
                <>
                  <p className="tb-map__upcoming">{ui.upcoming(num(current.event_ids.length))}</p>
                  <button type="button" className="btn btn--primary btn--sm" onClick={seeUpcoming}>
                    {ui.seeUpcoming} <Icon name="arrowRight" size={16} />
                  </button>
                </>
              )}
            </aside>
          )}
        </div>

        {organised.length > 0 && (
          <nav className="tb-map__list" aria-label={ui.list}>
            <span className="tb-map__list-label">{ui.list}:</span>
            {organised.map(d => (
              <button
                key={d.id}
                type="button"
                className={`tb-chip${selected?.id === d.id ? ' is-active' : ''}`}
                aria-pressed={selected?.id === d.id}
                onClick={() => pick(d.id)}
              >
                {d.name} <span className="tb-chip__n">{num(d.event_count)}</span>
              </button>
            ))}
          </nav>
        )}
      </div>
    </section>
  )
}
