import * as THREE from 'three'
import type { TravelMode } from '../types/world'
import { modelLib, type ModelKey } from './modelLibrary'
import { makeBox, makeGlowSprite, toonMat } from './toonKit'
import { PLACE_LOTS, type LotSpec } from './townLayout'

export interface TravelRouteSegment {
  points: THREE.Vector3[]
  segMode: 'walk' | 'bike' | 'ebike' | 'taxi' | 'bus' | 'metro'
  length: number
}

export interface ActiveTravelState {
  id: string
  fromId: string
  toId: string
  toName: string
  mode: TravelMode
  line?: string | null
  nextStop?: string | null
  isDemo: boolean
  /** 若为真实在途行程，则绑定 startAt/arriveAt；若为过渡动画或演示，则用 durationSec 推进 */
  startAtMs?: number
  arriveAtMs?: number
  durationSec: number
  elapsedSec: number
  segments: TravelRouteSegment[]
  totalLength: number
  finished: boolean
}

export const TRAVEL_MODE_META: Record<
  TravelMode,
  { label: string; icon: string; speedMul: number; inVehicle: boolean }
> = {
  walk: { label: '步行', icon: '🚶', speedMul: 1.0, inVehicle: false },
  bike: { label: '骑自行车', icon: '🚲', speedMul: 1.55, inVehicle: false },
  ebike: { label: '骑电瓶车', icon: '🛵', speedMul: 1.9, inVehicle: false },
  taxi: { label: '打车', icon: '🚕', speedMul: 2.4, inVehicle: true },
  bus: { label: '坐37路公交', icon: '🚌', speedMul: 1.85, inVehicle: true },
  metro: { label: '乘地铁1号线', icon: '🚇', speedMul: 2.5, inVehicle: true },
}

// =========================================================================
// 1. 海湾城真实道路网格图（含南山东西双穿山隧道，绝不穿山穿楼！）
// =========================================================================
const ROAD_XS = [-64, -38, -14, 12, 36, 56] as const
const ROAD_ZS = [-34, -10, 12, 32, 54, 74] as const

interface GridNode {
  id: string
  x: number
  z: number
  neighbors: Array<{ id: string; dist: number }>
}

function buildRoadGraph(): Map<string, GridNode> {
  const nodes = new Map<string, GridNode>()
  const key = (x: number, z: number) => `${x},${z}`

  for (const x of ROAD_XS) {
    for (const z of ROAD_ZS) {
      // 校园南环道 Z=74 只到 X=36
      if (z === 74 && x > 36) continue
      nodes.set(key(x, z), { id: key(x, z), x, z, neighbors: [] })
    }
  }

  const link = (a: string, b: string) => {
    const na = nodes.get(a)
    const nb = nodes.get(b)
    if (!na || !nb) return
    const dist = Math.hypot(na.x - nb.x, na.z - nb.z)
    na.neighbors.push({ id: b, dist })
    nb.neighbors.push({ id: a, dist })
  }

  // 横向干道连通
  for (const z of ROAD_ZS) {
    for (let i = 0; i < ROAD_XS.length - 1; i++) {
      link(key(ROAD_XS[i], z), key(ROAD_XS[i + 1], z))
    }
  }

  // 纵向街道连通（跨越 Z=32 <-> Z=54 南山脊时仅允许走 X=-14 西隧道与 X=36 东隧道！）
  for (const x of ROAD_XS) {
    for (let j = 0; j < ROAD_ZS.length - 1; j++) {
      const z1 = ROAD_ZS[j]
      const z2 = ROAD_ZS[j + 1]
      if (z1 === 32 && z2 === 54 && x !== -14 && x !== 36) continue
      link(key(x, z1), key(x, z2))
    }
  }

  return nodes
}

const ROAD_GRAPH = buildRoadGraph()

function nearestRoadX(x: number): number {
  let best: number = ROAD_XS[0]
  let bestD = Infinity
  for (const rx of ROAD_XS) {
    const d = Math.abs(x - rx)
    if (d < bestD) {
      bestD = d
      best = rx
    }
  }
  return best
}

