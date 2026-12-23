import { presetPeriod, rangeWindow } from '../dates'
import { describe, expect, it, vi } from 'vitest'
import {
  calendarTimeZone, createGoogleCalendarProvider, GoogleCalendarError, initialCalendarIds,
  normalizeCalendar, normalizeEvent,
} from './googleCalendar'

const colors = {
  calendar: { '2': { background: '#778899' } },
  event: { '3': { background: '#112233' } },
}

const work = normalizeCalendar({
  id: 'work+shared@example.test',
  summary: 'Work',
  backgroundColor: '#123456',
  timeZone: 'America/Los_Angeles',
}, colors)!

const timed = {
  id: 'a',
  start: { dateTime: '2024-12-31T23:00:00-08:00' },
  end: { dateTime: '2025-01-01T02:00:00-08:00' },
}

describe('Google Calendar normalization', () => {
  it('uses explicit UTC offsets and endpoint zones without clipping midnight or year transitions', () => {
    const event = normalizeEvent(timed, work, 'Europe/Paris')
    expect(event).toEqual({
      id: 'a', calendarId: work.id, color: work.color, allDay: false,
      startMs: Date.parse('2025-01-01T07:00:00Z'), endMs: Date.parse('2025-01-01T10:00:00Z'),
    })
    expect(normalizeEvent({ ...timed, start: { dateTime: '2024-12-31T23:00:00', timeZone: 'America/Los_Angeles' } }, work, 'Europe/Paris')).toEqual(event)
  })

  it('keeps date-only events with exclusive ends in the calendar zone across DST', () => {
    expect(normalizeEvent({ id: 'all', start: { date: '2025-03-09' }, end: { date: '2025-03-10' } }, work, work.timeZone!))
      .toMatchObject({ allDay: true, startMs: Date.parse('2025-03-09T08:00:00Z'), endMs: Date.parse('2025-03-10T07:00:00Z') })
  })

  it('rejects cancelled, missing, mixed and invalid intervals', () => {
    for (const event of [
      { ...timed, status: 'cancelled' }, { ...timed, end: undefined }, { ...timed, id: undefined },
      { ...timed, end: { date: '2025-01-01' } }, { ...timed, end: { dateTime: 'invalid' } },
      { ...timed, end: timed.start },
    ]) expect(normalizeEvent(event, work, 'UTC')).toBeNull()
  })

  it('prefers custom labels, then the API event palette, calendar backgrounds, and neutral', () => {
    const event = { ...timed, colorId: '3', eventLabelId: 'label' }
    expect(normalizeEvent(event, work, 'UTC', colors.event, new Map([['label', '#ABCDEF']]))?.color).toBe('#ABCDEF')
    expect(normalizeEvent(event, work, 'UTC', colors.event)?.color).toBe('#112233')
    expect(normalizeEvent({ ...event, colorId: 'unavailable' }, work, 'UTC', colors.event)?.color).toBe('#123456')
    expect(normalizeEvent(timed, { ...work, color: '' }, 'UTC')?.color).toBe('#85817D')
    expect(normalizeCalendar({ id: 'x', colorId: '2', backgroundColor: '#ABCDEF' }, colors)?.color).toBe('#ABCDEF')
    expect(normalizeCalendar({ id: 'x', colorId: '2' }, colors)?.color).toBe('#778899')
    expect(normalizeCalendar({ id: 'x', colorId: 'unknown' }, colors)?.color).toBe('#85817D')
  })

  it('preselects only visible calendars and keeps the primary zone independent of selection', () => {
    const calendars = [
      normalizeCalendar({ id: 'primary', primary: true, timeZone: 'Asia/Kathmandu', selected: false }, colors)!,
      normalizeCalendar({ id: 'shown', selected: true, summary: 'Original', summaryOverride: 'My calendar' }, colors)!,
      normalizeCalendar({ id: 'hidden', hidden: true, selected: true }, colors)!,
      normalizeCalendar({ id: 'unselected' }, colors)!,
    ]
    expect(initialCalendarIds(calendars)).toEqual(['shown'])
    expect(initialCalendarIds([calendars[0]])).toEqual([])
    expect(calendars[1].name).toBe('My calendar')
    expect(calendarTimeZone(calendars, 'Europe/Paris')).toBe('Asia/Kathmandu')
    expect(calendarTimeZone([], 'Europe/Paris')).toBe('Europe/Paris')
    expect(calendarTimeZone([], 'not-a-zone')).toBe('UTC')
    expect(normalizeCalendar({ id: 'busy', accessRole: 'freeBusyReader' }, colors)).toBeNull()
    expect(normalizeCalendar({ id: 'removed', deleted: true }, colors)).toBeNull()
  })

  it('uses explicit local Jan 1 boundaries for zones on either side of UTC', () => {
    const west = rangeWindow(presetPeriod('calendar', 2025).range, 'America/Los_Angeles')
    expect(west.start.toISO({ suppressMilliseconds: true })).toBe('2025-01-01T00:00:00-08:00')
    expect(west.end.toUTC().toISO()).toBe('2026-01-01T08:00:00.000Z')
    const east = rangeWindow(presetPeriod('calendar', 2024).range, 'Asia/Kathmandu')
    expect(east.start.toUTC().toISO()).toBe('2023-12-31T18:15:00.000Z')
    expect(east.end.diff(east.start, 'days').days).toBe(366)
  })
})

