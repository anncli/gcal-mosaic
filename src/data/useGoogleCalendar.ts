import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CalendarEvent } from '../mosaic/types'
import { loadGoogleIdentity, requestGoogleGrant, revokeGoogleGrant } from './googleAuth'
import type { GoogleGrant } from './googleAuth'
import { calendarTimeZone, createGoogleCalendarProvider, initialCalendarIds } from './googleCalendar'
import type { GoogleCalendar } from './googleCalendar'

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
const noCalendars: readonly GoogleCalendar[] = []
const noEvents: readonly CalendarEvent[] = []

type Identity = Awaited<ReturnType<typeof loadGoogleIdentity>>
type Provider = ReturnType<typeof createGoogleCalendarProvider>

interface Session {
  grant: GoogleGrant
  provider: Provider
}

interface EventResult {
  year: number
  calendarIds: readonly string[]
  events: CalendarEvent[]
  missingLabels: boolean
  failedCount: number
}

export function useGoogleCalendar(enabled: boolean, year: number) {
  const [identity, setIdentity] = useState<Identity>()
  const [identityError, setIdentityError] = useState(false)
  const [identityAttempt, retryIdentity] = useState(0)
  const sessionRef = useRef<Session | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [authorizing, setAuthorizing] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [authNotice, setAuthNotice] = useState('')
  const [calendars, setCalendars] = useState<readonly GoogleCalendar[]>()
  const [calendarIds, setCalendarIds] = useState<string[]>([])
  const [catalogError, setCatalogError] = useState(false)
  const [catalogAttempt, retryCatalog] = useState(0)
  const [result, setResult] = useState<EventResult>()
  const [eventAttempt, retryEvents] = useState(0)
  const timeZone = useMemo(() => calendarTimeZone(calendars ?? noCalendars), [calendars])

  const endSession = useCallback((active: Session, message: string) => {
    if (sessionRef.current !== active) return
    sessionRef.current = null
    active.provider.close()
    setSession(null)
    setCalendars(undefined)
    setCalendarIds([])
    setCatalogError(false)
    setResult(undefined)
    setAuthNotice(message)
  }, [])

  useEffect(() => {
    if (!clientId || identity) return
    let current = true
    void loadGoogleIdentity().then(
      (loaded) => { if (current) setIdentity(loaded) },
      () => { if (current) setIdentityError(true) },
    )
    return () => { current = false }
  }, [identity, identityAttempt])

  useEffect(() => {
    if (!session) return
    const timer = window.setTimeout(() => {
      endSession(session, 'Google Calendar access expired. Reconnect to continue.')
    }, Math.max(0, session.grant.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [session, endSession])

  useEffect(() => {
    if (!session) return
    let current = true
    void session.provider.loadCalendars().then(
      (list) => {
        if (!current || sessionRef.current !== session) return
        setCalendars(list)
        setCalendarIds(initialCalendarIds(list))
      },
      () => { if (current && sessionRef.current === session) setCatalogError(true) },
    )
    return () => { current = false }
  }, [session, catalogAttempt])

  useEffect(() => {
    if (!enabled || !session || !calendars || calendarIds.length === 0) return
    const selected = new Set(calendarIds)
    const included = calendars.filter(({ id }) => selected.has(id))
    let current = true

    async function load() {
      if (!session) return
      const events: CalendarEvent[] = []
      let missingLabels = false
      let failedCount = 0
      const parallelCalendars = 4
      for (let i = 0; i < included.length && current && sessionRef.current === session; i += parallelCalendars) {
        const batch = await Promise.allSettled(included.slice(i, i + parallelCalendars).map((calendar) =>
          session.provider.loadEvents(calendar, year, timeZone),
        ))
        for (const item of batch) {
          if (item.status === 'fulfilled') {
            events.push(...item.value.events)
            missingLabels ||= item.value.missingLabels
          } else {
            failedCount++
          }
        }
      }
      if (current && sessionRef.current === session) setResult({ year, calendarIds, events, missingLabels, failedCount })
    }

    void load()
    return () => { current = false }
  }, [enabled, session, calendars, calendarIds, year, timeZone, eventAttempt])

  async function connect() {
    if (!clientId || !identity || sessionRef.current || authorizing || disconnecting) return false
    setAuthorizing(true)
    setAuthNotice('')
    try {
      const grant = await requestGoogleGrant(identity, clientId)
      const active: Session = {
        grant,
        provider: createGoogleCalendarProvider(grant.accessToken, grant.canReadLabels, () => {
          endSession(active, 'Google Calendar access expired or was revoked. Reconnect to continue.')
        }),
      }
      sessionRef.current = active
      setSession(active)
      return true
    } catch (error) {
      setAuthNotice(error instanceof Error ? error.message : 'Could not connect to Google Calendar.')
      return false
    } finally {
      setAuthorizing(false)
    }
  }

  async function disconnect() {
    const active = sessionRef.current
    if (!active || !identity) return
    setDisconnecting(true)
    endSession(active, 'Disconnected from Google Calendar.')
    const revoked = await revokeGoogleGrant(identity, active.grant.accessToken)
    setDisconnecting(false)
    if (!revoked) setAuthNotice('Disconnected locally. To remove access in Google, use your Google Account settings.')
  }

  const currentResult = result?.year === year && result.calendarIds === calendarIds ? result : undefined

  return {
    configured: Boolean(clientId),
    identityReady: Boolean(identity),
    identityError,
    retryIdentity: () => { setIdentityError(false); retryIdentity((attempt) => attempt + 1) },
    authorizing,
    disconnecting,
    authNotice,
    connected: Boolean(session),
    canReadLabels: session?.grant.canReadLabels,
    connect,
    disconnect,
    calendars: calendars ?? noCalendars,
    calendarIds,
    setCalendarIds,
    timeZone,
    loadingCatalog: Boolean(session && !calendars && !catalogError),
    catalogError,
    retryCatalog: () => { setCatalogError(false); retryCatalog((attempt) => attempt + 1) },
    loadingEvents: Boolean(enabled && session && calendars && calendarIds.length && !currentResult),
    events: currentResult?.events ?? noEvents,
    missingLabels: currentResult?.missingLabels ?? false,
    failedCount: currentResult?.failedCount ?? 0,
    retryEvents: () => { setResult(undefined); retryEvents((attempt) => attempt + 1) },
  }
}
