import { describe, expect, it } from 'vitest'
import { calculateMosaic } from './geometry'
import type { CalendarEvent, MosaicConfig } from './types'

const config: MosaicConfig = {
  year: 2024,
  timeZone: 'UTC',
  calendarIds: ['work', 'personal'],
  visibleStartHour: 8,
  visibleEndHour: 20,
  monthColumns: 3,
  width: 930,
  height: 960,
  backgroundColor: '#302C34',
}

function event(id: string, start: string, end: string, fields: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id,
    calendarId: 'work',
    startMs: Date.parse(start),
    endMs: Date.parse(end),
    color: id,
    allDay: false,
    ...fields,
  }
}

describe('calculateMosaic', () => {
  it('places dates in chronological month rows and honors the number of columns', () => {
    const events = [
      event('dec', '2024-12-31T08:00Z', '2024-12-31T09:00Z'),
      event('apr', '2024-04-01T08:00Z', '2024-04-01T09:00Z'),
      event('jan', '2024-01-03T08:00Z', '2024-01-03T09:00Z'),
    ]
    expect(calculateMosaic(events, config)).toEqual([
      { x: 20, y: 0, width: 10, height: 20, color: 'jan' },
      { x: 0, y: 240, width: 310 / 30, height: 20, color: 'apr' },
      { x: 920, y: 720, width: 10, height: 20, color: 'dec' },
    ])
    expect(calculateMosaic(events, { ...config, monthColumns: 4 })[1]).toMatchObject({ x: 697.5, y: 0 })
  })

  it.each([[2024, 29], [2025, 28], [1900, 28], [2000, 29]])(
    'fills February with the %i calendar’s %i days',
    (year, days) => {
      const events = [
        event('feb', `${year}-02-${days}T08:00Z`, `${year}-02-${days}T09:00Z`),
        event('mar', `${year}-03-01T08:00Z`, `${year}-03-01T09:00Z`),
      ]
      const [feb, march] = calculateMosaic(events, { ...config, year })
      expect(feb.width).toBeCloseTo(310 / days)
      expect(feb.x + feb.width).toBeCloseTo(620)
      expect(march.x).toBe(620)
    },
  )

  it('positions and sizes events continuously, including fractional minutes', () => {
    const [rect] = calculateMosaic([event('a', '2024-01-01T09:15:30Z', '2024-01-01T10:45:45Z')], config)
    expect(rect.x).toBe(0)
    expect(rect.width).toBe(10)
    expect(rect.y).toBeCloseTo(25 + 1 / 6)
    expect(rect.height).toBeCloseTo(30 + 1 / 12)
  })

  it('keeps the original positions and lane widths when clock time is explicitly selected', () => {
    const events = [
      event('a', '2024-01-01T09:00Z', '2024-01-01T11:00Z'),
      event('b', '2024-01-01T10:00Z', '2024-01-01T11:00Z'),
      event('c', '2024-01-01T13:00Z', '2024-01-01T14:00Z'),
    ]
    const original = calculateMosaic(events, config)
    expect(original).toEqual([
      { x: 0, y: 20, width: 10, height: 20, color: 'a' },
      { x: 0, y: 40, width: 5, height: 20, color: 'a' },
      { x: 5, y: 40, width: 5, height: 20, color: 'b' },
      { x: 0, y: 100, width: 10, height: 20, color: 'c' },
    ])
    expect(calculateMosaic(events, { ...config, timeMode: 'clock', unoccupiedTimeScale: 0 })).toEqual(original)
  })

  it('splits a multi-day event across month boundaries and clips each day separately', () => {
    const result = calculateMosaic([event('a', '2024-01-31T19:00Z', '2024-02-02T09:30Z')], config)
    expect(result).toEqual([
      { x: 300, y: 220, width: 10, height: 20, color: 'a' },
      { x: 310, y: 0, width: 310 / 29, height: 240, color: 'a' },
      { x: (1 + 1 / 29) * 310, y: 0, width: 310 / 29, height: 30, color: 'a' },
    ])
  })

  it('clips the visible window, skips touch-only events, and clips at both edges of the year', () => {
    const result = calculateMosaic([
      event('before-year', '2023-12-01T00:00Z', '2023-12-31T23:59Z'),
      event('morning', '2023-12-31T22:00Z', '2024-01-01T09:00Z'),
      event('ends-at-start', '2024-01-01T06:00Z', '2024-01-01T08:00Z'),
      event('starts-at-end', '2024-01-01T20:00Z', '2024-01-01T22:00Z'),
      event('evening', '2024-12-31T19:00Z', '2025-01-01T09:00Z'),
      event('after-year', '2025-01-01T08:00Z', '2025-01-01T12:00Z'),
    ], config)
    expect(result).toEqual([
      { x: 0, y: 0, width: 10, height: 20, color: 'morning' },
      { x: 920, y: 940, width: 10, height: 20, color: 'evening' },
    ])
  })

  it('subdivides only overlapping time and expands a surviving event when others end', () => {
    const a = event('a', '2024-01-01T09:00Z', '2024-01-01T13:00Z')
    const b = event('b', '2024-01-01T10:00Z', '2024-01-01T12:00Z')
    const c = event('c', '2024-01-01T11:00Z', '2024-01-01T12:00Z')
    const next = event('next', '2024-01-01T13:00Z', '2024-01-01T14:00Z')
    expect(calculateMosaic([b, c, next, a], config)).toEqual([
      { x: 0, y: 20, width: 10, height: 20, color: 'a' },
      { x: 0, y: 40, width: 5, height: 20, color: 'a' },
      { x: 5, y: 40, width: 5, height: 20, color: 'b' },
      { x: 0, y: 60, width: 10 / 3, height: 20, color: 'a' },
      { x: 10 / 3, y: 60, width: 10 / 3, height: 20, color: 'b' },
      { x: 20 / 3, y: 60, width: 10 / 3, height: 20, color: 'c' },
      { x: 0, y: 80, width: 10, height: 20, color: 'a' },
      { x: 0, y: 100, width: 10, height: 20, color: 'next' },
    ])
  })

  it('orders clipped overlaps by original times, calendar ID, and then event ID', () => {
    const early = event('early', '2024-01-01T06:00Z', '2024-01-01T10:00Z')
    const a = event('a', '2024-01-01T07:00Z', '2024-01-01T09:00Z')
    const b = event('b', '2024-01-01T07:00Z', '2024-01-01T09:00Z')
    const personal = event('z', '2024-01-01T07:00Z', '2024-01-01T09:00Z', { calendarId: 'personal' })
    const events = [b, personal, a, early]
    const result = calculateMosaic(events, config)
    expect(result).toEqual(calculateMosaic([...events].reverse(), config))
    expect(result.map(({ color }) => color)).toEqual(['early', 'z', 'a', 'b', 'early'])
  })

  it('filters unchecked calendars and all-day or invalid events before assigning lanes', () => {
    const work = event('work', '2024-01-01T09:00Z', '2024-01-01T12:00Z', { color: '#E2AB6E' })
    const events = [
      work,
      event('personal', '2024-01-01T10:00Z', '2024-01-01T11:00Z', { calendarId: 'personal' }),
      event('all-day', '2024-01-01T00:00Z', '2024-01-02T00:00Z', { allDay: true }),
      event('zero', '2024-01-01T10:00Z', '2024-01-01T10:00Z'),
      event('invalid', 'invalid', '2024-01-01T10:00Z'),
    ]
    expect(calculateMosaic(events, { ...config, calendarIds: ['work'] })).toEqual([
      { x: 0, y: 20, width: 10, height: 60, color: '#E2AB6E' },
    ])
    expect(calculateMosaic(events, { ...config, calendarIds: [] })).toEqual([])
  })

  it('places instants in the selected time zone and treats midnight as an exclusive end', () => {
    const events = [event('a', '2025-01-01T04:00Z', '2025-01-01T05:00Z')]
    const [late] = calculateMosaic(events, {
      ...config, timeZone: 'America/New_York', visibleStartHour: 0, visibleEndHour: 24,
    })
    expect(late).toMatchObject({ x: 920, y: 950, width: 10, height: 10 })
    expect(calculateMosaic(events, config)).toEqual([])
  })

  it('uses elapsed time on shorter and longer clock-change days', () => {
    const spring = event('spring', '2024-03-10T01:30-05:00', '2024-03-10T03:30-04:00')
    const fall = event('fall', '2024-11-03T01:30-04:00', '2024-11-03T01:30-05:00')
    const zoned = { ...config, timeZone: 'America/New_York', visibleStartHour: 0, visibleEndHour: 24 }
    const [springRect, fallRect] = calculateMosaic([spring, fall], zoned)
    expect(springRect.y).toBeCloseTo(1.5 / 23 * 240)
    expect(springRect.height).toBeCloseTo(240 / 23)
    expect(fallRect.y).toBeCloseTo(720 + 1.5 / 25 * 240)
    expect(fallRect.height).toBeCloseTo(240 / 25)
    expect(calculateMosaic([spring], { ...zoned, visibleStartHour: 2, visibleEndHour: 3 })).toEqual([])
    expect(calculateMosaic([fall], { ...zoned, visibleStartHour: 1, visibleEndHour: 2 })[0].height).toBe(120)
  })
})

