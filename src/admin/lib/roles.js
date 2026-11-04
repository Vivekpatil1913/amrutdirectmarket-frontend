// Role rules shared by routing, navigation and the auth context. The API
// enforces the same rules; these only decide what the UI offers.

// CMS hierarchy: superadmin > admin > editor. District and divisional managers
// are outside it (rank 0) — no website CMS, only the Thet Bajar Peth portal.
export const RANK = { editor: 1, admin: 2, superadmin: 3 }

export const PORTAL_ROLES = ['district_manager', 'divisional_manager', 'superadmin']

export const DIVISIONS = {
  konkan: 'Konkan',
  pune: 'Pune',
  nashik: 'Nashik',
  'chh-sambhajinagar': 'Chhatrapati Sambhajinagar',
  amravati: 'Amravati',
  nagpur: 'Nagpur',
}

export const canRole = (user, role) => Boolean(user) && (RANK[user.role] ?? 0) >= RANK[role]
export const isPortalUser = user => Boolean(user) && PORTAL_ROLES.includes(user.role)
export const isManager = user => user?.role === 'district_manager'
export const isDivisional = user => user?.role === 'divisional_manager'
// Who approves events and success stories.
export const canApprove = user => user?.role === 'superadmin' || isDivisional(user)

// Where a user lands after signing in (or on /admin).
export const homeFor = user => (isManager(user) || isDivisional(user) ? '/admin/portal' : '/admin/dashboard')
