import { useState } from 'react'
import HeroSection from '../components/sections/HeroSection'
import EventsCounter from '../components/thet/EventsCounter'
import EventsSection from '../components/thet/EventsSection'
import HighlightBanners from '../components/thet/HighlightBanners'
import StoriesCarousel from '../components/thet/StoriesCarousel'
import DistrictMap from '../components/thet/DistrictMap'
import SponsorMarquee from '../components/thet/SponsorMarquee'
import { useSectionNav } from '../components/layout/Header'
import { useReveal } from '../hooks/useReveal'
import { useLanguage } from '../i18n/LanguageContext'
import { useSite } from '../content/SiteContent'
import { ThetBajarProvider, useThetBajar } from '../content/ThetBajarData'

function Sections() {
  const { lang } = useLanguage()
  const { data } = useSite()
  const live = useThetBajar()
  const goTo = useSectionNav()
  // The district picked on the map filters the upcoming events.
  const [district, setDistrict] = useState(null)
  // The event whose booking popup is open; highlights and the grid both open it.
  const [booking, setBooking] = useState(null)
  // Re-scan when content (re)loads so newly rendered items animate in too.
  useReveal([lang, data, live.status, district])

  return (
    <>
      <HeroSection onNavigate={goTo} />
      <StoriesCarousel />
      <EventsCounter />
      <HighlightBanners onBook={setBooking} />
      <EventsSection district={district} onClearDistrict={() => setDistrict(null)} booking={booking} onBook={setBooking} />
      <SponsorMarquee />
      <DistrictMap selected={district} onSelect={setDistrict} />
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
