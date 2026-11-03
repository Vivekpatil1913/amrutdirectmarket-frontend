import { useMemo } from 'react'
import MaharashtraMap from '../maps/MaharashtraMap'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import './thet.css'

// Clickable district markers. Districts with live or upcoming events are
// highlighted; picking one filters the events list (and scrolls to it).
// The button list below the map is the keyboard / screen-reader route to the
// same filter, and the fallback if the map tiles cannot load.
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
        sub: d.event_ids.length ? ui.events(num(d.event_ids.length)) : ui.noEvents,
        active: d.event_ids.length > 0,
        radius: d.event_ids.length ? 8 + Math.min(8, d.event_ids.length * 2) : 5,
      })),
    [districts, ui, num]
  )
  const withEvents = districts.filter(d => d.event_ids.length)

  if (!districts.length) return null

  const pick = id => {
    onSelect(districts.find(d => d.id === id) ?? null)
    document.getElementById('events')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section id="district-map" className="section tb-map" aria-labelledby="map-title">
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

        <MaharashtraMap
          points={points}
          selectedId={selected?.id}
          onSelect={pick}
          ariaLabel={ui.title}
          loadingText={ui.loading}
          failedText={ui.failed}
        />

        {withEvents.length > 0 && (
          <nav className="tb-map__list" aria-label={ui.list}>
            <span className="tb-map__list-label">{ui.list}:</span>
            {withEvents.map(d => (
              <button
                key={d.id}
                type="button"
                className={`tb-chip${selected?.id === d.id ? ' is-active' : ''}`}
                aria-pressed={selected?.id === d.id}
                onClick={() => pick(d.id)}
              >
                {d.name} <span className="tb-chip__n">{num(d.event_ids.length)}</span>
              </button>
            ))}
          </nav>
        )}
      </div>
    </section>
  )
}
