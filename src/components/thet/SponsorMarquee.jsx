import { mediaUrl } from '../../services/config'
import { useLanguage } from '../../i18n/LanguageContext'
import { useThetBajar } from '../../content/ThetBajarData'
import './thet.css'

// Enough to outrun a 4K screen even with small logos.
const MIN_ITEMS = 36

function Sponsor({ sponsor, hidden }) {
  const content = sponsor.logo_url ? (
    <img src={mediaUrl(sponsor.logo_url)} alt={hidden ? '' : sponsor.name} loading="lazy" />
  ) : (
    <span className="tb-sponsor__name">{sponsor.name}</span>
  )
  return (
    <li className={`tb-sponsor tb-sponsor--${sponsor.tier}`} aria-hidden={hidden || undefined}>
      {sponsor.website && !hidden ? (
        <a href={sponsor.website} target="_blank" rel="noopener noreferrer" title={sponsor.name}>
          {content}
        </a>
      ) : (
        content
      )}
    </li>
  )
}

// Infinite marquee of approved partners and sponsors. The list is rendered twice and the
// track slides by exactly one copy, so the loop has no visible seam; the copy
// is hidden from assistive technology and keyboard focus.
export default function SponsorMarquee() {
  const { t } = useLanguage()
  const { sponsors } = useThetBajar()
  if (!sponsors.length) return null
  // Short lists are repeated so one copy is wider than even a large screen;
  // otherwise a blank gap would show before the loop restarts.
  const base = sponsors.length < MIN_ITEMS ? Array.from({ length: Math.ceil(MIN_ITEMS / sponsors.length) }, () => sponsors).flat() : sponsors

  return (
    <section className="tb-sponsors" aria-labelledby="sponsors-title">
      <div className="container">
        <h2 id="sponsors-title" className="tb-sponsors__title">{t.tbp.sponsors.title}</h2>
      </div>
      <div className="tb-marquee" style={{ '--tb-marquee-s': `${Math.max(20, base.length * 4)}s` }}>
        <ul className="tb-marquee__track">
          {base.map((s, i) => (
            <Sponsor key={`a-${s.id}-${i}`} sponsor={s} hidden={i >= sponsors.length} />
          ))}
          {base.map((s, i) => (
            <Sponsor key={`b-${s.id}-${i}`} sponsor={s} hidden />
          ))}
        </ul>
      </div>
    </section>
  )
}
