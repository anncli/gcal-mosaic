import { DateTime } from 'luxon'
import { localBoundary } from '../dates'
import { monthRegions } from './config'
import type { CalendarEvent, MosaicConfig, RenderableRectangle } from './types'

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
  const { timeZone, visibleStartHour, visibleEndHour, width, height, monthColumns } = config
  const compressed = config.timeMode === 'compressed'
  const unoccupiedTimeScale = config.unoccupiedTimeScale ?? 0.2

  if (!DateTime.now().setZone(timeZone).isValid
    || !Number.isInteger(visibleStartHour) || !Number.isInteger(visibleEndHour)
    || visibleStartHour < 0 || visibleEndHour > 24 || visibleStartHour >= visibleEndHour
    || !Number.isInteger(monthColumns) || monthColumns < 1 || monthColumns > 12
    || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new RangeError('Invalid mosaic time zone, visible hours, or dimensions.')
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
  let nextEvent = 0
  let ongoing: CalendarEvent[] = []

  for (const region of monthRegions(config)) {
    const { first, days, dayWidth, x: monthLeft, y: monthTop, height: monthHeight } = region

    for (let dayIndex = 0; dayIndex < days; dayIndex++) {
      const date = first.plus({ days: dayIndex })
      const windowStart = localBoundary(date, visibleStartHour, timeZone).toMillis()
      const windowEnd = localBoundary(date, visibleEndHour, timeZone).toMillis()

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
      const dayLeft = monthLeft + dayIndex * dayWidth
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
