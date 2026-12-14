import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { createHash } from 'node:crypto'
import { createReadStream, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const OFFLINE_DIR = path.join(here, 'public', 'offline')
const ORT_WASM = path.join(here, 'node_modules', 'onnxruntime-web', 'dist', 'ort-wasm-simd-threaded.wasm')

// Files the offline scanner needs, each with a short content hash: the app asks for
// /offline/<file>?v=<hash>, so a retrained model is fetched again and an unchanged one never is.
function offlineFiles() {
  const files = {}
  for (const f of readdirSync(OFFLINE_DIR)) {
    files[f] = createHash('sha256').update(readFileSync(path.join(OFFLINE_DIR, f))).digest('hex').slice(0, 12)
  }
  files['ort-wasm-simd-threaded.wasm'] = createHash('sha256').update(readFileSync(ORT_WASM)).digest('hex').slice(0, 12)
  return files
}

// Offline support: serves / emits the onnxruntime WebAssembly file, and writes the service worker's
// list of app files (so the app opens without internet after one visit).
function onkurOffline() {
  const files = offlineFiles()
  return {
    name: 'onkur-offline',
    enforce: 'post',
    config: () => ({
      define: {
        __ONKUR_OFFLINE_FILES__: JSON.stringify(files),
        __ONKUR_BUILD__: JSON.stringify(Date.now().toString(36)),   // new service worker on every deploy
      },
    }),
    configureServer(server) {
      server.middlewares.use('/offline/ort-wasm-simd-threaded.wasm', (_req, res) => {
        res.setHeader('Content-Type', 'application/wasm')
        createReadStream(ORT_WASM).pipe(res)
      })
    },
    generateBundle(_opts, bundle) {
      // onnxruntime's own copy of the WebAssembly file is never used (wasmPaths points at /offline/): drop it
      for (const f of Object.keys(bundle)) if (/^assets\/ort-wasm.*\.wasm$/.test(f)) delete bundle[f]
      this.emitFile({ type: 'asset', fileName: 'offline/ort-wasm-simd-threaded.wasm', source: readFileSync(ORT_WASM) })
      const shell = ['/', ...Object.keys(bundle).filter((f) => !f.endsWith('.wasm')).map((f) => `/${f}`), '/onkur-logo.png', '/favicon.svg']
      const version = createHash('sha256').update(shell.join('|') + JSON.stringify(files)).digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'precache.json',
        source: JSON.stringify({ version, shell, offline: Object.entries(files).map(([f, v]) => `/offline/${f}?v=${v}`) }),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), onkurOffline()],
})
