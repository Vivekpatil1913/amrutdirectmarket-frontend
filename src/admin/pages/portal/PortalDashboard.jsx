import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, Handshake, RefreshCw, Stamp, Store, UserCheck, Users } from 'lucide-react'
import { useList, useResource } from '../../hooks/useApi.js'
import { useAdminAuth } from '../../context/AdminAuthContext.jsx'
import { usePortal } from '../../context/PortalContext.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { PageHeader } from '../../components/ui/ViewRow.jsx'
import { fmtStamp } from '../../lib/format.js'
import { dateRange, districtName, eventTitle, PHASE, QUOTA_LABEL, REG_STATUS, stallTotals } from '../../lib/portal.js'

function Tile({ label, value, sub, icon: Icon, to }) {
  return (
    <Link to={to} className="a-stat-tile dash-stat-tile">
      <div className="dash-stat-top">
        <span className="a-stat-label">{label}</span>
        <span className="dash-stat-icon" style={{ color: 'var(--a-accent)', background: 'var(--a-accent-soft)' }}><Icon size={17} /></span>
      </div>
      <span className="a-stat-value">{value ?? '—'}</span>
      {sub && <span className="a-stat-sub">{sub}</span>}
    </Link>
  )
}

// Landing page of the portal: the manager's district (or the whole state for
// a super admin) at a glance, with what needs attention next.
export default function PortalDashboard() {
  const { isManager } = useAdminAuth()
  const { myDistrict } = usePortal()
  const report = useResource('/admin/analytics')
  const events = useList('/admin/events', { phase: 'upcoming', limit: 5, sort: 'start_date', order: 'asc' })
  const live = useList('/admin/events', { phase: 'live', limit: 5 })
  const pending = useList('/admin/registrations', { status: 'pending', limit: 6 })
  const awaiting = useList('/admin/events', { approval: 'pending', limit: 1 })
  const totals = report.data?.totals
  const current = [...live.data, ...events.data]

  return (
    <>
      <PageHeader
        title={isManager ? `${districtName(myDistrict) || 'District'} — District Manager Portal` : 'Bajar Peth — Statewide'}
        desc={isManager ? 'Your district’s events, stall inventory, applicants and sponsors.' : 'Every district’s events, stall inventory, applicants and sponsors.'}
      >
        <button type="button" className="a-btn a-btn-ghost" onClick={() => { report.refetch(); events.refetch(); live.refetch(); pending.refetch(); awaiting.refetch() }}>
          <RefreshCw size={16} /> Refresh
        </button>
        <Link to="/admin/portal/events?new=1" className="a-btn a-btn-primary"><CalendarDays size={16} /> Create event</Link>
      </PageHeader>

      {report.error && <div className="a-notice a-notice-bad" style={{ marginBottom: '1rem' }}><span className="a-notice-title">{report.error}</span></div>}

      <div className="a-stat-grid">
        <Tile label="Events" value={totals?.events} sub={totals && `${totals.liveEvents} live · ${totals.upcomingEvents} upcoming`} icon={CalendarDays} to="/admin/portal/events" />
        <Tile label="Stalls booked" value={totals && `${totals.stallsBooked} / ${totals.stallsTotal}`} sub="Across published events" icon={Store} to="/admin/portal/events" />
        <Tile label="Applicants" value={totals?.applicants} sub={totals && `${totals.approved} approved · ${totals.waitlisted} waitlisted`} icon={Users} to="/admin/portal/applicants" />
        <Tile
          label="Events awaiting approval"
          value={awaiting.meta?.total}
          sub={isManager ? 'Sent to the super admin' : 'From district managers'}
          icon={Stamp}
          to={isManager ? '/admin/portal/events' : '/admin/portal/event-approvals'}
        />
        <Tile label="Approved sponsors" value={totals?.sponsors} icon={Handshake} to="/admin/portal/sponsors" />
      </div>

      <div className="a-detail-grid">
        <section className="a-card a-panel">
          <div className="a-panel-head a-panel-head--row a-flex-between">
            <div>
              <h2 className="a-panel-title">Live & upcoming events</h2>
              <p className="a-panel-desc">Stall availability updates as applications arrive.</p>
            </div>
            <Link to="/admin/portal/events" className="a-btn a-btn-ghost a-btn-sm">All events <ArrowRight size={14} /></Link>
          </div>
          <div className="a-panel-body">
            {current.length === 0 ? (
              <p className="a-text-muted a-text-sm a-mt-1">No live or upcoming events.</p>
            ) : (
              <ul className="pt-list">
                {current.map(e => {
                  const s = stallTotals(e.quotas)
                  return (
                    <li key={e.id} className="pt-list-row">
                      <div>
                        <span className="td-bold">{eventTitle(e)}</span>
                        <span className="a-row-sub">{dateRange(e.start_date, e.end_date)} · {e.district_name_en}</span>
                      </div>
                      <div className="a-flex-center a-gap-2">
                        <Badge tone={PHASE[e.phase]?.tone}>{PHASE[e.phase]?.label}</Badge>
                        <span className="a-text-sm" title="Stalls booked / total">{s.booked}/{s.total}</span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="a-card a-panel">
          <div className="a-panel-head a-panel-head--row a-flex-between">
            <div>
              <h2 className="a-panel-title">Waiting for review</h2>
              <p className="a-panel-desc">Applications holding a stall that need a decision.</p>
            </div>
            <Link to="/admin/portal/applicants?status=pending" className="a-btn a-btn-ghost a-btn-sm">Review <UserCheck size={14} /></Link>
          </div>
          <div className="a-panel-body">
            {pending.data.length === 0 ? (
              <p className="a-text-muted a-text-sm a-mt-1">Nothing is waiting for review.</p>
            ) : (
              <ul className="pt-list">
                {pending.data.map(r => (
                  <li key={r.id} className="pt-list-row">
                    <div>
                      <span className="td-bold">{r.name} · {r.business_name}</span>
                      <span className="a-row-sub">{r.event_title_en || r.event_title_mr} · {QUOTA_LABEL[r.quota_type]} · {fmtStamp(r.created_at)}</span>
                    </div>
                    <Badge tone={REG_STATUS[r.status].tone}>{REG_STATUS[r.status].label}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </>
  )
}
