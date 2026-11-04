import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from '../ui/Icon'
import { mediaUrl } from '../../services/config'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import { fmtDateRange, publicAvailability } from './format'
import produceImage from '../../assets/market-produce.jpg'
import spicesImage from '../../assets/market-spices.jpg'
import './thet.css'

const FALLBACKS = [produceImage, spicesImage]

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Highlights of the events running today: a horizontal slider of banners
// (photo, district, dates, stalls, participants, sponsor and what the district
// wrote about it), moved with the arrows or by swiping. The section stays when
// nothing is running, because the Highlights tab leads here.
export default function HighlightBanners({ onBook }) {
  const { t, num, lang } = useLanguage()
  const { highlights, status } = useThetBajar()
  const ui = t.tbp.highlights
  const track = useRef(null)
  const [edge, setEdge] = useState({ start: true, end: true })
  const count = highlights.length

  const measure = useCallback(() => {
    const el = track.current
    if (el) setEdge({ start: el.scrollLeft <= 1, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 })
  }, [])

  useEffect(() => {
    const el = track.current
    if (!el) return undefined
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [count, measure])

  // One card per press, whatever the card width at this screen size.
  const move = direction => {
    const [first, second] = track.current.children
    track.current.scrollBy({ left: direction * (second.offsetLeft - first.offsetLeft), behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  if (status === 'error') return null

  return (
    <section id="highlights" className="section tb-highlights" aria-labelledby="highlights-title">
      <div className="container">
        <header className="section__head" data-reveal>
          <p className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            {ui.badge}
          </p>
          <h2 id="highlights-title" className="section__title">{ui.title}</h2>
        </header>

        {status === 'ready' && !count && <p className="tb-empty">{ui.empty}</p>}

        {count > 0 && (
          <div className="tb-hlslider" data-reveal>
            <div className="tb-hlcard" ref={track} onScroll={measure}>
              {highlights.map((e, i) => {
                const { available, total } = publicAvailability(e.quotas)
                const stalls = total + (e.quotas?.sponsored?.total ?? 0)
                return (
                  <article key={e.id} className="tb-banner" aria-labelledby={`hl-${e.id}`}>
                    <img src={e.cover_url ? mediaUrl(e.cover_url) : FALLBACKS[i % 2]} alt="" loading="lazy" />
                    <div className="tb-banner__shade" aria-hidden="true" />
                    <div className="tb-banner__copy">
                      <span className="tb-banner__tag">{ui.today}</span>
                      <h3 id={`hl-${e.id}`}>{e.title}</h3>
                      <p>
                        <Icon name="mapPin" size={15} /> {[e.city, e.district_name].filter(Boolean).filter((v, j, a) => a.indexOf(v) === j).join(', ')}
                        {' · '}
                        <Icon name="calendar" size={15} /> {fmtDateRange(e.start_date, e.end_date, lang)}
                      </p>
                      {e.description && <p className="tb-banner__text">{e.description}</p>}
                      <ul className="tb-banner__stats">
                        {stalls > 0 && <li><Icon name="store" size={15} /> {ui.stalls(num(stalls))}</li>}
                        <li><Icon name="users" size={15} /> {ui.participants(num(e.participants ?? 0))}</li>
                        {e.sponsor_name && <li><Icon name="sparkle" size={15} /> {ui.sponsor}: {e.sponsor_name}</li>}
                      </ul>
                      {e.bookable && (
                        <button type="button" className="btn btn--primary btn--sm tb-banner__cta" onClick={() => onBook(e.id)}>
                          <Icon name="store" size={16} />
                          {total > 0 && available === 0 ? t.tbp.events.waitlist : t.tbp.events.book}
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
            {count > 1 && (
              <>
                <button type="button" className="tb-round tb-hlslider__arrow tb-hlslider__arrow--prev" onClick={() => move(-1)} disabled={edge.start} aria-label={ui.prev}>
                  <Icon name="chevronLeft" size={20} />
                </button>
                <button type="button" className="tb-round tb-hlslider__arrow tb-hlslider__arrow--next" onClick={() => move(1)} disabled={edge.end} aria-label={ui.next}>
                  <Icon name="chevronRight" size={20} />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
