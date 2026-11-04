import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// jsdom lacks these browser APIs used by the site.
Element.prototype.scrollIntoView = vi.fn()
Element.prototype.scrollBy = vi.fn()
window.ResizeObserver = class { observe() {} disconnect() {} }
window.scrollTo = vi.fn()

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})
