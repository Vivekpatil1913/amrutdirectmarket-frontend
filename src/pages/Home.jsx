import { useState } from 'react'
import HeroSection from '../components/sections/HeroSection'
import AboutSection from '../components/sections/AboutSection'
import MarketHighlights from '../components/sections/MarketHighlights'
import ParticipationSection from '../components/sections/ParticipationSection'
import RegistrationCTA from '../components/sections/RegistrationCTA'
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
  const goTo = useSectionNav()
  const { lang } = useLanguage()
  const { data } = useSite()
  const live = useThetBajar()
  // The district picked on the map filters the events list.
  const [district, setDistrict] = useState(null)
  // Re-scan when content (re)loads so newly rendered items animate in too.
  useReveal([lang, data, live.status, district])

  return (
    <>
      <HeroSection onNavigate={goTo} />
      <EventsCounter />
      <EventsSection district={district} onClearDistrict={() => setDistrict(null)} />
      <HighlightBanners />
      <StoriesCarousel />
      <DistrictMap selected={district} onSelect={setDistrict} />
      <AboutSection />
      <MarketHighlights />
      <ParticipationSection onNavigate={goTo} />
      <SponsorMarquee />
      <RegistrationCTA />
    </>
  )
}

export default function Home() {
  return (
    <ThetBajarProvider>
      <Sections />
    </ThetBajarProvider>
  )
}
