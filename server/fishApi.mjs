/**
 * Read-only Fish World API & MCP client.
 * Never calls `world_now` or any mutating tool, so it has ZERO impact on
 * the agent's unread state or `dsh-fish-wake`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parsePlacesText, parseProfileText } from './parsers.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(__dirname, '..', 'data')
const COORDS_FILE = join(DATA_DIR, 'places-coords.json')
const PLACES_CACHE_FILE = join(DATA_DIR, 'places-cache.json')

function ensureDataDir() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })
}

function readJsonSafe(path, fallback) {
  try {
    if (!existsSync(path)) return fallback
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJsonSafe(path, value) {
  try {
    ensureDataDir()
    writeFileSync(path, JSON.stringify(value, null, 2), 'utf8')
  } catch {
    /* ignore */
  }
}

export function loadApiKeyFromWakeConfig(wakeConfigPath) {
  try {
    if (!wakeConfigPath || !existsSync(wakeConfigPath)) return ''
    const yml = readFileSync(wakeConfigPath, 'utf8')
    const m = yml.match(/apiKey:\s*['"]?([^'"\r\n]+)['"]?/)
    return m ? m[1].trim() : ''
  } catch {
    return ''
  }
}

export class FishWorldClient {
  constructor({ apiBase, apiKey }) {
    this.apiBase = String(apiBase || 'https://api.yuyuworld.app').replace(/\/+$/, '')
    this.apiKey = String(apiKey || '')
    this.notifyCursor = ''
    this.notifyPrimed = false
    this.coordsMap = readJsonSafe(COORDS_FILE, {})
    this.placesCache = readJsonSafe(PLACES_CACHE_FILE, { updatedAt: 0, places: [] })
  }

  hasKey() {
    return this.apiKey.length > 0
  }

  async fetchJson(path) {
    if (!this.hasKey()) throw new Error('missing apiKey')
    const res = await fetch(this.apiBase + path, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) {
      const txt = await res.text().catch(() => '')
      throw new Error(`HTTP ${res.status} ${txt.slice(0, 120)}`)
    }
    return res.json()
  }

  async callMcpReadOnly(toolName, args = {}) {
    if (!this.hasKey()) throw new Error('missing apiKey')
    // Strict allowlist: never allow mutating tools or world_now
    if (toolName !== 'world_profile' && toolName !== 'world_find') {
      throw new Error(`blocked non-readonly tool: ${toolName}`)
    }
    const res = await fetch(`${this.apiBase}/v1/mcp`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: { name: toolName, arguments: args },
      }),
      signal: AbortSignal.timeout(18000),
    })
    if (!res.ok) throw new Error(`MCP HTTP ${res.status}`)
    const data = await res.json()
    return data?.result?.content?.[0]?.text || ''
  }

  async pollState() {
    const state = await this.fetchJson('/v1/state')
    this.recordVisitedCoord(state)
    return state
  }

  recordVisitedCoord(state) {
    const w = state?.where
    if (!w || typeof w.x !== 'number' || typeof w.y !== 'number') return
    const id = w.area?.id || w.place?.id || w.id || (w.kind === 'home' ? 'area-maple' : '')
    if (!id) return
    const prev = this.coordsMap[id]
    if (!prev || prev.x !== w.x || prev.y !== w.y) {
      this.coordsMap[id] = {
        id,
        name: w.area?.name || w.text || id,
        region: w.region || 'north',
        x: w.x,
        y: w.y,
        updatedAt: new Date().toISOString(),
      }
      writeJsonSafe(COORDS_FILE, this.coordsMap)
    }
  }

  async pollNotify() {
    const q = this.notifyCursor ? `?cursor=${encodeURIComponent(this.notifyCursor)}` : ''
    const res = await this.fetchJson(`/v1/notify${q}`)
    if (typeof res?.cursor === 'string') {
      this.notifyCursor = res.cursor
    }
    const items = Array.isArray(res?.items) ? res.items : []
    if (!this.notifyPrimed) {
      this.notifyPrimed = true
      return items.slice(-6)
    }
    return items
  }

  async fetchProfile() {
    const text = await this.callMcpReadOnly('world_profile', {})
    return parseProfileText(text)
  }

  async fetchPlaces(extraRegions = [], force = false) {
    const ageMs = Date.now() - Number(this.placesCache?.updatedAt || 0)
    if (!force && Array.isArray(this.placesCache?.places) && this.placesCache.places.length > 0 && ageMs < 6 * 3600e3) {
      return this.placesCache.places
    }

    const regions = [
      ...new Set(['north', 'residential', 'oldtown', 'seaside', 'campus', 'newtown', ...extraRegions]),
    ]
    const byId = new Map()

    // Also include current local region (empty args)
    try {
      const localText = await this.callMcpReadOnly('world_find', {})
      for (const p of parsePlacesText(localText, 'north')) {
        byId.set(p.id, p)
      }
    } catch {
      /* ignore */
    }

    for (const r of regions) {
      try {
        const text = await this.callMcpReadOnly('world_find', { region: r })
        const parsed = parsePlacesText(text, r)
        for (const p of parsed) {
          if (!byId.has(p.id)) byId.set(p.id, p)
        }
      } catch {
        /* region id may not exist */
      }
    }

    const places = [...byId.values()]
    if (places.length > 0) {
      this.placesCache = { updatedAt: Date.now(), places }
      writeJsonSafe(PLACES_CACHE_FILE, this.placesCache)
    }
    return this.placesCache.places || []
  }

  getCoordsMap() {
    return this.coordsMap
  }
}
