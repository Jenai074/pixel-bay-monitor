/**
 * 本地开发模式：同时启动后端代理与 Vite 热更新服务，并自动打开本地浏览器。
 */
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = join(__dirname, '..')

const backend = spawn(process.execPath, [join(ROOT_DIR, 'server', 'index.mjs')], {
  cwd: ROOT_DIR,
  stdio: 'inherit',
})

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
const frontend = spawn(npxCmd, ['vite', 'web', '--open'], {
  cwd: ROOT_DIR,
  stdio: 'inherit',
  shell: process.platform === 'win32',
})

function cleanup() {
  try {
    backend.kill('SIGTERM')
  } catch {
    /* ignore */
  }
  try {
    frontend.kill('SIGTERM')
  } catch {
    /* ignore */
  }
  process.exit(0)
}

process.on('SIGINT', cleanup)
process.on('SIGTERM', cleanup)
backend.on('exit', () => cleanup())
frontend.on('exit', () => cleanup())