function nearestRoadZ(z: number, x: number): number {
  let best: number = ROAD_ZS[0]
  let bestD = Infinity
  for (const rz of ROAD_ZS) {
    if (rz === 74 && x > 36) continue
    const d = Math.abs(z - rz)
    if (d < bestD) {
      bestD = d
      best = rz
    }
  }
  return best
}

/** 算出任意地点的路边接驳锚点（人行道/路边）与最近道路中心线坐标 */
export function getLotRoadAnchor(
  lot: LotSpec,
  groundY = 0.12
): { curb: THREE.Vector3; roadPt: THREE.Vector3; isMountain: boolean } {
  const isMountain = lot.style === 'peak' || lot.style === 'temple' || lot.style === 'corridor'
  if (isMountain) {
    return {
      curb: new THREE.Vector3(lot.x, groundY, lot.z + 2.4),
      roadPt: new THREE.Vector3(-28.5, 0.12, -34), // 经由量汶峰登山口接北山环道
      isMountain: true,
    }
  }
  const isVFace = Math.abs(lot.z - lot.streetZ) < 0.5
  const rx = isVFace ? nearestRoadX(lot.streetX) : lot.streetX
  const rz = isVFace ? lot.streetZ : nearestRoadZ(lot.streetZ, lot.streetX)
  const curbX = isVFace ? (lot.x < rx ? rx - 2.15 : rx + 2.15) : lot.streetX
  const curbZ = isVFace ? lot.streetZ : lot.z < rz ? rz - 2.15 : rz + 2.15
  return {
    curb: new THREE.Vector3(curbX, 0.12, curbZ),
    roadPt: new THREE.Vector3(
      Math.max(-64, Math.min(rz === 74 ? 36 : 56, rx)),
      0.12,
      Math.max(-34, Math.min(74, rz))
    ),
    isMountain: false,
  }
}

