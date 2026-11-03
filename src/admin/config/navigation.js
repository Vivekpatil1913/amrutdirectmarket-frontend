import {
  Activity, BadgeCheck, Building2, CalendarDays, ClipboardList, Contact2, FileText, Footprints, FormInput, Gauge,
  Handshake, Image, Images, Inbox, LayoutDashboard, LayoutTemplate, Link2, ListChecks, Map as MapIcon, MapPinned, Menu,
  Quote, Settings, ShieldCheck, Sparkles, Stamp, Tags, UserCheck, Users, Zap,
} from 'lucide-react'
import { COLLECTION_UI } from './collections.js'

const c = key => ({ to: `/admin/content/${key}`, label: COLLECTION_UI[key].title })

// Sidebar groups; `role` hides an item from users below that role (the server
// enforces the same rule). Website CMS items need at least the editor role;
// `portal` items are the Bajar Peth portal (district managers and super
// admins).
export const NAV_GROUPS = [
  {
    label: 'Bajar Peth',
    items: [
      { to: '/admin/portal', icon: Gauge, label: 'Portal Overview', portal: true },
      { to: '/admin/portal/events', icon: CalendarDays, label: 'Create Event (Bajar Peth)', portal: true },
      { to: '/admin/portal/applicants', icon: UserCheck, label: 'Applicants', portal: true },
      { to: '/admin/portal/sponsors', icon: Handshake, label: 'Local Sponsors', portal: true },
      { to: '/admin/portal/media', icon: Images, label: 'Event Media', portal: true },
      { to: '/admin/portal/analytics', icon: MapIcon, label: 'GIS Analytics', portal: true },
    ],
  },
  {
    label: 'Super Admin',
    items: [
      { to: '/admin/portal/event-approvals', icon: Stamp, label: 'Event Approvals', portal: true, role: 'superadmin' },
      { to: '/admin/portal/moderation', icon: ShieldCheck, label: 'Sponsor Approvals', portal: true, role: 'superadmin' },
      { to: '/admin/portal/form-builder', icon: FormInput, label: 'Form Builder', portal: true, role: 'superadmin' },
      { to: '/admin/portal/districts', icon: MapPinned, label: 'Districts', portal: true, role: 'superadmin' },
    ],
  },
  {
    label: 'Overview',
    items: [{ to: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard' }],
  },
  {
    label: 'Website',
    items: [
      { to: '/admin/sections', icon: LayoutTemplate, label: 'Page Sections' },
      { ...c('nav-items'), icon: Menu },
      { ...c('hero-facts'), icon: BadgeCheck },
      { ...c('quick-links'), icon: Zap },
    ],
  },
  {
    label: 'Market Content',
    items: [
      { ...c('categories'), icon: Tags },
      { ...c('highlights'), icon: Sparkles },
      { ...c('eligibility-groups'), icon: Users },
      { ...c('participation-steps'), icon: Footprints },
      { ...c('success-stories'), icon: Quote },
    ],
  },
  {
    label: 'Enquiries',
    items: [
      { to: '/admin/enquiries', icon: Inbox, label: 'Enquiries' },
      { ...c('enquiry-subjects'), icon: ListChecks },
    ],
  },
  {
    label: 'Settings',
    items: [
      { to: '/admin/sections/settings', icon: Settings, label: 'Site Settings & SEO', role: 'admin' },
      { to: '/admin/sections/contact', icon: Contact2, label: 'Contact Details', role: 'admin' },
      { ...c('social-links'), icon: Link2 },
      { to: '/admin/media', icon: Image, label: 'Media Library' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/admin/users', icon: Building2, label: 'Admin Users', role: 'superadmin' },
      { to: '/admin/activity', icon: Activity, label: 'Activity Log', role: 'admin' },
    ],
  },
]

const EXTRA = [
  { to: '/admin/profile', label: 'My Profile', group: 'Account', icon: ClipboardList },
  { to: '/admin/enquiries/', label: 'Enquiry Details', group: 'Enquiries', icon: FileText },
]

// Whether a nav item is offered to the signed-in user.
export const navVisible = (item, { can, isPortal }) =>
  item.portal ? isPortal && (!item.role || can(item.role)) : can(item.role ?? 'editor')

// Breadcrumb trail for the current path: longest matching nav entry wins.
export function trailFor(pathname) {
  const entries = [
    ...NAV_GROUPS.flatMap(g => g.items.map(i => ({ to: i.to, label: i.label, group: g.label }))),
    ...EXTRA,
  ].sort((a, b) => b.to.length - a.to.length)
  const hit = entries.find(e => pathname === e.to || pathname.startsWith(e.to.endsWith('/') ? e.to : `${e.to}/`))
  return hit ? [hit.group, hit.label] : ['Admin', 'Admin']
}
