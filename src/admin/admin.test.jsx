import { describe, expect, it } from 'vitest'
import { render, screen, waitFor, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import AdminApp from './AdminApp.jsx'
import { navVisible, NAV_GROUPS } from './config/navigation.js'
import { homeFor } from './lib/roles.js'
import { validateEvent } from './pages/portal/Events.jsx'
import { validateDefinition } from './pages/portal/FormBuilder.jsx'
import { mockApi } from '../test/utils.jsx'
import { BOOKING_FIELDS } from '../test/bookingForm.js'

const USERS = {
  superadmin: { id: 1, name: 'Super Admin', email: 'sa@test.local', role: 'superadmin', districtId: null },
  editor: { id: 2, name: 'Ed Itor', email: 'ed@test.local', role: 'editor', districtId: null },
  district_manager: { id: 3, name: 'DM Pune', email: 'dm@test.local', role: 'district_manager', districtId: 26 },
  divisional_manager: { id: 4, name: 'Div Pune', email: 'div@test.local', role: 'divisional_manager', districtId: null, division: 'pune' },
}
const PUNE = { id: 26, code: 'pune', name_mr: 'पुणे', name_en: 'Pune', lat: 18.52, lng: 73.85, is_active: true }
const page = (data = []) => ({ data, meta: { total: data.length, page: 1, pageSize: 10, totalPages: 1 } })
const REPORT = {
  scope: 'district',
  totals: { events: 2, liveEvents: 1, upcomingEvents: 1, stallsTotal: 10, stallsBooked: 4, applicants: 6, approved: 2, waitlisted: 1, sponsors: 1, districtsActive: 1 },
  districts: [{ ...PUNE, events: 2, live_events: 1, upcoming_events: 1, stalls_total: 10, stalls_booked: 4, applicants: 6, approved: 2, waitlisted: 1, sponsors: 1 }],
  statuses: [], castes: [], quotas: [], trend: [],
}

function Where() {
  const { pathname } = useLocation()
  return <output data-testid="path">{pathname}</output>
}

function renderAdmin(path, { as, api = {} } = {}) {
  if (as) localStorage.setItem('ap_admin_token', 'test-token')
  const calls = mockApi({
    ...(as ? { 'GET /auth/me': USERS[as] } : {}),
    'GET /admin/meta': { collections: {}, sections: [] },
    'GET /admin/dashboard': { stats: {}, collections: [], sections: [], enquiryTrend: [], enquiryStatuses: [], dailyEnquiries: [], recentEnquiries: [], recentActivity: [] },
    'GET /admin/districts': [PUNE],
    'GET /admin/portal/meta': { uploadMaxMb: 5 },
    'GET /admin/analytics': REPORT,
    'GET /admin/events': page(),
    'GET /admin/success-stories': page(),
    'GET /admin/registrations': page(),
    'GET /admin/sponsors': page(),
    'GET /admin/forms/vendor_registration': { key: 'vendor_registration', title: 'Stall booking form', fields: BOOKING_FIELDS },
    ...api,
  })
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/*" element={<AdminApp />} />
      </Routes>
      <Where />
    </MemoryRouter>
  )
  return { calls, user: userEvent.setup() }
}

const navLinks = () => within(screen.getByRole('navigation', { name: 'Admin navigation' })).getAllByRole('link').map(a => a.textContent)

describe('role-based routing', () => {
  it('sends district managers from the CMS to their district portal', async () => {
    renderAdmin('/admin/dashboard', { as: 'district_manager' })
    expect(await screen.findByRole('heading', { name: 'Pune — District Manager Portal' })).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/admin/portal')
    expect(await screen.findByText('4 / 10')).toBeInTheDocument()
  })

  it('gives district managers only the portal in the sidebar', async () => {
    renderAdmin('/admin/portal', { as: 'district_manager' })
    await screen.findByRole('heading', { name: /District Manager Portal/ })
    const links = navLinks()
    expect(links).toEqual(expect.arrayContaining(['Portal Overview', 'Create Event (Bajar Peth)', 'Applicants', 'Local Sponsors', 'Event Media', 'GIS Analytics']))
    for (const hidden of ['Dashboard', 'Page Sections', 'Enquiries', 'Admin Users', 'Form Builder', 'Event Approvals', 'Sponsor Approvals', 'Districts']) {
      expect(links).not.toContain(hidden)
    }
  })

  it('blocks super-admin-only portal pages for district managers', async () => {
    renderAdmin('/admin/portal/form-builder', { as: 'district_manager' })
    expect(await screen.findByText('You do not have access to this page')).toBeInTheDocument()
  })

  it('keeps CMS editors out of the portal', async () => {
    renderAdmin('/admin/portal/events', { as: 'editor' })
    expect(await screen.findByText('You do not have access to this page')).toBeInTheDocument()
    expect(navLinks()).not.toContain('Applicants')
    expect(navLinks()).toContain('Page Sections')
  })

  it('shows super admins both the CMS and every portal page', async () => {
    renderAdmin('/admin/portal/form-builder', { as: 'superadmin' })
    expect(await screen.findByRole('heading', { name: 'Form Builder' })).toBeInTheDocument()
    expect(navLinks()).toEqual(expect.arrayContaining(['Dashboard', 'Admin Users', 'Applicants', 'Event Approvals', 'Sponsor Approvals', 'Form Builder', 'Districts']))
  })

  it('gives a divisional manager the portal and event approvals, but no CMS or super admin tools', async () => {
    renderAdmin('/admin/dashboard', { as: 'divisional_manager' })
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/admin/portal'))
    await waitFor(() => expect(navLinks()).toEqual(expect.arrayContaining(['Event Approvals', 'Success Stories'])))
    for (const hidden of ['Dashboard', 'Page Sections', 'Admin Users', 'Form Builder', 'Sponsor Approvals', 'Districts']) {
      expect(navLinks()).not.toContain(hidden)
    }
  })

  it('offers story approval to approvers only', async () => {
    const story = {
      id: 5, event_id: 1, title_en: 'Fair', story_en: 'Sold out', district_name_en: 'Pune', approval_status: 'pending',
      image: { media_id: null, url: '' }, submitted_at: '2026-11-01T10:00:00Z', created_by_name: 'DM Pune',
    }
    const api = { 'GET /admin/success-stories': page([story]) }
    renderAdmin('/admin/portal/stories', { as: 'district_manager', api })
    expect(await screen.findByText('Sold out')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    cleanup()
    renderAdmin('/admin/portal/stories', { as: 'divisional_manager', api })
    expect(await screen.findByRole('button', { name: 'Approve' })).toBeInTheDocument()
  })

  it('keeps event approvals from a district manager', async () => {
    renderAdmin('/admin/portal/event-approvals', { as: 'district_manager' })
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Event Approvals' })).not.toBeInTheDocument())
  })

  it('asks signed-out visitors to sign in, then lands each role on its home', async () => {
    const { user } = renderAdmin('/admin/portal', {
      api: { 'POST /auth/login': { token: 't', user: USERS.district_manager }, 'GET /auth/me': USERS.district_manager },
    })
    await user.type(await screen.findByLabelText(/Email/), 'dm@test.local')
    await user.type(screen.getByLabelText(/Password/, { selector: 'input' }), 'Manager123')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/admin/portal'))
    expect(homeFor(USERS.district_manager)).toBe('/admin/portal')
    expect(homeFor(USERS.editor)).toBe('/admin/dashboard')
  })

  it('applies the same visibility rule to every nav item', () => {
    const ctx = role => ({
      can: r => ({ editor: 1, admin: 2, superadmin: 3 }[role] ?? 0) >= { editor: 1, admin: 2, superadmin: 3 }[r],
      isPortal: role === 'superadmin' || role === 'district_manager',
      canApprove: role === 'superadmin',
    })
    const items = NAV_GROUPS.flatMap(g => g.items)
    const visible = role => items.filter(i => navVisible(i, ctx(role))).map(i => i.label)
    expect(visible('district_manager').every(l => items.find(i => i.label === l).portal)).toBe(true)
    expect(visible('editor').some(l => items.find(i => i.label === l).portal)).toBe(false)
    expect(visible('superadmin')).toHaveLength(items.length)
  })
})

// Tests that type whole forms run slower than the 5 s default under a full run.
describe('portal forms', () => {
  it('validates events like the server', () => {
    const base = {
      district_id: '', title_mr: '', venue_mr: '', start_date: '2026-11-10', end_date: '2026-11-09', event_time: '', venue_map_link: 'maps',
      contact_phone: '123', total_stalls: '', ews: -1, sponsored: '1.5',
    }
    expect(Object.keys(validateEvent(base, { needDistrict: true })).sort()).toEqual([
      'contact_phone', 'district_id', 'end_date', 'event_time', 'quotas.ews', 'quotas.sponsored', 'title_mr', 'total_stalls', 'venue_map_link', 'venue_mr',
    ])
    const ok = {
      ...base, district_id: 26, title_mr: 'x', venue_mr: 'y', end_date: '2026-11-12', event_time: '10 AM', venue_map_link: 'https://maps.example.org',
      contact_phone: '98220 12345', total_stalls: '10', ews: 2, sponsored: 1,
    }
    expect(validateEvent(ok, { needDistrict: true })).toEqual({})
    expect(validateEvent({ ...ok, ews: 8, sponsored: 3 }, { needDistrict: true })).toEqual({
      'quotas.ews': 'Reserved and sponsored stalls cannot exceed the stall availability',
    })
  })

  it('validates form-builder definitions like the server', () => {
    const errs = validateDefinition('Form', [
      { key: 'aadhaar', label_mr: 'a', type: 'text', options: [], system: false },
      { key: 'size', label_mr: '', type: 'select', options: [], system: false },
      { key: 'size', label_mr: 'b', type: 'text', options: [], system: false },
      { key: 'pick', label_mr: 'c', type: 'radio', options: [{ value: 'a', label_mr: 'अ' }, { value: 'a', label_mr: 'ब' }], system: false },
      { key: 'name', label_mr: 'नाव', type: 'text', options: [], system: true },
    ])
    expect(errs).toEqual({
      'fields.0.key': 'This key is used by a built-in field',
      'fields.1.label_mr': 'Marathi label is required',
      'fields.1.options': 'A dropdown field needs at least one option',
      'fields.2.key': 'Each field needs a unique key',
      'fields.3.options': 'Option values must be unique',
    })
  })

  it('lets a district manager create a Bajar Peth event and send it for approval', async () => {
    const { calls, user } = renderAdmin('/admin/portal/events', {
      as: 'district_manager',
      api: { 'POST /admin/events': body => ({ id: 11, approval_status: 'pending', ...body }) },
    })
    expect(await screen.findByRole('heading', { name: 'Create Event (Bajar Peth)' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Create event/ }))
    const dialog = screen.getByRole('dialog', { name: 'Create Event (Bajar Peth)' })
    expect(within(dialog).getByLabelText(/^District name/)).toHaveValue('Pune')
    expect(within(dialog).getByLabelText(/^District name/)).toHaveAttribute('readonly')
    await user.click(within(dialog).getByRole('button', { name: 'Submit for approval' }))
    for (const msg of ['Event name is required', 'Event venue is required', 'Venue map link is required', 'Enter the number of stalls (at least 1)', 'Time of event is required', 'Enter a valid 10-digit mobile number']) {
      expect(within(dialog).getByText(msg)).toBeInTheDocument()
    }

    await user.type(within(dialog).getByLabelText(/Event name \(Marathi\)/), 'पुणे बाजार पेठ')
    await user.type(within(dialog).getByLabelText(/Event venue \(Marathi\)/), 'शिवाजीनगर')
    await user.type(within(dialog).getByLabelText(/^City/), 'पुणे')
    await user.type(within(dialog).getByLabelText(/^Venue map link/), 'https://maps.example.org/pune')
    await user.type(within(dialog).getByLabelText(/^Time of event/), '10 AM – 8 PM')
    await user.type(within(dialog).getByLabelText(/^Mobile number/), '9822012345')
    await user.type(within(dialog).getByLabelText(/^Sponsor name/), 'Pune Agro Co-op')
    await user.type(within(dialog).getByLabelText(/^Stall availability/), '20')
    const ews = within(dialog).getByLabelText(/EWS \/ Reserved/)
    await user.clear(ews)
    await user.type(ews, '5')
    expect(within(dialog).getByText(/15 general stall/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Submit for approval' }))
    await waitFor(() => expect(calls.some(c => c.method === 'POST' && c.path === '/admin/events')).toBe(true))
    expect(calls.find(c => c.method === 'POST' && c.path === '/admin/events').body).toMatchObject({
      district_id: null, title_mr: 'पुणे बाजार पेठ', venue_mr: 'शिवाजीनगर', city_mr: 'पुणे', venue_map_link: 'https://maps.example.org/pune',
      event_time: '10 AM – 8 PM', contact_phone: '9822012345', sponsor_name: 'Pune Agro Co-op', sponsor_logo_media_id: null,
      cover_media_id: null, total_stalls: 20, quotas: { ews: 5, sponsored: 0 }, status: 'published',
    })
    expect(await screen.findByText('Event sent for approval')).toBeInTheDocument()
  }, 15000)

  it('lets a super admin approve events, and requires a reason to reject', async () => {
    const pending = {
      id: 11, title_en: 'Pune Bajar Peth', title_mr: 'पुणे', venue_en: 'Shivajinagar', district_name_en: 'Pune', start_date: '2026-11-10',
      end_date: '2026-11-12', event_time: '10 AM', total_stalls: 20, quotas: { general: { total: 15 }, ews: { total: 5 } },
      sponsor_name: 'Pune Agro Co-op', created_by_name: 'DM Pune', submitted_at: '2026-11-01T00:00:00Z', contact_phone: '9822012345',
      approval_status: 'pending', venue_map_link: 'https://maps.example.org',
    }
    const { calls, user } = renderAdmin('/admin/portal/event-approvals', {
      as: 'superadmin',
      api: { 'GET /admin/events': page([pending]), 'POST /admin/events/11/review': { ...pending, approval_status: 'approved' } },
    })
    expect(await screen.findByText('Pune Bajar Peth')).toBeInTheDocument()
    expect(calls.find(c => c.path === '/admin/events').query).toMatchObject({ approval: 'pending', sort: 'submitted_at' })
    await user.click(screen.getByRole('button', { name: /Reject/ }))
    let dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }))
    expect(within(dialog).getByText('Give the district manager a reason')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('button', { name: /Approve/ }))
    dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/Pune Agro Co-op joins the sponsors marquee/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(calls.find(c => c.path === '/admin/events/11/review')?.body).toEqual({ decision: 'approved', note: '' }))
  })

  it('blocks the event approval queue for district managers', async () => {
    renderAdmin('/admin/portal/event-approvals', { as: 'district_manager' })
    expect(await screen.findByText('You do not have access to this page')).toBeInTheDocument()
  })

  it('lets a district manager request super admin approval for a sponsor', async () => {
    const sponsor = { id: 9, name: 'Pune Agro', tier: 'gold', status: 'draft', website: '', description: '', contact_name: '', contact_phone: '', district_id: 26, updated_at: '2026-11-01T00:00:00Z' }
    const { calls, user } = renderAdmin('/admin/portal/sponsors', {
      as: 'district_manager',
      api: { 'GET /admin/sponsors': page([sponsor]), 'POST /admin/sponsors/9/request-approval': { ...sponsor, status: 'pending' } },
    })
    await user.click(await screen.findByRole('button', { name: /Request Super Admin Approval/ }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Request approval' }))
    await waitFor(() => expect(calls.some(c => c.path === '/admin/sponsors/9/request-approval')).toBe(true))
  })

  it('lets a super admin approve sponsors, and requires a reason to reject', async () => {
    const pending = { id: 9, name: 'Pune Agro', tier: 'gold', status: 'pending', district_name_en: 'Pune', requested_by_name: 'DM Pune', requested_at: '2026-11-01T00:00:00Z', website: 'https://example.org' }
    const { calls, user } = renderAdmin('/admin/portal/moderation', {
      as: 'superadmin',
      api: { 'GET /admin/sponsors': page([pending]), 'POST /admin/sponsors/9/review': { ...pending, status: 'approved' } },
    })
    await user.click(await screen.findByRole('button', { name: /Reject/ }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }))
    expect(within(dialog).getByText('Give the district manager a reason')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('button', { name: /Approve/ }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(calls.find(c => c.path === '/admin/sponsors/9/review')?.body).toEqual({ decision: 'approved', note: '' }))
  })

  it('manages every booking field: built-ins locked, custom fields added and made mandatory', async () => {
    const { calls, user } = renderAdmin('/admin/portal/form-builder', {
      as: 'superadmin',
      api: { 'PUT /admin/forms/vendor_registration': body => ({ key: 'vendor_registration', ...body }) },
    })
    const name = await screen.findByTestId('field-name')
    expect(within(name).getByText(/Built-in · mandatory/)).toBeInTheDocument()
    expect(within(name).queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument()
    expect(within(name).getByRole('switch', { name: /mandatory/ })).toBeDisabled()
    expect(within(name).getByLabelText('Field type')).toBeDisabled()

    // Built-in fields that are not locked can be made optional or hidden.
    const phone = screen.getByTestId('field-phone')
    await user.click(within(phone).getByRole('switch', { name: 'Mobile number mandatory' }))
    expect(within(phone).getByText('Optional')).toBeInTheDocument()
    const udyam = screen.getByTestId('field-udyam_number')
    await user.click(within(udyam).getByRole('switch', { name: /Show/ }))
    expect(within(udyam).getByText('Shown on the form')).toBeInTheDocument()

    // Every field type is offered for custom fields.
    await user.click(screen.getByRole('button', { name: /Add field/ }))
    const added = screen.getByTestId(`field-${BOOKING_FIELDS.length}`)
    expect([...within(added).getByLabelText('Field type').options].map(o => o.textContent)).toEqual([
      'Text input', 'Email', 'Phone', 'Number', 'PAN number', 'Date', 'Text area', 'Dropdown', 'Radio buttons', 'Checkbox', 'File upload', 'Password', 'Link',
    ])
    await user.type(within(added).getByLabelText('Label (English)'), 'Stall size')
    expect(within(added).getByLabelText(/^Key/)).toHaveValue('stall_size')
    await user.selectOptions(within(added).getByLabelText('Field type'), 'radio')
    await user.click(screen.getByRole('button', { name: /Save form/ }))
    expect(within(added).getByText('Marathi label is required')).toBeInTheDocument()
    expect(within(added).getByText('A radio buttons field needs at least one option')).toBeInTheDocument()

    await user.type(within(added).getByLabelText(/Label \(Marathi\)/), 'स्टॉल आकार')
    await user.click(within(added).getByRole('button', { name: /Add option/ }))
    await user.type(within(added).getByLabelText('Option 1 value'), 'small')
    await user.type(within(added).getByLabelText('Option 1 Marathi label'), 'लहान')
    await user.click(within(added).getByRole('switch', { name: 'Stall size mandatory' }))
    await user.click(screen.getByRole('button', { name: /Save form/ }))
    await waitFor(() => expect(calls.some(c => c.method === 'PUT')).toBe(true))
    const saved = calls.find(c => c.method === 'PUT').body.fields
    expect(saved).toHaveLength(BOOKING_FIELDS.length + 1)
    expect(saved.find(f => f.key === 'phone')).toMatchObject({ required: false })
    expect(saved.find(f => f.key === 'udyam_number')).toMatchObject({ enabled: true })
    expect(saved.at(-1)).toMatchObject({
      key: 'stall_size', label_mr: 'स्टॉल आकार', label_en: 'Stall size', type: 'radio', required: true,
      options: [{ value: 'small', label_mr: 'लहान', label_en: '' }],
    })
    expect(saved.every(f => !('locked' in f) && !('system' in f))).toBe(true)
  }, 15000)
})
