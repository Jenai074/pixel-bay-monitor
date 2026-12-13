/**
 * 安全停止海湾城监控后台服务（仅停止本服务，不影响其他 Node 进程）。
 */
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = join(__dirname, '..')
const PID_PATH = join(ROOT_DIR, 'data', 'server.pid')
const LOCAL_CONFIG_PATH = join(ROOT_DIR, 'config.local.json')
const CONFIG_PATH = existsSync(LOCAL_CONFIG_PATH) ? LOCAL_CONFIG_PATH : join(ROOT_DIR, 'config.example.json')

const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'))
const HOST = config.host || '127.0.0.1'
const PORT = Number(config.port || 18765)
const URL = `http://${HOST}:${PORT}`

async function isAlive() {
  try {
    const res = await fetch(`${URL}/api/health`, { signal: AbortSignal.timeout(1000) })
    return res.ok
  } catch {
    return false
  }
}

async function main() {
  let stopped = false

  try {
    const res = await fetch(`${URL}/api/shutdown`, {
      method: 'POST',
      signal: AbortSignal.timeout(2500),
    })
    if (res.ok) {
      for (let i = 0; i < 15; i++) {
        await new Promise((r) => setTimeout(r, 200))
        if (!(await isAlive())) {
          stopped = true
          break
        }
      }
    }
  } catch {
    /* server may not support shutdown or already stopped */
  }

  if (!stopped && existsSync(PID_PATH)) {
    const pid = Number(readFileSync(PID_PATH, 'utf8').trim())
    if (Number.isInteger(pid) && pid > 0) {
      try {
        process.kill(pid, 'SIGTERM')
        stopped = true
      } catch {
        /* already exited */
      }
    }
    try {
      rmSync(PID_PATH, { force: true })
    } catch {
      /* ignore */
    }
  }

  if (stopped) {
    console.log('[海湾城监控] 后台服务已安全停止。')
  } else if (!(await isAlive())) {
    console.log('[海湾城监控] 当前没有正在运行的后台服务。')
  } else {
    console.error(`[海湾城监控] 未能自动停止端口 ${PORT} 上的旧进程，请检查任务管理器。`)
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('[海湾城监控] 停止失败：', err?.message || err)
  process.exit(1)
})
