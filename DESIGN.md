# GCal Mosaic design

## Product vision

A calendar’s colors become the material for a piece of generative art, much like daily measurements become rows of color in a temperature blanket. The playground supports read-only Google Calendar access alongside synthetic data. People can select a year and calendars, customize the artwork, and download it as a high-resolution PNG. Calendar processing happens locally in the browser without persistent storage of private calendar data.

## Requirements for the playground

- Use synthetic data that reproduces the same schedule for the same year. Include recurring, irregular, overlapping, multi-day, and all-day entries with seasonal differences in activity.
- Keep provider-specific data separate from the mosaic engine. Geometry takes normalized events and a render configuration and returns rectangles. The canvas renderer paints them using the supplied colors.
- Arrange the months in chronological order and the dates in each month from left to right. Time runs downward. Preserve event order and relative occupied durations within each day’s visible window.
- Clip timed events to each day and to the visible window. When events overlap, divide only the overlapping time side by side. A single active event fills the full day width.
- Paint unscheduled time with the chosen solid or textured background. Use optional three-letter month labels and keep the composition continuous, with no gutters, region outlines, event titles, or dates. All-day entries stay available in the normalized input for later experiments.
- Provide live controls for year, calendars, visible hours, time rendering mode, background style and color, and month labels. Both data sources share these controls and the browser preview.

## Architecture

| Location | Responsibility |
| --- | --- |
| `src/mosaic/types.ts` | Provider-independent calendar metadata, events, render configuration, and rectangles. Calendar IDs identify calendars. Event IDs are unique within a calendar. |
| `src/data/mockCalendar.ts` | Generates calendar metadata and synthetic events from a year and a fixed time zone. Work meetings, classes, and social events supply color overrides. Other entries use their calendar colors. |
| `src/data/googleAuth.ts` | Loads Google Identity Services when the Google source is selected and requests a short-lived token using the popup token model. |
| `src/data/googleCalendar.ts` | Reads calendar and event data with restricted field masks, resolves colors, normalizes times, and caches results for the current grant. |
| `src/data/useGoogleCalendar.ts` | Owns the connection, selection, expiry, retry and loading state for the Google source. |
| `src/mosaic/config.ts` | Defines shared presentation defaults and monthly region sizes. |
| `src/mosaic/geometry.ts` | Computes event rectangles in logical canvas coordinates. Uses a half-open interval `[start, end)` with Unix-millisecond timestamps and derives the visible windows from civil dates in the configured time zone. |
| `src/mosaic/canvas.ts` | Paints the background and optional texture, then events, then optional month labels. Shared rectangle edges round to the same backing pixel to avoid raster gaps. |
| `src/mosaic/texture.ts` | Generates the continuous background blocks in normalized canvas coordinates and paints them in shades of the selected background color. |
| `src/brand.ts` | Shares the name and logo artwork between the website header and PNG exports. |
| `src/mosaic/export.ts` | Defines PNG formats, artwork bounds, and caption placement. Composes exports with the shared canvas painter. |
| `src/ExportDialog.tsx` | Shows the export canvas at a scaled display size, edits optional captions, and downloads the canvas as a PNG. |
| `src/App.tsx` | Holds the playground settings, regenerates the preview, and sizes the backing canvas to the displayed dimensions and device pixel ratio. |

Each clipped start or end can change the set of active events. Between those boundaries the day is divided into equal widths. Lanes are ordered by original event start, then end, calendar ID, and event ID. An event may shift lanes as others enter or leave. An event ending at the same instant another starts never overlaps it.

## Google Calendar data

