import { useEffect, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'
import './MaharashtraMap.css'

// Interactive Leaflet map of Maharashtra, shared by the public district map
// and the admin GIS dashboard. Leaflet is imported on demand, so pages that
// never show a map do not download it.
//
// points: [{ id, lat, lng, label, sub, radius, active }] — one circle marker
// each; `active` markers use the brand colour. onSelect(id) on click/Enter.

export const MAHARASHTRA_BOUNDS = [
  [15.6, 72.6],
  [22.1, 80.9],
]

export default function MaharashtraMap({ points, onSelect, selectedId, height = 420, ariaLabel, loadingText, failedText }) {
  const el = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const leaflet = useRef(null)
  const select = useRef(onSelect)
  const [status, setStatus] = useState('loading')
  select.current = onSelect

  useEffect(() => {
    let cancelled = false
    import('leaflet')
      .then(mod => {
        if (cancelled || !el.current) return
        const L = mod.default ?? mod
        leaflet.current = L
        map.current = L.map(el.current, {
          scrollWheelZoom: false,
          maxBounds: [[14.5, 71.5], [23, 82]],
          minZoom: 6,
        }).fitBounds(MAHARASHTRA_BOUNDS)
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 12,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map.current)
        layer.current = L.layerGroup().addTo(map.current)
        setStatus('ready')
      })
      .catch(() => !cancelled && setStatus('failed'))
    return () => {
      cancelled = true
      map.current?.remove()
      map.current = null
    }
  }, [])

  // (Re)draw markers whenever the data or selection changes.
  useEffect(() => {
    const L = leaflet.current
    if (status !== 'ready' || !L || !layer.current) return
    layer.current.clearLayers()
    for (const p of points) {
      const selected = p.id === selectedId
      const marker = L.circleMarker([p.lat, p.lng], {
        radius: p.radius ?? (p.active ? 9 : 5),
        weight: selected ? 3 : 1.5,
        color: selected ? '#5a2a0c' : p.active ? '#a34e1c' : '#8c7b6e',
        fillColor: p.active ? '#d96922' : '#d8cfc6',
        fillOpacity: p.active ? 0.85 : 0.6,
        className: `mh-marker${p.active ? ' is-active' : ''}`,
      })
      marker.bindTooltip(p.sub ? `${p.label} · ${p.sub}` : p.label, { direction: 'top' })
      marker.on('click', () => select.current?.(p.id))
      marker.addTo(layer.current)
    }
  }, [points, selectedId, status])

  return (
    <div className="mh-map" style={{ '--mh-map-h': `${height}px` }}>
      <div ref={el} className="mh-map__canvas" role="region" aria-label={ariaLabel} />
      {status !== 'ready' && (
        <p className="mh-map__state" role="status">
          {status === 'failed' ? failedText : loadingText}
        </p>
      )}
    </div>
  )
}
