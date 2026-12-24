# GCal Mosaic design

## Product vision

A calendar’s colors become the material for a piece of generative art, much like daily measurements become rows of color in a temperature blanket. The Mosaic studio supports read-only Google Calendar access alongside synthetic data. People can select a time period and calendars, customize the artwork, and download it as a high-resolution PNG. Calendar processing happens locally in the browser without persistent storage of private calendar data.

## Landing and studio

The first view centers Google Calendar connection and a secondary demo action above three mosaic examples. The examples use fixed synthetic years, varied demo palettes, and the same geometry and canvas component as the studio. Desktop keeps the artwork beside the controls. Phones get a compact pinned artwork preview with Download in its footer, while settings scroll with the page. Calendar and Artwork can collapse independently. Long calendar lists initially show five calendars and can expand inline. The pinned preview yields while the on-screen keyboard reduces the visual viewport.

The app prepares Google Identity Services when a client ID is configured. A click on the ready button starts the popup in the same user gesture. A successful grant opens the connected studio. Cancellation and authorization failures keep the current view and show a retry message. If the script fails to load, the connection action can retry setup. Demo mode remains available without configuration or authorization. The wordmark returns to the landing page, and returning to a connected studio reuses its in-memory session. Disconnect clears the session and requests revocation.

## Public pages and release assets

Vite emits the app at `index.html` and the independent policy at `privacy.html`, served at `/privacy` by Vercel’s clean HTML URLs. The policy has no connection code, scripts, or Google embeds. The main document includes a static footer for the landing and studio views and a short project description for visitors with JavaScript disabled. Browser title changes distinguish those views. The favicon uses the mosaic brand mark, and the 1200 × 630 social image uses artwork rendered from the synthetic landing calendars. At build time the canonical and social URLs use `PUBLIC_SITE_URL` when set, otherwise Vercel’s stable production hostname. The app and policy only serve static files on Vercel.

[DEPLOYMENT.md](DEPLOYMENT.md) covers the Vercel Hobby deployment, Google OAuth beta setup, and the DNS-level verification requirement for public OAuth.

## Architecture

| Location | Responsibility |
| --- | --- |
| `src/dates.ts` | Defines inclusive civil date ranges, preset calculations, period labels, and timezone-aware query bounds. |
| `src/mosaic/types.ts` | Provider-independent calendar metadata, events, render configuration, and rectangles. Calendar IDs identify calendars. Event IDs are unique within a calendar. |
| `src/data/mockCalendar.ts` | Generates synthetic events with a stable seed per year and filters for overlap with the selected range in New York time. Work meetings, classes, and social events supply color overrides. Other entries use their calendar colors. |
| `src/data/googleAuth.ts` | Loads Google Identity Services before the connection action is used and requests a short-lived token using the popup token model. |
| `src/data/googleCalendar.ts` | Reads calendar and event data with restricted field masks, resolves colors, normalizes times, and caches results for the current grant. |
| `src/data/useGoogleCalendar.ts` | Owns the connection, selection, expiry, retry and loading state for the Google source. |
| `src/mosaic/config.ts` | Defines shared presentation defaults, plans rows from the date range, and positions month segments. |
| `src/mosaic/geometry.ts` | Computes event rectangles in logical canvas coordinates. Uses a half-open interval `[start, end)` with Unix-millisecond timestamps and derives the visible windows from civil dates in the configured time zone. |
| `src/mosaic/canvas.ts` | Paints the background and optional texture, then events, then optional month labels. Shared rectangle edges round to the same backing pixel to avoid raster gaps. |
| `src/mosaic/texture.ts` | Generates the continuous background blocks in normalized canvas coordinates and paints them in shades of the selected background color. |
| `src/brand.ts` | Shares the name and logo artwork between the website header and PNG exports. |
| `src/mosaic/export.ts` | Defines PNG formats, artwork bounds, and caption placement. Composes exports with the shared canvas painter. |
| `src/ExportDialog.tsx` | Displays the full-resolution canvas, manages caption and branding controls, and prepares the PNG for a direct download click. |
| `src/ExportFormatPicker.tsx` | Shows a native radio group with small artwork previews rendered through the same export pipeline. |
| `src/useVisualViewport.ts` | Tracks the reduced visual viewport when a phone keyboard is open. |
| `src/PeriodPicker.tsx` | Edits the selected preset or dates and withholds invalid selections from the studio. |
| `src/App.tsx` | Owns the landing and studio views, connection actions, artwork settings, and live preview. |
| `src/Landing.tsx` | Presents the connection action and a gallery of deterministic demo mosaics. |
| `src/MosaicCanvas.tsx` | Draws the studio and sample artwork at their displayed size and device pixel ratio using the shared canvas renderer. |

