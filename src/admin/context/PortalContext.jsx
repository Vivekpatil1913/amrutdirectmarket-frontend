import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../api/client.js'
import { useAdminAuth } from './AdminAuthContext.jsx'

// Districts and option lists for the Thet Bajar Peth portal, loaded once per
// session for district managers and super admins.
const PortalContext = createContext(null)

export function PortalProvider({ children }) {
  const { user, isPortal } = useAdminAuth()
  const [state, setState] = useState({ districts: [], meta: null, error: null })

  const load = useCallback(() => {
    Promise.all([api.get('/admin/districts'), api.get('/admin/portal/meta')])
      .then(([d, m]) => setState({ districts: d.data, meta: m.data, error: null }))
      .catch(err => setState(s => ({ ...s, error: err.message })))
  }, [])

  useEffect(() => {
    if (isPortal) load()
  }, [isPortal, load])

  const value = useMemo(() => {
    const byId = new Map(state.districts.map(d => [d.id, d]))
    return {
      ...state,
      // A divisional manager works with the districts of one division.
      districts: user?.role === 'divisional_manager' ? state.districts.filter(d => d.division === user.division) : state.districts,
      reload: load,
      districtById: id => byId.get(id),
      // The manager's own district; null for a (statewide) super admin.
      myDistrict: user?.role === 'district_manager' ? byId.get(user.districtId) ?? null : null,
    }
  }, [state, load, user])

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>
}

export function usePortal() {
  const ctx = useContext(PortalContext)
  if (!ctx) throw new Error('usePortal must be used within PortalProvider')
  return ctx
}
