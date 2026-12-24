# Deploy GCal Mosaic on Vercel Hobby

The initial host is Vercel Hobby on the project’s assigned `vercel.app` hostname. The repository configures a static Vite build with no server functions. Vercel Hobby is for personal or non-commercial use. The app name remains **GCal Mosaic**. [Vercel Hobby plan](https://vercel.com/docs/plans/hobby), [Vercel terms](https://vercel.com/legal/terms)

## 1. Import and deploy the demo

1. In the Vercel dashboard, select your **Hobby** workspace. Choose **Add New → Project**, connect GitHub if prompted, and **Import** `anncli/gcal-mosaic`. If it is missing from the list, grant the Vercel GitHub app access to this repository only, then return to the import screen. [Vercel for GitHub](https://vercel.com/docs/git/vercel-for-github)
2. Set **Framework Preset** to **Vite** and leave **Root Directory** at the repository root. Under **Build and Output Settings**, verify the values in the table. The repository pins the build to the supported Node.js **22.x** line with a minimum of **22.12**. After import, confirm **Settings → Build and Deployment → Node.js Version** shows **22.x**. Vercel uses the Node.js range in `package.json` to select the major version. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite), [Vercel build options](https://vercel.com/docs/builds/configure-a-build), [Supported Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

   | Setting | Value |
   | --- | --- |
   | Install Command | `npm ci` |
   | Build Command | `npm run build` |
   | Output Directory | `dist` |
   | Node.js | `22.x` |

3. Leave `VITE_GOOGLE_CLIENT_ID` and `PUBLIC_SITE_URL` unset for the first build. Click **Deploy**. In the project, check that the production deployment is from `main`, then copy the stable public project URL from **Settings → Domains**. Use the assigned production hostname, which may differ from the project name, and avoid the per-deployment or preview URL. With Git import, later pushes to the production branch deploy automatically. [Vercel deployment URLs](https://vercel.com/docs/deployments/generated-urls), [Deploying Git repositories](https://vercel.com/docs/git)
4. In a signed-out browser, open the production homepage and visit and refresh `/privacy`. Confirm both are public. If Vercel shows a login page, check **Settings → Deployment Protection**. **Standard Protection** allows public access to the production domain while protecting preview deployments. Try the demo and verify that `/favicon.png` and `/social-preview.png` load directly. Leave **Web Analytics** and **Speed Insights** disabled. [Deployment Protection](https://vercel.com/docs/deployment-protection), [Web Analytics setup](https://vercel.com/docs/analytics/quickstart), [Speed Insights setup](https://vercel.com/docs/speed-insights/quickstart)

### Routing, security, and build variables

`vercel.json` sets `cleanUrls` and removes trailing slashes, so Vercel serves the standalone `dist/privacy.html` at `/privacy`. The app is built separately to `dist/index.html`. There is no fallback rewrite to the homepage. For a local check, run `npm run build` and `npm run preview`, then open `/privacy` directly. [Vercel project configuration](https://vercel.com/docs/project-configuration)

Vercel serves the project URL over HTTPS. The repository sets `Cross-Origin-Opener-Policy: same-origin-allow-popups` for the Google popup, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY`. The Content Security Policy runs in report-only mode. It allows the Google Identity Services and Calendar endpoints and the inline element styles used by the artwork. Check consent, revocation, Calendar API calls, and PNG downloads on the deployed origin before enforcing it. [Google OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies), [Google Identity Services headers and CSP](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid#content_security_policy)

| Build variable | What to set |
| --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Optional Google OAuth **Web application** client ID. Set it in **Production** after authorizing the confirmed origin. Preview builds can stay in demo mode. The value is public in the browser bundle. |
| `PUBLIC_SITE_URL` | Optional explicit canonical HTTPS origin without a path. Leave it unset to use Vercel’s `VERCEL_PROJECT_PRODUCTION_URL`. If system variables are disabled or the project has more than one production domain, set this to the chosen stable origin and redeploy. |

Vercel’s system variable provides the production hostname without the scheme, even when building a preview. The build adds `https://` and publishes absolute canonical and social image URLs for that origin. The explicit override takes precedence. Without either value, local builds use relative asset URLs and omit canonical links. Keep local OAuth configuration in the ignored `.env.local`. This app does not use a client secret. [Vercel system variables](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_project_production_url), [Vercel environment variables](https://vercel.com/docs/environment-variables), [Google browser token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)

## 2. Verify the website in Search Console

1. Sign in to Search Console with a Google account that is also an **Owner** or **Editor** of the OAuth project.
2. Select **Add property → URL prefix** and enter the exact HTTPS production URL from Vercel. Choose **HTML file** verification. Download Google’s file and add it unchanged under `public/` in the repository root. Push it to the production branch when ready to deploy it.
3. Open the exact verification file URL Google gives you while signed out. Vercel’s clean URLs can redirect the file to the extensionless URL on the same hostname, which Search Console supports. Then click **Verify** and leave the file in the deployed output. If file verification fails, choose **HTML tag**, add the exact supplied tag inside the homepage `index.html` head, redeploy, and click **Verify**. [Search Console site ownership](https://support.google.com/webmasters/answer/9008080), [Vercel clean URLs](https://vercel.com/docs/project-configuration#cleanurls)

**OAuth verification has a separate DNS requirement.** Search Console URL-prefix verification proves control of the served website. Google’s OAuth domain verification guidance requires a **Domain property verified through DNS**, which the assigned Vercel hostname normally cannot provide to a Hobby project because Vercel controls its DNS. Google uses the registrable domain for authorized domains, and `vercel.app` is in the Public Suffix List. If Google accepts the hostname for the test client, use it for the named beta. If Google Cloud rejects the hostname or requires DNS ownership for review, keep the hosted app in demo mode or continue using an already authorized test origin until you have a domain whose DNS you control. A verified URL-prefix property alone does not clear that condition. [Google OAuth domain verification](https://support.google.com/cloud/answer/13804266), [Google authorized domains](https://developers.google.com/identity/verification/authentication-verification#authorized-domains), [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat)

## 3. Configure the Google OAuth beta

1. In Google Cloud, select the intended project and enable the **Google Calendar API**. In **Google Auth Platform → Clients**, choose the Web application client. Under **Authorized JavaScript origins**, add the exact stable production origin from **Vercel → Settings → Domains**, including `https://` and with no path. This popup token model has no redirect URI. [Google OAuth web setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid), [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)
2. In **Branding**, use **GCal Mosaic**, the original mosaic mark if uploading a logo, and the support and developer contact emails. Set **Application home page** to the stable production homepage and **Application privacy policy link** to the same HTTPS origin plus `/privacy`. Use the production hostname under **Authorized domains** if the Console accepts it. Use the beta and domain-verification guidance above if the branding form requires ownership you cannot demonstrate. The consent screen and verification materials must match the public site. Review the custom Google-branded connection button against Google’s guidance before submission. [Google branding and authorized domains](https://developers.google.com/identity/verification/authentication-verification), [Google button branding](https://developers.google.com/identity/branding-guidelines)
3. In **Data Access**, declare the three scopes below. In **Audience**, leave the app **External → Testing** and add the exact Google Accounts of your beta testers under **Test users**. [Google Calendar scopes](https://developers.google.com/workspace/calendar/api/auth), [Google Auth Platform audience settings](https://support.google.com/cloud/answer/15549945)
4. Back in Vercel, open **Settings → Environment Variables → Add New**. Add `VITE_GOOGLE_CLIENT_ID` with the Web client ID and select **Production**. If Vercel’s detected production hostname differs from the confirmed URL, set `PUBLIC_SITE_URL` to that exact HTTPS origin in **Production** as well. Go to **Deployments**, open the latest Production deployment’s menu, and choose **Redeploy**. Open the stable production URL and test authorization as a listed beta user. [Vercel environment variables](https://vercel.com/docs/environment-variables), [Vercel redeploy](https://vercel.com/docs/deployments/managing-deployments#redeploy-a-deployment)

### Still needed from the operator

- Provide the public operator or organization name and a privacy contact for `/privacy`. Set monitored Google Cloud support and developer contact addresses.
- Confirm the stable assigned URL and approved beta test accounts after import. Check that any dashboard-level analytics or Speed Insights setting is off. Vercel processes static request traffic separately from Calendar calls, as described in the policy. [Vercel Privacy Notice](https://vercel.com/legal/privacy-notice), [Vercel Observability](https://vercel.com/docs/observability)

### Scope justification

| Requested scope | Why the app needs it |
| --- | --- |
| `https://www.googleapis.com/auth/calendar.calendarlist.readonly` | Populate the calendar picker with the user's readable calendars and names, indicate initially visible calendars, obtain default colors and the primary time zone, and use the same grant for the standard color palettes. Event access alone cannot enumerate the user's calendar list. |
| `https://www.googleapis.com/auth/calendar.events.readonly` | Read the time and color fields that determine event rectangles. Users can include shared calendars they can read, so an owned-calendar-only scope would exclude supported calendars. Free/busy access cannot provide individual color references. |
| `https://www.googleapis.com/auth/calendar.calendars.readonly` | Resolve custom event-label colors through `Calendars.get`. The app calls it only for selected calendars with labeled events, requesting only label IDs and background colors. The calendar-list and event scopes do not authorize that endpoint. If declined, the app falls back to the available event or calendar color. |

Endpoint references for the verification submission. [CalendarList.list](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/list), [Colors.get](https://developers.google.com/workspace/calendar/api/v3/reference/colors/get), [Events.list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list), [Calendars.get](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/get)

### Testing and submission

For an external beta, use **Testing** and add the named test accounts. Google documents a limit of 100 listed testers and a seven-day authorization lifetime for test users of apps requesting Calendar scopes. The browser's access token can expire sooner and the app then asks the user to reconnect. Choose **In production** for public distribution and complete the applicable verification before inviting the public. [Google Auth Platform audience settings](https://support.google.com/cloud/answer/15549945), [Access token expiration](https://developers.google.com/identity/oauth2/web/guides/use-token-model#token_expiration)

- [ ] Confirm DNS-level ownership of the authorized domain and publish the approved home page and privacy policy there. Check that the links in Branding match the public URLs.
- [ ] Confirm the OAuth origin, monitored contacts, app identity, field masks, and the three declared scopes.
- [ ] Confirm that the privacy policy matches the deployed application, host configuration, and operator practices. Review the Google policies before attesting to scope use. [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), [Google Workspace Limited Use](https://developers.google.com/workspace/workspace-api-user-data-developer-policy#limited-use-of-user-data)
- [ ] In the Google Cloud Verification Center, submit branding for review and publish it as instructed. For sensitive scopes that require verification, submit the scope rationales and supporting documentation. [Verification process](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)
- [ ] Record an end-to-end demo with a dedicated test calendar. Show the consent flow in English, the app identity and client ID in the consent flow, and how each requested scope is used. Demonstrate the calendar picker, event artwork, custom label colors, and disconnect. Submit the unlisted YouTube video as specified by Google and monitor the verification status and contact inboxes. [Google demo video requirements](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)

## Hosted beta smoke test

- [ ] On desktop and a phone, open the homepage and refresh `/privacy` while signed out. Check the footer links, favicon, and absolute social preview URL.
- [ ] Enter the demo without authorizing Google and download all four PNG formats. Check that previews and downloads match.
- [ ] With a dedicated test account, deny or close the popup, retry, and confirm that the picker lists calendars. Switch dates and calendars, check ordinary and custom event colors, and confirm that appearance changes need no new Calendar requests.
- [ ] Check expiry and reconnect, then disconnect and verify the grant under Google Account connections. Repeat authorization and a download on mobile Safari.

### If the Google window does not open

Test the stable production URL in a top-level Chrome tab with default pop-up settings, outside any embedded preview. In DevTools, check that the homepage document serves `Cross-Origin-Opener-Policy: same-origin-allow-popups` from `vercel.json`. If it is missing, confirm Vercel built a commit containing that file from the repository root. Check for a conflicting `Cross-Origin-Opener-Policy: same-origin` or an enforced Content Security Policy blocking Google Identity Services. [Google Identity Services setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)

If Google opens an OAuth error page, compare the production `VITE_GOOGLE_CLIENT_ID` with the Web client in Google Auth Platform. Verify the exact HTTPS origin under **Authorized JavaScript origins** and the account under **Audience → Test users** if the app is in Testing. The Google library also reports a popup launch failure before it receives an OAuth response. That signal alone cannot identify the browser setting or page context that caused it. [Google OAuth error handling](https://developers.google.com/identity/oauth2/web/guides/error)

## CI

GitHub Actions runs on pushes and pull requests with Node.js 22 and npm dependency caching. It runs `npm ci`, `npm test`, and `npm run build`. The build includes TypeScript checking and produces both static HTML pages. CI uses no Calendar credentials and does not deploy.
