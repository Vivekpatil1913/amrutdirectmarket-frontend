import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { LanguageProvider } from '../i18n/LanguageContext'

const json = (status, body) => ({ ok: status < 400, status, json: async () => body })

// Stubs fetch with a route table: { 'GET /public/site': data | (body, url) => data }.
// A handler may return { status, error } to answer with an API error. Every
// call is recorded in `calls` as { method, path, body }.
export function mockApi(routes) {
  const calls = []
  const fetch = vi.fn(async (url, options = {}) => {
    const method = (options.method || 'GET').toUpperCase()
    const u = new URL(url, 'http://localhost')
    const path = u.pathname.replace(/^\/api\/v1/, '')
    const body = typeof options.body === 'string' ? JSON.parse(options.body) : options.body
    calls.push({ method, path, query: Object.fromEntries(u.searchParams), body })
    const handler = routes[`${method} ${path}`] ?? routes[`${method} ${path}${u.search}`]
    if (handler === undefined) return json(404, { error: { code: 'NOT_FOUND', message: `No mock for ${method} ${path}` } })
    const result = typeof handler === 'function' ? await handler(body, u) : handler
    if (result && result.status && result.error) return json(result.status, { error: result.error })
    return json(200, result && result.meta ? result : { data: result })
  })
  vi.stubGlobal('fetch', fetch)
  return calls
}

// English UI (the site defaults to Marathi).
export function renderSite(ui, { route = '/', lang = 'en' } = {}) {
  localStorage.setItem('amrut_lang', lang)
  return render(
    <MemoryRouter initialEntries={[route]}>
      <LanguageProvider>{ui}</LanguageProvider>
    </MemoryRouter>
  )
}

// A checksum-valid Aadhaar number built from 11 digits.
export async function validAadhaar(eleven = '23456789012') {
  const { verhoeffValid } = await import('../lib/vendorRules')
  for (let d = 0; d <= 9; d += 1) if (verhoeffValid(`${eleven}${d}`)) return `${eleven}${d}`
  throw new Error('unreachable')
}