/** 在海湾城路网上运行 Dijkstra 最短路径，返回从起点道路点到终点道路点的折线点列 */
function shortestRoadPolyline(startPt: THREE.Vector3, endPt: THREE.Vector3, laneOffset: number): THREE.Vector3[] {
  // 动态将起终点投影到最近网格路口并挂接临时节点
  const temp = new Map<string, GridNode>()
  for (const [k, n] of ROAD_GRAPH.entries()) {
    temp.set(k, { id: n.id, x: n.x, z: n.z, neighbors: [...n.neighbors] })
  }

  const attachPoint = (tempId: string, pt: THREE.Vector3) => {
    const node: GridNode = { id: tempId, x: pt.x, z: pt.z, neighbors: [] }
    temp.set(tempId, node)
    const linkTo = (targetId: string) => {
      const target = temp.get(targetId)
      if (!target) return
      const d = Math.hypot(target.x - pt.x, target.z - pt.z)
      node.neighbors.push({ id: targetId, dist: d })
      target.neighbors.push({ id: tempId, dist: d })
    }

    // 判断点落在横向干道上还是纵向街道上
    const onH = ROAD_ZS.find((rz) => Math.abs(pt.z - rz) < 0.8)
    const onV = ROAD_XS.find((rx) => Math.abs(pt.x - rx) < 0.8)
    if (onH !== undefined) {
      const maxX = onH === 74 ? 36 : 56
      const xs = ROAD_XS.filter((rx) => rx <= maxX)
      const left = [...xs].reverse().find((rx) => rx <= pt.x) ?? xs[0]
      const right = xs.find((rx) => rx >= pt.x) ?? xs[xs.length - 1]
      linkTo(`${left},${onH}`)
      if (right !== left) linkTo(`${right},${onH}`)
    } else if (onV !== undefined) {
      const zs = ROAD_ZS.filter((rz) => !(rz === 74 && onV > 36))
      const top = [...zs].reverse().find((rz) => rz <= pt.z) ?? zs[0]
      const bot = zs.find((rz) => rz >= pt.z) ?? zs[zs.length - 1]
      // 严禁把非隧道纵街跨越 32..54 连起来
      if (!(top === 32 && bot === 54 && onV !== -14 && onV !== 36)) {
        linkTo(`${onV},${top}`)
        if (bot !== top) linkTo(`${onV},${bot}`)
      } else {
        linkTo(`${onV},${Math.abs(pt.z - 32) < Math.abs(pt.z - 54) ? 32 : 54}`)
      }
    } else {
      // 回退：连到最近路口
      const nx = nearestRoadX(pt.x)
      const nz = nearestRoadZ(pt.z, nx)
      linkTo(`${nx},${nz}`)
    }
  }

  attachPoint('START', startPt)
  attachPoint('END', endPt)

  // 同条路段直线可达检查（无需绕去路口再折返！）
  if (Math.abs(startPt.z - endPt.z) < 0.8 && ROAD_ZS.some((rz) => Math.abs(startPt.z - rz) < 0.8)) {
    const d = Math.hypot(startPt.x - endPt.x, startPt.z - endPt.z)
    temp.get('START')!.neighbors.push({ id: 'END', dist: d })
  }
  if (Math.abs(startPt.x - endPt.x) < 0.8 && ROAD_XS.some((rx) => Math.abs(startPt.x - rx) < 0.8)) {
    const crossesSouthRidge =
      Math.min(startPt.z, endPt.z) < 35 && Math.max(startPt.z, endPt.z) > 51 && Math.abs(startPt.x + 14) > 1 && Math.abs(startPt.x - 36) > 1
    if (!crossesSouthRidge) {
      const d = Math.hypot(startPt.x - endPt.x, startPt.z - endPt.z)
      temp.get('START')!.neighbors.push({ id: 'END', dist: d })
    }
  }

  // Dijkstra
  const dist = new Map<string, number>()
  const prev = new Map<string, string>()
  const visited = new Set<string>()
  for (const k of temp.keys()) dist.set(k, Infinity)
  dist.set('START', 0)

  while (visited.size < temp.size) {
    let cur = ''
    let best = Infinity
    for (const [k, d] of dist.entries()) {
      if (!visited.has(k) && d < best) {
        best = d
        cur = k
      }
    }
    if (!cur || cur === 'END') break
    visited.add(cur)
    const node = temp.get(cur)!
    for (const nb of node.neighbors) {
      if (visited.has(nb.id)) continue
      const nd = best + nb.dist
      if (nd < (dist.get(nb.id) ?? Infinity)) {
        dist.set(nb.id, nd)
        prev.set(nb.id, cur)
      }
    }
  }

  const rawPts: THREE.Vector3[] = []
  let walkKey: string | undefined = 'END'
  while (walkKey) {
    const n = temp.get(walkKey)
    if (n) rawPts.push(new THREE.Vector3(n.x, 0.12, n.z))
    walkKey = prev.get(walkKey)
  }
  rawPts.reverse()
  if (rawPts.length < 2) {
    return [startPt.clone(), endPt.clone()]
  }

  // 合并共线冗余点，再按靠右车道 / 人行道做侧向偏移，行进丝滑不压中线！
  const simplified: THREE.Vector3[] = [rawPts[0]]
  for (let i = 1; i < rawPts.length - 1; i++) {
    const a = simplified[simplified.length - 1]
    const b = rawPts[i]
    const c = rawPts[i + 1]
    const v1 = new THREE.Vector2(b.x - a.x, b.z - a.z).normalize()
    const v2 = new THREE.Vector2(c.x - b.x, c.z - b.z).normalize()
    if (v1.dot(v2) < 0.995 && a.distanceTo(b) > 0.25) {
      simplified.push(b)
    }
  }
  if (simplified[simplified.length - 1].distanceTo(rawPts[rawPts.length - 1]) > 0.2) {
    simplified.push(rawPts[rawPts.length - 1])
  }

  if (laneOffset === 0 || simplified.length < 2) return simplified

  const offsetPts: THREE.Vector3[] = []
  for (let i = 0; i < simplified.length; i++) {
    const cur = simplified[i]
    let rightX = 0
    let rightZ = 0
    if (i < simplified.length - 1) {
      const next = simplified[i + 1]
      const len = Math.hypot(next.x - cur.x, next.z - cur.z) || 1
      const dx = (next.x - cur.x) / len
      const dz = (next.z - cur.z) / len
      // 3D 场景面向 (dx, dz) 时的右侧法向量为 (-dz, dx)
      rightX = -dz
      rightZ = dx
    } else {
      const prevPt = simplified[i - 1]
      const len = Math.hypot(cur.x - prevPt.x, cur.z - prevPt.z) || 1
      const dx = (cur.x - prevPt.x) / len
      const dz = (cur.z - prevPt.z) / len
      rightX = -dz
      rightZ = dx
    }
    offsetPts.push(new THREE.Vector3(cur.x + rightX * laneOffset, cur.y, cur.z + rightZ * laneOffset))
  }
  return offsetPts
}

