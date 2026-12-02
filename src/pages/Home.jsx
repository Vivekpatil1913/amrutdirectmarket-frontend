import { useState } from 'react'
import HeroSection from '../components/sections/HeroSection'
import EventsCounter from '../components/thet/EventsCounter'
import EventsSection from '../components/thet/EventsSection'
import PastEventsSection from '../components/thet/PastEventsSection'
import HighlightBanners from '../components/thet/HighlightBanners'
import StoriesCarousel from '../components/thet/StoriesCarousel'
import DistrictMap from '../components/thet/DistrictMap'
import SponsorMarquee from '../components/thet/SponsorMarquee'
import { useSectionNav } from '../components/layout/Header'
import { useReveal } from '../hooks/useReveal'
import { useLanguage } from '../i18n/LanguageContext'
import { useSite } from '../content/SiteContent'
import { ThetBajarProvider, useDistrictFilter, useThetBajar } from '../content/ThetBajarData'

function Sections() {
  const { lang } = useLanguage()
  const { data } = useSite()
  const live = useThetBajar()
  const goTo = useSectionNav()
  // The district linked from the map filters the upcoming events.
  const { district, clear } = useDistrictFilter()
  // The event whose booking popup is open; highlights and the grid both open it.
  const [booking, setBooking] = useState(null)
  // Re-scan when content (re)loads so newly rendered items animate in too.
  useReveal([lang, data, live.status, district?.id])

  return (
    <>
      <HeroSection onNavigate={goTo} />
      <StoriesCarousel />
      <EventsCounter />
      <HighlightBanners onBook={setBooking} />
      <EventsSection district={district} onClearDistrict={clear} booking={booking} onBook={setBooking} />
      <PastEventsSection />
      <SponsorMarquee />
      <DistrictMap selected={district} />
    </>
  )
}

// The single-page site; /book/:eventId renders it too, with that event's
// booking popup open.
export default function Home() {
  return (
    <ThetBajarProvider>
      <Sections />
    </ThetBajarProvider>
  )
}
