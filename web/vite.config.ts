import { pdfAssets } from '../tools/pdf-assets.mjs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { gzipSync } from 'node:zlib'
import { readFile } from 'node:fs/promises'
import { camera, studioBoard } from '../tests/fixture.mjs'

// Serve a single-threaded, same-origin codec. Compression keeps the worker
// below common static hosting limits without a cross-origin CDN dependency.
const codec = '/assets/ffmpeg-0.12.10.bin'
const core = async () =>
  gzipSync(await readFile(new URL('../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm', import.meta.url)))
const demo = async () => studioBoard(await camera(), '3D')
let base = '/'
export default defineConfig({
  define: { 'import.meta.env.VITE_GOREF_WEB': 'true' },
  plugins: [
    react(),
    pdfAssets(),
    {
      name: 'goref-web-assets',
      configResolved(config) {
        base = config.base
      },
      transformIndexHtml() {
        return [{ tag: 'link', attrs: { rel: 'manifest', href: base + 'app.webmanifest' }, injectTo: 'head' }]
      },
      configureServer(server) {
        server.middlewares.use(codec, async (_req, res, next) => {
          try {
            res.setHeader('Content-Type', 'application/octet-stream')
            res.end(await core())
          } catch (e) {
            next(e)
          }
        })
        server.middlewares.use('/camera.goref', async (_req, res, next) => {
          try {
            res.setHeader('Content-Type', 'application/octet-stream')
            res.end(await demo())
          } catch (e) {
            next(e)
          }
        })
      },
      async generateBundle(_, bundle) {
        const files = [
          codec,
          '/',
          '/logo.svg',
          '/camera.goref',
          '/app.webmanifest',
          '/NOTICE.txt',
          '/LICENSE.txt',
          '/FFMPEG.txt',
          ...Object.keys(bundle)
            .filter((name) => name.startsWith('assets/'))
            .map((name) => '/' + name),
        ]
        this.emitFile({ type: 'asset', fileName: codec.slice(1), source: await core() })
        this.emitFile({
          type: 'asset',
          fileName: 'app.webmanifest',
          source: await readFile(new URL('./app.webmanifest', import.meta.url)),
        })
        this.emitFile({
          type: 'asset',
          fileName: 'FFMPEG.txt',
          source: await readFile(new URL('./FFMPEG.txt', import.meta.url)),
        })
        this.emitFile({
          type: 'asset',
          fileName: 'LICENSE.txt',
          source: await readFile(new URL('../LICENSE', import.meta.url)),
        })
        this.emitFile({ type: 'asset', fileName: 'camera.goref', source: await demo() })
        const version = Date.now()
        const body = await readFile(new URL('./sw.js', import.meta.url), 'utf8')
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source:
            'self.GOREF_VERSION=' +
            JSON.stringify(version) +
            ';self.GOREF_FILES=' +
            JSON.stringify(files.map((file) => base + file.slice(1))) +
            ';\n' +
            body,
        })
      },
    },
  ],
  optimizeDeps: { exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/core'] },
  publicDir: '../public',
  build: { target: 'es2022' },
})
