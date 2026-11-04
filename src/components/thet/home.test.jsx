import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { ThetBajarProvider, useDistrictFilter } from '../../content/ThetBajarData'
import { SiteContentProvider } from '../../content/SiteContent'
import EventsCounter from './EventsCounter'
import EventsSection from './EventsSection'
import SponsorMarquee from './SponsorMarquee'
import StoriesCarousel from './StoriesCarousel'
import HeroSection from '../sections/HeroSection'
import HighlightBanners from './HighlightBanners'
import DistrictMap from './DistrictMap'
import { mockApi, renderSite } from '../../test/utils'
import { BOOKING_FIELDS } from '../../test/bookingForm'

const event = (id, over = {}) => ({
  id, district_id: 26, title_mr: `प्रदर्शन ${id}`, title_en: `Exhibition ${id}`, venue_mr: 'शिवाजीनगर', venue_en: 'Shivajinagar',
  city_mr: 'पुणे', city_en: 'Pune City', start_date: '2026-11-10', end_date: '2026-11-12', event_time: '10 AM – 8 PM',
  venue_map_link: 'https://maps.example.org/x', phase: 'upcoming', bookable: true, participants: 3,
  district_name_mr: 'पुणे', district_name_en: 'Pune', description_en: '',
  quotas: { general: { total: 4, available: 2 }, ews: { total: 1, available: 1 }, sponsored: { total: 2, available: 2 } },
  ...over,
})

const DATA = {
  stories: [
    { id: 11, title_en: 'Story one', story_en: 'First', district_name_en: 'Pune', start_date: '2026-01-01', end_date: '2026-01-03', cover_url: null },
    { id: 12, title_en: 'Story two', story_en: 'Second', district_name_en: 'Nashik', start_date: '2026-01-05', end_date: '2026-01-06', cover_url: null },
    { id: 13, title_en: 'Story three', story_en: 'Third', district_name_en: 'Akola', start_date: '2026-01-07', end_date: '2026-01-08', cover_url: null },
  ],
  stats: { total_events: 42, total_participants: 1250, total_visitors: 1000123, live_events: 1, upcoming_events: 2 },
  highlights: [
    event(10, { title_en: 'Diwali Bajar', phase: 'completed', bookable: false, sponsor_name: 'Pune Agro Co-op', description_en: 'Record sales' }),
    event(11, { title_en: 'Monsoon Bajar', phase: 'completed', bookable: false, district_name_en: 'Nashik', city_en: '' }),
  ],
  events: [
    event(1),
    event(4, { phase: 'live', title_en: 'Running today' }),
    event(2, { quotas: { general: { total: 2, available: 0 }, ews: { total: 1, available: 0 } } }),
    event(3, { district_id: 23, district_name_en: 'Nashik', city_en: 'Nashik', bookable: false }),
  ],
  districts: [
    { id: 26, code: 'pune', name_mr: 'पुणे', name_en: 'Pune', lat: 18.52, lng: 73.85, event_ids: [1, 2], event_count: 5 },
    { id: 23, code: 'nashik', name_mr: 'नाशिक', name_en: 'Nashik', lat: 19.99, lng: 73.78, event_ids: [3], event_count: 1 },
    { id: 1, code: 'akola', name_mr: 'अकोला', name_en: 'Akola', lat: 20.7, lng: 77, event_ids: [], event_count: 0 },
  ],
  sponsors: [{ id: 9, name: 'Pune Agro Co-op', tier: 'gold', website: 'https://example.org', logo_url: null }],
}

const SITE = {
  sections: {
    hero: {
      title_mr: 'अमृत पेठ', title_en: 'AMRUT Peth Direct Market', tagline_en: 'For local makers',
      primary_cta_en: 'Register your interest', secondary_cta_en: 'Explore the market',
    },
  },
  collections: {
    categories: [{ id: 3, name_mr: 'अन्न', name_en: 'Processed food' }],
  },
}

const heroNav = vi.fn()

function Page() {
  const [booking, setBooking] = useState(null)
  return (
    <SiteContentProvider>
      <ThetBajarProvider>
        <Sections booking={booking} setBooking={setBooking} />
      </ThetBajarProvider>
    </SiteContentProvider>
  )
}

