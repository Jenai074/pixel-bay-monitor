/**
 * Central in-memory state store + SSE broadcaster.
 */
import { inferHomeRoom, isPlaceOpenAt } from './parsers.mjs'

export class StateStore {
  constructor(config = {}) {
    this.clients = new Set()
    this.defaultFishName = String(config?.fishName || '').trim()
    this.state = null
    this.profile = null
    this.places = []
    this.coordsMap = {}
    this.local = {
      plans: [],
      memories: [],
      diaries: [],
      wakeLogs: [],
      sessionHint: { homeRoom: null, nearbyFish: [], regions: [], speeches: [], lastTrip: null },
    }
    this.events = []
    this.bubbles = []
    this.lastAnchoredPlaceId = 'area-maple'
    this.prevAnchoredPlaceId = 'area-maple'
    this.liveTripAnchor = null
    this.lastSyncAt = null
    this.lastError = null
    this.seq = 0
  }

  addClient(res) {
    this.clients.add(res)
  }

  removeClient(res) {
    this.clients.delete(res)
  }

  getSelfFishId() {
    return this.state?.fish || this.profile?.name || this.defaultFishName || '海湾城居民'
  }

  pushEvents(notifyItems = []) {
    if (!Array.isArray(notifyItems) || notifyItems.length === 0) return
    const selfId = this.getSelfFishId()
    for (const item of notifyItems) {
      const id = `${item.time || ''}|${item.kind || ''}|${item.text || ''}`
      if (this.events.some((e) => e.id === id)) continue
      const entry = {
        id,
        kind: String(item.kind || 'event'),
        time: String(item.time || ''),
        text: String(item.text || ''),
        at: Date.now(),
      }
      this.events.unshift(entry)

      // Also create an immediate bubble hint when a talk/message arrives
      if (entry.kind === 'talk' || entry.kind === 'message' || entry.kind === 'doorbell') {
        const fishMatch = entry.text.match(/([\u4e00-\u9fa5A-Za-z0-9_]{1,12}#\d{3,5})/)
        const speaker = fishMatch ? fishMatch[1] : selfId
        this.upsertBubble({
          speaker,
          text: entry.text,
          isSelf: speaker === selfId,
          source: 'notify',
          at: Date.now(),
        })
      }
    }
    this.events = this.events.slice(0, 50)
  }

  upsertBubble(b) {
    if (!b?.text) return
    const key = `${b.speaker}|${b.text}`
    if (this.bubbles.some((x) => `${x.speaker}|${x.text}` === key)) return
    this.bubbles.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      speaker: b.speaker,
      text: b.text,
      isSelf: Boolean(b.isSelf),
      source: b.source || 'session',
      at: b.at || Date.now(),
    })
    this.bubbles = this.bubbles.slice(-20)
  }

  mergeSessionSpeeches(speeches = []) {
    for (const s of speeches) {
      const parsedAt =
        typeof s.time === 'number' && s.time > 0
          ? s.time
          : s.time
            ? Date.parse(s.time) || Date.now()
            : Date.now()
      this.upsertBubble({
        speaker: s.speaker,
        text: s.text,
        isSelf: s.isSelf,
        source: 'session',
        at: parsedAt,
      })
    }
  }

