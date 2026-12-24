import { describe, expect, it, vi } from 'vitest'
import { requestGoogleGrant } from './googleAuth'

type Identity = Parameters<typeof requestGoogleGrant>[0]

describe('Google authorization', () => {
  it('requests the popup synchronously from the connection action', async () => {
    const requestAccessToken = vi.fn()
    const identity: Identity = {
      initTokenClient: vi.fn(({ callback, scope }) => ({
        requestAccessToken() {
          requestAccessToken()
          callback({ access_token: 'mock-token', expires_in: 3600, scope })
        },
      })),
      revoke: vi.fn(),
    }

    const grant = requestGoogleGrant(identity, 'mock-client')
    expect(requestAccessToken).toHaveBeenCalledOnce()
    await expect(grant).resolves.toMatchObject({ accessToken: 'mock-token', canReadLabels: true })
  })

  it('reports a closed popup without creating a grant', async () => {
    const identity: Identity = {
      initTokenClient: ({ error_callback }) => ({
        requestAccessToken: () => error_callback({ type: 'popup_closed' }),
      }),
      revoke: vi.fn(),
    }

    await expect(requestGoogleGrant(identity, 'mock-client')).rejects.toThrow('authorization window was closed')
  })

  it('reports a popup launch failure without diagnosing a browser blocker', async () => {
    const identity: Identity = {
      initTokenClient: ({ error_callback }) => ({
        requestAccessToken: () => error_callback({ type: 'popup_failed_to_open' }),
      }),
      revoke: vi.fn(),
    }

    await expect(requestGoogleGrant(identity, 'mock-client')).rejects.toThrow(
      'GCal Mosaic has no ads, but ad blockers can interfere with Google sign-in. If you use one, try pausing it for this site and connecting again.',
    )
  })
})
