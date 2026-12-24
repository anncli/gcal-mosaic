const scopeRoot = 'https://www.googleapis.com/auth/'
const calendarListScope = `${scopeRoot}calendar.calendarlist.readonly`
const eventsScope = `${scopeRoot}calendar.events.readonly`
const calendarPropertiesScope = `${scopeRoot}calendar.calendars.readonly`

interface TokenResponse {
  access_token?: string
  expires_in?: string | number
  scope?: string
  error?: string
}

interface GoogleIdentity {
  initTokenClient(config: {
    client_id: string
    scope: string
    include_granted_scopes: boolean
    callback: (response: TokenResponse) => void
    error_callback: (error: { type: string }) => void
  }): { requestAccessToken: () => void }
  revoke(token: string, callback: (response: { successful: boolean; error?: string }) => void): void
}

export interface GoogleGrant {
  accessToken: string
  expiresAt: number
  canReadLabels: boolean
}

function getIdentity() {
  return (window as Window & { google?: { accounts?: { oauth2?: GoogleIdentity } } }).google?.accounts?.oauth2
}

let identityLoading: Promise<GoogleIdentity> | undefined

export function loadGoogleIdentity() {
  const loaded = getIdentity()
  if (loaded) return Promise.resolve(loaded)
  if (identityLoading) return identityLoading

  identityLoading = new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true

    function fail() {
      clearTimeout(timer)
      script.remove()
      reject(new Error('Google authorization could not load. Check your connection or browser settings.'))
    }

    const timer = window.setTimeout(fail, 20_000)
    script.onerror = fail
    script.onload = () => {
      const identity = getIdentity()
      if (!identity) return fail()
      clearTimeout(timer)
      resolve(identity)
    }
    document.head.append(script)
  }).catch((error: unknown) => {
    identityLoading = undefined
    throw error
  })
  return identityLoading
}

export function requestGoogleGrant(identity: GoogleIdentity, clientId: string) {
  return new Promise<GoogleGrant>((resolve, reject) => {
    try {
      const client = identity.initTokenClient({
        client_id: clientId,
        scope: [calendarListScope, eventsScope, calendarPropertiesScope].join(' '),
        include_granted_scopes: false,
        callback: ({ access_token, expires_in, scope, error }) => {
          const lifetime = Number(expires_in)
          if (error || !access_token || !Number.isFinite(lifetime) || lifetime <= 0) {
            reject(new Error(error === 'access_denied'
              ? 'Google Calendar access was declined. You can try connecting again.'
              : 'Google could not authorize Calendar access. Check the OAuth setup and try again.'))
            return
          }
          const granted = new Set(scope?.split(/\s+/))
          if (!granted.has(calendarListScope) || !granted.has(eventsScope)) {
            reject(new Error('Allow both calendar list and event access to connect Google Calendar.'))
            return
          }
          resolve({
            accessToken: access_token,
            expiresAt: Date.now() + lifetime * 1000,
            canReadLabels: granted.has(calendarPropertiesScope),
          })
        },
        error_callback: ({ type }) => {
          reject(new Error(type === 'popup_failed_to_open'
            ? 'The Google sign-in window could not open. GCal Mosaic has no ads, but ad blockers can interfere with Google sign-in. If you use one, try pausing it for this site and connecting again.'
            : type === 'popup_closed' ? 'The Google authorization window was closed.' : 'Google authorization could not finish. Try again.'))
        },
      })
      client.requestAccessToken()
    } catch {
      reject(new Error('Google authorization could not start. Check the OAuth setup and try again.'))
    }
  })
}

export function revokeGoogleGrant(identity: GoogleIdentity, token: string) {
  return new Promise<boolean>((resolve) => {
    const timer = window.setTimeout(() => resolve(false), 6_000)
    try {
      identity.revoke(token, ({ successful }) => {
        clearTimeout(timer)
        resolve(successful)
      })
    } catch {
      clearTimeout(timer)
      resolve(false)
    }
  })
}
