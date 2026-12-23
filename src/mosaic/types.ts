import type { DateRange } from '../dates'

export interface CalendarMetadata {
  id: string
  name: string
  color: string
}

export interface CalendarEvent {
  id: string
  calendarId: string
  /** Inclusive start and exclusive end, in Unix milliseconds. */
  startMs: number
  endMs: number
  color: string
  allDay: boolean
}

export type TimeMode = 'clock' | 'compressed'
export type BackgroundStyle = 'solid' | 'textured'

export interface MosaicConfig {
  range: DateRange
  timeZone: string
  calendarIds: readonly string[]
  visibleStartHour: number
  /** Use 24 for midnight at the end of the day. */
  visibleEndHour: number
  /** Defaults to clock time. */
  timeMode?: TimeMode
  /** The fraction of each gap retained in compressed mode, from 0 to 1. Defaults to 0.2. */
  unoccupiedTimeScale?: number
  monthColumns: number
  /** Consecutive day counts when rows are planned independently of month columns. */
  dayRows?: readonly number[]
  width: number
  height: number
  backgroundColor: string
  backgroundStyle?: BackgroundStyle
  showMonthLabels?: boolean
}

export interface RectangleBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface RenderableRectangle extends RectangleBounds {
  color: string
}
