import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from '../ui/Icon'
import { mediaUrl } from '../../services/config'
import { useLanguage } from '../../i18n/LanguageContext'
import { useCollection, useSection } from '../../content/SiteContent'
import { useThetBajar } from '../../content/ThetBajarData'
import { fmtDateRange } from './format'
import fallbackImage from '../../assets/market-stall.jpg'
import './thet.css'

const AUTOPLAY_MS = 6000

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// The landing section: success stories from the latest events (photo, story,
// person and district), one slide at a time. Until stories are published it
// shows the latest events instead, so the top of the page is never empty.
// Auto-advances unless the visitor hovers, focuses inside it or prefers
// reduced motion.
export default function StoriesCarousel() {
  const { t, num, lang } = useLanguage()
  const site = useSection('hero')
  const stories = useCollection('successStories')
  const { highlights } = useThetBajar()
  const ui = t.tbp.stories

  const slides = useMemo(() => {
    if (stories.length) {
      return stories.map(s => ({
        id: `s-${s.id}`, title: s.title, text: s.story, image: s.image, person: s.person, district: s.place,
      }))
    }
    return highlights.map(e => ({
      id: `e-${e.id}`, title: e.title, text: e.description, image: e.cover_url, district: e.district_name,
      when: fmtDateRange(e.start_date, e.end_date, lang), event: true,
    }))
  }, [stories, highlights, lang])

  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = slides.length
  const go = useCallback(i => setIndex(((i % count) + count) % count), [count])

  useEffect(() => {
    if (count < 2 || paused || reducedMotion()) return undefined
    const timer = window.setInterval(() => setIndex(i => (i + 1) % count), AUTOPLAY_MS)
    return () => window.clearInterval(timer)
  }, [count, paused])

  useEffect(() => {
    if (index >= count && count) setIndex(0)
  }, [count, index])

  const slide = slides[Math.min(index, count - 1)]

  return (
    <section id="success-stories" className="tb-stories" aria-labelledby="stories-title" aria-roledescription="carousel">
      <div className="container">
        <header className="tb-stories__head">
          <p className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            {site.title || ui.badge}
          </p>
          <h1 id="stories-title" className="section__title">{ui.title}</h1>
        </header>

        {slide && (
          <div
            className="tb-carousel"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            <article
              key={slide.id}
              className="tb-slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${num(index + 1)} / ${num(count)}`}
            >
              <img className="tb-slide__img" src={slide.image ? mediaUrl(slide.image) : fallbackImage} alt="" />
              <div className="tb-slide__body">
                {slide.district && (
                  <p className="tb-slide__district">
                    <Icon name="mapPin" size={15} />
                    <span className="sr-only">{ui.district}: </span>
                    {slide.district}
                  </p>
                )}
                <h2 className="tb-slide__title">{slide.title}</h2>
                {slide.text && <p className="tb-slide__text">{slide.text}</p>}
                {slide.person && (
                  <p className="tb-slide__who">
                    <Icon name="users" size={16} /> {slide.person}
                  </p>
                )}
                {slide.when && (
                  <p className="tb-slide__who">
                    <Icon name="calendar" size={16} /> {ui.fromEvent} · {slide.when}
                  </p>
                )}
              </div>
            </article>

            {count > 1 && (
              <div className="tb-carousel__nav">
                <button type="button" className="tb-round" onClick={() => go(index - 1)} aria-label={ui.prev}>
                  <Icon name="chevronLeft" size={20} />
                </button>
                <div className="tb-dots">
                  {slides.map((s, i) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`tb-dot${i === index ? ' is-active' : ''}`}
                      aria-label={ui.goTo(num(i + 1))}
                      aria-current={i === index ? 'true' : undefined}
                      onClick={() => go(i)}
                    />
                  ))}
                </div>
                <button type="button" className="tb-round" onClick={() => go(index + 1)} aria-label={ui.next}>
                  <Icon name="chevronRight" size={20} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
