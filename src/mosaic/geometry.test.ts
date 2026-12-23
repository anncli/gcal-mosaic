import { civilRange, presetPeriod } from '../dates'
import { describe, expect, it } from 'vitest'
import { monthRegions, portraitLayout } from './config'
import { calculateMosaic } from './geometry'
import type { CalendarEvent, MosaicConfig } from './types'

const annual: MosaicConfig = {
  range: presetPeriod('calendar', 2024).range,
  timeZone: 'UTC',
  calendarIds: ['work', 'personal'],
  visibleStartHour: 8,
  visibleEndHour: 20,
  monthColumns: 3,
  width: 920,
  height: 960,
  backgroundColor: '#302C34',
}

const january = {
  ...annual, range: { start: '2024-01-01', end: '2024-01-31' }, monthColumns: 1, width: 310, height: 240,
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
    expect(calculateMosaic(events, annual)).toEqual([
      { x: 25, y: 0, width: 10, height: 20, color: 'jan' },
      { x: 5, y: 240, width: 10, height: 20, color: 'apr' },
      { x: 910, y: 720, width: 10, height: 20, color: 'dec' },
    ])
    expect(calculateMosaic(events, { ...annual, monthColumns: 4 })[1].x).toBeCloseTo(92 * annual.width / 123)
  })

  it.each([[2024, 29], [2025, 28], [1900, 28], [2000, 29]])(
    'fills February with the %i calendar’s %i days',
    (year, days) => {
      const events = [
        event('feb', `${year}-02-${days}T08:00Z`, `${year}-02-${days}T09:00Z`),
        event('mar', `${year}-03-01T08:00Z`, `${year}-03-01T09:00Z`),
      ]
      const [feb, march] = calculateMosaic(events, { ...annual, range: presetPeriod('calendar', year).range })
      expect(feb.width).toBe(10)
      expect(march.width).toBe(10)
      expect(march.x).toBe((92 - (62 + days)) * 5 + (31 + days) * 10)
      expect(feb.x + feb.width).toBe(march.x)
    },
  )

  it('positions and sizes events continuously, including fractional minutes', () => {
    const [rect] = calculateMosaic([event('a', '2024-01-01T09:15:30Z', '2024-01-01T10:45:45Z')], january)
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
    const original = calculateMosaic(events, january)
    expect(original).toEqual([
      { x: 0, y: 20, width: 10, height: 20, color: 'a' },
      { x: 0, y: 40, width: 5, height: 20, color: 'a' },
      { x: 5, y: 40, width: 5, height: 20, color: 'b' },
      { x: 0, y: 100, width: 10, height: 20, color: 'c' },
    ])
    expect(calculateMosaic(events, { ...january, timeMode: 'clock', unoccupiedTimeScale: 0 })).toEqual(original)
  })

  it('splits a multi-day event across month boundaries and clips each day separately', () => {
    const result = calculateMosaic([event('a', '2024-01-31T19:00Z', '2024-02-02T09:30Z')], annual)
    expect(result).toEqual([
      { x: 305, y: 220, width: 10, height: 20, color: 'a' },
      { x: 315, y: 0, width: 10, height: 240, color: 'a' },
      { x: 325, y: 0, width: 10, height: 30, color: 'a' },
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
    ], annual)
    expect(result).toEqual([
      { x: 5, y: 0, width: 10, height: 20, color: 'morning' },
      { x: 910, y: 940, width: 10, height: 20, color: 'evening' },
    ])
  })

  it('subdivides only overlapping time and expands a surviving event when others end', () => {
    const a = event('a', '2024-01-01T09:00Z', '2024-01-01T13:00Z')
    const b = event('b', '2024-01-01T10:00Z', '2024-01-01T12:00Z')
    const c = event('c', '2024-01-01T11:00Z', '2024-01-01T12:00Z')
    const next = event('next', '2024-01-01T13:00Z', '2024-01-01T14:00Z')
    expect(calculateMosaic([b, c, next, a], january)).toEqual([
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
    const result = calculateMosaic(events, january)
    expect(result).toEqual(calculateMosaic([...events].reverse(), january))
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
    expect(calculateMosaic(events, { ...january, calendarIds: ['work'] })).toEqual([
      { x: 0, y: 20, width: 10, height: 60, color: '#E2AB6E' },
    ])
    expect(calculateMosaic(events, { ...january, calendarIds: [] })).toEqual([])
  })

  it('places instants in the selected time zone and treats midnight as an exclusive end', () => {
    const events = [event('a', '2025-01-01T04:00Z', '2025-01-01T05:00Z')]
    const [late] = calculateMosaic(events, {
      ...annual, timeZone: 'America/New_York', visibleStartHour: 0, visibleEndHour: 24,
    })
    expect(late).toMatchObject({ x: 910, y: 950, width: 10, height: 10 })
    expect(calculateMosaic(events, annual)).toEqual([])
  })

  it('uses elapsed time on shorter and longer clock-change days', () => {
    const spring = event('spring', '2024-03-10T01:30-05:00', '2024-03-10T03:30-04:00')
    const fall = event('fall', '2024-11-03T01:30-04:00', '2024-11-03T01:30-05:00')
    const zoned = { ...annual, timeZone: 'America/New_York', visibleStartHour: 0, visibleEndHour: 24 }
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
  const compressed = { ...january, timeMode: 'compressed' } as const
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
    expect(calculateMosaic(events, { ...compressed, unoccupiedTimeScale: 1 })).toEqual(calculateMosaic(events, january))
  })
})

