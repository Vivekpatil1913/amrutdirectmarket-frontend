import { useEffect, useRef, useState } from 'react'
import { DISTRICT_SHAPES, MAP_HEIGHT, MAP_WIDTH } from './maharashtraDistricts'
import './MaharashtraSvgMap.css'

const MAX_ZOOM = 8
const DRAG_PX = 6
const HOVER_CLOSE_MS = 200

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const contain = ({ k, x, y }) => ({
  k,
  x: clamp(x, MAP_WIDTH - MAP_WIDTH * k, 0),
  y: clamp(y, MAP_HEIGHT - MAP_HEIGHT * k, 0),
})
const zoomed = (v, factor, px, py) => {
  const k = clamp(v.k * factor, 1, MAX_ZOOM)
  const r = k / v.k
  return contain({ k, x: px - (px - v.x) * r, y: py - (py - v.y) * r })
}

// District map of Maharashtra. items: [{ code, label, tooltip, active }]. An
// active district opens renderPopover(code, close) on hover, tap or Enter.
// Pinch, the zoom buttons and dragging move the map; until it is zoomed, one
// finger still scrolls the page.
export default function MaharashtraSvgMap({ items, selectedCode, renderPopover, labels }) {
  const svg = useRef(null)
  const popover = useRef(null)
  const pointers = useRef(new Map())
  const pinch = useRef(null)
  const dragged = useRef(false)
  const travelled = useRef(0)
  const closeTimer = useRef(0)
  const opener = useRef(null)
  const [view, setView] = useState({ k: 1, x: 0, y: 0 })
  const [open, setOpen] = useState(null)
  const byCode = new Map(items.map(i => [i.code, i]))

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  const close = () => {
    setOpen(null)
    opener.current?.focus()
    opener.current = null
  }
  const keepOpen = () => window.clearTimeout(closeTimer.current)
  const closeSoon = () => {
    keepOpen()
    closeTimer.current = window.setTimeout(() => setOpen(o => (o?.pinned ? o : null)), HOVER_CLOSE_MS)
  }
  const hover = code => {
    keepOpen()
    setOpen(o => (o?.pinned ? o : { code }))
  }
  const toggle = code => {
    keepOpen()
    setOpen(o => (o?.pinned && o.code === code ? null : { code, pinned: true }))
  }

  // Keyboard users land in the popover, so its link is the next Tab stop.
  useEffect(() => {
    if (open?.pinned && opener.current) popover.current?.focus()
  }, [open])

  const toMap = (clientX, clientY) => {
    const r = svg.current.getBoundingClientRect()
    return [((clientX - r.left) / r.width) * MAP_WIDTH, ((clientY - r.top) / r.height) * MAP_HEIGHT]
  }

  const onPointerDown = e => {
    pointers.current.set(e.pointerId, [e.clientX, e.clientY])
    dragged.current = false
    travelled.current = 0
    pinch.current = null
  }

  const onPointerMove = e => {
    const last = pointers.current.get(e.pointerId)
    if (!last) return
    pointers.current.set(e.pointerId, [e.clientX, e.clientY])

    if (pointers.current.size === 2) {
      const [[ax, ay], [bx, by]] = [...pointers.current.values()]
      const gap = Math.hypot(ax - bx, ay - by)
      const [mx, my] = toMap((ax + bx) / 2, (ay + by) / 2)
      if (pinch.current) {
        const { gap: was, mx: wasX, my: wasY } = pinch.current
        setView(v => {
          const next = zoomed(v, gap / was, mx, my)
          return contain({ ...next, x: next.x + mx - wasX, y: next.y + my - wasY })
        })
      }
      pinch.current = { gap, mx, my }
      dragged.current = true
      return
    }

    if (view.k === 1) return
    travelled.current += Math.hypot(e.clientX - last[0], e.clientY - last[1])
    if (travelled.current < DRAG_PX) return
    dragged.current = true
    const r = svg.current.getBoundingClientRect()
    const dx = ((e.clientX - last[0]) / r.width) * MAP_WIDTH
    const dy = ((e.clientY - last[1]) / r.height) * MAP_HEIGHT
    setView(v => contain({ ...v, x: v.x + dx, y: v.y + dy }))
  }

  const onPointerEnd = e => {
    pointers.current.delete(e.pointerId)
    pinch.current = null
  }

  const shape = open && DISTRICT_SHAPES.find(s => s.code === open.code)
  const left = shape ? ((shape.x * view.k + view.x) / MAP_WIDTH) * 100 : 0
  const top = shape ? ((shape.y * view.k + view.y) / MAP_HEIGHT) * 100 : 0
  const zoomBy = factor => setView(v => zoomed(v, factor, MAP_WIDTH / 2, MAP_HEIGHT / 2))

  return (
    <div className="mh-svg">
      <div className="mh-svg__frame">
        <svg
          ref={svg}
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          role="group"
          aria-label={labels.map}
          style={{ touchAction: view.k > 1 ? 'none' : 'pan-y' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onClick={e => {
            if (e.target === e.currentTarget && !dragged.current) setOpen(null)
          }}
        >
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {DISTRICT_SHAPES.map(({ code, d }) => {
              const item = byCode.get(code)
              if (!item) return <path key={code} d={d} aria-hidden="true" />
              const classes = [item.active && 'is-active', code === selectedCode && 'is-selected', code === open?.code && 'is-open']
              return (
                <path
                  key={code}
                  d={d}
                  data-district={code}
                  className={classes.filter(Boolean).join(' ') || undefined}
                  aria-label={item.tooltip}
                  {...(item.active
                    ? {
                        role: 'button',
                        tabIndex: 0,
                        'aria-expanded': code === open?.code,
                        onMouseEnter: () => hover(code),
                        onMouseLeave: closeSoon,
                        onClick: () => !dragged.current && toggle(code),
                        onKeyDown: e => {
                          if (e.key === 'Escape' && open) close()
                          if (e.key !== 'Enter' && e.key !== ' ') return
                          e.preventDefault()
                          opener.current = e.currentTarget
                          toggle(code)
                        },
                      }
                    : { role: 'img' })}
                >
                  <title>{item.tooltip}</title>
                </path>
              )
            })}
          </g>
        </svg>

        <div className="mh-svg__zoom">
          <button type="button" className="tb-round" onClick={() => zoomBy(1.6)} disabled={view.k >= MAX_ZOOM} aria-label={labels.zoomIn}>+</button>
          <button type="button" className="tb-round" onClick={() => zoomBy(1 / 1.6)} disabled={view.k <= 1} aria-label={labels.zoomOut}>−</button>
        </div>
      </div>

      {open && (
        <div
          ref={popover}
          tabIndex={-1}
          className={`mh-svg__popover${top < 45 ? ' is-below' : ''}`}
          style={{ '--mh-x': `${clamp(left, 18, 82)}%`, '--mh-y': `${clamp(top, 0, 100)}%` }}
          onMouseEnter={keepOpen}
          onMouseLeave={closeSoon}
          onKeyDown={e => e.key === 'Escape' && close()}
        >
          {renderPopover(open.code, close)}
        </div>
      )}
    </div>
  )
}
