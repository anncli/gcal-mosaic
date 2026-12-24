import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'

function socialMetadata(publicUrl: string | undefined): Plugin {
  let origin: string | undefined
  if (publicUrl?.trim()) {
    const url = new URL(publicUrl.trim())
    if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
      throw new Error('PUBLIC_SITE_URL must be a bare HTTPS origin.')
    }
    origin = url.origin
  }

  const image = `${origin ?? ''}/social-preview.png`
  const imageAlt = 'Your time in color beside a framed mosaic made from sample calendar events.'
  return {
    name: 'gcal-social-metadata',
    transformIndexHtml(_html, { path, filename }) {
      const privacy = path === '/privacy' || path === '/privacy.html' || filename.split(/[/\\]/).pop() === 'privacy.html'
      const pageUrl = `${origin ?? ''}${privacy ? '/privacy' : '/'}`
      return [
        { tag: 'meta', attrs: { property: 'og:site_name', content: 'GCal Mosaic' } },
        { tag: 'meta', attrs: { property: 'og:type', content: 'website' } },
        { tag: 'meta', attrs: { property: 'og:image', content: image } },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: imageAlt } },
        { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
        { tag: 'meta', attrs: { name: 'twitter:image', content: image } },
        { tag: 'meta', attrs: { name: 'twitter:image:alt', content: imageAlt } },
        ...(origin ? [
          { tag: 'meta', attrs: { property: 'og:url', content: pageUrl } },
          { tag: 'link', attrs: { rel: 'canonical', href: pageUrl } },
        ] : []),
      ].map((tag) => ({ ...tag, injectTo: 'head' as const }))
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', ['PUBLIC_SITE_URL', 'VERCEL_PROJECT_PRODUCTION_URL'])
  const productionHost = env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  const publicUrl = env.PUBLIC_SITE_URL?.trim() || (productionHost ? `https://${productionHost}` : undefined)

  return {
    appType: 'mpa',
    plugins: [react(), socialMetadata(publicUrl)],
    build: {
      rollupOptions: {
        input: {
          home: 'index.html',
          privacy: 'privacy.html',
        },
      },
    },
  }
})
