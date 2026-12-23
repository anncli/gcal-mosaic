import { expect, it } from 'vitest'
import { rangeWindow } from '../dates'
import { generateMockEvents, mockTimeZone } from './mockCalendar'

it('returns the same synthetic events for overlapping ranges across a year boundary', () => {
  const range = { start: '2026-12-30', end: '2027-01-03' }
  const { start, end } = rangeWindow(range, mockTimeZone)
  const broad = generateMockEvents({ start: '2026-11-01', end: '2027-02-28' })
  const exact = generateMockEvents(range)

  expect(exact).toEqual(broad.filter((event) => event.startMs < end.toMillis() && event.endMs > start.toMillis()))
  expect(exact.some(({ id }) => id.startsWith('2026-'))).toBe(true)
  expect(exact.some(({ id }) => id.startsWith('2027-'))).toBe(true)
  const newYear = generateMockEvents({ start: '2027-01-01', end: '2027-01-01' })
  expect(newYear.some(({ startMs, endMs }) => startMs < Date.parse('2027-01-01T05:00Z') && endMs > Date.parse('2027-01-01T05:00Z'))).toBe(true)
})