describe('date range layouts', () => {
  it('lays out September through May chronologically with the same day width across both years', () => {
    const settings = { ...annual, range: presetPeriod('academic', 2026).range, height: 900 }
    const days = ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01', '2027-05-01']
    const rects = calculateMosaic(days.map((day) => event(day, `${day}T08:00Z`, `${day}T09:00Z`)), settings)
    expect(rects.map(({ color }) => color)).toEqual(days)
    expect(rects.map(({ x }) => x)).toEqual([5, 305, 615, 10, 320, 630, 0, 310, 610])
    expect(rects.map(({ y }) => y)).toEqual([0, 0, 0, 300, 300, 300, 600, 600, 600])
    expect(rects.every(({ width }) => width === 10)).toBe(true)
  })

  it('uses three months above two centered months for the default spring range', () => {
    const spring = presetPeriod('spring', 2024)
    const settings = { ...annual, range: spring.range, width: 910, height: 900, ...portraitLayout(spring) }
    const days = ['01-01', '02-01', '03-01', '04-01', '05-01', '05-31']
    const rects = calculateMosaic(days.map((day) => event(day, `2024-${day}T08:00Z`, `2024-${day}T09:00Z`)), settings)
    expect(rects.map(({ x, y }) => [x, y])).toEqual([[0, 0], [310, 0], [600, 0], [150, 450], [450, 450], [750, 450]])
    expect(rects.every(({ width, height }) => width === 10 && height === 37.5)).toBe(true)
    expect(rects[3].x).toBe(settings.width - (rects[5].x + rects[5].width))
  })

  it.each([
    ['calendar', [3, 3, 3, 3]],
    ['academic', [3, 3, 3]],
    ['fall', [2, 2]],
    ['spring', [3, 2]],
  ] as const)('preserves the default %s month arrangement', (kind, expected) => {
    const period = presetPeriod(kind, 2026)
    const regions = monthRegions({ ...annual, range: period.range, ...portraitLayout(period) })
    const rowSizes = [...new Set(regions.map(({ y }) => y))].map((top) => regions.filter(({ y }) => y === top).length)
    expect(rowSizes).toEqual(expected)
  })

  it('packs partial months against adjacent days with no internal gaps and centers both rows', () => {
    const settings = {
      ...annual, width: 610, height: 800, monthColumns: 2,
      range: { start: '2026-04-12', end: '2026-07-18' },
    }
    const days = ['04-12', '04-30', '05-01', '05-31', '06-01', '06-30', '07-01', '07-18']
    const rects = calculateMosaic(days.map((day) => event(day, `2026-${day}T08:00Z`, `2026-${day}T09:00Z`)), settings)
    expect(rects.map(({ x, y }) => [x, y])).toEqual([[55, 0], [235, 0], [245, 0], [545, 0], [65, 400], [355, 400], [365, 400], [535, 400]])
    expect(rects.every(({ width }) => width === 10)).toBe(true)
  })

  it('uses only the selected days of partial months and clips both period boundaries', () => {
    const settings = {
      ...annual, width: 310, height: 480, monthColumns: 1, visibleStartHour: 0, visibleEndHour: 24,
      range: { start: '2024-02-28', end: '2024-03-03' },
    }
    expect(calculateMosaic([
      event('before', '2024-02-27T20:00Z', '2024-02-28T00:00Z'),
      event('first', '2024-02-27T23:30Z', '2024-02-28T01:00Z'),
      event('leap', '2024-02-29T00:00Z', '2024-02-29T01:00Z'),
      event('march', '2024-03-01T00:00Z', '2024-03-01T01:00Z'),
      event('last', '2024-03-03T23:00Z', '2024-03-04T05:00Z'),
      event('after', '2024-03-04T00:00Z', '2024-03-04T05:00Z'),
    ], settings)).toEqual([
      { x: 145, y: 0, width: 10, height: 10, color: 'first' },
      { x: 155, y: 0, width: 10, height: 10, color: 'leap' },
      { x: 140, y: 240, width: 10, height: 10, color: 'march' },
      { x: 160, y: 470, width: 10, height: 10, color: 'last' },
    ])
  })
})

