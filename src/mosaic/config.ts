import type { DateTime } from 'luxon'
import { civilRange, presetPeriod } from '../dates'
import type { DateRange, Period } from '../dates'
import type { MosaicConfig } from './types'

export const defaultMosaicSettings = {
  width: 3,
  height: 4,
  monthColumns: 3,
  visibleStartHour: 0,
  visibleEndHour: 24,
  timeMode: 'clock',
  backgroundColor: '#F3EFE6',
  backgroundStyle: 'solid',
  showMonthLabels: true,
} satisfies Omit<MosaicConfig, 'range' | 'timeZone' | 'calendarIds'>

const presetColumns = { calendar: 3, academic: 3, fall: 2, spring: 3 }

export function portraitLayout(period: Period): Pick<MosaicConfig, 'monthColumns' | 'dayRows'> {
  if (period.kind !== 'custom') {
    const suggested = presetPeriod(period.kind, period.year).range
    if (period.range.start === suggested.start && period.range.end === suggested.end) {
      return { monthColumns: presetColumns[period.kind] }
    }
  }

  return { monthColumns: defaultMosaicSettings.monthColumns, dayRows: balancedDayRows(period.range) }
}

function balancedDayRows(range: DateRange) {
  const { start, months, days } = civilRange(range)
  // A typical full-year row covers up to 92 days. Use that scale to choose a row count.
  const rowCount = Math.ceil(days / 92)
  if (rowCount === 1) return [days]

  const target = days / rowCount
  const minDays = Math.floor(target * 0.8)
  const maxDays = Math.ceil(target * 1.2)
  const splitCost = (target * 0.2) ** 2
  const monthStarts = new Set<number>()
  const firstMonth = start.startOf('month')
  for (let offset = 1; offset < months; offset++) {
    monthStarts.add(firstMonth.plus({ months: offset }).diff(start, 'days').days)
  }

  // At each possible cut, retain the best partition of the preceding days.
  let best = new Map([[0, { cost: 0, lengths: [] as number[] }]])
  for (let row = 1; row <= rowCount; row++) {
    const next = new Map<number, { cost: number; lengths: number[] }>()
    const remainingRows = rowCount - row
    for (const [covered, previous] of best) {
      for (let length = minDays; length <= maxDays; length++) {
        const cut = covered + length
        const remainingDays = days - cut
        if (remainingDays < remainingRows * minDays || remainingDays > remainingRows * maxDays) continue

        const penalty = cut === days || monthStarts.has(cut) ? 0 : splitCost
        const cost = previous.cost + (length - target) ** 2 + penalty
        if (cost < (next.get(cut)?.cost ?? Infinity)) {
          next.set(cut, { cost, lengths: [...previous.lengths, length] })
        }
      }
    }
    best = next
  }

  // The floor/ceiling of the target are always valid row lengths.
  return best.get(days)!.lengths
}

function presetRows(start: DateTime, end: DateTime, months: number, monthColumns: number) {
  const firstMonth = start.startOf('month')
  const lengths: number[] = []
  const capacities: number[] = []
  for (let index = 0; index < months; index++) {
    const fullDays = firstMonth.plus({ months: index }).daysInMonth!
    const selectedDays = (index === months - 1 ? end.day : fullDays) - (index === 0 ? start.day - 1 : 0)
    const row = Math.floor(index / monthColumns)
    lengths[row] = (lengths[row] ?? 0) + selectedDays
    capacities[row] = (capacities[row] ?? 0) + fullDays
  }
  return { lengths, capacity: Math.max(...capacities) }
}

export function monthRegions({
  range, width, height, monthColumns, dayRows,
}: Pick<MosaicConfig, 'range' | 'width' | 'height' | 'monthColumns' | 'dayRows'>) {
  const { start, end, months, days } = civilRange(range)
  if (dayRows && (dayRows.some((length) => !Number.isInteger(length) || length < 1)
    || dayRows.reduce((sum, length) => sum + length, 0) !== days)) {
    throw new RangeError('Mosaic rows must cover the selected dates exactly.')
  }

  const { lengths, capacity } = dayRows
    ? { lengths: dayRows, capacity: Math.max(...dayRows) }
    : presetRows(start, end, months, monthColumns)
  const dayWidth = width / capacity
  const rowHeight = height / lengths.length
  let first = start

  return lengths.flatMap((length, row) => {
    const left = (capacity - length) * dayWidth / 2
    const regions = []
    let used = 0

    while (used < length) {
      const days = Math.min(length - used, first.daysInMonth! - first.day + 1)
      regions.push({
        first, days, dayWidth, x: left + used * dayWidth, y: row * rowHeight,
        width: days * dayWidth, height: rowHeight,
      })
      first = first.plus({ days })
      used += days
    }

    return regions
  })
}
