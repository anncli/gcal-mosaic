# GCal Mosaic

[Vercel Hobby setup and OAuth verification](DEPLOYMENT.md) · [Privacy policy source](privacy.html)

GCal Mosaic turns the colors of your calendar into personal artwork. Explore demo data or connect Google Calendar, arrange events by clock time or compress the gaps, and download a high-resolution PNG.

## Run locally

Use Node.js 22.x (22.12 or newer) and npm.

```sh
npm ci
npm run dev
```

Open the address Vite prints. The public privacy policy is available at `/privacy`. The landing page shows artwork generated from sample calendars. Choose **Try the demo** to open the Mosaic studio with the current year in New York and all five sample calendars selected, or **Connect your calendar** to open the studio with your own calendars.

In the studio, use **Calendar** to connect or disconnect, set the time period, and choose included calendars. **Artwork** controls the time mode, background style and color, and month labels. The preview redraws immediately. Collapse **Calendar** or **Artwork** when you need more space. Long lists show the first five calendars with a control to reveal the rest. On phones, the compact live preview and **Download** stay in reach while you scroll the settings. Open **Adjust time** in **Calendar** to narrow the visible hours. Select the GCal Mosaic wordmark to return home.

```sh
npm test         # Run the Vitest suite once
npm run build    # Type-check and generate dist/
npm run preview  # Serve the production build locally
```

## Time periods

**Calendar year** is the default. The **Academic year** preset starts September 1 of the selected year and ends May 31 of the next year. The year control shows both years and lets you edit the starting year. **Fall semester** covers September through December, and **Spring semester** covers January through May. Open **Adjust dates** to change either date on a preset, or choose **Custom dates** to enter a range directly.

Start and end dates are inclusive. A range can cover up to 12 distinct calendar months, including partial months. The studio waits for valid dates before rendering or requesting events. Day strips share one width across the artwork. Custom dates and adjusted presets balance rows by the number of included days. Row breaks favor month boundaries and can fall within a month. Unmodified presets have fixed arrangements. Spring places three months above two centered months.

## Download artwork

Choose **Download** in the studio and select a format from thumbnails of your current artwork. Gallery and Story use the selected period in their default captions, such as “Fall 2026” and “A semester of your time.” Open **Customize text** to edit those captions or **Restore defaults** to reset them. Notion includes the same caption on a compact, right-aligned panel. Clear **Show brand credit** to hide it for the selected format.

| Format | Size | Composition |
| --- | --- | --- |
| Raw mosaic | 2400 × 3200 | Full-bleed 3:4 mosaic |
| Gallery artwork | 2400 × 3200 | 3:4 mosaic in a warm-white frame with left-aligned captions |
| Instagram story | 1080 × 1920 | 3:4 mosaic placed above center, with editable captions |
| Notion cover | 2400 × 600 | All selected days in one full-width row with a lower-right caption |

Choose **Download PNG** to save the same full-resolution image shown in the preview. On mobile browsers that support PNG file sharing, **Save image** opens the device’s share sheet with that PNG so you can choose where to save it. The action remains visible while you scroll the format and caption controls. The filename includes the period and format. Caption edits and branding choices reset when you close the dialog.

## Connect Google Calendar

Demo data works without Google configuration. To enable the **Google Calendar** source locally:

1. In a Google Cloud project, enable the **Google Calendar API**. Set up the Google Auth Platform consent screen, including Branding, Audience, and Data Access. For an external app in Testing, add the Google accounts you will use as test users. [Google Auth Platform setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)
2. Create an OAuth client of type **Web application**. Add the exact origin you open in the browser to **Authorized JavaScript origins**, typically `http://localhost:5173`. If you open `http://127.0.0.1:5173` or use another port, authorize that origin separately. The token popup uses the JavaScript origin and needs no redirect URI or client secret. If your server sets a Cross-Origin-Opener-Policy header, use `same-origin-allow-popups` for the authorization popup. [Web OAuth client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)
3. Copy `.env.example` to `.env.local`, set `VITE_GOOGLE_CLIENT_ID` to the web client ID, and restart Vite. The client ID is public and Vite includes it in the frontend build. Choose **Connect your calendar** on the landing page or in the demo studio. The button becomes available when Google Identity Services loads. The click opens the authorization popup directly, and successful authorization opens the studio and loads your calendars. Demo and Google calendar selections are independent.

Configure these read-only scopes in **Data Access**. [Google Calendar scopes](https://developers.google.com/workspace/calendar/api/auth)

| Scope | Purpose |
| --- | --- |
| `https://www.googleapis.com/auth/calendar.calendarlist.readonly` | Read available calendars, their colors, their visibility, and the primary calendar’s time zone. Also authorizes the standard color palette request. |
| `https://www.googleapis.com/auth/calendar.events.readonly` | Read event times and color IDs for the selected calendars and date range. |
| `https://www.googleapis.com/auth/calendar.calendars.readonly` | Resolve custom event label colors through calendar properties. If you decline this scope, existing legacy event and calendar colors still work. |

If you close or decline the popup, you can retry from the same view or use the demo. When access expires, use **Reconnect your calendar** in the studio to authorize again. **Disconnect** clears the local session and asks Google to revoke the grant. If revocation cannot be confirmed, you can remove access under [Google Account connections](https://myaccount.google.com/connections).

## Artwork defaults

The studio preview uses a 3:4 portrait canvas for demo and Google Calendar data. Defaults are Clock time, the full day (00:00–24:00), a solid warm off-white background (`#F3EFE6`), and month labels. **Textured** paints a continuous pattern of narrow vertical blocks in subtle variations of the selected background color. The blocks run behind events and across month boundaries. Month labels use a consistent base size for each artwork format. A narrow partial month may use a smaller label or omit it. Turn off **Month labels** for an unlabeled mosaic.

Demo data uses New York time. The Google source uses the primary calendar’s time zone, falling back to the browser time zone when needed. Whole-hour controls apply to both sources. All-day entries stay in the data model and are omitted from timed artwork.

## Privacy and data availability

Tokens, calendar selections, and fetched events live in memory. The browser requests event identifiers, status, time bounds, and color references directly from Google. It does not request event titles, descriptions, locations, or attendees. Calendar data is never logged or sent to an application server or analytics service. Returning home or switching to demo data keeps the Google session in memory until disconnect, expiry, or a page reload. When configured, the page loads Google’s sign-in script to prepare the connection button. Calendar API calls require an authorized session. Event requests start only in the connected studio with valid dates.

Google data is cached for the session. Reconnect to pick up changes made in Google Calendar. If every selected calendar fails to load, retry event retrieval to re-enable downloads. Calendars with only free/busy access cannot supply events for the mosaic.

See [DESIGN.md](DESIGN.md) for architecture, rendering rules, and export layouts, and [DEPLOYMENT.md](DEPLOYMENT.md) for Vercel Hobby setup, the assigned production URL, and the separate Google OAuth verification requirements.