Events are clipped to each day and its visible window. Single active events fill the day width. Each clipped start or end can change the set of active events. Between those boundaries the day is divided into equal widths. Lanes are ordered by original event start, then end, calendar ID, and event ID. An event may shift lanes as others enter or leave. An event ending at the same instant another starts never overlaps it. Every included civil date gets one equal-width strip, including February 29 when in range. Very thin or short rectangles can round to zero at the output resolution.

## Google Calendar data

The browser sends tokens to the Google Calendar REST API and keeps them in memory. Required scopes are `calendar.calendarlist.readonly` and `calendar.events.readonly`, with `calendar.calendars.readonly` requested for custom label colors. The last scope is optional at consent, since it reads additional calendar properties through `Calendars.get`. The app requests only each label’s ID and background color from that endpoint, and only on selected calendars that return labeled events. The web client setup is documented in [README.md](README.md). [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [Calendars.get authorization](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/get)

`CalendarList.list` includes hidden calendars with event-reading access so they can be selected manually. Calendars marked selected and visible in Google are preselected. An initially empty Google selection stays empty until the user selects a calendar. The primary calendar determines the rendering zone even when its checkbox is off. [Calendar list resource](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList)

`Events.list` uses `singleEvents=true` and pages through all results for each included calendar. The query runs from local midnight on the inclusive start date to local midnight after the inclusive end date in the primary calendar’s zone. Google filters by the event’s exclusive end and start bounds, so events can straddle the query boundaries. Normalization keeps original timestamps and interprets all-day start and exclusive end dates in the source calendar’s time zone. Geometry clips normalized events to each day’s visible hours and omits all-day entries. [Events.list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list), [Calendar time zones](https://developers.google.com/workspace/calendar/api/concepts/events-calendars)

Color resolution starts with `eventLabelId` matched against that calendar’s label properties, then uses legacy `colorId` from `Colors.get`. The calendar background is next, with the standard calendar palette as a backup if its background is missing, followed by a neutral gray. Label IDs and legacy colors are requested together in the read response. An inaccessible or undefined label falls back to the available legacy or calendar color. [Events resource](https://developers.google.com/workspace/calendar/api/v3/reference/events), [Color definitions](https://developers.google.com/workspace/calendar/api/v3/reference/colors/get), [Google Calendar release notes](https://developers.google.com/workspace/calendar/release-notes)

Event requests are active only in the connected studio with a valid range. The cache is keyed by calendar, both inclusive dates, and rendering zone within a connection. Leaving the connected studio or changing the dates or included calendars stops outdated work from updating the preview. Requests already started for a selected calendar can finish and be reused during the connection. Disconnect or expiry aborts outstanding requests and clears the cache. The API requests bypass the browser HTTP cache. Private event text and attendee fields are outside the requested field mask. Failed calendar event loads can be retried without re-fetching successful results. Downloads are disabled when every selected event request fails. Edits made in Google during a session appear after reconnecting. Events shared across selected calendars can appear once per calendar because the mosaic preserves each calendar’s copy and color.

## Time rendering modes

**Clock time** is the default. Positions and heights are proportional to elapsed time in the visible window. A full clock-change day can span 23 or 25 hours. Both occurrences of a repeated hour are included when in view. An ambiguous window boundary uses the earlier instant, and nonexistent clock times follow the time zone’s forward adjustment.

**Compressed** gives the artwork a denser, more woven appearance. Within each visible day, the geometry engine uses the union of timed events from selected calendars to identify occupied time. It gives occupied intervals their full weight and gaps 20% of their original duration, including gaps at the start and end of the window. It normalizes the resulting piecewise-linear timeline to the full day height and applies that same mapping to every event in the day. Occupied durations remain proportional within a day, and overlapping events keep their shared vertical extent and existing lanes. Empty days show the background.

Compressed days have their own scales. Equal clock times can appear at different heights, and equal durations can produce different rectangle heights across days. The gap weight is configurable in the engine through `unoccupiedTimeScale` from 0 to 1. The studio exposes the mode selector and uses the default weight of `0.2`.

## Artwork presentation

The preview uses a 3:4 portrait canvas. Unmodified calendar years have four rows of three months. Academic years have three rows of three, fall has two rows of two, and spring has three months above two centered months.

Custom ranges and presets with adjusted dates target up to 92 included days per row when choosing the row count. The row planner scores possible breaks by deviation from equal row lengths and adds a penalty for cuts inside a month. It considers row lengths within about 20% of the target. This favors month boundaries when the rows remain balanced and permits a month to continue in the next row. For example, April 30–June 1 forms one 33-day row.

All rows in a composition share a height and day width. Custom and adjusted layouts scale by the most included days in any row. Unmodified presets use the widest full-month row as their scale. Adjacent days meet without gutters, and rows narrower than the reference width are centered over the continuous background.

**Calendar** groups connection actions, time period, and calendars. Its collapsed **Adjust time** control contains the visible-hour selectors and sits alongside **Adjust dates** for presets. The academic year control shows the editable start year and the following year. **Artwork** groups the time mode, background, and month labels. Both sources show 00:00–24:00 by default, with 24:00 meaning the following midnight.

**Solid**, the default, fills the canvas with one color. **Textured** paints one continuous arrangement of vertical blocks across the entire canvas. Each column has a fixed seed that staggers its block boundaries independently, so individual blocks can extend across month rows. Four subtle RGB variations of the selected background color supply the tones. The pattern is defined in normalized canvas coordinates and scales to the backing resolution. It stays fixed across calendar selections and time modes, with the event rectangles painted on top.

**Month labels** are on by default. The canvas draws the abbreviation of each selected month just inside the upper-left of its region, above the event layer. Neutral lettering with a narrow light outline helps it stay readable on both light and dark areas. Portrait labels use the existing full-year type scale. Notion labels use 5% of the 600-pixel cover height, or 30 pixels at export resolution. Labels start at the same boundary used by the event geometry. A month that continues into a new row can be labeled again there. Narrow regions fit the label within the available width, and widths requiring a size below 65% of the reference omit the label. Switching labels off removes the annotation layer.

## Image exports

The artwork configuration determines which events appear and how they are laid out. Export formats specify output pixel dimensions and where the artwork sits on that output. Raw, Gallery, and Story reuse the portrait event geometry and paint it directly into their artwork bounds. The Notion cover recalculates event rectangles for one chronological row at 2400 × 600. Each included day takes an equal share of the full width, including in partial months.

Gallery places an 1800 × 2400 mosaic inside a 2400 × 3200 warm-white poster. The period title appears below the artwork in Georgia, with the period subtitle in smaller italic Georgia. Defaults include the year, academic span, semester and year, or a concise date range. Calendar and academic years use “A year of your time.”, semesters use “A semester of your time.”, and custom ranges use “A slice of your time.” Both lines align with the artwork’s left edge. **Customize text** allows overrides, and **Restore defaults** uses the currently selected period. Artwork placement stays fixed when the captions change.

Story places an 828 × 1104 mosaic above the vertical center of a 1080 × 1920 composition with at least 250 pixels of vertical padding around the artwork and captions. The outer frame is filled with the selected mosaic background color. Texture stays inside the artwork, and the captions and brand wordmark use ink colors that give at least 4.5:1 contrast against the frame. It has the same default captions as Gallery, using Georgia for the centered title and the system sans-serif for the subtitle. The two formats keep their text edits separately. Each caption fits on one line, with long text reduced to fit the available width. Blank fields omit their lines.

Notion places the default period title and subtitle right-aligned on a warm-white panel in the lower-right corner. The logo and wordmark share that panel when branding is shown. Hiding branding shortens the panel while keeping the caption in place.

Story shows a GCal Mosaic credit beneath the artwork and any captions. It uses the same mark and name as the website header and stays at least 250 pixels from the bottom edge. Raw places the logo and wordmark on a subtle warm-white backing near the lower-right edge. Gallery places them in the lower-right margin. Branding starts enabled. **Show brand credit** controls its visibility separately for each format.

The dialog offers four keyboard-operable format choices with small thumbnails of the current composition. The full-resolution preview sits alongside the controls on desktop and stays above the scrolling controls on phones. The dialog footer keeps Download in reach. The dialog displays the same full-resolution canvas it uses to encode the PNG. The painter draws texture, events, month labels, captions, and branding directly at their export size. Caption edits and branding choices live in the open dialog. The browser prepares the PNG from the preview canvas and discards stale encoding results when the selection changes. Preparing the blob first lets the actual save run within the Download click or tap. The app writes no event details into image metadata and uses the export format and period in the filename.
