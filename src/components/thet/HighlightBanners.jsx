import { mediaUrl } from '../../services/config'
import { useLanguage } from '../../i18n/LanguageContext'
import { useCollection } from '../../content/SiteContent'
import produceImage from '../../assets/market-produce.jpg'
import spicesImage from '../../assets/market-spices.jpg'
import './thet.css'

const FALLBACKS = [produceImage, spicesImage]

// The two stories marked "featured" in the CMS, as wide image banners.
export default function HighlightBanners() {
  const { t } = useLanguage()
  const featured = useCollection('successStories').filter(s => s.is_featured).slice(0, 2)
  if (!featured.length) return null

  return (
    <section className="tb-banners" aria-label={t.tbp.stories.featured}>
      <div className="container tb-banners__grid">
        {featured.map((s, i) => (
          <article key={s.id} className="tb-banner" data-reveal style={{ '--d': i }}>
            <img src={s.image ? mediaUrl(s.image) : FALLBACKS[i]} alt="" loading="lazy" />
            <div className="tb-banner__shade" aria-hidden="true" />
            <div className="tb-banner__copy">
              <span className="tb-banner__tag">{t.tbp.stories.featured}</span>
              <h3>{s.title}</h3>
              {(s.person || s.place) && <p>{[s.person, s.place].filter(Boolean).join(' · ')}</p>}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
