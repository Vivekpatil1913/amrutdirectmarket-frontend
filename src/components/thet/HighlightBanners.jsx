import Icon from '../ui/Icon'
import { mediaUrl } from '../../services/config'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import { fmtDateRange, publicAvailability } from './format'
import produceImage from '../../assets/market-produce.jpg'
import spicesImage from '../../assets/market-spices.jpg'
import './thet.css'

const FALLBACKS = [produceImage, spicesImage]

// Top highlights of the latest two events: one long horizontal card holding
// a highlight banner per event (photo, district, dates, stalls, participants,
// sponsor and what the district wrote about it).
export default function HighlightBanners() {
  const { t, num, lang } = useLanguage()
  const { highlights } = useThetBajar()
  const ui = t.tbp.highlights
  const latest = highlights.slice(0, 2)
  if (!latest.length) return null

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

        <div className="tb-hlcard" data-reveal>
          {latest.map((e, i) => {
            const { total } = publicAvailability(e.quotas)
            const stalls = total + (e.quotas?.sponsored?.total ?? 0)
            return (
              <article key={e.id} className="tb-banner" aria-labelledby={`hl-${e.id}`}>
                <img src={e.cover_url ? mediaUrl(e.cover_url) : FALLBACKS[i % 2]} alt="" loading="lazy" />
                <div className="tb-banner__shade" aria-hidden="true" />
                <div className="tb-banner__copy">
                  <span className="tb-banner__tag">{i === 0 ? ui.latest : ui.previous}</span>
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
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