describe('adaptive rows', () => {
  it.each([
    ['2026-04-30', '2026-06-01', [33]],
    ['2026-04-12', '2026-07-18', [50, 48]],
    ['2026-04-28', '2026-05-04', [7]],
    ['2026-05-01', '2026-05-31', [31]],
    ['2026-04-16', '2026-09-18', [76, 80]],
    ['2026-11-20', '2027-03-09', [55, 55]],
  ])('covers %s through %s in balanced chronological rows', (start, end, rowLengths) => {
    const range = { start, end }
    const settings = { ...annual, range, ...portraitLayout({ kind: 'custom', range }) }
    const { start: first, days } = civilRange(range)
    const dates = Array.from({ length: days }, (_, index) => first.plus({ days: index }).toISODate()!)
    const events = dates.map((date) => event(date, `${date}T08:00Z`, `${date}T09:00Z`))
    const rectangles = calculateMosaic([...events].reverse(), settings)
    const widest = Math.max(...rowLengths)
    const dayWidth = settings.width / widest
    const rowHeight = settings.height / rowLengths.length
    expect(settings.dayRows).toEqual(rowLengths)
    expect(rectangles.map(({ color }) => color)).toEqual(dates)

    let offset = 0
    for (const [row, length] of rowLengths.entries()) {
      const left = (settings.width - length * dayWidth) / 2
      const strips = rectangles.slice(offset, offset + length)
      for (const [index, rect] of strips.entries()) {
        expect(rect.x).toBeCloseTo(left + index * dayWidth)
        expect(rect.y).toBeCloseTo(row * rowHeight)
        expect(rect.width).toBe(dayWidth)
      }
      expect(strips.at(-1)!.x + dayWidth).toBeCloseTo(settings.width - left)
      offset += length
    }
    expect(offset).toBe(dates.length)
  })

  it('balances an adjusted calendar preset without isolating its short months', () => {
    const range = { start: '2026-04-30', end: '2026-06-01' }
    expect(portraitLayout({ ...presetPeriod('calendar', 2026), range }).dayRows).toEqual([33])
  })

  it('splits a month at a balanced break and clips a crossing event into both rows', () => {
    const range = { start: '2026-11-20', end: '2027-03-09' }
    const settings = {
      ...annual, range, width: 550, height: 480, visibleStartHour: 0, visibleEndHour: 24,
      ...portraitLayout({ kind: 'custom', range }),
    }
    const regions = monthRegions(settings)
    expect(regions.find(({ y }) => y === 240)?.first.toISODate()).toBe('2027-01-14')
    expect(calculateMosaic([
      event('overnight', '2027-01-13T23:00Z', '2027-01-14T01:00Z'),
    ], settings)).toEqual([
      { x: 540, y: 230, width: 10, height: 10, color: 'overnight' },
      { x: 0, y: 240, width: 10, height: 10, color: 'overnight' },
    ])
  })
})
