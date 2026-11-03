import { describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import AdminApp from './AdminApp.jsx'
import { navVisible, NAV_GROUPS } from './config/navigation.js'
import { homeFor } from './lib/roles.js'
import { validateEvent } from './pages/portal/Events.jsx'
import { validateDefinition } from './pages/portal/FormBuilder.jsx'
import { mockApi } from '../test/utils.jsx'

const USERS = {
  superadmin: { id: 1, name: 'Super Admin', email: 'sa@test.local', role: 'superadmin', districtId: null },
  editor: { id: 2, name: 'Ed Itor', email: 'ed@test.local', role: 'editor', districtId: null },
  district_manager: { id: 3, name: 'DM Pune', email: 'dm@test.local', role: 'district_manager', districtId: 26 },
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
    'GET /admin/registrations': page(),
    'GET /admin/sponsors': page(),
    'GET /admin/forms/vendor_registration': { key: 'vendor_registration', title: 'Stall registration form', fields: [] },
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
    expect(links).toEqual(expect.arrayContaining(['Portal Overview', 'Events & Stalls', 'Applicants', 'Local Sponsors', 'Event Media', 'GIS Analytics']))
    for (const hidden of ['Dashboard', 'Page Sections', 'Enquiries', 'Admin Users', 'Form Builder', 'Sponsor Approvals', 'Districts']) {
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
    expect(navLinks()).toEqual(expect.arrayContaining(['Dashboard', 'Admin Users', 'Applicants', 'Sponsor Approvals', 'Form Builder', 'Districts']))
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
    })
    const items = NAV_GROUPS.flatMap(g => g.items)
    const visible = role => items.filter(i => navVisible(i, ctx(role))).map(i => i.label)
    expect(visible('district_manager').every(l => items.find(i => i.label === l).portal)).toBe(true)
    expect(visible('editor').some(l => items.find(i => i.label === l).portal)).toBe(false)
    expect(visible('superadmin')).toHaveLength(items.length)
  })
})

describe('portal forms', () => {
  it('validates events like the server', () => {
    const base = { district_id: '', title_mr: 'x', venue_mr: 'y', start_date: '2026-11-10', end_date: '2026-11-09', quotas: { general: 2, ews: -1, sponsored: '1.5' } }
    expect(Object.keys(validateEvent(base, { needDistrict: false })).sort()).toEqual(['end_date', 'quotas.ews', 'quotas.sponsored'])
    expect(validateEvent({ ...base, end_date: '2026-11-12', quotas: { general: 1, ews: 0, sponsored: 0 } }, { needDistrict: true })).toEqual({ district_id: 'Choose the district' })
  })

  it('validates form-builder definitions like the server', () => {
    const errs = validateDefinition('Form', [
      { key: 'aadhaar', label_mr: 'a', type: 'text', options: [] },
      { key: 'size', label_mr: '', type: 'select', options: [] },
      { key: 'size', label_mr: 'b', type: 'text', options: [] },
    ])
    expect(errs).toEqual({
      'fields.0.key': 'This key is used by a built-in field',
      'fields.1.label_mr': 'Marathi label is required',
      'fields.1.options': 'A dropdown needs at least one option',
      'fields.2.key': 'Each field needs a unique key',
    })
  })

  it('lets a district manager create an event with stall quotas in their district', async () => {
    const { calls, user } = renderAdmin('/admin/portal/events', {
      as: 'district_manager',
      api: { 'POST /admin/events': body => ({ id: 11, ...body }) },
    })
    await user.click(await screen.findByRole('button', { name: /New event/ }))
    const dialog = screen.getByRole('dialog', { name: 'New event' })
    expect(within(dialog).queryByLabelText(/^District/)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Create event' }))
    expect(within(dialog).getByText('Marathi title is required')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText(/Title \(Marathi\)/), 'पुणे थेट बाजार')
    await user.type(within(dialog).getByLabelText(/Venue \(Marathi\)/), 'शिवाजीनगर')
    for (const [label, n] of [['General', '20'], ['EWS / Reserved', '5'], ['Sponsored', '3']]) {
      const input = within(dialog).getByLabelText(label)
      await user.clear(input)
      await user.type(input, n)
    }
    await user.click(within(dialog).getByRole('button', { name: 'Create event' }))
    await waitFor(() => expect(calls.some(c => c.method === 'POST' && c.path === '/admin/events')).toBe(true))
    const body = calls.find(c => c.method === 'POST' && c.path === '/admin/events').body
    expect(body).toMatchObject({ district_id: null, title_mr: 'पुणे थेट बाजार', quotas: { general: 20, ews: 5, sponsored: 3 }, status: 'draft' })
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

  it('saves custom questions from the form builder', async () => {
    const { calls, user } = renderAdmin('/admin/portal/form-builder', {
      as: 'superadmin',
      api: { 'PUT /admin/forms/vendor_registration': body => ({ key: 'vendor_registration', ...body }) },
    })
    await user.click(await screen.findByRole('button', { name: /Add question/ }))
    await user.type(screen.getByLabelText('Label (English)'), 'Years in business')
    expect(screen.getByLabelText(/^Key/)).toHaveValue('years_in_business')
    await user.click(screen.getByRole('button', { name: /Save form/ }))
    expect(screen.getByText('Marathi label is required')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Label \(Marathi\)/), 'व्यवसायाची वर्षे')
    await user.selectOptions(screen.getByLabelText('Type'), 'number')
    await user.click(screen.getByRole('button', { name: /Save form/ }))
    await waitFor(() => expect(calls.some(c => c.method === 'PUT')).toBe(true))
    expect(calls.find(c => c.method === 'PUT').body.fields).toEqual([
      expect.objectContaining({ key: 'years_in_business', label_mr: 'व्यवसायाची वर्षे', label_en: 'Years in business', type: 'number', required: false }),
    ])
  })
})
