import { DateTime } from 'luxon'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { brand, brandColumnGradients } from './brand'
import googleLogo from './assets/google-g.png'
import { generateMockEvents, mockCalendars, mockTimeZone } from './data/mockCalendar'
import { useGoogleCalendar } from './data/useGoogleCalendar'
import { ExportDialog } from './ExportDialog'
import { Landing } from './Landing'
import { MosaicCanvas } from './MosaicCanvas'
import { defaultMosaicSettings } from './mosaic/config'
import { calculateMosaic } from './mosaic/geometry'
import type { BackgroundStyle, MosaicConfig, RenderableRectangle, TimeMode } from './mosaic/types'

const timeModes = [
  { value: 'clock', label: 'Clock time' },
  { value: 'compressed', label: 'Compressed' },
] as const
const backgroundStyles = [
  { value: 'solid', label: 'Solid' },
  { value: 'textured', label: 'Textured' },
] as const
const hours = Array.from({ length: 25 }, (_, hour) => hour)
const minYear = 1900
const maxYear = 2100

function formatHour(hour: number) {
  return `${String(hour).padStart(2, '0')}:00`
}

function MosaicPreview({ config, rectangles, status, source, zoneLabel }: {
  config: MosaicConfig
  rectangles: readonly RenderableRectangle[]
  status: string
  source: string
  zoneLabel: string
}) {
  const calendarCount = config.calendarIds.length
  const description = `${status}. ${source}. Visible hours ${formatHour(config.visibleStartHour)} to ${formatHour(config.visibleEndHour)}, ${zoneLabel}. ${calendarCount} calendars selected.`

  return (
    <figure className="preview">
      <div className="preview-surface">
        <MosaicCanvas config={config} rectangles={rectangles} description={description} />
      </div>
      <figcaption>
        <span aria-live="polite">{status}</span>
        <span>{zoneLabel}</span>
      </figcaption>
    </figure>
  )
}

