import { DateTime, IANAZone } from 'luxon'
import type { CalendarEvent, CalendarMetadata } from '../mosaic/types'

interface CalendarListEntry {
  id?: string
  summary?: string
  summaryOverride?: string
  backgroundColor?: string
  colorId?: string
  timeZone?: string
  primary?: boolean
  selected?: boolean
  hidden?: boolean
  deleted?: boolean
  accessRole?: string
}

interface EventBoundary {
  date?: string
  dateTime?: string
  timeZone?: string
}

interface GoogleEvent {
  id?: string
  status?: string
  start?: EventBoundary
  end?: EventBoundary
  colorId?: string
  eventLabelId?: string
}

type Palette = Readonly<Record<string, { background?: string }>>

interface Colors {
  calendar?: Palette
  event?: Palette
}

interface LabelResponse {
  labelProperties?: { eventLabels?: { id: string; backgroundColor: string }[] }
}

interface Page<T> {
  items?: T[]
  nextPageToken?: string
}

export interface GoogleCalendar extends CalendarMetadata {
  timeZone?: string
  primary: boolean
  visible: boolean
}

const apiBase = 'https://www.googleapis.com/calendar/v3'
const neutralColor = '#85817D'
const calendarFields = 'nextPageToken,items(id,summary,summaryOverride,backgroundColor,colorId,timeZone,primary,selected,hidden)'
const eventFields = 'nextPageToken,items(id,status,start(date,dateTime,timeZone),end(date,dateTime,timeZone),colorId,eventLabelId)'

export class GoogleCalendarError extends Error {
  constructor(readonly status?: number) {
    super(status ? `Google Calendar request failed (${status}).` : 'Could not reach Google Calendar.')
  }
}

function hex(color?: string) {
  return color && /^#[\da-f]{6}$/i.test(color) ? color : undefined
}

export function normalizeCalendar(entry: CalendarListEntry, colors: Colors): GoogleCalendar | null {
  if (!entry.id || entry.deleted || entry.accessRole === 'freeBusyReader') return null

  return {
    id: entry.id,
    name: entry.summaryOverride?.trim() || entry.summary?.trim() || 'Untitled calendar',
    color: hex(entry.backgroundColor) ?? hex(colors.calendar?.[entry.colorId ?? '']?.background) ?? neutralColor,
    timeZone: entry.timeZone && IANAZone.isValidZone(entry.timeZone) ? entry.timeZone : undefined,
    primary: entry.primary === true,
    visible: entry.selected === true && !entry.hidden,
  }
}

export function initialCalendarIds(calendars: readonly GoogleCalendar[]) {
  return calendars.filter(({ visible }) => visible).map(({ id }) => id)
}

export function calendarTimeZone(calendars: readonly GoogleCalendar[], browserZone = DateTime.local().zoneName) {
  return calendars.find(({ primary }) => primary)?.timeZone ?? (IANAZone.isValidZone(browserZone) ? browserZone : 'UTC')
}

export function yearWindow(year: number, timeZone: string) {
  const midnight = (boundaryYear: number) => DateTime.fromObject({ year: boundaryYear, month: 1, day: 1 }, { zone: timeZone })
    .getPossibleOffsets().reduce((earlier, candidate) => candidate < earlier ? candidate : earlier)
  return { start: midnight(year), end: midnight(year + 1) }
}

export function normalizeEvent(
  event: GoogleEvent,
  calendar: Pick<GoogleCalendar, 'id' | 'color'>,
  calendarZone: string,
  eventPalette?: Palette,
  labels?: ReadonlyMap<string, string>,
): CalendarEvent | null {
  const { id, status, start, end, eventLabelId, colorId } = event
  if (!id || status === 'cancelled' || !start || !end) return null

  const allDay = Boolean(start.date && end.date && !start.dateTime && !end.dateTime)
  let startMs: number
  let endMs: number
  if (allDay && start.date && end.date) {
    startMs = DateTime.fromISO(start.date, { zone: calendarZone }).toMillis()
    endMs = DateTime.fromISO(end.date, { zone: calendarZone }).toMillis()
  } else if (start.dateTime && end.dateTime && !start.date && !end.date) {
    startMs = DateTime.fromISO(start.dateTime, { zone: start.timeZone || calendarZone }).toMillis()
    endMs = DateTime.fromISO(end.dateTime, { zone: end.timeZone || calendarZone }).toMillis()
  } else {
    return null
  }
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs >= endMs) return null

  return {
    id,
    calendarId: calendar.id,
    startMs,
    endMs,
    allDay,
    color: hex(labels?.get(eventLabelId ?? '')) ?? hex(eventPalette?.[colorId ?? '']?.background)
      ?? hex(calendar.color) ?? neutralColor,
  }
}

