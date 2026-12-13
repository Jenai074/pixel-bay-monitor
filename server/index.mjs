/**
 * Pixel Bay Monitor — Local Read-Only Proxy & SSE Server.
 * Listens only on 127.0.0.1 and never exposes API keys to the browser.
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FishWorldClient, loadApiKeyFromWakeConfig } from './fishApi.mjs'
import { LocalDataWatcher } from './localWatch.mjs'
import { StateStore } from './stateStore.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = join(__dirname, '..')
const DIST_DIR = join(ROOT_DIR, 'web', 'dist')
const PUBLIC_DIR = join(ROOT_DIR, 'web', 'public')
const DATA_DIR = join(ROOT_DIR, 'data')
const PID_PATH = join(DATA_DIR, 'server.pid')
const LOCAL_CONFIG_PATH = join(ROOT_DIR, 'config.local.json')
const EXAMPLE_CONFIG_PATH = join(ROOT_DIR, 'config.example.json')
const CONFIG_PATH = existsSync(LOCAL_CONFIG_PATH) ? LOCAL_CONFIG_PATH : EXAMPLE_CONFIG_PATH
const SHOULD_OPEN = process.argv.includes('--open')

const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'))
if (!existsSync(LOCAL_CONFIG_PATH)) {
  console.warn('[pixel-bay-monitor] 未找到 config.local.json，已回退至 config.example.json；请复制并配置本机路径或设置环境变量 FISH_WORLD_API_KEY。')
}
const HOST = config.host || '127.0.0.1'
const PORT = Number(config.port || 18765)
const SERVER_URL = `http://${HOST}:${PORT}`

const apiKey = process.env.FISH_WORLD_API_KEY || loadApiKeyFromWakeConfig(config.wakeConfigPath)
const fishClient = new FishWorldClient({ apiBase: config.apiBase, apiKey })
const store = new StateStore(config)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json; charset=utf-8',
}

const modelPayloadCache = new Map()

function readRequestBody(req, maxBytes = 8192) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > maxBytes) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function resolveSafeModelFile(reqPath) {
  if (typeof reqPath !== 'string' || !reqPath.startsWith('/models/')) return null
  const cleanRel = normalize(reqPath.slice(1)).replace(/^(\.\.[/\\])+/, '')
  if (!cleanRel.startsWith(`models${process.platform === 'win32' ? '\\' : '/'}`)) return null
  const ext = extname(cleanRel).toLowerCase()
  if (ext !== '.glb' && ext !== '.gltf') return null

  const roots = [DIST_DIR, PUBLIC_DIR]
  for (const root of roots) {
    const full = join(root, cleanRel)
    if (full.startsWith(root) && existsSync(full) && statSync(full).isFile()) {
      return full
    }
  }
  return null
}

function openLocalBrowser(url) {
  try {
    if (process.platform === 'win32') {
      const child = spawn('cmd.exe', ['/d', '/c', `start "" "${url}"`], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        windowsVerbatimArguments: true,
      })
      child.unref()
    } else if (process.platform === 'darwin') {
      const child = spawn('open', [url], { detached: true, stdio: 'ignore' })
      child.unref()
    } else {
      const child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' })
      child.unref()
    }
  } catch (err) {
    console.warn('[pixel-bay-monitor] open browser failed:', err?.message || err)
  }
}

function isLoopback(addr) {
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1'
}

function writePidFile() {
  try {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })
    writeFileSync(PID_PATH, String(process.pid), 'utf8')
  } catch {
    /* ignore */
  }
}

function removePidFile() {
  try {
    if (existsSync(PID_PATH)) {
      const recorded = readFileSync(PID_PATH, 'utf8').trim()
      if (!recorded || recorded === String(process.pid)) {
        rmSync(PID_PATH, { force: true })
      }
    }
  } catch {
    /* ignore */
  }
}

async function pollStateAndNotify() {
  if (!fishClient.hasKey()) {
    store.lastError = '未找到鱼世界 API Key（请检查 dsh-fish-wake 配置）'
    store.broadcast()
    return
  }
  try {
    const [state, notifyItems] = await Promise.all([
      fishClient.pollState(),
      fishClient.pollNotify().catch(() => []),
    ])
    store.state = state
    if (state?.fish) localWatcher.setSelfFish(state.fish)
    store.coordsMap = fishClient.getCoordsMap()
    store.pushEvents(notifyItems)
    store.lastSyncAt = new Date().toISOString()
    store.lastError = null
    store.broadcast()
  } catch (err) {
    store.lastError = String(err?.message || err)
    store.broadcast()
  }
}

async function pollProfileAndPlaces(forcePlaces = false) {
  if (!fishClient.hasKey()) return
  try {
    const profile = await fishClient.fetchProfile()
    store.profile = profile
  } catch (err) {
    console.warn('[fish-monitor] world_profile failed:', err?.message || err)
  }
  try {
    const extraRegions = store.local?.sessionHint?.regions || []
    const places = await fishClient.fetchPlaces(extraRegions, forcePlaces)
    store.places = places
  } catch (err) {
    console.warn('[fish-monitor] world_find failed:', err?.message || err)
  }
  store.broadcast()
}

const localWatcher = new LocalDataWatcher(config, (localData) => {
  store.local = localData
  store.mergeSessionSpeeches(localData.sessionHint?.speeches || [])
  store.broadcast()
})

let stateTimer = null
let profileTimer = null
let initialProfileTimer = null
let shuttingDown = false

function startBackgroundWorkers() {
  localWatcher.start()
  void pollStateAndNotify()
  initialProfileTimer = setTimeout(() => void pollProfileAndPlaces(false), 1200)
  stateTimer = setInterval(() => void pollStateAndNotify(), Math.max(8, config.statePollSec || 12) * 1000)
  profileTimer = setInterval(() => void pollProfileAndPlaces(false), Math.max(60, config.profilePollSec || 240) * 1000)
}