  getSnapshot() {
    const nowTime = this.state?.time || new Date().toISOString()
    const homeRoom = inferHomeRoom({
      state: this.state,
      sessionHint: this.local.sessionHint,
    })

    const enrichedPlaces = (this.places || []).map((p) => ({
      ...p,
      isOpen: isPlaceOpenAt(p, nowTime),
      learnedCoord: this.coordsMap[p.id] || null,
    }))

    // Build unified active nearby people list
    const nearbySet = new Map()
    const guests = Array.isArray(this.state?.guests) ? this.state.guests : []
    for (const g of guests) {
      if (g?.fish) nearbySet.set(g.fish, { fish: g.fish, role: 'guest', stay: Boolean(g.stay) })
    }
    const selfId = this.getSelfFishId()
    if (this.state?.crew && Array.isArray(this.state.crew.members)) {
      for (const m of this.state.crew.members) {
        const fn = typeof m === 'string' ? m : m?.fish
        if (fn && fn !== selfId && !nearbySet.has(fn)) {
          nearbySet.set(fn, { fish: fn, role: 'crew' })
        }
      }
    }
    // When outdoors, also include nearby fish extracted from side-channel session
    const isHome = this.state?.where?.kind === 'home'
    if (!isHome) {
      for (const fn of this.local.sessionHint?.nearbyFish || []) {
        if (!nearbySet.has(fn)) {
          nearbySet.set(fn, { fish: fn, role: 'nearby' })
        }
      }
    }

    // 追踪当前稳定地点与实时在途行程（优先直读 /v1/state 原生 where.kind="trip" 字段）
    const where = this.state?.where || {}
    const doing = this.state?.doing || {}
    const whereKind = String(where.kind || '')
    const whereText = String(where.text || '')
    const whereStep = String(where.step || '')
    const whereLine = where.line ? String(where.line) : null
    const whereNext = where.next ? String(where.next) : null
    const whereRoad = where.road ? String(where.road) : null
    const doingText = String(doing.name || doing.label || doing.text || '')
    const isTransitState =
      whereKind === 'trip' ||
      Boolean(where.to?.id && where.arrive) ||
      /trip|road|street|walk|commute|transit|moving|way|bus|metro|taxi|bike|ebike/i.test(whereKind) ||
      /路上|前往|去往|途中|出发/.test(whereText) ||
      /路上|前往|步行|骑车|骑电瓶|打车|坐公交|坐地铁/.test(doingText)

    const currentStableId =
      !isTransitState
        ? where.place?.id || where.area?.id || (whereKind === 'home' ? 'area-maple' : '')
        : ''
    if (currentStableId && currentStableId !== this.lastAnchoredPlaceId) {
      this.prevAnchoredPlaceId = this.lastAnchoredPlaceId
      this.lastAnchoredPlaceId = currentStableId
    }

    const inferModeFromText = (raw = '') => {
      const s = String(raw).toLowerCase()
      if (/ebike|e-bike|scooter|电动|电瓶/.test(s)) return 'ebike'
      if (/bike|bicycle|自行车|骑车|单车/.test(s)) return 'bike'
      if (/taxi|cab|打车|出租|网约车/.test(s)) return 'taxi'
      if (/metro|subway|地铁|1号线|一号/.test(s)) return 'metro'
      if (/bus|公交|\d+\s*路/.test(s)) return 'bus'
      return 'walk'
    }

    const hintTrip = this.local.sessionHint?.lastTrip || null
    let trip = null
    const nowMs = Date.now()

    // 若 /v1/state 明确处于在途状态，或最近一次 world_go 仍在预计到达窗口内，组装 active trip
    let hintArriveMs = 0
    let hintStartMs = 0
    if (hintTrip && hintTrip.calledAtMs) {
      hintStartMs = Number(hintTrip.calledAtMs)
      const durMin = Math.max(1, Number(hintTrip.durationMin) || 4)
      hintArriveMs = hintStartMs + durMin * 60 * 1000
    }
    const withinHintWindow =
      Boolean(hintTrip?.toPlaceId) &&
      hintArriveMs > 0 &&
      nowMs >= hintStartMs - 15000 &&
      nowMs <= hintArriveMs + 15000 &&
      currentStableId !== hintTrip.toPlaceId

    if (isTransitState || withinHintWindow) {
      const toId =
        where.to?.id ||
        where.place?.id ||
        hintTrip?.toPlaceId ||
        enrichedPlaces.find((p) => whereText.includes(p.name) || doingText.includes(p.name))?.id ||
        ''
      const toName =
        where.to?.name ||
        where.place?.name ||
        hintTrip?.toPlaceName ||
        enrichedPlaces.find((p) => p.id === toId)?.name ||
        whereText.replace(/^(在去|去)|的路上.*$/g, '') ||
        '目的地'
      const fromId =
        this.lastAnchoredPlaceId && this.lastAnchoredPlaceId !== toId
          ? this.lastAnchoredPlaceId
          : this.prevAnchoredPlaceId || 'area-maple'

      // 交通方式：优先直读 /v1/state 的 where.step 与 where.line，再结合会话 world_go 记录
      const stepMode = whereStep || whereLine ? inferModeFromText(`${whereStep} ${whereLine || ''}`) : null
      const hintMatchesDest = Boolean(hintTrip?.toPlaceId && hintTrip.toPlaceId === toId)
      let mode = stepMode || (hintMatchesDest && hintTrip?.mode) || inferModeFromText(`${whereKind} ${whereText} ${doingText}`)
      // 若乘公交/地铁中途短时步行去站台，会话已标记 bus/metro 且目的地一致，保留主出行方式
      if (mode === 'walk' && hintMatchesDest && (hintTrip?.mode === 'bus' || hintTrip?.mode === 'metro')) {
        mode = hintTrip.mode
      }

      const whereArriveMs = where.arrive ? Date.parse(where.arrive) || 0 : 0
      const untilMs = doing?.until ? Date.parse(doing.until) || 0 : 0
      const arriveAt =
        whereArriveMs > 0
          ? whereArriveMs
          : untilMs > nowMs
            ? untilMs
            : hintMatchesDest && hintArriveMs > nowMs
              ? hintArriveMs
              : nowMs + 4 * 60 * 1000

      // 锁定稳定的出发时间锚点，避免每 12 秒轮询重置小车位置
      const anchorKey = `${toId}|${arriveAt}`
      let startAt = 0
      if (hintMatchesDest && hintStartMs > 0 && hintStartMs < arriveAt) {
        startAt = hintStartMs
      } else if (this.liveTripAnchor && this.liveTripAnchor.key === anchorKey) {
        startAt = this.liveTripAnchor.startAt
      } else {
        startAt = Math.min(nowMs - 5000, arriveAt - 60000)
        this.liveTripAnchor = { key: anchorKey, startAt }
      }

      const arriveTimeMatch = typeof where.arrive === 'string' ? where.arrive.match(/T(\d{2}:\d{2})/) : null
      trip = {
        active: true,
        fromPlaceId: fromId,
        toPlaceId: toId || fromId,
        toPlaceName: toName,
        mode,
        line: whereLine,
        nextStop: whereNext,
        road: whereRoad,
        startAt,
        arriveAt,
        durationMin:
          (hintMatchesDest ? hintTrip?.durationMin : null) || Math.max(1, Math.round((arriveAt - startAt) / 60000)),
        departTime: hintMatchesDest ? hintTrip?.departTime || null : null,
        arriveTime: (arriveTimeMatch && arriveTimeMatch[1]) || (hintMatchesDest ? hintTrip?.arriveTime || null : null),
      }
    } else {
      this.liveTripAnchor = null
      if (hintTrip?.toPlaceId) {
        // 保留最近一次行程元数据（用于刚刚到达新地点时前端衔接对应交通方式滑行到门前）
        trip = {
          active: false,
          fromPlaceId: this.prevAnchoredPlaceId || 'area-maple',
          toPlaceId: hintTrip.toPlaceId,
          toPlaceName: hintTrip.toPlaceName || '',
          mode: hintTrip.mode || 'walk',
          line: null,
          nextStop: null,
          road: null,
          startAt: hintStartMs || 0,
          arriveAt: hintArriveMs || 0,
          durationMin: hintTrip.durationMin || null,
          departTime: hintTrip.departTime || null,
          arriveTime: hintTrip.arriveTime || null,
        }
      }
    }

    return {
      seq: this.seq,
      selfFish: selfId,
      lastSyncAt: this.lastSyncAt,
      lastError: this.lastError,
      state: this.state,
      isHome: isHome && !isTransitState,
      homeRoom,
      trip,
      profile: this.profile,
      places: enrichedPlaces,
      coordsMap: this.coordsMap,
      nearbyPeople: [...nearbySet.values()],
      bubbles: this.bubbles.slice(-10),
      events: this.events.slice(0, 30),
      plans: this.local.plans,
      memories: this.local.memories,
      diaries: this.local.diaries,
      wakeLogs: this.local.wakeLogs,
    }
  }

  broadcast() {
    this.seq += 1
    const payload = `event: snapshot\ndata: ${JSON.stringify(this.getSnapshot())}\n\n`
    for (const res of this.clients) {
      try {
        res.write(payload)
      } catch {
        this.clients.delete(res)
      }
    }
  }
}