export function createGoogleCalendarProvider(
  token: string,
  canReadLabels: boolean,
  onUnauthorized: () => void,
  fetchApi: typeof fetch = fetch,
) {
  const controller = new AbortController()
  const labelCache = new Map<string, Promise<ReadonlyMap<string, string>>>()
  const eventCache = new Map<string, ReturnType<typeof readEvents>>()
  let colors: Colors = {}

  async function request<T>(path: string, parameters: Record<string, string>): Promise<T> {
    const url = new URL(`${apiBase}/${path}`)
    url.search = new URLSearchParams(parameters).toString()
    const response = await fetchApi(url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: controller.signal,
    }).catch(() => { throw new GoogleCalendarError() })
    if (!response.ok) {
      if (response.status === 401 && !controller.signal.aborted) onUnauthorized()
      throw new GoogleCalendarError(response.status)
    }
    return response.json() as Promise<T>
  }

  async function list<T>(path: string, parameters: Record<string, string>): Promise<T[]> {
    const items: T[] = []
    let pageToken: string | undefined
    do {
      const page: Page<T> = await request(path, pageToken ? { ...parameters, pageToken } : parameters)
      items.push(...(page.items ?? []))
      pageToken = page.nextPageToken
    } while (pageToken)
    return items
  }

  async function loadCalendars() {
    const [entries, palette] = await Promise.all([
      list<CalendarListEntry>('users/me/calendarList', {
        fields: calendarFields,
        showHidden: 'true',
        showDeleted: 'false',
        minAccessRole: 'reader',
        maxResults: '250',
      }),
      request<Colors>('colors', { fields: 'calendar,event' }),
    ])
    colors = palette
    return entries.flatMap((entry) => normalizeCalendar(entry, colors) ?? [])
  }

  function loadLabels(calendarId: string) {
    const cached = labelCache.get(calendarId)
    if (cached) return cached
    const labels = request<LabelResponse>(`calendars/${encodeURIComponent(calendarId)}`, {
      fields: 'labelProperties/eventLabels(id,backgroundColor)',
    }).then(({ labelProperties }) => new Map(labelProperties?.eventLabels?.map(({ id, backgroundColor }) => [id, backgroundColor])))
      .catch((error: unknown) => {
        if (error instanceof GoogleCalendarError && (error.status === 403 || error.status === 404)) {
          return new Map<string, string>()
        }
        labelCache.delete(calendarId)
        throw error
      })
    labelCache.set(calendarId, labels)
    return labels
  }

  async function readEvents(calendar: GoogleCalendar, year: number, timeZone: string) {
    const { start, end } = yearWindow(year, timeZone)
    const entries = await list<GoogleEvent>(`calendars/${encodeURIComponent(calendar.id)}/events`, {
      fields: eventFields,
      timeMin: start.toISO({ suppressMilliseconds: true })!,
      timeMax: end.toISO({ suppressMilliseconds: true })!,
      timeZone,
      singleEvents: 'true',
      showDeleted: 'false',
      maxResults: '2500',
    })
    const activeLabelIds = new Set(entries.flatMap(({ eventLabelId, status }) =>
      eventLabelId && status !== 'cancelled' ? [eventLabelId] : [],
    ))
    const labels = canReadLabels && activeLabelIds.size ? await loadLabels(calendar.id) : undefined
    const events = entries.flatMap((entry) => {
      const event = normalizeEvent(entry, calendar, calendar.timeZone ?? timeZone, colors.event, labels)
      return event && event.startMs < end.toMillis() && event.endMs > start.toMillis() ? [event] : []
    })
    return { events, missingLabels: [...activeLabelIds].some((id) => !hex(labels?.get(id))) }
  }

  function loadEvents(calendar: GoogleCalendar, year: number, timeZone: string) {
    const key = JSON.stringify([calendar.id, year, timeZone])
    const cached = eventCache.get(key)
    if (cached) return cached
    const result = readEvents(calendar, year, timeZone).catch((error: unknown) => {
      eventCache.delete(key)
      throw error
    })
    eventCache.set(key, result)
    return result
  }

  function close() {
    controller.abort()
    eventCache.clear()
    labelCache.clear()
  }

  return { loadCalendars, loadEvents, close }
}