function cacheHeaderFor(reqPath, ext) {
  if (ext === '.html' || ext === '.webmanifest') return 'no-cache, no-store, must-revalidate'
  if (reqPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable'
  if (reqPath.startsWith('/models/') || reqPath.startsWith('/sprites/') || ext === '.svg' || ext === '.ico') {
    return 'public, max-age=86400'
  }
  return 'no-cache'
}

function serveStaticFile(reqPath, res) {
  let decoded = reqPath.split('?')[0]
  try {
    decoded = decodeURIComponent(decoded)
  } catch {
    /* keep raw */
  }
  const clean = normalize(decoded).replace(/^(\.\.[/\\])+/, '')
  const isRoot = clean === '\\' || clean === '/' || clean === '.'
  const hasExt = extname(clean) !== ''

  const candidates = isRoot
    ? [join(DIST_DIR, 'index.html')]
    : hasExt
      ? [join(DIST_DIR, clean), join(PUBLIC_DIR, clean)]
      : [join(DIST_DIR, clean), join(PUBLIC_DIR, clean), join(DIST_DIR, 'index.html')]

  for (const file of candidates) {
    if (existsSync(file) && statSync(file).isFile()) {
      const ext = extname(file).toLowerCase()
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': cacheHeaderFor(decoded, ext),
      })
      res.end(readFileSync(file))
      return true
    }
  }
  return false
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', SERVER_URL)

  // Local CORS for Vite dev server
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  if (url.pathname === '/api/health') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(
      JSON.stringify({
        ok: true,
        app: 'pixel-bay-monitor',
        pid: process.pid,
        hasKey: fishClient.hasKey(),
        seq: store.seq,
      })
    )
    return
  }

  if (url.pathname === '/api/snapshot') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(store.getSnapshot()))
    return
  }

  if (url.pathname === '/api/model-data' && req.method === 'POST') {
    try {
      const raw = await readRequestBody(req)
      const body = JSON.parse(raw || '{}')
      const reqPath = typeof body?.path === 'string' ? body.path : ''
      const file = resolveSafeModelFile(reqPath)
      if (!file) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ ok: false, error: 'model not found' }))
        return
      }
      let payload = modelPayloadCache.get(file)
      if (!payload) {
        payload = JSON.stringify({ ok: true, b64: readFileSync(file).toString('base64') })
        modelPayloadCache.set(file, payload)
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(payload)
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: 'bad request' }))
    }
    return
  }

  if (url.pathname === '/api/refresh' && req.method === 'POST') {
    await pollStateAndNotify()
    void pollProfileAndPlaces(false)
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: true, seq: store.seq }))
    return
  }

  if (url.pathname === '/api/shutdown' && req.method === 'POST') {
    if (!isLoopback(req.socket?.remoteAddress || '')) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: 'loopback only' }))
      return
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: true, pid: process.pid }))
    setTimeout(() => shutdown('api'), 120)
    return
  }

  if (url.pathname === '/api/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    })
    store.addClient(res)
    res.write(`event: snapshot\ndata: ${JSON.stringify(store.getSnapshot())}\n\n`)
    const ping = setInterval(() => {
      try {
        res.write(': ping\n\n')
      } catch {
        clearInterval(ping)
      }
    }, 20000)
    req.on('close', () => {
      clearInterval(ping)
      store.removeClient(res)
    })
    return
  }

  if (serveStaticFile(url.pathname, res)) return

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('Not found. Run `npm run build` first or use `npm run dev`.')
})

function shutdown(reason = 'signal') {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`[pixel-bay-monitor] shutting down (${reason})...`)
  if (initialProfileTimer) clearTimeout(initialProfileTimer)
  if (stateTimer) clearInterval(stateTimer)
  if (profileTimer) clearInterval(profileTimer)
  localWatcher.stop()
  for (const client of store.clients) {
    try {
      client.end()
    } catch {
      /* ignore */
    }
  }
  store.clients.clear()
  removePidFile()
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 1500).unref()
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('uncaughtException', (err) => {
  console.error('[pixel-bay-monitor] uncaughtException:', err)
})
process.on('unhandledRejection', (err) => {
  console.error('[pixel-bay-monitor] unhandledRejection:', err)
})

server.on('error', async (err) => {
  if (err && err.code === 'EADDRINUSE') {
    try {
      const res = await fetch(`${SERVER_URL}/api/health`, { signal: AbortSignal.timeout(2000) })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.ok) {
        console.log(`[pixel-bay-monitor] 服务已在运行：${SERVER_URL} (PID ${data.pid || '?'})`)
        if (SHOULD_OPEN) openLocalBrowser(SERVER_URL)
        process.exit(0)
      }
    } catch {
      /* port occupied by another process */
    }
    console.error(`[pixel-bay-monitor] 端口 ${PORT} 已被其他程序占用，请检查或修改 config.local.json 中的 port。`)
    process.exit(1)
  }
  console.error('[pixel-bay-monitor] server error:', err)
  process.exit(1)
})

server.listen(PORT, HOST, () => {
  writePidFile()
  startBackgroundWorkers()
  if (!existsSync(join(DIST_DIR, 'index.html'))) {
    console.warn('[pixel-bay-monitor] 未检测到 web/dist/index.html，请先运行 `npm run build`。')
  }
  console.log(`[pixel-bay-monitor] server listening on ${SERVER_URL} (PID ${process.pid})`)
  if (SHOULD_OPEN) {
    openLocalBrowser(SERVER_URL)
  }
})
