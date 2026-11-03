import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { ThetBajarProvider } from '../../content/ThetBajarData'
import { SiteContentProvider } from '../../content/SiteContent'
import EventsCounter from './EventsCounter'
import EventsSection from './EventsSection'
import SponsorMarquee from './SponsorMarquee'
import StoriesCarousel from './StoriesCarousel'
import HighlightBanners from './HighlightBanners'
import DistrictMap from './DistrictMap'
import { mockApi, renderSite } from '../../test/utils'

// Leaflet replaced by a recorder: markers keep their options and click handler.
const markers = []
vi.mock('leaflet', () => {
  const chain = { addTo: () => chain, fitBounds: () => chain, remove: () => {}, clearLayers: () => markers.splice(0) }
  return {
    default: {
      map: () => chain,
      tileLayer: () => chain,
      layerGroup: () => chain,
      circleMarker: (latlng, opts) => {
        const m = { latlng, opts, handlers: {}, bindTooltip(t) { m.tooltip = t; return m }, on(e, fn) { m.handlers[e] = fn; return m }, addTo() { markers.push(m); return m } }
        return m
      },
    },
  }
})

const event = (id, over = {}) => ({
  id, district_id: 26, title_mr: `प्रदर्शन ${id}`, title_en: `Exhibition ${id}`, venue_mr: 'शिवाजीनगर', venue_en: 'Shivajinagar',
  start_date: '2026-11-10', end_date: '2026-11-12', phase: 'upcoming', bookable: true,
  district_name_mr: 'पुणे', district_name_en: 'Pune',
  quotas: { general: { total: 4, available: 2 }, ews: { total: 1, available: 1 }, sponsored: { total: 2, available: 2 } },
  ...over,
})

const DATA = {
  stats: { total_events: 42, live_events: 1, upcoming_events: 2, districts_covered: 2, vendors: 120 },
  events: [
    event(1, { phase: 'live' }),
    event(2, { quotas: { general: { total: 2, available: 0 }, ews: { total: 1, available: 0 } } }),
    event(3, { district_id: 23, district_name_en: 'Nashik', bookable: false }),
  ],
  districts: [
    { id: 26, code: 'pune', name_mr: 'पुणे', name_en: 'Pune', lat: 18.52, lng: 73.85, event_ids: [1, 2] },
    { id: 23, code: 'nashik', name_mr: 'नाशिक', name_en: 'Nashik', lat: 19.99, lng: 73.78, event_ids: [3] },
    { id: 1, code: 'akola', name_mr: 'अकोला', name_en: 'Akola', lat: 20.7, lng: 77, event_ids: [] },
  ],
  sponsors: [{ id: 9, name: 'Pune Agro Co-op', tier: 'gold', website: 'https://example.org', logo_url: null }],
}

const SITE = {
  sections: {},
  collections: {
    successStories: [
      { id: 1, title_mr: 'गोष्ट १', title_en: 'Story one', story_en: 'First', person_en: 'Asha', place_en: 'Pune', image: null, is_featured: true },
      { id: 2, title_mr: 'गोष्ट २', title_en: 'Story two', story_en: 'Second', image: null, is_featured: true },
      { id: 3, title_mr: 'गोष्ट ३', title_en: 'Story three', story_en: 'Third', image: null, is_featured: false },
    ],
  },
}

function Page() {
  const [district, setDistrict] = useState(null)
  return (
    <SiteContentProvider>
      <ThetBajarProvider>
        <EventsCounter />
        <EventsSection district={district} onClearDistrict={() => setDistrict(null)} />
        <HighlightBanners />
        <StoriesCarousel />
        <DistrictMap selected={district} onSelect={setDistrict} />
        <SponsorMarquee />
      </ThetBajarProvider>
    </SiteContentProvider>
  )
}

function setup() {
  markers.splice(0)
  mockApi({ 'GET /public/thet-bajar': DATA, 'GET /public/site': SITE })
  renderSite(<Page />)
  return userEvent.setup()
}

