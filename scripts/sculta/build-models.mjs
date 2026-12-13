/**
 * 批量将 scripts/sculta/models/*.sculta 编译导出为单文件 .glb 至 web/public/models/sculta/
 * 传入 --preview 时同步输出四视图棚拍 PNG（默认写入临时目录以便验收）。
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = join(__dirname, '..', '..')
const SRC_DIR = join(__dirname, 'models')
const OUT_DIR = join(ROOT_DIR, 'web', 'public', 'models', 'sculta')
const SCULTA_BIN = join(
  ROOT_DIR,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'sculta-3d.cmd' : 'sculta-3d'
)

const args = process.argv.slice(2)
const previewIdx = args.indexOf('--preview')
const previewDir = previewIdx >= 0 ? args[previewIdx + 1] : null
const onlyFilter = args.filter((a, i) => a !== '--preview' && (previewIdx < 0 || i !== previewIdx + 1))

mkdirSync(OUT_DIR, { recursive: true })
if (previewDir) mkdirSync(previewDir, { recursive: true })

const files = readdirSync(SRC_DIR)
  .filter((f) => f.endsWith('.sculta'))
  .filter((f) => onlyFilter.length === 0 || onlyFilter.some((k) => f.includes(k)))
  .sort()

let okCount = 0
for (const file of files) {
  const name = file.replace(/\.sculta$/i, '')
  const inPath = join(SRC_DIR, file)
  const outPath = join(OUT_DIR, `${name}.glb`)
  const cmdArgs = ['eval', '--strict', '--scene', '--out', outPath]
  if (previewDir) {
    cmdArgs.push('--render', join(previewDir, `${name}.png`), '--view', 'quad')
  }
  cmdArgs.push(inPath)

  process.stdout.write(`[sculta] building ${name} ... `)
  try {
    const out = execFileSync(SCULTA_BIN, cmdArgs, {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      shell: process.platform === 'win32',
      env: { ...process.env, NODE_NO_WARNINGS: '1' },
    })
    const firstLine = out.split(/\r?\n/).find((l) => l.startsWith('OK')) || 'OK'
    const kb = existsSync(outPath) ? (statSync(outPath).size / 1024).toFixed(1) : '?'
    console.log(`${firstLine} (${kb} KB)`)
    okCount++
  } catch (err) {
    console.log('FAILED')
    console.error(err.stdout || '')
    console.error(err.stderr || err.message)
    process.exitCode = 1
  }
}

console.log(`\nBuilt ${okCount}/${files.length} Sculta GLB models into web/public/models/sculta/`)