describe('Google Calendar REST provider', () => {
  it('paginates lists and events, requests minimal fields, and caches by calendar and annual date range', async () => {
    const fetchApi = vi.fn<typeof fetch>(async (input, init) => {
      expect(init).toMatchObject({ headers: { Authorization: 'Bearer fake' }, cache: 'no-store', credentials: 'omit' })
      const url = new URL(String(input))
      expect(url.origin).toBe('https://www.googleapis.com')
      const page = url.searchParams.get('pageToken')
      const path = url.pathname
      if (path.endsWith('/colors')) return Response.json(colors)
      if (path.endsWith('/calendarList')) {
        expect(url.searchParams.get('showHidden')).toBe('true')
        expect(url.searchParams.get('minAccessRole')).toBe('reader')
        return Response.json(page
          ? { items: [{ id: 'other', hidden: true }] }
          : { items: [{ id: work.id, selected: true, backgroundColor: work.color }], nextPageToken: 'list 2' })
      }
      if (path.endsWith('/events')) {
        const year = url.searchParams.get('timeMin')?.slice(0, 4)
        expect(path).toBe(`/calendar/v3/calendars/${encodeURIComponent(work.id)}/events`)
        expect(url.searchParams.get('timeMin')).toBe(`${year}-01-01T00:00:00-08:00`)
        expect(url.searchParams.get('timeMax')).toBe(`${Number(year) + 1}-01-01T00:00:00-08:00`)
        expect(url.searchParams.get('singleEvents')).toBe('true')
        expect(url.searchParams.get('showDeleted')).toBe('false')
        expect(url.searchParams.get('fields')).toBe('nextPageToken,items(id,status,start(date,dateTime,timeZone),end(date,dateTime,timeZone),colorId,eventLabelId)')
        if (!page) return Response.json({ nextPageToken: 'empty page' })
        return Response.json({ items: [
          { ...timed, eventLabelId: 'label' }, { id: 'cancelled', status: 'cancelled' },
          { ...timed, id: 'ends-at-boundary', end: { dateTime: '2025-01-01T00:00:00-08:00' } },
        ] })
      }
      expect(path).toBe(`/calendar/v3/calendars/${encodeURIComponent(work.id)}`)
      expect(url.searchParams.get('fields')).toBe('labelProperties/eventLabels(id,backgroundColor)')
      return Response.json({ labelProperties: { eventLabels: [{ id: 'label', backgroundColor: '#94ABCD' }] } })
    })
    const provider = createGoogleCalendarProvider('fake', true, vi.fn(), fetchApi)
    const list = await provider.loadCalendars()
    expect(list.map(({ id }) => id)).toEqual([work.id, 'other'])
    expect(initialCalendarIds(list)).toEqual([work.id])
    expect(fetchApi).toHaveBeenCalledTimes(3)

    const first = provider.loadEvents(list[0], presetPeriod('calendar', 2025).range, 'America/Los_Angeles')
    expect(provider.loadEvents(list[0], presetPeriod('calendar', 2025).range, 'America/Los_Angeles')).toBe(first)
    expect(await first).toEqual({
      events: [expect.objectContaining({ id: 'a', color: '#94ABCD', startMs: Date.parse('2025-01-01T07:00:00Z') })],
      missingLabels: false,
    })
    expect(await provider.loadEvents(list[0], presetPeriod('calendar', 2025).range, 'America/Los_Angeles')).toEqual(await first)
    expect(fetchApi).toHaveBeenCalledTimes(6)
    expect((await provider.loadEvents(list[0], presetPeriod('calendar', 2024).range, 'America/Los_Angeles')).events).toHaveLength(2)
    expect(fetchApi).toHaveBeenCalledTimes(8)
  })

  it('uses inclusive cross-year dates and caches separately by both bounds, calendar and zone', async () => {
    const fetchApi = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ items: [
      { id: 'ends-at-start', start: { dateTime: '2025-09-10T20:00:00-07:00' }, end: { dateTime: '2025-09-11T00:00:00-07:00' } },
      { id: 'overlaps-start', start: { dateTime: '2025-09-10T23:00:00-07:00' }, end: { dateTime: '2025-09-11T01:00:00-07:00' } },
      { id: 'overlaps-end', start: { dateTime: '2026-01-14T23:00:00-08:00' }, end: { dateTime: '2026-01-15T01:00:00-08:00' } },
      { id: 'starts-at-end', start: { dateTime: '2026-01-15T00:00:00-08:00' }, end: { dateTime: '2026-01-15T01:00:00-08:00' } },
    ] }))
    const provider = createGoogleCalendarProvider('fake', false, vi.fn(), fetchApi)
    const range = { start: '2025-09-11', end: '2026-01-14' }
    const zone = 'America/Los_Angeles'
    const first = provider.loadEvents(work, range, zone)
    expect(provider.loadEvents(work, { ...range }, zone)).toBe(first)
    expect((await first).events.map(({ id }) => id)).toEqual(['overlaps-start', 'overlaps-end'])
    const firstParams = new URL(String(fetchApi.mock.calls[0][0])).searchParams
    expect(firstParams.get('timeMin')).toBe('2025-09-11T00:00:00-07:00')
    expect(firstParams.get('timeMax')).toBe('2026-01-15T00:00:00-08:00')

    await provider.loadEvents(work, { ...range, start: '2025-09-12' }, zone)
    await provider.loadEvents(work, { ...range, end: '2026-01-13' }, zone)
    await provider.loadEvents(work, range, 'UTC')
    await provider.loadEvents({ ...work, id: 'second' }, range, zone)
    expect(fetchApi).toHaveBeenCalledTimes(5)
    expect(provider.loadEvents(work, range, zone)).toBe(first)
  })

  it('does not query Google for a civil day skipped by a time zone change', async () => {
    const fetchApi = vi.fn<typeof fetch>()
    const provider = createGoogleCalendarProvider('fake', false, vi.fn(), fetchApi)
    await expect(provider.loadEvents(work, { start: '2011-12-30', end: '2011-12-30' }, 'Pacific/Apia'))
      .resolves.toEqual({ events: [], missingLabels: false })
    expect(fetchApi).not.toHaveBeenCalled()
  })

  it('discards a partial failed list and retries all pages of that calendar', async () => {
    const fetchApi = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ items: [timed], nextPageToken: 'p2' }))
      .mockResolvedValueOnce(Response.json({ error: 'private response' }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ items: [timed] }))
    const unauthorized = vi.fn()
    const provider = createGoogleCalendarProvider('fake', false, unauthorized, fetchApi)
    await expect(provider.loadEvents(work, presetPeriod('calendar', 2025).range, 'UTC')).rejects.toMatchObject({ status: 503 })
    expect(unauthorized).not.toHaveBeenCalled()
    await expect(provider.loadEvents(work, presetPeriod('calendar', 2025).range, 'UTC')).resolves.toMatchObject({ events: [{ id: 'a' }] })
    expect(new URL(String(fetchApi.mock.calls[2][0])).searchParams.get('pageToken')).toBeNull()
  })

  it('handles network failures and invalidates the connection on an unauthorized response', async () => {
    const fetchApi = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('network failure'))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
    const unauthorized = vi.fn()
    const provider = createGoogleCalendarProvider('fake', true, unauthorized, fetchApi)
    await expect(provider.loadEvents(work, presetPeriod('calendar', 2025).range, 'UTC')).rejects.toBeInstanceOf(GoogleCalendarError)
    await expect(provider.loadEvents(work, presetPeriod('calendar', 2025).range, 'UTC')).rejects.toMatchObject({ status: 401 })
    expect(unauthorized).toHaveBeenCalledOnce()
  })

  it.each([true, false])('falls back to the calendar color when labels are unavailable (scope granted: %s)', async (canReadLabels) => {
    const fetchApi = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ items: [{ ...timed, eventLabelId: 'label' }] }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
    const provider = createGoogleCalendarProvider('fake', canReadLabels, vi.fn(), fetchApi)
    await expect(provider.loadEvents(work, presetPeriod('calendar', 2025).range, 'UTC')).resolves.toMatchObject({
      events: [{ color: work.color }], missingLabels: true,
    })
    expect(fetchApi).toHaveBeenCalledTimes(canReadLabels ? 2 : 1)
  })
})
