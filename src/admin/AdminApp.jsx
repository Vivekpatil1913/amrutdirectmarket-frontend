import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { AdminAuthProvider } from './context/AdminAuthContext.jsx'
import { ToastProvider } from './components/ui/Toast.jsx'
import { AdminLayout, AdminSpinner, CmsRoutes, PortalRoutes, RequireRole } from './components/layout/AdminLayout.jsx'
import { useAdminAuth } from './context/AdminAuthContext.jsx'
import { homeFor } from './lib/roles.js'
import { COLLECTION_UI } from './config/collections.js'
import './styles/admin.css'
import './styles/portal.css'

const Login = lazy(() => import('./pages/Login.jsx'))
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const SectionsList = lazy(() => import('./pages/SectionsList.jsx'))
const SectionEdit = lazy(() => import('./pages/SectionEdit.jsx'))
const SectionView = lazy(() => import('./pages/SectionView.jsx'))
const CollectionPage = lazy(() => import('./pages/CollectionPage.jsx'))
const Enquiries = lazy(() => import('./pages/Enquiries.jsx'))
const EnquiryDetail = lazy(() => import('./pages/EnquiryDetail.jsx'))
const Media = lazy(() => import('./pages/Media.jsx'))
const Users = lazy(() => import('./pages/Users.jsx'))
const ActivityLog = lazy(() => import('./pages/ActivityLog.jsx'))
const Profile = lazy(() => import('./pages/Profile.jsx'))
const PortalDashboard = lazy(() => import('./pages/portal/PortalDashboard.jsx'))
const PortalEvents = lazy(() => import('./pages/portal/Events.jsx'))
const Applicants = lazy(() => import('./pages/portal/Applicants.jsx'))
const Sponsors = lazy(() => import('./pages/portal/Sponsors.jsx'))
const SponsorQueue = lazy(() => import('./pages/portal/SponsorQueue.jsx'))
const EventApprovals = lazy(() => import('./pages/portal/EventApprovals.jsx'))
const Stories = lazy(() => import('./pages/portal/Stories.jsx'))
const EventMedia = lazy(() => import('./pages/portal/EventMedia.jsx'))
const Analytics = lazy(() => import('./pages/portal/Analytics.jsx'))
const FormBuilder = lazy(() => import('./pages/portal/FormBuilder.jsx'))
const Districts = lazy(() => import('./pages/portal/Districts.jsx'))

function Collection() {
  const { name } = useParams()
  if (!COLLECTION_UI[name]) return <AdminNotFound />
  return <CollectionPage key={name} name={name} />
}

// /admin → the signed-in user's home (CMS dashboard or district portal).
function RoleHome() {
  const { user, loading } = useAdminAuth()
  if (loading) return <AdminSpinner />
  return <Navigate to={user ? homeFor(user) : 'login'} replace />
}

function AdminNotFound() {
  return (
    <div className="a-card">
      <div className="a-empty-state">
        <p className="a-empty-title">Page not found</p>
        <a href="/admin" className="a-btn a-btn-secondary a-mt-1">
          Go to home
        </a>
      </div>
    </div>
  )
}

// Mounted at /admin/* by src/App.jsx.
export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <ToastProvider>
        <Suspense fallback={<AdminSpinner />}>
          <Routes>
            <Route path="login" element={<Login />} />
            <Route index element={<RoleHome />} />
            <Route element={<AdminLayout />}>
              <Route element={<CmsRoutes />}>
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="sections" element={<SectionsList />} />
                <Route path="sections/:key" element={<SectionEdit />} />
                <Route path="sections/:key/view" element={<SectionView />} />
                <Route path="content/:name" element={<Collection />} />
                <Route path="enquiries" element={<Enquiries />} />
                <Route path="enquiries/:id" element={<EnquiryDetail />} />
                <Route path="media" element={<Media />} />
                <Route path="users" element={<RequireRole role="superadmin"><Users /></RequireRole>} />
                <Route path="activity" element={<RequireRole role="admin"><ActivityLog /></RequireRole>} />
              </Route>
              <Route path="portal" element={<PortalRoutes />}>
                <Route index element={<PortalDashboard />} />
                <Route path="events" element={<PortalEvents />} />
                <Route path="applicants" element={<Applicants />} />
                <Route path="sponsors" element={<Sponsors />} />
                <Route path="media" element={<EventMedia />} />
                <Route path="stories" element={<Stories />} />
                <Route path="analytics" element={<Analytics />} />
                <Route element={<PortalRoutes approver />}>
                  <Route path="event-approvals" element={<EventApprovals />} />
                </Route>
                <Route element={<PortalRoutes role="superadmin" />}>
                  <Route path="moderation" element={<SponsorQueue />} />
                  <Route path="form-builder" element={<FormBuilder />} />
                  <Route path="districts" element={<Districts />} />
                </Route>
              </Route>
              <Route path="profile" element={<Profile />} />
              <Route path="*" element={<AdminNotFound />} />
            </Route>
          </Routes>
        </Suspense>
      </ToastProvider>
    </AdminAuthProvider>
  )
}