describe('home page: Thet Bajar Peth sections', () => {
  it('counts up to the total number of events', async () => {
    setup()
    // The count-up animation runs for 1.6 s.
    await waitFor(() => expect(screen.getByTestId('total-events')).toHaveTextContent('42'), { timeout: 3000 })
    expect(screen.getByText('Total events')).toBeInTheDocument()
  })

  it('lists live and upcoming events with a Book a Stall CTA, waitlist and closed states', async () => {
    setup()
    const list = await screen.findByRole('heading', { name: 'Live & upcoming Thet Bajar Peth' })
    const section = list.closest('section')
    const book = within(section).getByRole('link', { name: 'Book a Stall' })
    expect(book).toHaveAttribute('href', '/book/1')
    expect(within(section).getAllByText('3 stalls left')).toHaveLength(2)
    expect(within(section).getByRole('link', { name: 'Join the waitlist' })).toHaveAttribute('href', '/book/2')
    expect(within(section).getByText('Waitlist / Full')).toBeInTheDocument()
    expect(within(section).getByText('Registration closed')).toBeInTheDocument()
    expect(within(section).getByText('Live now')).toBeInTheDocument()
  })

  it('shows the two featured stories as banners and pages through every story', async () => {
    const user = setup()
    const banners = (await screen.findAllByText('Featured story', { selector: '.tb-banner__tag' }))
    expect(banners).toHaveLength(2)
    const carousel = screen.getByRole('region', { name: 'Success stories from the market' })
    expect(within(carousel).getByRole('heading', { name: 'Story one' })).toBeInTheDocument()
    await user.click(within(carousel).getByRole('button', { name: 'Next story' }))
    expect(within(carousel).getByRole('heading', { name: 'Story two' })).toBeInTheDocument()
    await user.click(within(carousel).getByRole('button', { name: 'Previous story' }))
    await user.click(within(carousel).getByRole('button', { name: 'Previous story' }))
    expect(within(carousel).getByRole('heading', { name: 'Story three' })).toBeInTheDocument()
    await user.click(within(carousel).getByRole('button', { name: 'Story 1' }))
    expect(within(carousel).getByRole('heading', { name: 'Story one' })).toBeInTheDocument()
  })

  it('plots every district on the map and filters events by the clicked district', async () => {
    const user = setup()
    await waitFor(() => expect(markers).toHaveLength(3))
    const pune = markers.find(m => m.tooltip.startsWith('Pune'))
    expect(pune.tooltip).toBe('Pune · 2 events')
    expect(pune.opts.fillColor).toBe('#d96922')
    expect(markers.find(m => m.tooltip.startsWith('Akola')).tooltip).toBe('Akola · No events right now')

    markers.find(m => m.tooltip.startsWith('Nashik')).handlers.click()
    const heading = await screen.findByRole('heading', { name: 'Exhibitions in Nashik' })
    const section = heading.closest('section')
    expect(within(section).queryByText('Exhibition 1')).not.toBeInTheDocument()
    expect(within(section).getByText('Exhibition 3')).toBeInTheDocument()

    await user.click(within(section).getByRole('button', { name: /Show all districts/ }))
    expect(screen.getByText('Exhibition 1')).toBeInTheDocument()

    // The chip list is the keyboard route to the same filter.
    await user.click(screen.getByRole('button', { name: /^Pune/ }))
    expect(await screen.findByRole('heading', { name: 'Exhibitions in Pune' })).toBeInTheDocument()
  })

  it('runs an infinite sponsor marquee whose duplicate copy is hidden', async () => {
    setup()
    await screen.findByRole('heading', { name: 'Our sponsors' })
    const items = document.querySelectorAll('.tb-marquee__track > li')
    // One sponsor is repeated to fill the strip, then the whole strip is doubled.
    expect(items).toHaveLength(12)
    expect([...items].filter(li => li.getAttribute('aria-hidden') !== 'true')).toHaveLength(1)
    expect(screen.getAllByRole('link', { name: 'Pune Agro Co-op' })).toHaveLength(1)
  })
})
