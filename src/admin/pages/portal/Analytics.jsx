import { useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useResource } from '../../hooks/useApi.js'
import { PageHeader } from '../../components/ui/ViewRow.jsx'
import MaharashtraMap from '../../../components/maps/MaharashtraMap.jsx'
import { CASTE_LABEL, QUOTA_LABEL, REG_STATUS } from '../../lib/portal.js'

const NF = new Intl.NumberFormat('en-IN')
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0)

const METRICS = {
  applicants: 'Applicants',
  stalls_booked: 'Stalls booked',
  events: 'Events',
  sponsors: 'Sponsors',
}

function Bars({ rows, label, value, total }) {
  if (!rows.length) return <p className="a-text-muted a-text-sm">No data yet.</p>
  return (
    <ul className="pt-bars">
      {rows.map(r => (
        <li key={label(r)}>
          <span className="pt-bars__label">{label(r)}</span>
          <span className="pt-bars__track"><span style={{ width: `${pct(value(r), total)}%` }} /></span>
          <span className="pt-bars__value">{NF.format(value(r))}</span>
        </li>
      ))}
    </ul>
  )
}

// Statewide GIS report for super admins (one district for a manager): a
// Leaflet map with each district's circle sized by the chosen metric, plus
// the numbers behind it.
export default function Analytics() {
  const { data, loading, error, refetch } = useResource('/admin/analytics')
  const [metric, setMetric] = useState('applicants')
  const [selected, setSelected] = useState(null)

  const points = useMemo(() => {
    const rows = data?.districts ?? []
    const max = Math.max(1, ...rows.map(d => d[metric]))
    return rows.map(d => ({
      id: d.id,
      lat: d.lat,
      lng: d.lng,
      label: d.name_en,
      sub: `${METRICS[metric]}: ${NF.format(d[metric])}`,
      active: d[metric] > 0,
      radius: d[metric] > 0 ? 6 + Math.round((d[metric] / max) * 18) : 4,
    }))
  }, [data, metric])

  const t = data?.totals
  const ranked = [...(data?.districts ?? [])].sort((a, b) => b[metric] - a[metric] || a.name_en.localeCompare(b.name_en))
  const focus = data?.districts.find(d => d.id === selected)
  const statusTotal = (data?.statuses ?? []).reduce((n, s) => n + s.total, 0)
  const casteTotal = (data?.castes ?? []).reduce((n, s) => n + s.total, 0)

  return (
    <>
      <PageHeader
        title="GIS Analytics"
        desc={data?.scope === 'district' ? 'Your district’s events, stalls and applicants.' : 'Events, stall bookings, applicants and sponsors across Maharashtra.'}
      >
        <button type="button" className="a-btn a-btn-ghost" onClick={refetch}><RefreshCw size={16} /> Refresh</button>
      </PageHeader>

      {error && <div className="a-notice a-notice-bad"><span className="a-notice-title">{error}</span></div>}
      {loading && !data && <p className="a-text-muted">Loading…</p>}

      {t && (
        <>
          <div className="a-stat-grid">
            {[
              ['Published events', t.events, `${t.liveEvents} live · ${t.upcomingEvents} upcoming`],
              ['Stall occupancy', `${pct(t.stallsBooked, t.stallsTotal)}%`, `${NF.format(t.stallsBooked)} of ${NF.format(t.stallsTotal)} stalls`],
              ['Applicants', NF.format(t.applicants), `${NF.format(t.approved)} approved · ${NF.format(t.waitlisted)} waitlisted`],
              ['Approved sponsors', NF.format(t.sponsors), null],
              ...(data.scope === 'state' ? [['Districts with events', `${t.districtsActive} / ${data.districts.length}`, null]] : []),
            ].map(([label, value, sub]) => (
              <div key={label} className="a-stat-tile">
                <div className="a-stat-label">{label}</div>
                <div className="a-stat-value">{value}</div>
                {sub && <div className="a-stat-sub">{sub}</div>}
              </div>
            ))}
          </div>

          <section className="a-card a-panel">
            <div className="a-panel-head a-flex-between a-gap-2" style={{ flexWrap: 'wrap' }}>
              <div>
                <h2 className="a-panel-title">District map</h2>
                <p className="a-panel-desc">Circle size shows the selected measure. Click a district for its figures.</p>
              </div>
              <select className="a-select" value={metric} onChange={e => setMetric(e.target.value)} aria-label="Map measure">
                {Object.entries(METRICS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="a-panel-body pt-map-grid">
              <MaharashtraMap points={points} selectedId={selected} onSelect={setSelected} height={460} ariaLabel="Maharashtra districts" loadingText="Loading map…" failedText="The map could not be loaded; the table below has the same figures." />
              <aside className="pt-map-side">
                {focus ? (
                  <>
                    <h3 className="a-panel-title">{focus.name_en}</h3>
                    <dl className="pt-dl">
                      <dt>Events</dt><dd>{focus.events} ({focus.live_events} live, {focus.upcoming_events} upcoming)</dd>
                      <dt>Stalls booked</dt><dd>{focus.stalls_booked} / {focus.stalls_total}</dd>
                      <dt>Applicants</dt><dd>{focus.applicants}</dd>
                      <dt>Approved</dt><dd>{focus.approved}</dd>
                      <dt>Waitlisted</dt><dd>{focus.waitlisted}</dd>
                      <dt>Sponsors</dt><dd>{focus.sponsors}</dd>
                    </dl>
                  </>
                ) : (
                  <p className="a-text-muted a-text-sm">Select a district on the map.</p>
                )}
              </aside>
            </div>
          </section>

          <div className="a-detail-grid a-mt-1">
            <section className="a-card a-panel">
              <div className="a-panel-head"><h2 className="a-panel-title">Applications by status</h2></div>
              <div className="a-panel-body a-mt-1">
                <Bars rows={data.statuses} total={statusTotal} label={r => REG_STATUS[r.status]?.label ?? r.status} value={r => r.total} />
              </div>
            </section>
            <section className="a-card a-panel">
              <div className="a-panel-head"><h2 className="a-panel-title">Stall quotas booked</h2></div>
              <div className="a-panel-body a-mt-1">
                <ul className="pt-bars">
                  {data.quotas.map(q => (
                    <li key={q.quota_type}>
                      <span className="pt-bars__label">{QUOTA_LABEL[q.quota_type]}</span>
                      <span className="pt-bars__track"><span style={{ width: `${pct(q.booked, q.total)}%` }} /></span>
                      <span className="pt-bars__value">{q.booked}/{q.total}</span>
                    </li>
                  ))}
                </ul>
                {!data.quotas.length && <p className="a-text-muted a-text-sm">No published events yet.</p>}
              </div>
            </section>
            <section className="a-card a-panel">
              <div className="a-panel-head"><h2 className="a-panel-title">Applicants by caste category</h2></div>
              <div className="a-panel-body a-mt-1">
                <Bars rows={data.castes} total={casteTotal} label={r => CASTE_LABEL[r.caste_category] ?? r.caste_category} value={r => r.total} />
              </div>
            </section>
          </div>

          <section className="a-card a-mt-1">
            <div className="a-table-scroll">
              <table className="a-table">
                <thead>
                  <tr>
                    <th>District</th><th>Events</th><th>Live</th><th>Stalls booked</th><th>Applicants</th><th>Approved</th><th>Waitlisted</th><th>Sponsors</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map(d => (
                    <tr key={d.id} className={d.id === selected ? 'pt-row-on' : undefined} onClick={() => setSelected(d.id)}>
                      <td className="td-bold">{d.name_en}</td>
                      <td>{d.events}</td>
                      <td>{d.live_events}</td>
                      <td>{d.stalls_booked} / {d.stalls_total}</td>
                      <td>{d.applicants}</td>
                      <td>{d.approved}</td>
                      <td>{d.waitlisted}</td>
                      <td>{d.sponsors}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  )
}
