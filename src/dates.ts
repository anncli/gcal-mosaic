import { DateTime } from 'luxon'

/** Inclusive ISO civil dates, independent of the rendering time zone. */
export interface DateRange {
  start: string
  end: string
}

export type Preset = 'calendar' | 'academic' | 'fall' | 'spring'
export type PeriodKind = Preset | 'custom'
export type Period = { kind: Preset; year: number; range: DateRange } | { kind: 'custom'; range: DateRange }

const maxMonths = 12

export function parseCivilDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null
  const date = DateTime.fromISO(value, { zone: 'UTC', locale: 'en-US' })
  return date.isValid ? date : null
}

function monthCount(start: DateTime, end: DateTime) {
  return (end.year - start.year) * 12 + end.month - start.month + 1
}

export function rangeProblem(range: DateRange) {
  const start = parseCivilDate(range.start)
  const end = parseCivilDate(range.end)
  if (!start || !end) return 'Enter a valid start and end date.'
  if (start > end) return 'The end date must be on or after the start date.'
  if (monthCount(start, end) > maxMonths) return 'Choose a range covering at most 12 calendar months.'
  return ''
}

export function civilRange(range: DateRange) {
  const start = parseCivilDate(range.start)
  const end = parseCivilDate(range.end)
  if (!start || !end || start > end || monthCount(start, end) > maxMonths) {
    throw new RangeError('Invalid date range.')
  }
  return { start, end, months: monthCount(start, end), days: end.diff(start, 'days').days + 1 }
}

export function localBoundary(date: DateTime, hour: number, timeZone: string) {
  const civilDate = hour === 24 ? date.plus({ days: 1 }) : date
  const local = DateTime.fromObject(
    { year: civilDate.year, month: civilDate.month, day: civilDate.day, hour: hour % 24 },
    { zone: timeZone },
  )
  // Choose the earlier instant if a clock hour occurs twice.
  return local.getPossibleOffsets().reduce((early, candidate) => candidate < early ? candidate : early)
}

export function rangeWindow(range: DateRange, timeZone: string) {
  const { start, end } = civilRange(range)
  return { start: localBoundary(start, 0, timeZone), end: localBoundary(end, 24, timeZone) }
}

const presetDates = {
  calendar: { first: '01-01', last: '12-31', yearOffset: 0 },
  academic: { first: '09-01', last: '05-31', yearOffset: 1 },
  fall: { first: '09-01', last: '12-31', yearOffset: 0 },
  spring: { first: '01-01', last: '05-31', yearOffset: 0 },
} as const

export function presetPeriod(kind: Preset, year: number): Extract<Period, { year: number }> {
  const { first, last, yearOffset } = presetDates[kind]
  return {
    kind, year,
    range: {
      start: `${String(year).padStart(4, '0')}-${first}`,
      end: `${String(year + yearOffset).padStart(4, '0')}-${last}`,
    },
  }
}

export function formatDateRange(range: DateRange) {
  const { start, end } = civilRange(range)
  if (range.start === range.end) return start.toFormat('MMM d, yyyy')
  if (start.year !== end.year) return `${start.toFormat('MMM d, yyyy')}–${end.toFormat('MMM d, yyyy')}`
  if (start.month === end.month) return `${start.toFormat('MMM d')}–${end.toFormat('d, yyyy')}`
  return `${start.toFormat('MMM d')}–${end.toFormat('MMM d, yyyy')}`
}

export function periodTitle(period: Period) {
  switch (period.kind) {
    case 'calendar': return String(period.year)
    case 'academic': return `${period.year}–${period.year + 1}`
    case 'fall': return `Fall ${period.year}`
    case 'spring': return `Spring ${period.year}`
    case 'custom': return formatDateRange(period.range)
  }
}