function Sections({ booking, setBooking }) {
  const { district, clear } = useDistrictFilter()
  return (
    <>
      <HeroSection onNavigate={heroNav} />
      <StoriesCarousel />
      <EventsCounter />
      <HighlightBanners onBook={setBooking} />
      <EventsSection district={district} onClearDistrict={clear} booking={booking} onBook={setBooking} />
      <SponsorMarquee />
      <DistrictMap selected={district} />
    </>
  )
}

function setup({ site = SITE, route = '/', data = DATA } = {}) {
  sessionStorage.clear()
  const calls = mockApi({
    'GET /public/thet-bajar': data,
    'GET /public/site': site,
    'POST /public/visits': { total_visitors: 1000124, counted: true },
    'GET /public/forms/vendor_registration': { key: 'vendor_registration', title: 'Stall booking form', fields: BOOKING_FIELDS },
    'GET /public/events/1/slots': { quotas: { general: { total: 4, available: 2 }, ews: { total: 1, available: 1 } }, available: 3, total: 5, state: 'open' },
  })
  renderSite(
    <Routes>
      <Route path="/" element={<Page />} />
      <Route path="/book/:eventId" element={<Page />} />
    </Routes>,
    { route }
  )
  return { user: userEvent.setup(), calls }
}

describe('home page: Bajar Peth sections', () => {
  it('opens with the hero banner, whose buttons lead to events and stories', async () => {
    const { user } = setup()
    expect(await screen.findByRole('heading', { level: 1, name: 'AMRUT Peth Direct Market' })).toBeInTheDocument()
    expect(screen.getByText('For local makers')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Register your interest' }))
    expect(heroNav).toHaveBeenLastCalledWith('upcoming-events')
    await user.click(screen.getByRole('link', { name: 'Explore the market' }))
    expect(heroNav).toHaveBeenLastCalledWith('success-stories')
  })

  it('shows completed events in the stories carousel: photos, districts, paging', async () => {
    const { user } = setup()
    expect(await screen.findByRole('heading', { level: 2, name: 'Success stories from the market' })).toBeInTheDocument()
    const carousel = screen.getByRole('region', { name: 'Success stories from the market' })
    expect(await within(carousel).findByRole('heading', { name: 'Story one' })).toBeInTheDocument()
    expect(within(carousel).getByText('Pune')).toBeInTheDocument()
    await user.click(within(carousel).getByRole('button', { name: 'Next story' }))
    expect(within(carousel).getByRole('heading', { name: 'Story two' })).toBeInTheDocument()
    expect(within(carousel).getByText('Nashik')).toBeInTheDocument()
    await user.click(within(carousel).getByRole('button', { name: 'Previous story' }))
    await user.click(within(carousel).getByRole('button', { name: 'Previous story' }))
    expect(within(carousel).getByRole('heading', { name: 'Story three' })).toBeInTheDocument()
    await user.click(within(carousel).getByRole('button', { name: 'Story 1' }))
    expect(within(carousel).getByRole('heading', { name: 'Story one' })).toBeInTheDocument()
  })

  it('explains the empty carousel until an event is completed', async () => {
    setup({ data: { ...DATA, stories: [] } })
    const carousel = await screen.findByRole('region', { name: 'Success stories from the market' })
    expect(await within(carousel).findByText('Stories will appear here once exhibitions are completed.')).toBeInTheDocument()
    expect(within(carousel).queryByRole('button', { name: 'Next story' })).not.toBeInTheDocument()
  })

  it('counts up total events, participants and visitors, counting this visit once', async () => {
    // Reduced motion shows the final numbers at once (the count-up is 1.6 s).
    const media = vi.spyOn(window, 'matchMedia').mockImplementation(q => ({
      matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    }))
    const { calls } = setup()
    await waitFor(() => expect(screen.getByTestId('total-events')).toHaveTextContent('42'))
    expect(screen.getByTestId('total-participants')).toHaveTextContent('1,250')
    await waitFor(() => expect(screen.getByTestId('total-visitors')).toHaveTextContent('10,00,124'))
    media.mockRestore()
    expect(screen.getByText('Total visitors')).toBeInTheDocument()
    expect(calls.filter(c => c.path === '/public/visits')).toHaveLength(1)
    expect(sessionStorage.getItem('ap_visit_counted')).toBe('1')
  })

  it('shows today\'s events in a slider moved by its arrows', async () => {
    const { user } = setup()
    const heading = await screen.findByRole('heading', { name: 'Highlights of the latest events' })
    const card = heading.closest('section').querySelector('.tb-hlcard')
    const banners = within(card).getAllByRole('article')
    expect(banners).toHaveLength(2)
    expect(within(banners[0]).getByText('Happening today')).toBeInTheDocument()
    expect(within(banners[0]).getByRole('heading', { name: 'Diwali Bajar' })).toBeInTheDocument()
    expect(within(banners[0]).getByText(/Sponsor: Pune Agro Co-op/)).toBeInTheDocument()
    expect(within(banners[1]).getByRole('heading', { name: 'Monsoon Bajar' })).toBeInTheDocument()
    Object.defineProperty(card, 'scrollWidth', { value: 2000, configurable: true })
    Object.defineProperty(card, 'clientWidth', { value: 1000, configurable: true })
    fireEvent.scroll(card)
    expect(screen.getByRole('button', { name: 'Previous event' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Next event' }))
    expect(card.scrollBy).toHaveBeenCalled()
  })

  it('keeps the highlights section, with a message, when nothing runs today', async () => {
    setup({ data: { ...DATA, highlights: [] } })
    const heading = await screen.findByRole('heading', { name: 'Highlights of the latest events' })
    expect(await within(heading.closest('section')).findByText(/No exhibitions are running today/)).toBeInTheDocument()
  })

  it('books an event running today from its highlight', async () => {
    const { user } = setup({ data: { ...DATA, highlights: [event(1, { phase: 'live' })] } })
    const heading = await screen.findByRole('heading', { name: 'Highlights of the latest events' })
    await user.click(await within(heading.closest('section')).findByRole('button', { name: 'Book a Stall' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('shows eight upcoming events per page with numbered pages', async () => {
    const many = Array.from({ length: 19 }, (_, i) => event(100 + i, { title_en: `Fair ${i + 1}` }))
    const { user } = setup({ data: { ...DATA, events: many } })
    const heading = await screen.findByRole('heading', { name: 'Upcoming Bajar Peth events' })
    const section = heading.closest('section')
    expect(await within(section).findAllByRole('article')).toHaveLength(8)
    const pages = within(section).getByRole('navigation', { name: 'Event pages' })
    expect(within(pages).getAllByRole('button').map(b => b.textContent)).toEqual(['1', '2', '3'])
    expect(within(pages).getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page')
    await user.click(within(pages).getByRole('button', { name: 'Page 3' }))
    expect(within(section).getAllByRole('article')).toHaveLength(3)
    expect(within(section).getByRole('heading', { name: 'Fair 17' })).toBeInTheDocument()
  })

  it('needs no page numbers for eight events or fewer', async () => {
    setup()
    const heading = await screen.findByRole('heading', { name: 'Upcoming Bajar Peth events' })
    await within(heading.closest('section')).findAllByRole('article')
    expect(screen.queryByRole('navigation', { name: 'Event pages' })).not.toBeInTheDocument()
  })

  it('lists upcoming events as small cards with name, district, city, venue, date and stalls left', async () => {
    setup()
    const heading = await screen.findByRole('heading', { name: 'Upcoming Bajar Peth events' })
    const section = heading.closest('section')
    const cards = within(section).getAllByRole('article')
    expect(cards).toHaveLength(3)
    const first = within(cards[0])
    expect(first.getByRole('heading', { name: 'Exhibition 1' })).toBeInTheDocument()
    expect(first.getByText('Pune City, Pune')).toBeInTheDocument()
    expect(first.getByText('Shivajinagar')).toBeInTheDocument()
    expect(first.getByText(/10.*12 Nov 2026/)).toBeInTheDocument()
    expect(first.getByText('3 stalls left')).toBeInTheDocument()
    expect(within(section).queryByRole('heading', { name: 'Running today' })).not.toBeInTheDocument()
    expect(within(cards[1]).getByText('Waitlist / Full')).toBeInTheDocument()
    expect(within(cards[1]).getByRole('button', { name: 'Join the waitlist' })).toBeInTheDocument()
    expect(within(cards[2]).getByText('Registration closed')).toBeInTheDocument()
  })

  it('opens the booking popup from "Book a Stall", and Cancel or Escape closes it', async () => {
    const { user } = setup()
    const heading = await screen.findByRole('heading', { name: 'Upcoming Bajar Peth events' })
    const book = within(heading.closest('section')).getByRole('button', { name: 'Book a Stall' })
    await user.click(book)
    const dialog = await screen.findByRole('dialog', { name: 'Exhibition 1' })
    expect(within(dialog).getByText('10 AM – 8 PM')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /Venue map/ })).toHaveAttribute('href', 'https://maps.example.org/x')
    expect(await within(dialog).findByLabelText(/^Name of individual/)).toBeInTheDocument()
    expect(await within(dialog).findByTestId('slots-available')).toHaveTextContent('3')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(book).toHaveFocus()

    await user.click(book)
    await screen.findByRole('dialog')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the popup straight from a /book/:eventId link', async () => {
    setup({ route: '/book/1' })
    expect(await screen.findByRole('dialog', { name: 'Exhibition 1' })).toBeInTheDocument()
  })

  it('draws all 36 districts, labelling each one and highlighting those with events', async () => {
    setup()
    const pune = await screen.findByRole('button', { name: 'Pune: 5 events organised' })
    expect(document.querySelectorAll('.mh-svg path')).toHaveLength(36)
    expect(pune).toHaveClass('is-active')
    expect(pune.querySelector('title')).toHaveTextContent('Pune: 5 events organised')
    const akola = screen.getByRole('img', { name: 'Akola: No events yet' })
    expect(akola).not.toHaveClass('is-active')
    expect(akola).not.toHaveAttribute('tabindex')
  })

  it('shows a popover on hover, and none for a district without events', async () => {
    setup()
    const pune = await screen.findByRole('button', { name: /^Pune:/ })
    fireEvent.mouseEnter(pune)
    const info = await screen.findByRole('complementary', { name: /Pune/ })
    expect(within(info).getByTestId('district-count')).toHaveTextContent('5')
    fireEvent.mouseEnter(screen.getByRole('img', { name: /^Akola:/ }))
    expect(screen.queryByRole('complementary', { name: /Akola/ })).not.toBeInTheDocument()
  })

  it('links from the popover to the district\'s filtered events', async () => {
    const { user } = setup()
    await user.click(await screen.findByRole('button', { name: /^Nashik:/ }))
    const info = await screen.findByRole('complementary', { name: /Nashik/ })
    const link = within(info).getByRole('link', { name: /See events in Nashik/ })
    expect(link).toHaveAttribute('href', '/?district=nashik#upcoming-events')
    await user.click(link)
    const heading = await screen.findByRole('heading', { name: 'Exhibitions in Nashik' })
    const section = heading.closest('section')
    expect(within(section).queryByText('Exhibition 1')).not.toBeInTheDocument()
    expect(within(section).getByText('Exhibition 3')).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: /Show all districts/ }))
    expect(await screen.findByText('Exhibition 1')).toBeInTheDocument()
  })

  it('opens a filtered list straight from its link', async () => {
    setup({ route: '/?district=nashik#upcoming-events' })
    expect(await screen.findByRole('heading', { name: 'Exhibitions in Nashik' })).toBeInTheDocument()
  })

  it('works from the keyboard: Enter opens the popover, Escape closes it', async () => {
    const { user } = setup()
    const nashik = await screen.findByRole('button', { name: /^Nashik:/ })
    nashik.focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('complementary', { name: /Nashik/ })
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('complementary', { name: /Nashik/ })).not.toBeInTheDocument()
    expect(nashik).toHaveFocus()
  })

  it('zooms with the buttons', async () => {
    const { user } = setup()
    await screen.findByRole('button', { name: /^Pune:/ })
    const out = screen.getByRole('button', { name: 'Zoom out' })
    expect(out).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(out).toBeEnabled()
    expect(document.querySelector('.mh-svg g').getAttribute('transform')).toContain('scale(1.6)')
  })

  it('runs an infinite sponsor marquee whose duplicate copy is hidden', async () => {
    setup()
    await screen.findByRole('heading', { name: 'Our partners and sponsors' })
    const items = document.querySelectorAll('.tb-marquee__track > li')
    // One sponsor is repeated to fill the strip, then the whole strip is doubled.
    expect(items).toHaveLength(72)
    expect([...items].filter(li => li.getAttribute('aria-hidden') !== 'true')).toHaveLength(1)
    expect(screen.getAllByRole('link', { name: 'Pune Agro Co-op' })).toHaveLength(1)
  })
})
