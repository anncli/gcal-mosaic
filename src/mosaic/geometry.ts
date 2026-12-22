import { DateTime } from 'luxon'
import type { CalendarEvent, MosaicConfig, RenderableRectangle } from './types'

const monthsPerYear = 12

function localBoundary(date: DateTime, hour: number, timeZone: string) {
  const civilDate = hour === 24 ? date.plus({ days: 1 }) : date
  const local = DateTime.fromObject(
    { year: civilDate.year, month: civilDate.month, day: civilDate.day, hour: hour % 24 },
    { zone: timeZone },
  )

  // Choose the earlier instant if a clock hour occurs twice.
  return Math.min(...local.getPossibleOffsets().map((offset) => offset.toMillis()))
}

function compareText(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0
}

function compareEvents(a: CalendarEvent, b: CalendarEvent) {
  return a.startMs - b.startMs || a.endMs - b.endMs
    || compareText(a.calendarId, b.calendarId) || compareText(a.id, b.id)
}

function occupiedDuration(events: readonly CalendarEvent[], windowStart: number, windowEnd: number) {
  // Events are sorted by start time, so only count time beyond the coverage already seen.
  let coveredThrough = windowStart
  let duration = 0
  for (const event of events) {
    const end = Math.min(event.endMs, windowEnd)
    duration += Math.max(0, end - Math.max(coveredThrough, event.startMs))
    coveredThrough = Math.max(coveredThrough, end)
  }
  return duration
}

export function calculateMosaic(
  events: readonly CalendarEvent[],
  config: MosaicConfig,
): RenderableRectangle[] {
  const { year, timeZone, visibleStartHour, visibleEndHour, width, height, monthColumns } = config
  const compressed = config.timeMode === 'compressed'
  const unoccupiedTimeScale = config.unoccupiedTimeScale ?? 0.2

  if (!Number.isInteger(year) || year < 1 || year > 9999
    || !DateTime.fromObject({ year }, { zone: timeZone }).isValid
    || !Number.isInteger(visibleStartHour) || !Number.isInteger(visibleEndHour)
    || visibleStartHour < 0 || visibleEndHour > 24 || visibleStartHour >= visibleEndHour
    || !Number.isInteger(monthColumns) || monthColumns < 1 || monthColumns > monthsPerYear
    || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new RangeError('Invalid mosaic year, time zone, visible hours, or dimensions.')
  }
  if (compressed && (!Number.isFinite(unoccupiedTimeScale) || unoccupiedTimeScale < 0 || unoccupiedTimeScale > 1)) {
    throw new RangeError('Unoccupied time scale must be between 0 and 1.')
  }

  const included = new Set(config.calendarIds)
  const sorted = events.filter((event) =>
    included.has(event.calendarId) && !event.allDay
    && Number.isFinite(event.startMs) && Number.isFinite(event.endMs) && event.endMs > event.startMs,
  ).sort(compareEvents)
  const rectangles: RenderableRectangle[] = []
  const monthWidth = width / monthColumns
  const monthHeight = height / Math.ceil(monthsPerYear / monthColumns)
  let nextEvent = 0
  let ongoing: CalendarEvent[] = []

  for (let month = 1; month <= monthsPerYear; month++) {
    const column = (month - 1) % monthColumns
    const monthTop = Math.floor((month - 1) / monthColumns) * monthHeight
    const firstOfMonth = DateTime.utc(year, month, 1)
    const daysInMonth = firstOfMonth.daysInMonth ?? 0

    for (let dayIndex = 0; dayIndex < daysInMonth; dayIndex++) {
      const date = firstOfMonth.plus({ days: dayIndex })
      const windowStart = localBoundary(date, visibleStartHour, timeZone)
      const windowEnd = localBoundary(date, visibleEndHour, timeZone)

      // A skipped civil date or a window entirely inside a clock jump stays empty.
      if (windowStart >= windowEnd || DateTime.fromMillis(windowStart, { zone: timeZone }).day !== date.day) {
        continue
      }

      ongoing = ongoing.filter((event) => event.endMs > windowStart)
      while (nextEvent < sorted.length && sorted[nextEvent].startMs < windowEnd) {
        const event = sorted[nextEvent++]
        if (event.endMs > windowStart) ongoing.push(event)
      }
      if (ongoing.length === 0) continue

      // Clipping preserves the sorted order of start instants, including ties at the window edge.
      const boundaries = ongoing.flatMap((event) => [
        { at: Math.max(event.startMs, windowStart), event, starts: true },
        { at: Math.min(event.endMs, windowEnd), event, starts: false },
      ]).sort((a, b) => a.at - b.at)

      const active = new Set<CalendarEvent>()
      const dayLeft = (column + dayIndex / daysInMonth) * monthWidth
      const dayWidth = monthWidth / daysInMonth
      const windowDuration = windowEnd - windowStart
      let visualDuration = windowDuration
      if (compressed) {
        const occupied = occupiedDuration(ongoing, windowStart, windowEnd)
        visualDuration = occupied + (windowDuration - occupied) * unoccupiedTimeScale
      }
      let elapsedOccupied = 0
      let index = 0

      while (index < boundaries.length) {
        const top = boundaries[index].at
        do {
          const { event, starts } = boundaries[index++]
          if (starts) active.add(event)
          else active.delete(event)
        } while (boundaries[index]?.at === top)

        if (index === boundaries.length) break
        if (active.size === 0) continue
        const bottom = boundaries[index].at
        const duration = bottom - top
        const elapsed = top - windowStart
        const visualElapsed = compressed
          ? elapsedOccupied + (elapsed - elapsedOccupied) * unoccupiedTimeScale
          : elapsed
        const y = monthTop + visualElapsed / visualDuration * monthHeight
        const sliceHeight = duration / visualDuration * monthHeight
        elapsedOccupied += duration
        const laneWidth = dayWidth / active.size
        let lane = 0

        for (const event of active) {
          rectangles.push({
            x: dayLeft + lane++ * laneWidth,
            y,
            width: laneWidth,
            height: sliceHeight,
            color: event.color,
          })
        }
      }
    }
  }

  return rectangles
}
