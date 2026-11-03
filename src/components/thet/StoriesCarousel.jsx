import { useCallback, useEffect, useState } from 'react'
import Icon from '../ui/Icon'
import { mediaUrl } from '../../services/config'
import { useLanguage } from '../../i18n/LanguageContext'
import { useCollection } from '../../content/SiteContent'
import fallbackImage from '../../assets/market-stall.jpg'
import './thet.css'

const AUTOPLAY_MS = 6000

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Every published success story, one slide at a time. Auto-advances unless
// the visitor hovers, focuses inside it or prefers reduced motion.
export default function StoriesCarousel() {
  const { t, num } = useLanguage()
  const stories = useCollection('successStories')
  const ui = t.tbp.stories
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = stories.length

  const go = useCallback(i => setIndex(((i % count) + count) % count), [count])

  useEffect(() => {
    if (count < 2 || paused || reducedMotion()) return undefined
    const timer = window.setInterval(() => setIndex(i => (i + 1) % count), AUTOPLAY_MS)
    return () => window.clearInterval(timer)
  }, [count, paused])

  useEffect(() => {
    if (index >= count && count) setIndex(0)
  }, [count, index])

  if (!count) return null
  const story = stories[Math.min(index, count - 1)]

  return (
    <section id="stories" className="section tb-stories" aria-labelledby="stories-title" aria-roledescription="carousel">
      <div className="container">
        <header className="section__head" data-reveal>
          <p className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            {ui.badge}
          </p>
          <h2 id="stories-title" className="section__title">{ui.title}</h2>
        </header>

        <div
          className="tb-carousel"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <article
            key={story.id}
            className="tb-slide"
            role="group"
            aria-roledescription="slide"
            aria-label={`${num(index + 1)} / ${num(count)}`}
          >
            <img className="tb-slide__img" src={story.image ? mediaUrl(story.image) : fallbackImage} alt="" loading="lazy" />
            <div className="tb-slide__body">
              <h3 className="tb-slide__title">{story.title}</h3>
              {story.story && <p className="tb-slide__text">{story.story}</p>}
              {(story.person || story.place) && (
                <p className="tb-slide__who">
                  <Icon name="users" size={16} /> {[story.person, story.place].filter(Boolean).join(' · ')}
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
                {stories.map((s, i) => (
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
      </div>
    </section>
  )
}
