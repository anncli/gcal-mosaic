# Deployment and Google OAuth verification

The repository contains static build output for the homepage and privacy policy, public branding assets, and a CI workflow. The operator still needs to choose a host and domain, finish the public privacy details, configure Google Cloud, and obtain any required verification. No deployment or Google approval is implied by these files.

## Hosting and build

Cloudflare Pages is a good fit for the two static HTML pages because it serves extensionless routes for HTML files. Netlify also supports Vite and can serve the pages with clean URLs enabled. Set the build command to `npm run build` and the publish directory to `dist`. Use Node.js 22.12 or later and install with `npm ci`. [Cloudflare Pages routing](https://developers.cloudflare.com/pages/configuration/serving-pages/), [Vite on Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/)

| Build variable | Value |
| --- | --- |
| `PUBLIC_SITE_URL` | The confirmed HTTPS origin, with no path. The build uses it for canonical links and absolute social image and page URLs. Leaving it empty is useful for local builds. |
| `VITE_GOOGLE_CLIENT_ID` | The Google OAuth **Web application** client ID for the origin. It is public and embedded in the browser bundle. An empty value keeps the demo usable without Google. |

Keep local values in the ignored `.env.local` file. Set production values on the hosting provider and rebuild after changes. The browser token flow uses no client secret or server-side token exchange. [Google OAuth web setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid), [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)

The production output contains `dist/index.html` and `dist/privacy.html`. Configure the host to serve `privacy.html` directly at `/privacy`, including on refresh. On Cloudflare Pages, the static HTML route does this by default. For hosts that need an explicit mapping, use a static rewrite from `/privacy` to `/privacy.html`. A catch-all rewrite to the homepage would mask a broken privacy route. Check the route locally with `npm run preview`, then confirm the deployed URL returns the policy HTML and title anonymously with JavaScript disabled. [Cloudflare Pages route matching](https://developers.cloudflare.com/pages/configuration/serving-pages/#route-matching)

### HTTPS and response headers

Serve the production origin over HTTPS and redirect HTTP to HTTPS. If you set Cross-Origin-Opener-Policy, use `same-origin-allow-popups` so the Google authorization popup can communicate with the app. Test both consent and disconnect with the deployed headers. [Google OAuth 2.0 policies](https://developers.google.com/identity/protocols/oauth2/policies), [Google Identity Services setup and headers](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid#cross_origin_opener_policy)

Suggested starting headers to configure at the host. Treat the Content Security Policy as report-only until you have tested the real Google popup, Calendar requests, disconnection, and downloads. The app uses inline element styles for artwork and allows Google’s own hosted Identity Services script. [Google Identity Services CSP guidance](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid#content_security_policy)

```http
Cross-Origin-Opener-Policy: same-origin-allow-popups
Referrer-Policy: strict-origin-when-cross-origin
X-Content-Type-Options: nosniff
Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/ https://www.googleapis.com; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
```

## What the operator needs to decide

- Choose the production domain and hosting provider. Confirm what website request logs the host keeps, their retention, and whether host analytics are disabled. Update `privacy.html` with those details where applicable.
- Provide the public operator or organization name, a privacy contact to publish on `/privacy`, and monitored support and developer contact emails for Google Cloud. The current policy links to the project repository for implementation information.
- Decide whether to keep **GCal Mosaic** or approve a different name before submitting branding. “GCal” can be read as shorthand for Google Calendar, which may trigger a branding review. Google asks app names to be distinct and free of Google product names or modified marks. The favicon and app mark are original mosaic artwork. Check the custom **Connect your calendar** button and its Google G against Google's branding guidance before submission. Keep the site's name, consent-screen name, logo, and demonstration consistent. [App Identity & Branding](https://support.google.com/cloud/answer/13804963), [Google Brand Resource Center](https://about.google/brand-resource-center/guidance/), [Google button branding guidance](https://developers.google.com/identity/branding-guidelines)
- Confirm the production Google Cloud project and Web application client, the beta tester list, and who will submit the verification materials.

## Google Cloud setup

1. In Search Console, create a **Domain** property for the domain you control. Add the TXT record Search Console provides to your DNS, then verify ownership. Use a Google account that is also associated with the OAuth project as an Owner or Editor. If the app runs on a subdomain, verify the registrable parent domain for OAuth. [Verify site ownership](https://support.google.com/webmasters/answer/9008080), [Google OAuth authorized domains](https://developers.google.com/identity/verification/authentication-verification#authorized-domains)
2. Enable the **Google Calendar API**. Under **Google Auth Platform → Clients**, create or edit a Web application client and add the exact production HTTPS origin under **Authorized JavaScript origins**. Include the scheme, host, and any non-default port, without a path. For local development authorize the exact localhost origin separately, preferably in a separate development project. This popup token model does not need an authorized redirect URI. [OAuth client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid), [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)
3. Under **Branding**, enter the approved app name and logo, support email, developer contacts, verified authorized domain, and same-domain URLs for the public home page and `/privacy`. If you choose to publish terms, use a public same-domain URL for them too. Both the home page and privacy policy must be reachable without an account. [Google brand verification](https://developers.google.com/identity/verification/authentication-verification)
4. Under **Data Access**, declare exactly the scopes the application requests. Use the classifications shown in the Console to determine which scopes require review. [Google Calendar scopes](https://developers.google.com/workspace/calendar/api/auth), [Sensitive scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)

### Scope justification

| Requested scope | Why the app needs it |
| --- | --- |
| `https://www.googleapis.com/auth/calendar.calendarlist.readonly` | Populate the calendar picker with the user's readable calendars and names, indicate initially visible calendars, obtain default colors and the primary time zone, and use the same grant for the standard color palettes. Event access alone cannot enumerate the user's calendar list. |
| `https://www.googleapis.com/auth/calendar.events.readonly` | Read the time and color fields that determine event rectangles. Users can include shared calendars they can read, so an owned-calendar-only scope would exclude supported calendars. Free/busy access cannot provide individual color references. |
| `https://www.googleapis.com/auth/calendar.calendars.readonly` | Resolve custom event-label colors through `Calendars.get`. The app calls it only for selected calendars with labeled events, requesting only label IDs and background colors. The calendar-list and event scopes do not authorize that endpoint. If declined, the app falls back to the available event or calendar color. |

Endpoint references for the verification submission. [CalendarList.list](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/list), [Colors.get](https://developers.google.com/workspace/calendar/api/v3/reference/colors/get), [Events.list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list), [Calendars.get](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/get)

### Testing and submission

For an external beta, use **Testing** and add the named test accounts. Google documents a limit of 100 listed testers and a seven-day authorization lifetime for test users of apps requesting Calendar scopes. The browser's access token can expire sooner and the app then asks the user to reconnect. Choose **In production** for public distribution and complete the applicable verification before inviting the public. [Google Auth Platform audience settings](https://support.google.com/cloud/answer/15549945), [Access token expiration](https://developers.google.com/identity/oauth2/web/guides/use-token-model#token_expiration)

- [ ] Publish the approved home page and privacy policy on the verified domain and confirm the links in Branding match the public URLs.
- [ ] Confirm the OAuth origin, monitored contacts, app identity, field masks, and the three declared scopes.
- [ ] Confirm that the privacy policy matches the deployed application, host configuration, and operator practices. Review the Google policies before attesting to scope use. [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), [Google Workspace Limited Use](https://developers.google.com/workspace/workspace-api-user-data-developer-policy#limited-use-of-user-data)
- [ ] In the Google Cloud Verification Center, submit branding for review and publish it as instructed. For sensitive scopes that require verification, submit the scope rationales and supporting documentation. [Verification process](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)
- [ ] Record an end-to-end demo with a dedicated test calendar. Show the consent flow in English, the app identity and client ID in the consent flow, and how each requested scope is used. Demonstrate the calendar picker, event artwork, custom label colors, and disconnect. Submit the unlisted YouTube video as specified by Google and monitor the verification status and contact inboxes. [Google demo video requirements](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)

## Beta smoke test

- [ ] On desktop and a phone, open the homepage and refresh `/privacy` while signed out. Check the footer links, favicon, and absolute social preview URL.
- [ ] Enter the demo without authorizing Google and download all four PNG formats. Check that previews and downloads match.
- [ ] With a dedicated test account, deny or close the popup, retry, and confirm that the picker lists calendars. Switch dates and calendars, check ordinary and custom event colors, and confirm that appearance changes need no new Calendar requests.
- [ ] Check expiry and reconnect, then disconnect and verify the grant under Google Account connections. Repeat authorization and a download on mobile Safari.

## CI

GitHub Actions runs on pushes and pull requests with Node.js 22 and npm dependency caching. It runs `npm ci`, `npm test`, and `npm run build`. The build includes TypeScript checking and produces both static HTML pages. CI uses no Calendar credentials and does not deploy.
