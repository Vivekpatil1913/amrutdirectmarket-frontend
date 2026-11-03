import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import SlotCounter from './SlotCounter'
import { renderSite } from '../../test/utils'

const slots = (general, ews) => ({
  event_id: 1,
  bookable: true,
  quotas: { general: { total: 10, available: general }, ews: { total: 4, available: ews } },
  available: general + ews,
  total: 14,
  state: general + ews > 0 ? 'open' : 'waitlist',
})

describe('SlotCounter', () => {
  it('shows free stalls in total and per quota', () => {
    renderSite(<SlotCounter slots={slots(3, 1)} />)
    expect(screen.getByTestId('slots-available')).toHaveTextContent('4')
    expect(screen.getByTestId('slots-general')).toHaveTextContent('3')
    expect(screen.getByTestId('slots-ews')).toHaveTextContent('1')
    expect(screen.queryByText('Waitlist / Full')).not.toBeInTheDocument()
  })

  it('switches to the Waitlist / Full state at zero', () => {
    renderSite(<SlotCounter slots={slots(0, 0)} />)
    expect(screen.getByRole('status')).toHaveTextContent('Waitlist / Full')
    expect(screen.queryByTestId('slots-available')).not.toBeInTheDocument()
    expect(screen.getByText(/you join the waitlist/i)).toBeInTheDocument()
  })

  it('renders Marathi digits in Marathi', () => {
    renderSite(<SlotCounter slots={slots(3, 1)} />, { lang: 'mr' })
    expect(screen.getByTestId('slots-available')).toHaveTextContent('४')
  })
})
