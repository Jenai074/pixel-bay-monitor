/**
 * 独立后台启动海湾城本地服务，确认就绪后自动用系统默认本地浏览器打开。
 * 支持重复双击：若服务已在运行，则直接打开本地浏览器，不会报错或重复启动。
 */
import { spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = join(__dirname, '..')
const DIST_INDEX = join(ROOT_DIR, 'web', 'dist', 'index.html')
const SERVER_ENTRY = join(ROOT_DIR, 'server', 'index.mjs')
const DATA_DIR = join(ROOT_DIR, 'data')
const LOG_PATH = join(DATA_DIR, 'server.log')
const LOCAL_CONFIG_PATH = join(ROOT_DIR, 'config.local.json')
const CONFIG_PATH = existsSync(LOCAL_CONFIG_PATH) ? LOCAL_CONFIG_PATH : join(ROOT_DIR, 'config.example.json')

const NO_OPEN = process.argv.includes('--no-open')
const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'))
const HOST = config.host || '127.0.0.1'
const PORT = Number(config.port || 18765)
const URL = `http://${HOST}:${PORT}`

async function checkHealth() {
  try {
    const res = await fetch(`${URL}/api/health`, { signal: AbortSignal.timeout(1500) })
    if (!res.ok) return null
    const data = await res.json().catch(() => null)
    return data?.ok ? data : null
  } catch {
    return null
  }
}

function openLocalBrowser(url) {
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
}

function ensureBuilt() {
  if (existsSync(DIST_INDEX)) return true
  console.log('[海湾城监控] 首次启动，正在构建前端页面...')
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const res = spawnSync(npmCmd, ['run', 'build'], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  return res.status === 0 && existsSync(DIST_INDEX)
}

async function waitReady(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const health = await checkHealth()
    if (health) return health
    await new Promise((r) => setTimeout(r, 250))
  }
  return null
}

async function main() {
  if (!ensureBuilt()) {
    console.error('[海湾城监控] 前端构建失败，请检查 Node/npm 环境。')
    process.exit(1)
  }

  let health = await checkHealth()
  if (health) {
    console.log(`[海湾城监控] 后台服务已在运行 (PID ${health.pid || '?'})：${URL}`)
  } else {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })
    const logFd = openSync(LOG_PATH, 'a')
    const child = spawn(process.execPath, [SERVER_ENTRY], {
      cwd: ROOT_DIR,
      detached: true,
      windowsHide: true,
      stdio: ['ignore', logFd, logFd],
    })
    child.unref()
    closeSync(logFd)

    console.log('[海湾城监控] 正在后台启动本地监控服务...')
    health = await waitReady(15000)
    if (!health) {
      console.error(`[海湾城监控] 服务启动超时，请查看日志：${LOG_PATH}`)
      process.exit(1)
    }
    console.log(`[海湾城监控] 服务已就绪 (PID ${health.pid || '?'})：${URL}`)
  }

  if (!NO_OPEN) {
    console.log(`[海湾城监控] 正在用本机默认浏览器打开 ${URL} ...`)
    openLocalBrowser(URL)
  }
}

main().catch((err) => {
  console.error('[海湾城监控] 启动失败：', err?.message || err)
  process.exit(1)
})
