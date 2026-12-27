import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Books can contain scripts and trackers. Pages inside a book inherit this policy,
// so only our own code runs and nothing is fetched from the internet.
const policy = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline' blob:",
  "img-src 'self' blob: data:",
  "font-src 'self' blob: data:",
  "media-src 'self' blob:",
  "connect-src 'self' blob:",
  'frame-src blob:',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'content-security-policy',
      apply: 'build', // the dev server needs inline scripts
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
      ],
    },
  ],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  // Never change this port: the browser stores books per address, so they would seem to vanish.
  preview: { port: 4173, strictPort: true },
})