The browser sends tokens to the Google Calendar REST API and keeps them in memory. Required scopes are `calendar.calendarlist.readonly` and `calendar.events.readonly`, with `calendar.calendars.readonly` requested for custom label colors. The last scope is optional at consent, since it reads additional calendar properties through `Calendars.get`. The app requests only each label’s ID and background color from that endpoint, and only on selected calendars that return labeled events. The web client setup is documented in [README.md](README.md). [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [Calendars.get authorization](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/get)

`CalendarList.list` includes hidden calendars with event-reading access so they can be selected manually. Calendars marked selected and visible in Google are preselected. An initially empty Google selection stays empty until the user selects a calendar. The primary calendar determines the rendering zone even when its checkbox is off. [Calendar list resource](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList)

`Events.list` uses `singleEvents=true` and pages through all results for each included calendar. The query runs from local Jan 1 through local Jan 1 of the following year in the primary calendar’s zone. Google filters by the event’s exclusive end and start bounds, so events can straddle the query boundaries. Normalization keeps original timestamps and interprets all-day start and exclusive end dates in the source calendar’s time zone. Geometry clips normalized events to each day’s visible hours and omits all-day entries. [Events.list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list), [Calendar time zones](https://developers.google.com/workspace/calendar/api/concepts/events-calendars)

Color resolution starts with `eventLabelId` matched against that calendar’s label properties, then uses legacy `colorId` from `Colors.get`. The calendar background is next, with the standard calendar palette as a backup if its background is missing, followed by a neutral gray. Label IDs and legacy colors are requested together in the read response. Google documents `eventLabelVersion` for event writes. An inaccessible or undefined label falls back to the available legacy or calendar color. [Events resource](https://developers.google.com/workspace/calendar/api/v3/reference/events), [Color definitions](https://developers.google.com/workspace/calendar/api/v3/reference/colors/get), [Google Calendar release notes](https://developers.google.com/workspace/calendar/release-notes)

The cache is keyed by calendar, year, and rendering zone within a connection. Switching data source, year, or selection discards outdated preview results. Requests already started for a selected calendar can finish and be reused during the connection. Disconnect or expiry aborts outstanding requests and clears the cache. The API requests bypass the browser HTTP cache. Private event text and attendee fields are outside the requested field mask. Failed calendar event loads can be retried without re-fetching successful results. Edits made in Google during a session appear after reconnecting. Events shared across selected calendars can appear once per calendar because the mosaic preserves each calendar’s copy and color.

## Time rendering modes

**Clock time** is the default. Positions and heights are proportional to elapsed time in the visible window, including on clock-change days.

**Compressed** gives the artwork a denser, more woven appearance. Within each visible day, the geometry engine uses the union of timed events from selected calendars to identify occupied time. It gives occupied intervals their full weight and gaps 20% of their original duration, including gaps at the start and end of the window. It normalizes the resulting piecewise-linear timeline to the full day height and applies that same mapping to every event in the day. Occupied durations remain proportional within a day, and overlapping events keep their shared vertical extent and existing lanes. Empty days show the background.

Compressed days have their own scales. Equal clock times can appear at different heights, and equal durations can produce different rectangle heights across days. The gap weight is configurable in the engine through `unoccupiedTimeScale` from 0 to 1. The playground exposes the mode selector and uses the default weight of `0.2`.

## Artwork presentation

The preview uses a 3:4 portrait canvas with twelve equal monthly regions in three columns and four rows. The geometry engine still accepts other canvas dimensions and column counts. **Calendar** groups source, connection, year, and calendars. **Artwork** groups the time mode, background, and month labels. **Advanced settings** starts collapsed and contains the visible-hour selectors. Both sources show 00:00–24:00 by default, with 24:00 meaning the following midnight.

**Solid**, the default, fills the canvas with one color. **Textured** paints one continuous arrangement of vertical blocks across the entire canvas. Each column has a fixed seed that staggers its block boundaries independently, so individual blocks can extend across month rows. Four subtle RGB variations of the selected background color supply the tones. The pattern is defined in normalized canvas coordinates and scales to the backing resolution. It stays fixed across calendar selections and time modes, with the event rectangles painted on top.

**Month labels** are on by default. The canvas draws JAN through DEC just inside the upper-left of their regions, above the event layer. Neutral lettering with a narrow light outline helps it stay readable on both light and dark areas. Label placement uses the same region sizes as event geometry, and switching labels off removes the annotation layer.

## Image exports

The artwork configuration determines which events appear and how they are laid out. Export formats specify output pixel dimensions and where the artwork sits on that output. Raw, Gallery, and Story reuse the portrait event geometry and paint it directly into their artwork bounds. The Notion cover recalculates event rectangles for twelve columns and one row at 2400 × 600. All four formats are available in the Download dialog.

Gallery places an 1800 × 2400 mosaic inside a 2400 × 3200 warm-white poster. The selected year appears below the artwork in Georgia, with “A year of your time.” in smaller italic Georgia. Both lines align with the artwork’s left edge. **Customize text** allows overrides, and **Restore defaults** uses the currently selected year. Artwork placement stays fixed when the captions change.

Story centers an 828 × 1104 mosaic in a 1080 × 1920 composition with at least 250 pixels of vertical padding around the artwork and captions. It has the same default captions as Gallery, using Georgia for the centered title and the system sans-serif for the subtitle. The two formats keep their text edits separately. Each caption fits on one line, with long text reduced to fit the available width. Blank fields omit their lines.

Story shows a GCal Mosaic credit beneath the artwork and any captions. It uses the same mark and name as the website header and stays at least 250 pixels from the bottom edge. Raw and Notion place the logo and wordmark on a subtle warm-white backing near the lower-right edge. Gallery places them in the lower-right margin. Branding starts enabled and can be hidden separately for each format in the export dialog.

The dialog displays the same full-resolution canvas it uses to encode the PNG. The painter draws texture, events, month labels, captions, and branding directly at their export size. Caption edits and branding choices live in the open dialog. Downloads are generated in the browser from the canvas pixels. The app writes no event details into image metadata and uses only the export format and year in the filename. The image itself shows the chosen calendar patterns and any optional captions.

## Provisional rendering decisions

- Within each month its actual day count divides the full width. February’s day strips are a little wider than January’s, and leap-day years give February a 29th strip. There are no placeholder dates.
- The sample calendar uses `America/New_York` regardless of browser location. The UI opens to the current year there and shares the selected year with Google mode. The default base color is warm off-white (`#F3EFE6`).
- A full clock-change day can span 23 or 25 hours. Both occurrences of a repeated hour are included when in view. For an ambiguous window boundary the earlier instant is used, and nonexistent clock times follow the time zone’s forward adjustment.
- Very thin or short rectangles can round to zero backing pixels. Event geometry retains fractional coordinates until the preview or export is rasterized.

## Open design questions

- Should day widths vary with month length, as they do now, or use a common width and give unused month-end space a visual treatment?
- Which visible-hour defaults and background work across calendars with sparse, dense, or primarily evening activity?
- Should an optional all-day treatment appear as a separate strip, as a background layer, or elsewhere in the composition?
- Should the viewer be able to override the primary calendar’s time zone? Should equal wall-clock times align on clock-change days?
- Which additional export sizes, file formats, and presentation options best serve sharing and printing?
