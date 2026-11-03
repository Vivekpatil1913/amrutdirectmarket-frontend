// Role rules shared by routing, navigation and the auth context. The API
// enforces the same rules; these only decide what the UI offers.

// CMS hierarchy: superadmin > admin > editor. A district manager is outside
// it (rank 0) — no website CMS, only the Thet Bajar Peth portal.
export const RANK = { editor: 1, admin: 2, superadmin: 3 }

export const PORTAL_ROLES = ['district_manager', 'superadmin']

export const canRole = (user, role) => Boolean(user) && (RANK[user.role] ?? 0) >= RANK[role]
export const isPortalUser = user => Boolean(user) && PORTAL_ROLES.includes(user.role)
export const isManager = user => user?.role === 'district_manager'

// Where a user lands after signing in (or on /admin).
export const homeFor = user => (isManager(user) ? '/admin/portal' : '/admin/dashboard')