function polylineLength(pts: THREE.Vector3[]): number {
  let len = 0
  for (let i = 0; i < pts.length - 1; i++) len += pts[i].distanceTo(pts[i + 1])
  return len
}

/** 构造完整路线（含地铁1号线高架换乘与北山登山步道） */
export function buildTravelRoute(
  fromId: string,
  toId: string,
  mode: TravelMode,
  metroCurve: THREE.CatmullRomCurve3,
  sampleTerrainY: (x: number, z: number) => number
): TravelRouteSegment[] {
  const fromLot = PLACE_LOTS[fromId] || PLACE_LOTS['area-maple']
  const toLot = PLACE_LOTS[toId] || PLACE_LOTS['beach-s']

  const fromY =
    fromLot.style === 'peak' || fromLot.style === 'temple' || fromLot.style === 'corridor'
      ? sampleTerrainY(fromLot.x, fromLot.z)
      : 0.12
  const toY =
    toLot.style === 'peak' || toLot.style === 'temple' || toLot.style === 'corridor'
      ? sampleTerrainY(toLot.x, toLot.z)
      : 0.12

  const fromA = getLotRoadAnchor(fromLot, fromY)
  const toA = getLotRoadAnchor(toLot, toY)
  const segments: TravelRouteSegment[] = []

  // 若选择坐地铁，自动规划：出发地步行 -> 最近地铁站 -> 地铁1号线高架/隧道 -> 目标地铁站 -> 步行至目的地
  if (mode === 'metro') {
    const metroStations: Array<{ id: string; t: number }> = [
      { id: 'sub-res', t: 0.0 },
      { id: 'sub-old', t: 0.42 },
      { id: 'sub-campus', t: 1.0 },
    ]
    const pickStation = (pt: THREE.Vector3) => {
      let best = metroStations[0]
      let bestD = Infinity
      for (const st of metroStations) {
        const lot = PLACE_LOTS[st.id]
        const d = Math.hypot(pt.x - lot.x, pt.z - lot.z)
        if (d < bestD) {
          bestD = d
          best = st
        }
      }
      return best
    }
    const stFrom = pickStation(fromA.curb)
    const stTo = pickStation(toA.curb)
    if (stFrom.id !== stTo.id) {
      const lotStFrom = PLACE_LOTS[stFrom.id]
      const lotStTo = PLACE_LOTS[stTo.id]
      const stFromA = getLotRoadAnchor(lotStFrom)
      const stToA = getLotRoadAnchor(lotStTo)

      // 1) 步行至出发地铁站
      const p1 = [fromA.curb, ...shortestRoadPolyline(fromA.roadPt, stFromA.roadPt, 2.05), stFromA.curb]
      segments.push({ points: p1, segMode: 'walk', length: polylineLength(p1) })

      // 2) 乘坐 1 号线地铁列车沿真实轨道飞驰（穿越南山西隧道！）
      const railPts: THREE.Vector3[] = []
      const steps = 36
      for (let i = 0; i <= steps; i++) {
        const u = i / steps
        const t = stFrom.t + (stTo.t - stFrom.t) * u
        railPts.push(metroCurve.getPoint(Math.max(0, Math.min(1, t))))
      }
      segments.push({ points: railPts, segMode: 'metro', length: polylineLength(railPts) })

      // 3) 出站步行至最终目的地
      const p3 = [stToA.curb, ...shortestRoadPolyline(stToA.roadPt, toA.roadPt, 2.05), toA.curb]
      segments.push({ points: p3, segMode: 'walk', length: polylineLength(p3) })
      return segments.filter((s) => s.length > 0.2)
    }
  }

  // 常规模式：步行（人行道 2.05m）、自行车/电瓶车（非机动车道 1.45m）、打车/公交（右行机动车道 0.88m）
  const laneOffset = mode === 'walk' ? 2.05 : mode === 'bike' || mode === 'ebike' ? 1.45 : 0.88
  const roadPts = shortestRoadPolyline(fromA.roadPt, toA.roadPt, laneOffset)

  const fullPts: THREE.Vector3[] = []
  if (fromA.isMountain) {
    // 从山顶沿登山道下到北山环道
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      const px = fromA.curb.x + (fromA.roadPt.x - fromA.curb.x) * t
      const pz = fromA.curb.z + (fromA.roadPt.z - fromA.curb.z) * t
      fullPts.push(new THREE.Vector3(px, Math.max(0.12, sampleTerrainY(px, pz) + 0.08), pz))
    }
  } else {
    fullPts.push(fromA.curb)
  }

  for (const p of roadPts) {
    if (fullPts.length === 0 || fullPts[fullPts.length - 1].distanceTo(p) > 0.25) {
      fullPts.push(p)
    }
  }

  if (toA.isMountain) {
    // 沿登山道爬向山顶地标
    for (let i = 1; i <= 8; i++) {
      const t = i / 8
      const px = toA.roadPt.x + (toA.curb.x - toA.roadPt.x) * t
      const pz = toA.roadPt.z + (toA.curb.z - toA.roadPt.z) * t
      fullPts.push(new THREE.Vector3(px, Math.max(0.12, sampleTerrainY(px, pz) + 0.08), pz))
    }
  } else if (fullPts[fullPts.length - 1].distanceTo(toA.curb) > 0.25) {
    // 滨海景点（北堤/灯塔/南湾）自然延伸到栈桥/海边
    const endPos =
      toLot.style === 'beach_pier' || toLot.style === 'beach_bay' || toLot.style === 'lighthouse'
        ? new THREE.Vector3(toLot.x - 1.5, 0.2, toLot.z)
        : toA.curb
    fullPts.push(endPos)
  }

  const segMode = mode === 'metro' ? 'walk' : mode
  segments.push({ points: fullPts, segMode, length: polylineLength(fullPts) })
  return segments
}

