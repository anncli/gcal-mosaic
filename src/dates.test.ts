import { describe, expect, it } from 'vitest'
import { civilRange, formatDateRange, periodTitle, presetPeriod, rangeProblem, rangeWindow } from './dates'

describe('period dates', () => {
  it.each([
    ['calendar', '2026-01-01', '2026-12-31', 12, '2026'],
    ['academic', '2026-09-01', '2027-05-31', 9, '2026–2027'],
    ['fall', '2026-09-01', '2026-12-31', 4, 'Fall 2026'],
    ['spring', '2026-01-01', '2026-05-31', 5, 'Spring 2026'],
  ] as const)('calculates the %s preset', (kind, start, end, months, title) => {
    const period = presetPeriod(kind, 2026)
    expect(period.range).toEqual({ start, end })
    expect(civilRange(period.range).months).toBe(months)
    expect(periodTitle(period)).toBe(title)
  })

  it('accepts single days and twelve distinct months, including a leap day', () => {
    expect(rangeProblem({ start: '2024-02-29', end: '2024-02-29' })).toBe('')
    expect(rangeProblem({ start: '2024-02-29', end: '2025-01-15' })).toBe('')
  })

  it.each([
    ['', '2026-03-01'],
    ['2026-02-29', '2026-03-01'],
    ['2026-04-02', '2026-04-01'],
    ['2026-01-02', '2027-01-01'],
    ['2026-1-01', '2026-01-03'],
  ])('rejects invalid ranges %s to %s', (start, end) => {
    expect(rangeProblem({ start, end })).not.toBe('')
    expect(() => civilRange({ start, end })).toThrow(RangeError)
  })

  it('interprets the inclusive end as midnight after that date in the calendar zone', () => {
    const { start, end } = rangeWindow({ start: '2024-03-10', end: '2024-03-10' }, 'America/New_York')
    expect(start.toISO()).toBe('2024-03-10T00:00:00.000-05:00')
    expect(end.toISO()).toBe('2024-03-11T00:00:00.000-04:00')
    expect(end.diff(start, 'hours').hours).toBe(23)
  })

  it('formats custom dates without repeating the month or year where possible', () => {
    expect(formatDateRange({ start: '2024-02-29', end: '2024-02-29' })).toBe('Feb 29, 2024')
    expect(formatDateRange({ start: '2024-02-14', end: '2024-02-29' })).toBe('Feb 14–29, 2024')
    expect(formatDateRange({ start: '2024-02-14', end: '2024-03-08' })).toBe('Feb 14–Mar 8, 2024')
    expect(formatDateRange({ start: '2024-12-21', end: '2025-01-20' })).toBe('Dec 21, 2024–Jan 20, 2025')
  })
})