export function App() {
  const [view, setView] = useState<'landing' | 'studio'>('landing')
  const mainRef = useRef<HTMLElement>(null)
  const previousView = useRef(view)
  const [year, setYear] = useState(() => DateTime.now().setZone(mockTimeZone).year)
  const [yearInput, setYearInput] = useState(String(year))
  const [source, setSource] = useState<'demo' | 'google'>('demo')
  const [demoCalendarIds, setDemoCalendarIds] = useState(() => mockCalendars.map(({ id }) => id))
  const [visibleStartHour, setVisibleStartHour] = useState(defaultMosaicSettings.visibleStartHour)
  const [visibleEndHour, setVisibleEndHour] = useState(defaultMosaicSettings.visibleEndHour)
  const [timeMode, setTimeMode] = useState<TimeMode>(defaultMosaicSettings.timeMode)
  const [backgroundStyle, setBackgroundStyle] = useState<BackgroundStyle>(defaultMosaicSettings.backgroundStyle)
  const [backgroundColor, setBackgroundColor] = useState(defaultMosaicSettings.backgroundColor)
  const [showMonthLabels, setShowMonthLabels] = useState<boolean>(defaultMosaicSettings.showMonthLabels)
  const [exportOpen, setExportOpen] = useState(false)

  const usingGoogle = source === 'google'
  const google = useGoogleCalendar(view === 'studio' && usingGoogle, year)

  useLayoutEffect(() => {
    if (previousView.current === view) return
    previousView.current = view
    window.scrollTo(0, 0)
    mainRef.current?.focus({ preventScroll: true })
  }, [view])
  const calendars = usingGoogle ? google.calendars : mockCalendars
  const calendarIds = usingGoogle ? google.calendarIds : demoCalendarIds
  const setCalendarIds = usingGoogle ? google.setCalendarIds : setDemoCalendarIds
  const timeZone = usingGoogle ? google.timeZone : mockTimeZone
  const demoEvents = useMemo(() => generateMockEvents(year), [year])
  const events = usingGoogle ? google.events : demoEvents
  const sourceLabel = usingGoogle
    ? google.connected ? 'Connected Google Calendar' : 'Google Calendar'
    : 'Synthetic calendar data'
  const geometryConfig = useMemo<MosaicConfig>(() => ({
    ...defaultMosaicSettings,
    year,
    timeZone,
    calendarIds,
    visibleStartHour,
    visibleEndHour,
    timeMode,
  }), [year, timeZone, calendarIds, visibleStartHour, visibleEndHour, timeMode])
  const rectangles = useMemo(() => calculateMosaic(events, geometryConfig), [events, geometryConfig])
  const config = useMemo<MosaicConfig>(() => ({
    ...geometryConfig,
    backgroundColor,
    backgroundStyle,
    showMonthLabels,
  }), [geometryConfig, backgroundColor, backgroundStyle, showMonthLabels])
  const eventsUnavailable = usingGoogle && calendarIds.length > 0 && google.failedCount === calendarIds.length
  const exportAvailable = !usingGoogle || (
    google.connected && !google.loadingCatalog && !google.catalogError && !google.loadingEvents && !eventsUnavailable
  )

  let previewStatus = `${year} mosaic`
  if (usingGoogle && !google.connected) previewStatus = 'Connect your calendar to preview'
  else if (usingGoogle && (google.loadingCatalog || google.loadingEvents)) previewStatus = 'Loading Google Calendar…'
  else if (usingGoogle && google.catalogError) previewStatus = 'Could not load calendars'
  else if (usingGoogle && !calendars.length) previewStatus = 'No readable calendars'
  else if (!calendarIds.length) previewStatus = 'No calendars selected'
  else if (eventsUnavailable) previewStatus = 'Could not load events'
  else if (!rectangles.length) previewStatus = 'No timed events in view'

  function updateYear(value: string) {
    setYearInput(value)
    const next = Number(value)
    if (Number.isInteger(next) && next >= minYear && next <= maxYear) setYear(next)
  }

  function openDemo() {
    setSource('demo')
    setView('studio')
  }

  async function openGoogle() {
    if (google.connected || await google.connect()) {
      setSource('google')
      setView('studio')
    }
  }

  function goHome() {
    setExportOpen(false)
    setView('landing')
  }

  const connectionLabel = google.identityError ? 'Retry Google connection'
    : google.authorizing ? 'Waiting for Google…'
    : google.disconnecting ? 'Disconnecting…'
    : google.configured && !google.identityReady ? 'Loading Google connection…'
    : !google.connected && usingGoogle && view === 'studio' ? 'Reconnect your calendar'
    : 'Connect your calendar'
  const connectionNotice = !google.configured ? 'Google Calendar connection is unavailable here. You can still try the demo.'
    : google.identityError ? 'Google authorization could not load. Check your connection and try again.'
    : google.authNotice
  const connectionDisabled = !google.configured || google.authorizing || google.disconnecting ||
    (!google.identityReady && !google.identityError)

  function connectionButton(primary = false) {
    return (
      <button
        type="button"
        className={primary ? 'download-button connect-button' : undefined}
        disabled={connectionDisabled}
        onClick={google.identityError ? google.retryIdentity : openGoogle}
      >
        {primary && <img className="google-mark" src={googleLogo} alt="" />}
        {connectionLabel}
      </button>
    )
  }

  const mark = (
    <>
      <span className="brand-mark" aria-hidden="true" style={{ backgroundColor: brand.markColor, padding: brand.markPadding }}>
        {brandColumnGradients.map((backgroundImage) => <i key={backgroundImage} style={{ backgroundImage }} />)}
      </span>
      <span>{brand.name}</span>
    </>
  )

  return (
    <>
      <header className="site-header">
        <div className="page-width header-inner">
          {view === 'studio' ? (
            <button type="button" className="wordmark" aria-label="GCal Mosaic home" onClick={goHome}>{mark}</button>
          ) : <div className="wordmark">{mark}</div>}
          {google.connected && view === 'landing' && (
            <button type="button" className="text-button" onClick={google.disconnect}>Disconnect</button>
          )}
        </div>
      </header>

      {view === 'landing' ? (
        <main className="page-width landing" ref={mainRef} tabIndex={-1} aria-labelledby="landing-heading">
          <Landing connection={connectionButton(true)} notice={connectionNotice} onDemo={openDemo} />
        </main>
      ) : (
        <main className="page-width studio" ref={mainRef} tabIndex={-1} aria-labelledby="studio-heading">
          <div className="studio-heading">
            <div>
              <p className="data-source">{usingGoogle ? sourceLabel : 'Demo data'}</p>
              <h1 id="studio-heading">Mosaic studio</h1>
            </div>
            <button type="button" className="download-button" disabled={!exportAvailable} onClick={() => setExportOpen(true)}>
              Download
            </button>
          </div>

          <div className="studio-workspace">
            <MosaicPreview
              config={config}
              rectangles={rectangles}
              status={previewStatus}
              source={sourceLabel}
              zoneLabel={usingGoogle ? timeZone : 'New York time'}
            />

            <section className="settings" aria-label="Mosaic settings">
              <fieldset className="settings-group calendar-group">
                <legend>Calendar</legend>
                <div className="calendar-connection">
                  <div className="source-actions">
                    {usingGoogle && google.connected
                      ? <button type="button" onClick={google.disconnect}>Disconnect</button>
                      : connectionButton()}
                    {usingGoogle && <button type="button" onClick={openDemo}>Use demo data</button>}
                    {!usingGoogle && google.connected && <button type="button" onClick={google.disconnect}>Disconnect</button>}
                  </div>
                  {connectionNotice && <p className="setting-description" role="status">{connectionNotice}</p>}
                  {usingGoogle && (
                    <>
                      {google.catalogError && (
                        <>
                          <p className="setting-description" role="status">Could not load the calendar list or color palette.</p>
                          <button type="button" onClick={google.retryCatalog}>Retry calendar list</button>
                        </>
                      )}
                      {google.canReadLabels === false && (
                        <p className="setting-description">Calendar properties permission is needed for custom label colors.</p>
                      )}
                      {google.canReadLabels && google.missingLabels && (
                        <p className="setting-description" role="status">Some custom label colors were unavailable. Those events use their available event or calendar colors.</p>
                      )}
                      {google.failedCount > 0 && (
                        <>
                          <p className="setting-description" role="status">Could not load events for {google.failedCount} of {calendarIds.length} selected calendars.</p>
                          <button type="button" onClick={google.retryEvents}>Retry events</button>
                        </>
                      )}
                      </>
                    )}
                </div>
                <label className="year-label" htmlFor="year">Year</label>
                <input
                  id="year"
                  type="number"
                  min={minYear}
                  max={maxYear}
                  value={yearInput}
                  onChange={(event) => updateYear(event.currentTarget.value)}
                  onBlur={() => setYearInput(String(year))}
                />
                {calendars.length > 0 && (
                  <div className="calendar-actions">
                    <button type="button" disabled={calendarIds.length === calendars.length} onClick={() => setCalendarIds(calendars.map(({ id }) => id))}>Select all</button>
                    <button type="button" disabled={calendarIds.length === 0} onClick={() => setCalendarIds([])}>Deselect all</button>
                  </div>
                )}
                {calendars.length > 0 && (
                  <div className="calendar-list">
                    {calendars.map((calendar) => (
                      <label key={calendar.id} className="calendar-option">
                        <input
                          type="checkbox"
                          checked={calendarIds.includes(calendar.id)}
                          onChange={(event) => {
                            const checked = event.currentTarget.checked
                            setCalendarIds((ids) => checked ? [...ids, calendar.id] : ids.filter((id) => id !== calendar.id))
                          }}
                        />
                        <span className="calendar-swatch" style={{ backgroundColor: calendar.color }} aria-hidden="true" />
                        <span>{calendar.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>

              <fieldset className="settings-group">
                <legend>Artwork</legend>
                <div role="radiogroup" aria-labelledby="time-mode-label" aria-describedby="time-mode-description">
                  <span id="time-mode-label">Time rendering</span>
                  <div className="segmented-control">
                    {timeModes.map(({ value, label }) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="time-mode"
                          value={value}
                          checked={timeMode === value}
                          onChange={() => setTimeMode(value)}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                  <p id="time-mode-description" className="setting-description">
                    {timeMode === 'clock'
                      ? 'Event positions and heights follow actual start times and durations.'
                      : 'Shortens gaps. Each day has its own scale for event positions and heights.'}
                  </p>
                </div>
                <div className="background-style" role="radiogroup" aria-labelledby="background-style-label">
                  <span id="background-style-label">Background style</span>
                  <div className="segmented-control">
                    {backgroundStyles.map(({ value, label }) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="background-style"
                          value={value}
                          checked={backgroundStyle === value}
                          onChange={() => setBackgroundStyle(value)}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <label className="background-option">
                  Background color
                  <span className="color-value">
                    <input
                      type="color"
                      value={backgroundColor}
                      onChange={(event) => setBackgroundColor(event.currentTarget.value)}
                    />
                    <span aria-hidden="true">{backgroundColor.toUpperCase()}</span>
                  </span>
                </label>
                <label className="month-label-option">
                  Month labels
                  <input type="checkbox" checked={showMonthLabels} onChange={(event) => setShowMonthLabels(event.currentTarget.checked)} />
                </label>
              </fieldset>

              <details className="advanced-settings">
                <summary>
                  Advanced settings
                  <span>{formatHour(visibleStartHour)}–{formatHour(visibleEndHour)}</span>
                </summary>
                <div className="hours" role="group" aria-label="Visible hours">
                  <label>
                    Start hour
                    <span className="select-wrap">
                      <select value={visibleStartHour} onChange={(event) => setVisibleStartHour(Number(event.currentTarget.value))}>
                        {hours.slice(0, visibleEndHour).map((hour) => (
                          <option key={hour} value={hour}>{formatHour(hour)}</option>
                        ))}
                      </select>
                    </span>
                  </label>
                  <label>
                    End hour
                    <span className="select-wrap">
                      <select value={visibleEndHour} onChange={(event) => setVisibleEndHour(Number(event.currentTarget.value))}>
                        {hours.slice(visibleStartHour + 1).map((hour) => (
                          <option key={hour} value={hour}>{formatHour(hour)}</option>
                        ))}
                      </select>
                    </span>
                  </label>
                </div>
              </details>
            </section>
          </div>
        </main>
      )}

      {view === 'studio' && exportOpen && (
        <ExportDialog
          config={config}
          events={events}
          rectangles={rectangles}
          available={exportAvailable}
          onClose={() => setExportOpen(false)}
        />
      )}
    </>
  )
}