/** 根据进度 progress ∈ [0, 1] 对多段路线采样精确 3D 位置、朝向与当前子交通模式 */
export function sampleTravelPose(
  state: ActiveTravelState,
  progress: number
): {
  pos: THREE.Vector3
  dir: THREE.Vector3
  segMode: TravelMode
  inTunnel: boolean
} {
  const clamped = Math.max(0, Math.min(1, progress))
  const targetDist = clamped * Math.max(0.01, state.totalLength)

  let accum = 0
  for (const seg of state.segments) {
    if (accum + seg.length >= targetDist || seg === state.segments[state.segments.length - 1]) {
      const localTarget = Math.max(0, Math.min(seg.length, targetDist - accum))
      let sub = 0
      for (let i = 0; i < seg.points.length - 1; i++) {
        const a = seg.points[i]
        const b = seg.points[i + 1]
        const d = a.distanceTo(b)
        if (sub + d >= localTarget || i === seg.points.length - 2) {
          const u = d > 1e-4 ? Math.max(0, Math.min(1, (localTarget - sub) / d)) : 0
          const pos = a.clone().lerp(b, u)
          const dir = b.clone().sub(a)
          if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1)
          else dir.normalize()
          const inTunnel = pos.z > 35.1 && pos.z < 51.0 && (Math.abs(pos.x + 14) < 3.5 || Math.abs(pos.x - 36) < 3.5)
          return { pos, dir, segMode: seg.segMode, inTunnel }
        }
        sub += d
      }
    }
    accum += seg.length
  }

  const lastSeg = state.segments[state.segments.length - 1]
  const lastPt = lastSeg?.points[lastSeg.points.length - 1] || new THREE.Vector3(-25.2, 0.12, -12.2)
  return { pos: lastPt.clone(), dir: new THREE.Vector3(0, 0, 1), segMode: state.mode, inTunnel: false }
}