describe('compressed time', () => {
  const compressed = { ...config, timeMode: 'compressed' } as const
  const morning = event('morning', '2024-01-01T09:00Z', '2024-01-01T10:00Z')
  const afternoon = event('afternoon', '2024-01-01T12:00Z', '2024-01-01T15:00Z')

  it('weights leading, interior, and trailing gaps at 20% and normalizes the day height', () => {
    const [first, second, nextDay] = calculateMosaic([
      morning,
      afternoon,
      event('next-day', '2024-01-02T09:00Z', '2024-01-02T10:00Z'),
    ], compressed)

    // Four occupied hours and eight unoccupied hours produce 5.6 effective hours on day one.
    expect(first.y).toBeCloseTo(0.2 / 5.6 * 240)
    expect(first.height).toBeCloseTo(1 / 5.6 * 240)
    expect(second.y - (first.y + first.height)).toBeCloseTo(0.4 / 5.6 * 240)
    expect(second.height).toBeCloseTo(3 * first.height)
    expect(240 - (second.y + second.height)).toBeCloseTo(1 / 5.6 * 240)

    // The next day has one occupied hour and eleven unoccupied hours.
    expect(nextDay.x).toBe(10)
    expect(nextDay.y).toBeCloseTo(0.2 / 3.2 * 240)
    expect(nextDay.height).toBeCloseTo(1 / 3.2 * 240)
  })

  it('uses the union of clipped events from selected calendars and shares the time map across lanes', () => {
    const result = calculateMosaic([
      event('work', '2024-01-01T07:00Z', '2024-01-01T12:00Z'),
      event('personal', '2024-01-01T10:00Z', '2024-01-01T13:00Z', { calendarId: 'personal' }),
      event('excluded', '2024-01-01T15:00Z', '2024-01-01T18:00Z', { calendarId: 'other' }),
    ], compressed)

    // The clipped events cover five distinct hours, giving 6.4 effective hours.
    expect(result).toEqual([
      { x: 0, y: 0, width: 10, height: 75, color: 'work' },
      { x: 0, y: 75, width: 5, height: 75, color: 'work' },
      { x: 5, y: 75, width: 5, height: 75, color: 'personal' },
      { x: 0, y: 150, width: 10, height: 37.5, color: 'personal' },
    ])
  })

  it('emits no rectangles for days with no visible events, including at zero gap scale', () => {
    const emptyDays = [
      event('outside', '2024-01-01T06:00Z', '2024-01-01T08:00Z'),
      event('excluded', '2024-01-02T08:00Z', '2024-01-02T20:00Z', { calendarId: 'other' }),
      event('all-day', '2024-01-03T00:00Z', '2024-01-04T00:00Z', { allDay: true }),
    ]
    expect(calculateMosaic(emptyDays, compressed)).toEqual([])
    const afterEmpty = event('next', '2024-01-04T09:00Z', '2024-01-04T10:00Z')
    expect(calculateMosaic([...emptyDays, afterEmpty], { ...compressed, unoccupiedTimeScale: 0 })).toEqual([
      { x: 30, y: 0, width: 10, height: 240, color: 'next' },
    ])
  })

  it('allows the gap weight to be configured in the engine', () => {
    const events = [morning, afternoon]
    expect(calculateMosaic(events, { ...compressed, unoccupiedTimeScale: 0 })).toEqual([
      { x: 0, y: 0, width: 10, height: 60, color: 'morning' },
      { x: 0, y: 60, width: 10, height: 180, color: 'afternoon' },
    ])
    expect(calculateMosaic(events, { ...compressed, unoccupiedTimeScale: 1 })).toEqual(calculateMosaic(events, config))
  })
})
