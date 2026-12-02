import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { ThetBajarProvider, useDistrictFilter } from '../../content/ThetBajarData'
import { SiteContentProvider } from '../../content/SiteContent'
import EventsCounter from './EventsCounter'
import EventsSection from './EventsSection'
import PastEventsSection from './PastEventsSection'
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
    { id: 26, code: 'pune', name_mr: 'पुणे', name_en: 'Pune', lat: 18.52, lng: 73.85, event_ids: [1, 4, 2], event_count: 3, organised_count: 5 },
    { id: 23, code: 'nashik', name_mr: 'नाशिक', name_en: 'Nashik', lat: 19.99, lng: 73.78, event_ids: [3], event_count: 1, organised_count: 1 },
    { id: 1, code: 'akola', name_mr: 'अकोला', name_en: 'Akola', lat: 20.7, lng: 77, event_ids: [], event_count: 0, organised_count: 2 },
  ],
  past_events: [
    event(20, { title_en: 'Diwali Bajar', phase: 'completed', bookable: false, start_date: '2026-10-20', end_date: '2026-10-22', sponsor_name: 'Pune Agro Co-op', cover_url: '/uploads/media/diwali.jpg' }),
    event(21, { title_en: 'Monsoon Bajar', phase: 'completed', bookable: false, start_date: '2026-07-01', end_date: '2026-07-03', district_name_en: 'Akola', city_en: 'Akola', participants: 0 }),
  ],
  past_total: 2,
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
      <PastEventsSection />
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

  it('lists upcoming events as small cards with name, district, city, venue, dates, time and stalls left', async () => {
    setup()
    const heading = await screen.findByRole('heading', { name: 'Upcoming Bajar Peth events' })
    const section = heading.closest('section')
    const cards = within(section).getAllByRole('article')
    expect(cards).toHaveLength(4)
    const first = within(cards[0])
    expect(first.getByRole('heading', { name: 'Exhibition 1' })).toBeInTheDocument()
    expect(first.getByText('Pune City, Pune')).toBeInTheDocument()
    expect(first.getByText('Shivajinagar')).toBeInTheDocument()
    expect(first.getByText(/10.*12 Nov 2026/)).toBeInTheDocument()
    expect(first.getByText('10 AM – 8 PM')).toBeInTheDocument()
    expect(first.getByText('3 stalls left')).toBeInTheDocument()
    expect(first.getByRole('button', { name: 'Book a Stall' })).toBeInTheDocument()
    expect(within(cards[2]).getByText('Waitlist / Full')).toBeInTheDocument()
    expect(within(cards[2]).getByRole('button', { name: 'Join the waitlist' })).toBeInTheDocument()
    expect(within(cards[3]).getByText('Registration closed')).toBeInTheDocument()
  })

  it('keeps an event that has started in the upcoming list, live and bookable, until its to date ends', async () => {
    setup()
    const heading = await screen.findByRole('heading', { name: 'Upcoming Bajar Peth events' })
    const section = heading.closest('section')
    const card = (await within(section).findByRole('heading', { name: 'Running today' })).closest('article')
    expect(within(card).getByText('Live now')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Book a Stall' })).toBeInTheDocument()
  })

  it('lists past events below the upcoming ones, completed and without booking', async () => {
    setup()
    const heading = await screen.findByRole('heading', { name: 'Past Bajar Peth events' })
    const section = heading.closest('section')
    expect(section).toHaveAttribute('id', 'past-events')
    const upcoming = screen.getByRole('heading', { name: 'Upcoming Bajar Peth events' }).closest('section')
    expect(upcoming.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const cards = await within(section).findAllByRole('article')
    expect(cards.map(c => within(c).getByRole('heading').textContent)).toEqual(['Diwali Bajar', 'Monsoon Bajar'])
    const first = within(cards[0])
    expect(first.getByText('Completed')).toBeInTheDocument()
    expect(first.getByText('Event concluded')).toBeInTheDocument()
    expect(first.getByText('Pune City, Pune')).toBeInTheDocument()
    expect(first.getByText('Shivajinagar')).toBeInTheDocument()
    expect(first.getByText(/20.*22 Oct 2026/)).toBeInTheDocument()
    expect(first.getByText('7 stalls')).toBeInTheDocument()
    expect(first.getByText('3 participants')).toBeInTheDocument()
    expect(cards[0].querySelector('img').getAttribute('src')).toBe('/uploads/media/diwali.jpg')
    expect(cards[1].querySelector('img').getAttribute('src')).toBeTruthy()
    expect(within(section).queryByRole('button', { name: /Book a Stall|waitlist/ })).not.toBeInTheDocument()
    expect(within(section).queryByRole('button', { name: /View all past events/ })).not.toBeInTheDocument()
  })

  it('opens every past event from "View all past events" when there are more', async () => {
    const archive = Array.from({ length: 12 }, (_, i) => event(200 + i, { title_en: `Old fair ${i + 1}`, phase: 'completed', bookable: false }))
    sessionStorage.clear()
    mockApi({
      'GET /public/thet-bajar': { ...DATA, past_total: 13 },
      'GET /public/site': SITE,
      'POST /public/visits': { total_visitors: 1000124, counted: true },
      'GET /public/events?phase=past&page=1&limit=12': archive,
      'GET /public/events?phase=past&page=2&limit=12': [event(300, { title_en: 'Oldest fair', phase: 'completed', bookable: false })],
    })
    renderSite(<Page />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'View all past events (13)' }))
    const dialog = await screen.findByRole('dialog', { name: 'All past events' })
    expect(await within(dialog).findAllByRole('article')).toHaveLength(12)
    expect(dialog.querySelector('[data-reveal]'), 'archive cards are shown at once, not left waiting for a scroll-in').toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Load more' }))
    expect(await within(dialog).findByRole('heading', { name: 'Oldest fair' })).toBeInTheDocument()
    expect(within(dialog).getAllByRole('article')).toHaveLength(13)
    expect(within(dialog).queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the booking popup from "Book a Stall", and Cancel or Escape closes it', async () => {
    const { user } = setup()
    const heading = await screen.findByRole('heading', { name: 'Upcoming Bajar Peth events' })
    const [book] = within(heading.closest('section')).getAllByRole('button', { name: 'Book a Stall' })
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
    const pune = await screen.findByRole('button', { name: 'Pune: 3 upcoming events' })
    expect(document.querySelectorAll('.mh-svg path')).toHaveLength(36)
    expect(pune).toHaveClass('is-active')
    expect(pune.querySelector('title')).toHaveTextContent('Pune: 3 upcoming events')
    const akola = screen.getByRole('img', { name: 'Akola: No upcoming events' })
    expect(akola).not.toHaveClass('is-active')
    expect(akola).not.toHaveAttribute('tabindex')
  })

  it('shows a popover on hover, and none for a district without events', async () => {
    setup()
    const pune = await screen.findByRole('button', { name: /^Pune:/ })
    fireEvent.mouseEnter(pune)
    const info = await screen.findByRole('complementary', { name: /Pune/ })
    expect(within(info).getByTestId('district-count')).toHaveTextContent('3')
    expect(within(info).getByText('5 organised in all')).toBeInTheDocument()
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