// =========================================================================
// 2. 猫熙痞专属出行 3D 载具组（自行车 / 电瓶车 / 出租车 / 公交车 / 地铁专列）
// =========================================================================
export class PlayerVehicleRig {
  readonly group = new THREE.Group()
  private vehicles: Record<'bike' | 'ebike' | 'taxi' | 'bus' | 'metro', THREE.Group>
  private routeTrail: THREE.Line
  private routeMat: THREE.LineBasicMaterial

  constructor() {
    this.group.visible = false

    const makeVehicleSlot = (key: ModelKey, scale: number, glowColor: number, glowY: number): THREE.Group => {
      const slot = new THREE.Group()
      modelLib.mount(slot, key, { x: 0, y: 0, z: 0, scale })
      makeGlowSprite(glowColor, 2.6, 0, glowY, 0, 0.42, slot)
      slot.visible = false
      this.group.add(slot)
      return slot
    }

    // 专属地铁专列（带暖光车窗与定位微光）
    const metroSlot = new THREE.Group()
    makeBox(1.05, 0.88, 4.6, toonMat(0x8474ff), 0, 0.56, 0, { parent: metroSlot, outline: 0.018 })
    makeBox(1.1, 0.34, 4.1, new THREE.MeshBasicMaterial({ color: 0xfff0b8 }), 0, 0.66, 0, { parent: metroSlot, cast: false })
    makeGlowSprite(0x9a8cff, 3.0, 0, 1.4, 0, 0.48, metroSlot)
    metroSlot.visible = false
    this.group.add(metroSlot)

    this.vehicles = {
      bike: makeVehicleSlot('veh:bicycle', 0.92, 0xffd27a, 1.1),
      ebike: makeVehicleSlot('veh:scooter', 0.92, 0x8ef2ff, 1.2),
      taxi: makeVehicleSlot('veh:taxi', 0.68, 0xffd95c, 1.8),
      bus: makeVehicleSlot('veh:bus', 0.62, 0xff9f52, 2.2),
      metro: metroSlot,
    }

    // 柔和导航路线预览虚线（仅在出行中显示，一眼看清猫熙痞准备往哪去！）
    this.routeMat = new THREE.LineBasicMaterial({
      color: 0xff8b4d,
      transparent: true,
      opacity: 0.72,
    })
    this.routeTrail = new THREE.Line(new THREE.BufferGeometry(), this.routeMat)
    this.routeTrail.visible = false
  }

  getRouteLine(): THREE.Line {
    return this.routeTrail
  }

  setRoutePreview(segments: TravelRouteSegment[] | null): void {
    if (!segments || segments.length === 0) {
      this.routeTrail.visible = false
      return
    }
    const pts: THREE.Vector3[] = []
    for (const seg of segments) {
      for (const p of seg.points) {
        pts.push(new THREE.Vector3(p.x, p.y + 0.16, p.z))
      }
    }
    this.routeTrail.geometry.dispose()
    this.routeTrail.geometry = new THREE.BufferGeometry().setFromPoints(pts)
    this.routeTrail.visible = true
  }

  hide(): void {
    this.group.visible = false
    this.routeTrail.visible = false
  }

  update(mode: TravelMode, pos: THREE.Vector3, dir: THREE.Vector3, visible: boolean, elapsed: number): void {
    if (!visible || mode === 'walk') {
      this.group.visible = false
      return
    }
    this.group.visible = true
    const bob = mode === 'bike' || mode === 'ebike' ? Math.abs(Math.sin(elapsed * 9)) * 0.05 : Math.sin(elapsed * 12) * 0.025
    this.group.position.set(pos.x, pos.y + bob, pos.z)
    this.group.rotation.y = Math.atan2(dir.x, dir.z)

    for (const [k, slot] of Object.entries(this.vehicles)) {
      slot.visible = k === mode
    }
  }
}
