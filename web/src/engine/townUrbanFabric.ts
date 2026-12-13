import * as THREE from 'three'
import { modelLib, type ModelKey } from './modelLibrary'
import { canvasTex, makeBox, makeGlowSprite, makeTileTex, toonMat } from './toonKit'
import {
  addFlowerPatch,
  addFloweringShrub,
  addGrassTuftCluster,
  addWindowFlowerBox,
  type FlowerPalette,
} from './townBuildings'
import { FILLER_BUILDINGS, PLACE_LOTS } from './townLayout'

export interface FabricLampRef {
  light?: THREE.PointLight
  sprite: THREE.Sprite
  base: number
}

interface BlockRect {
  id: string
  cx: number
  cz: number
  w: number
  d: number
  theme: 'oldtown' | 'seaside' | 'residential' | 'foothill_mix' | 'campus_food' | 'campus_quad'
}

const CITY_BLOCKS: BlockRect[] = [
  // Row N (Z in [-31.3, -12.7], d = 18.6, cz = -22.0)
  { id: 'N1', cx: -51.0, cz: -22.0, w: 20.6, d: 18.6, theme: 'residential' },
  { id: 'N2', cx: -26.0, cz: -22.0, w: 18.6, d: 18.6, theme: 'foothill_mix' },
  { id: 'N3', cx: -1.0, cz: -22.0, w: 20.6, d: 18.6, theme: 'oldtown' },
  { id: 'N4', cx: 24.0, cz: -22.0, w: 18.6, d: 18.6, theme: 'seaside' },
  { id: 'N5', cx: 46.0, cz: -22.0, w: 14.6, d: 18.6, theme: 'seaside' },
  // Row M (Z in [-7.3, +9.3], d = 16.6, cz = +1.0)
  { id: 'M1', cx: -51.0, cz: 1.0, w: 20.6, d: 16.6, theme: 'residential' },
  { id: 'M2', cx: -26.0, cz: 1.0, w: 18.6, d: 16.6, theme: 'residential' },
  { id: 'M3', cx: -1.0, cz: 1.0, w: 20.6, d: 16.6, theme: 'oldtown' },
  { id: 'M4', cx: 24.0, cz: 1.0, w: 18.6, d: 16.6, theme: 'seaside' },
  { id: 'M5', cx: 46.0, cz: 1.0, w: 14.6, d: 16.6, theme: 'seaside' },
  // Row S (Z in [+14.7, +29.3], d = 14.6, cz = +22.0)
  { id: 'S1', cx: -51.0, cz: 22.0, w: 20.6, d: 14.6, theme: 'residential' },
  { id: 'S2', cx: -26.0, cz: 22.0, w: 18.6, d: 14.6, theme: 'oldtown' },
  { id: 'S3', cx: -1.0, cz: 22.0, w: 20.6, d: 14.6, theme: 'oldtown' },
  { id: 'S4', cx: 24.0, cz: 22.0, w: 18.6, d: 14.6, theme: 'seaside' },
  { id: 'S5', cx: 46.0, cz: 22.0, w: 14.6, d: 14.6, theme: 'seaside' },
  // Row C (University Town: Z in [+56.7, +71.3], d = 14.6, cz = +64.0)
  { id: 'C1', cx: -51.0, cz: 64.0, w: 20.6, d: 14.6, theme: 'campus_food' },
  { id: 'C2', cx: -26.0, cz: 64.0, w: 18.6, d: 14.6, theme: 'campus_quad' },
  { id: 'C3', cx: -1.0, cz: 64.0, w: 20.6, d: 14.6, theme: 'campus_quad' },
  { id: 'C4', cx: 24.0, cz: 64.0, w: 18.6, d: 14.6, theme: 'campus_quad' },
]

function makeBrickApronTex(baseHex: string, mortarHex: string, repeat: [number, number]): THREE.CanvasTexture {
  return canvasTex(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = baseHex
      g.fillRect(0, 0, w, h)
      const rows = 8
      const rowH = h / rows
      for (let r = 0; r < rows; r++) {
        g.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'
        g.fillRect(0, r * rowH, w, rowH)
        g.fillStyle = mortarHex
        g.fillRect(0, r * rowH, w, 2)
        const offset = (r % 2) * 16
        for (let c = 0; c < 4; c++) {
          g.fillRect((c * 32 + offset) % w, r * rowH, 2, rowH)
        }
      }
    },
    { repeat, nearest: true }
  )
}

/**
 * Builds the cohesive Urban Fabric connecting buildings into real, lived-in neighborhoods:
 * 1. District-themed block hardscaping & continuous storefront brick/stone aprons meeting every sidewalk curb
 * 2. Automatic doorstep walkway pads for all 77 places + 33 background buildings (zero isolated grass gaps)
 * 3. Inter-building gap connectors (narrow alleys, clipped hedges, low brick walls, planters, bikes, crates)
 * 4. Overhead warm catenary fairy-light garlands stitching Old Town & Food Street shops together
 * 5. Activated block courtyards: marked ground parking lots with parked voxel cars & residential pocket gardens
 * 6. Rhythmic avenue street-tree planters & curbs
 */
export function buildUrbanFabric(
  group: THREE.Group,
  lampItems: FabricLampRef[],
  snowOverlay?: THREE.Group
): void {
  const matOldCobble = new THREE.MeshToonMaterial({
    map: makeTileTex('#d8cab6', '#c0b199', 4, [6, 5]),
    gradientMap: toonMat(0xffffff).gradientMap,
  })
  const matWarmBrick = new THREE.MeshToonMaterial({
    map: makeBrickApronTex('#d8bca4', '#bc9c82', [5, 3]),
    gradientMap: toonMat(0xffffff).gradientMap,
  })
  const matCoastalStone = new THREE.MeshToonMaterial({
    map: makeTileTex('#e2ddd2', '#c8c4b8', 4, [5, 4]),
    gradientMap: toonMat(0xffffff).gradientMap,
  })
  const matCampusStone = new THREE.MeshToonMaterial({
    map: makeTileTex('#dfd6c5', '#c7bca8', 4, [5, 4]),
    gradientMap: toonMat(0xffffff).gradientMap,
  })
  const matResWalk = new THREE.MeshToonMaterial({
    map: makeTileTex('#dcd2c0', '#c4b8a4', 4, [4, 2]),
    gradientMap: toonMat(0xffffff).gradientMap,
  })
  const matCurb = toonMat(0xbdb4a4)
  const matHedge = toonMat(0x4c8844)
  const matBrickWall = toonMat(0xb87658)
  const matCoastalRail = toonMat(0xf2efe8)

  // =========================================================================
  // 1. DISTRICT-THEMED BLOCK HARDSCAPING & PERIMETER CURBING
  // =========================================================================
  for (const b of CITY_BLOCKS) {
    if (b.theme === 'oldtown') {
      // Full wall-to-wall warm historic cobblestone square meeting all 4 sidewalks!
      makeBox(b.w, 0.06, b.d, matOldCobble, b.cx, 0.03, b.cz, { parent: group, cast: false })
      // Crisp central brick pedestrian lane running east-west through the middle of the block
      makeBox(b.w - 0.8, 0.075, 2.4, matWarmBrick, b.cx, 0.038, b.cz, { parent: group, cast: false })
    } else if (b.theme === 'seaside') {
      // Bright coastal stone resort plaza covering the whole block + manicured inner green planter bed!
      makeBox(b.w, 0.06, b.d, matCoastalStone, b.cx, 0.03, b.cz, { parent: group, cast: false })
      // Subtle ocean-blue stone border inset
      makeBox(b.w - 1.2, 0.068, 0.28, toonMat(0x6da8c4), b.cx, 0.036, b.cz - b.d / 2 + 0.65, { parent: group, cast: false })
      makeBox(b.w - 1.2, 0.068, 0.28, toonMat(0x6da8c4), b.cx, 0.036, b.cz + b.d / 2 - 0.65, { parent: group, cast: false })
      // Central raised green planter island inside N4, N5, S4, S5 (skip M4/M5 which host parking lots!)
      if (b.id !== 'M4' && b.id !== 'M5') {
        const islandW = b.w - 5.6
        makeBox(b.w - 5.2, 0.16, 2.6, matCurb, b.cx, 0.08, b.cz, { parent: group, cast: false })
        makeBox(islandW, 0.19, 2.2, toonMat(0x7ab45f), b.cx, 0.095, b.cz, { parent: group, cast: false })
        // 沿整个海滨中央绿岛花坛铺设低矮绣球开花灌木 + 多彩花草丛，与乔木形成三层绿化！
        const coastalBlooms = [0x74c6ff, 0xffa6c4, 0xffe26a, 0xb8a2ff]
        const steps = Math.max(3, Math.floor(islandW / 2.4))
        for (let k = 0; k < steps; k++) {
          const fx = b.cx - islandW / 2 + 1.15 + (k / Math.max(1, steps - 1)) * (islandW - 2.3)
          const fz = b.cz + (k % 2 === 0 ? 0.58 : -0.58)
          if (k % 2 === 0) {
            addFloweringShrub(group, fx, 0.19, fz, coastalBlooms[k % coastalBlooms.length], 0.72)
          } else {
            addFlowerPatch(group, fx, 0.19, fz, 'coastal', k + Math.abs(Math.round(b.cx)), 0.88)
          }
        }
      }
    } else if (b.theme === 'foothill_mix') {
      // Block N2 (猫熙痞的生活街区!): South shop strip gets continuous warm brick apron; North residential gets stone apron + hedged courtyard!
      makeBox(b.w, 0.065, 6.8, matWarmBrick, b.cx, 0.033, b.cz + b.d / 2 - 3.4, { parent: group, cast: false })
      makeBox(b.w, 0.06, 6.6, matResWalk, b.cx, 0.03, b.cz - b.d / 2 + 3.3, { parent: group, cast: false })
      // Central manicured courtyard paths linking 枫岭苑 directly down to 坡前小卖部 & 枫岭米粉!
      makeBox(b.w - 0.6, 0.068, 2.1, matCampusStone, b.cx, 0.034, b.cz, { parent: group, cast: false })
      makeBox(2.2, 0.07, b.d - 0.6, matCampusStone, b.cx - 0.2, 0.035, b.cz, { parent: group, cast: false })
      // Low emerald courtyard hedges framing the center lawn strips + 暖色花草灌木点缀
      for (const hx of [b.cx - 5.2, b.cx + 4.8]) {
        makeBox(4.8, 0.56, 0.52, matHedge, hx, 0.28, b.cz - 2.1, { parent: group })
        makeBox(4.8, 0.56, 0.52, matHedge, hx, 0.28, b.cz + 2.1, { parent: group })
        // 绿篱顶上开出点点小花
        for (const dx of [-1.6, 0, 1.6]) {
          makeBox(0.18, 0.12, 0.18, toonMat(dx === 0 ? 0xffe066 : 0xff98b4), hx + dx, 0.6, b.cz - 2.1, { parent: group, cast: false })
          makeBox(0.18, 0.12, 0.18, toonMat(dx === 0 ? 0xff9eb8 : 0xffdf72), hx + dx, 0.6, b.cz + 2.1, { parent: group, cast: false })
        }
      }
      // 枫岭苑生活区中庭四角草坪花丛
      addFlowerPatch(group, b.cx - 7.8, 0.06, b.cz - 2.0, 'warm', 11, 0.92)
      addFlowerPatch(group, b.cx + 7.4, 0.06, b.cz + 2.0, 'warm', 17, 0.92)
      addFloweringShrub(group, b.cx - 2.1, 0.06, b.cz - 2.0, 0xff94a8, 0.78)
      addFloweringShrub(group, b.cx + 2.1, 0.06, b.cz + 2.0, 0xffd862, 0.78)
    } else if (b.theme === 'campus_food') {
      // Block C1 (北门小吃街 / 红汤记麻辣烫 / 榕下米粉 / 露水集 / 早春包子铺 / 铁马修车铺): full bustling warm brick plaza!
      makeBox(b.w, 0.06, b.d, matWarmBrick, b.cx, 0.03, b.cz, { parent: group, cast: false })
      makeBox(b.w - 0.8, 0.075, 2.2, matCampusStone, b.cx, 0.038, b.cz, { parent: group, cast: false })
    } else if (b.theme === 'campus_quad') {
      // University Town Quad Blocks: continuous stone perimeter walkways + crisp cross-campus pathways!
      const rim = 3.6
      makeBox(b.w, 0.06, rim, matCampusStone, b.cx, 0.03, b.cz - b.d / 2 + rim / 2, { parent: group, cast: false })
      makeBox(b.w, 0.06, rim, matCampusStone, b.cx, 0.03, b.cz + b.d / 2 - rim / 2, { parent: group, cast: false })
      makeBox(2.6, 0.06, b.d, matCampusStone, b.cx - b.w / 2 + 1.3, 0.03, b.cz, { parent: group, cast: false })
      makeBox(2.6, 0.06, b.d, matCampusStone, b.cx + b.w / 2 - 1.3, 0.03, b.cz, { parent: group, cast: false })
      // East-west central quad footpath (skip C4 which holds East Athletic Field!)
      if (b.id !== 'C4') {
        makeBox(b.w - 1.0, 0.065, 2.1, matCampusStone, b.cx, 0.033, b.cz, { parent: group, cast: false })
      }
    } else {
      // Residential Blocks (N1, M1, M2, S1): continuous brick/stone front aprons along ALL 4 road edges + central cross walkways + low hedges!
      const apronD = 4.2
      makeBox(b.w, 0.06, apronD, matResWalk, b.cx, 0.03, b.cz - b.d / 2 + apronD / 2, { parent: group, cast: false })
      makeBox(b.w, 0.06, apronD, matResWalk, b.cx, 0.03, b.cz + b.d / 2 - apronD / 2, { parent: group, cast: false })
      makeBox(2.4, 0.06, b.d, matResWalk, b.cx - b.w / 2 + 1.2, 0.03, b.cz, { parent: group, cast: false })
      makeBox(2.4, 0.06, b.d, matResWalk, b.cx + b.w / 2 - 1.2, 0.03, b.cz, { parent: group, cast: false })
      // Cross courtyard stone footpaths tying north & south buildings together
      makeBox(b.w - 1.0, 0.065, 2.0, matCampusStone, b.cx, 0.033, b.cz, { parent: group, cast: false })
      makeBox(2.0, 0.065, b.d - 1.0, matCampusStone, b.cx, 0.033, b.cz, { parent: group, cast: false })
      // Low garden stone edging along the left & right side hedges + 庭院草坪花花草草！
      for (const side of [-1, 1]) {
        const edgeX = b.cx + side * (b.w / 2 - 0.55)
        makeBox(0.45, 0.52, 4.4, matHedge, edgeX, 0.26, b.cz, { parent: group })
        // 绿篱旁点缀一簇鲜艳开花灌木与小花
        addFloweringShrub(group, edgeX - side * 0.72, 0.06, b.cz - 1.55, side < 0 ? 0xff9ab8 : 0xffe066, 0.72)
        addFlowerPatch(group, edgeX - side * 0.72, 0.06, b.cz + 1.55, 'spring', Math.abs(Math.round(b.cx + b.cz)) + (side > 0 ? 5 : 2), 0.85)
      }
      // 住宅中庭 4 片草坪角落撒落柔软草簇与缤纷野花（避开十字步道与建筑）
      const lawnDz = Math.min(2.6, b.d / 2 - 5.2)
      if (lawnDz >= 1.5) {
        const seedBase = Math.abs(Math.round(b.cx * 3 + b.cz * 7))
        addFlowerPatch(group, b.cx - 3.6, 0.06, b.cz - lawnDz, 'spring', seedBase + 1, 0.88)
        addGrassTuftCluster(group, b.cx + 3.6, 0.06, b.cz - lawnDz, seedBase + 2)
        addGrassTuftCluster(group, b.cx - 3.6, 0.06, b.cz + lawnDz, seedBase + 3)
        addFlowerPatch(group, b.cx + 3.6, 0.06, b.cz + lawnDz, 'sakura', seedBase + 4, 0.88)
      }
    }
  }

  // North Foothill roadside continuous stone pedestrian apron (Z in [-39.6, -36.7], linking 登山口 -> 汉服馆 -> 菜园 -> 驾校 -> 家居城 -> 北山站!)
  makeBox(82, 0.06, 3.2, matCampusStone, 6, 0.03, -38.1, { parent: group, cast: false })

  // Southern Campus Academic Hall front walkway apron (Z in [+76.7, +79.8])
  makeBox(76, 0.06, 3.2, matCampusStone, -18, 0.03, 78.2, { parent: group, cast: false })

  // =========================================================================
  // 2. AUTOMATIC SEAMLESS DOORSTEP-TO-SIDEWALK APRONS FOR EVERY LOT & FILLER
  // =========================================================================
  const skipApronStyles = new Set([
    'peak', 'temple', 'corridor', 'valley', 'lighthouse', 'beach_pier', 'beach_bay',
    'athletic_field', 'construction', 'park', 'coral', 'yuji_garden', 'ginkgo_avenue', 'garden',
  ])
  for (const lot of Object.values(PLACE_LOTS)) {
    if (skipApronStyles.has(lot.style)) continue
    const isHorizontalFace = Math.abs(lot.z - lot.streetZ) < 0.5
    if (isHorizontalFace) {
      // Faces east/west street (e.g. tackle facing X=56)
      const curbX = lot.x < lot.streetX ? lot.streetX - 2.7 : lot.streetX + 2.7
      const span = Math.abs(curbX - lot.x)
      if (span > 0.8 && span < 12) {
        makeBox(span, 0.072, 3.6, matCoastalStone, (lot.x + curbX) / 2, 0.036, lot.z, { parent: group, cast: false })
      }
    } else {
      const curbZ = lot.z < lot.streetZ ? lot.streetZ - 2.7 : lot.streetZ + 2.7
      const span = Math.abs(curbZ - lot.z)
      if (span > 0.6 && span < 10) {
        const apronMat =
          lot.region === '海滨区' ? matCoastalStone : lot.region === '老城区' ? matOldCobble : matWarmBrick
        makeBox(4.4, 0.072, span, apronMat, lot.x, 0.036, (lot.z + curbZ) / 2, { parent: group, cast: false })
      }
    }
  }

  // =========================================================================
  // 3. INTER-BUILDING GAP CONNECTORS (Alley Walls, Hedges, Planters, Bikes & Crates)
  // =========================================================================
  // Collect all street-row buildings (places + fillers) and group by row Z band
  interface RowItem {
    x: number
    z: number
    region: string
    isOpenSpace: boolean
  }
  const openSpaceStyles = new Set([
    'park', 'coral', 'yuji_garden', 'ginkgo_avenue', 'garden', 'driving',
    'athletic_field', 'construction', 'nightmarket', 'snack_street', 'flea_market',
    'veg_market', 'seafood', 'fishmarket', 'recycle', 'peak', 'temple', 'corridor',
    'valley', 'lighthouse', 'beach_pier', 'beach_bay', 'mountain_gate',
  ])
  const allItems: RowItem[] = []
  for (const lot of Object.values(PLACE_LOTS)) {
    if (lot.z < -42 || lot.x > 58) continue
    allItems.push({ x: lot.x, z: lot.z, region: lot.region, isOpenSpace: openSpaceStyles.has(lot.style) })
  }
  for (const f of FILLER_BUILDINGS) {
    const reg = f.x > 14 ? '海滨区' : f.x < -38 ? '住宅区' : f.z > 50 ? '大学城' : '老城区'
    allItems.push({ x: f.x, z: f.z, region: reg, isOpenSpace: false })
  }

  // Sort by row band (within 1.6m of same Z) and X, placing tidy connectors in every 5.6m–9.5m gap inside the same block!
  const vRoadXs = [-64, -38, -14, 12, 36, 56]
  const placedGaps: Array<[number, number]> = []
  const gapDecorCycle: ModelKey[] = ['vox:flower-planter', 'vox:bike-rack', 'kay:bush', 'vox:trash-bin', 'kay:box-a']
  let gapIdx = 0

  for (let i = 0; i < allItems.length; i++) {
    for (let j = i + 1; j < allItems.length; j++) {
      const a = allItems[i]
      const b = allItems[j]
      if (Math.abs(a.z - b.z) > 1.6) continue
      const dx = Math.abs(a.x - b.x)
      if (dx < 5.5 || dx > 9.4) continue
      // Skip if a vertical road runs between them!
      const minX = Math.min(a.x, b.x)
      const maxX = Math.max(a.x, b.x)
      if (vRoadXs.some((rx) => rx > minX && rx < maxX)) continue

      const mx = (a.x + b.x) / 2
      const mz = (a.z + b.z) / 2
      if (placedGaps.some(([gx, gz]) => Math.hypot(gx - mx, gz - mz) < 2.5)) continue
      placedGaps.push([mx, mz])

      // Narrow paved side-alley walkway slipping neatly between the two buildings
      makeBox(1.85, 0.078, 4.4, matCampusStone, mx, 0.04, mz, { parent: group, cast: false })

      if (a.isOpenSpace || b.isOpenSpace) {
        // 建筑与公园/空地过渡缝隙：绿篱 + 两端开花圆灌木与多彩野花草丛
        makeBox(0.5, 0.62, 2.4, matHedge, mx, 0.31, mz, { parent: group })
        addFloweringShrub(group, mx, 0.06, mz + 1.45, gapIdx % 2 === 0 ? 0xff9cb8 : 0xffe066, 0.75)
        addFlowerPatch(group, mx, 0.06, mz - 1.45, 'spring', gapIdx + 3, 0.86)
      } else if (a.region === '海滨区') {
        // 海滨建筑缝隙：白色栏杆 + 绣球蓝紫开花灌木 + 木条花箱
        makeBox(1.5, 0.58, 0.18, matCoastalRail, mx, 0.32, mz + 0.55, { parent: group })
        addWindowFlowerBox(group, mx, 0.08, mz + 1.15, 0, 'coastal')
        addFloweringShrub(group, mx, 0.08, mz - 0.75, gapIdx % 2 === 0 ? 0x74c6ff : 0xb8a2ff, 0.78)
      } else if (a.region === '住宅区' || a.region === '大学城') {
        // 住宅与大学城建筑缝隙：石基矮绿篱（顶上开花）+ 前后彩花灌木与缤纷花草丛！
        const pal: FlowerPalette = a.region === '大学城' ? 'sakura' : 'spring'
        makeBox(1.65, 0.24, 0.42, matCurb, mx, 0.14, mz, { parent: group })
        makeBox(1.55, 0.56, 0.36, matHedge, mx, 0.52, mz, { parent: group })
        makeBox(0.18, 0.12, 0.18, toonMat(0xff9eb8), mx - 0.45, 0.84, mz, { parent: group, cast: false })
        makeBox(0.18, 0.12, 0.18, toonMat(0xffe066), mx + 0.38, 0.84, mz, { parent: group, cast: false })
        if (gapIdx % 2 === 0) {
          addFloweringShrub(group, mx, 0.08, mz + 1.05, pal === 'sakura' ? 0xffa6c4 : 0xffd966, 0.74)
          addFlowerPatch(group, mx, 0.08, mz - 1.05, pal, gapIdx + 7, 0.84)
        } else {
          addWindowFlowerBox(group, mx, 0.08, mz + 1.0, 0, pal)
          addFloweringShrub(group, mx, 0.08, mz - 1.0, 0xff98b4, 0.72)
        }
      } else {
        // 老城区与北山商铺缝隙：矮砖巷墙 + 贴墙暖色木花箱 / 开花小灌木 + 街角生活道具！
        makeBox(1.7, 0.72, 0.32, matBrickWall, mx, 0.38, mz - 0.35, { parent: group })
        makeBox(1.78, 0.12, 0.4, matCurb, mx, 0.78, mz - 0.35, { parent: group })
        if (gapIdx % 3 === 0) {
          addWindowFlowerBox(group, mx, 0.08, mz + 0.55, 0, 'warm')
          addFloweringShrub(group, mx, 0.08, mz - 1.15, 0xff8c72, 0.7)
        } else if (gapIdx % 3 === 1) {
          addFloweringShrub(group, mx, 0.08, mz + 0.65, 0xffe066, 0.72)
          addFlowerPatch(group, mx, 0.08, mz - 1.15, 'warm', gapIdx + 13, 0.82)
        } else {
          const propKey = gapDecorCycle[gapIdx % gapDecorCycle.length]
          const pScale = propKey === 'kay:bush' ? 2.1 : propKey === 'kay:box-a' ? 1.85 : 0.62
          modelLib.mount(group, propKey, { x: mx, y: 0.08, z: mz + 0.65, scale: pScale })
          addFlowerPatch(group, mx, 0.08, mz - 1.15, 'spring', gapIdx + 19, 0.8)
        }
      }
      gapIdx++
    }
  }

  // =========================================================================
  // 4. OVERHEAD WARM FAIRY STRING LIGHTS SPANNING STRICTLY BETWEEN NEIGHBORING SIDE WALLS (ZERO SIGN OVERLAP!)
  // =========================================================================
  const lightGarlands: Array<[number, number, number, number, number]> = [
    // [x1, z1, x2, z2, height] — anchored strictly in the alley gaps between building flanks!
    // 枫岭北街美食商铺 (枫岭米粉 | 坡前小卖部 | 北山药房)
    [-29.9, -15.9, -27.2, -15.9, 3.2],
    [-23.2, -15.9, -20.8, -15.9, 3.2],
    // 老城北文艺街 (街角咖啡 | 旧书店 | 浪花汉堡)
    [-5.6, -16.1, -2.4, -16.1, 3.25],
    [2.0, -16.1, 4.8, -16.1, 3.25],
    // 老街影院与夜市步行街 (织岸服装店 | 电影院 | 福来棋牌室, 夜市 | 旧货市集)
    [-30.0, 18.0, -27.2, 18.0, 3.45],
    [-22.3, 18.0, -20.4, 18.0, 3.45],
    [-26.6, 26.2, -23.4, 26.2, 3.1],
    // 大学城北门美食街 (小吃街 | 红汤记麻辣烫 | 榕下米粉)
    [-52.6, 60.2, -50.8, 60.2, 3.2],
    [-46.4, 60.2, -44.6, 60.2, 3.2],
    // 海滨商业段 (潮汐超市 | 铜炉记)
    [22.4, 5.8, 26.8, 5.8, 3.35],
  ]
  const wireMat = toonMat(0x3a343c)
  const bulbColors = [0xffde88, 0xffb36b, 0xffe8a6, 0xff9874]
  for (const [x1, z1, x2, z2, y] of lightGarlands) {
    const segs = 4
    for (let k = 0; k < segs; k++) {
      const t0 = k / segs
      const t1 = (k + 1) / segs
      const tm = (t0 + t1) / 2
      const sag0 = Math.sin(t0 * Math.PI) * 0.28
      const sag1 = Math.sin(t1 * Math.PI) * 0.28
      const sagM = Math.sin(tm * Math.PI) * 0.28
      const p0 = new THREE.Vector3(x1 + (x2 - x1) * t0, y - sag0, z1 + (z2 - z1) * t0)
      const p1 = new THREE.Vector3(x1 + (x2 - x1) * t1, y - sag1, z1 + (z2 - z1) * t1)
      const mid = p0.clone().lerp(p1, 0.5)
      const wire = makeBox(0.032, 0.032, p0.distanceTo(p1), wireMat, mid.x, mid.y, mid.z, { parent: group, cast: false })
      wire.lookAt(p1)
      // Glowing warm fairy bulb hanging cleanly in the alley gap
      const bCol = bulbColors[k % bulbColors.length]
      const bx = x1 + (x2 - x1) * tm
      const bz = z1 + (z2 - z1) * tm
      const by = y - sagM - 0.13
      makeBox(0.16, 0.18, 0.16, new THREE.MeshBasicMaterial({ color: bCol }), bx, by, bz, { parent: group, cast: false })
      if (k === 1 || k === 2) {
        const spr = makeGlowSprite(bCol, 1.3, bx, by, bz, 0.34, group)
        lampItems.push({ sprite: spr, base: 0 })
      }
    }
  }

  // =========================================================================
  // 5. ACTIVATED COURTYARDS: MARKED PARKING LOTS & RESIDENTIAL POCKET GARDENS!
  // =========================================================================
  const addParkingLot = (
    cx: number,
    cz: number,
    bays: number,
    cars: Array<{ bay: number; model: ModelKey; rotY?: number }>
  ) => {
    const bayW = 2.15
    const w = bays * bayW + 0.9
    const d = 4.2
    // Crisp asphalt lot + concrete wheel-stop curb
    makeBox(w, 0.08, d, toonMat(0x4b5362), cx, 0.04, cz, { parent: group, cast: false })
    makeBox(w + 0.24, 0.14, 0.28, matCurb, cx, 0.08, cz - d / 2, { parent: group })
    // White painted stall dividers
    for (let i = 0; i <= bays; i++) {
      const lx = cx - (bays * bayW) / 2 + i * bayW
      makeBox(0.1, 0.02, 3.1, new THREE.MeshBasicMaterial({ color: 0xf4f0e4 }), lx, 0.09, cz - 0.2, {
        parent: group,
        cast: false,
      })
    }
    for (const c of cars) {
      const px = cx - (bays * bayW) / 2 + (c.bay + 0.5) * bayW
      modelLib.mount(group, c.model, { x: px, y: 0.09, z: cz - 0.2, rotY: c.rotY ?? 0, scale: 0.56 })
    }
  }

  // 1) Seaside Supermarket / Block M4 Central Parking Lot
  addParkingLot(24.2, 1.0, 4, [
    { bay: 0, model: 'veh:sedan-silver', rotY: 0 },
    { bay: 1, model: 'veh:hatch-green', rotY: Math.PI },
    { bay: 3, model: 'veh:suv-navy', rotY: 0 },
  ])
  // 2) Wenxi Hotel / Block M5 Resort Valet Lot
  addParkingLot(46.0, 1.0, 3, [
    { bay: 0, model: 'veh:sports', rotY: 0 },
    { bay: 2, model: 'veh:taxi', rotY: Math.PI },
  ])
  // 3) North Foothill Furniture Mall Side Parking (between 坡东家居城 x=29 & 北山站 x=44!)
  addParkingLot(37.4, -40.8, 3, [
    { bay: 0, model: 'veh:van', rotY: 0 },
    { bay: 2, model: 'veh:suv-white', rotY: 0 },
  ])
  // 4) Old Town North Courtyard Compact Parking (Block N3 east wing)
  addParkingLot(4.8, -21.8, 2, [{ bay: 0, model: 'veh:coupe-orange', rotY: 0 }])

  // Residential & Campus Pocket Gardens (turning empty central green strips into cozy community hubs!)
  const addPocketGazebo = (gx: number, gz: number, roofCol: number) => {
    makeBox(3.4, 0.16, 3.4, matCampusStone, gx, 0.08, gz, { parent: group, cast: false })
    for (const [px, pz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]] as const) {
      makeBox(0.16, 1.85, 0.16, toonMat(0x7c5134), gx + px, 1.02, gz + pz, { parent: group })
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 0.95, 4), toonMat(roofCol))
    roof.position.set(gx, 2.38, gz)
    roof.rotation.y = Math.PI / 4
    roof.castShadow = true
    group.add(roof)
    if (snowOverlay) {
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(2.22, 0.88, 4), toonMat(0xf4f9ff))
      snowCap.position.set(gx, 2.45, gz)
      snowCap.rotation.y = Math.PI / 4
      snowOverlay.add(snowCap)
    }
    modelLib.mount(group, 'vox:bench', { x: gx, y: 0.14, z: gz, scale: 0.62 })
    // 凉亭四角点缀柔和开花灌木与小花草
    addFloweringShrub(group, gx - 2.05, 0.06, gz - 1.45, 0xff9eb8, 0.68)
    addFloweringShrub(group, gx + 2.05, 0.06, gz + 1.45, 0xffe066, 0.68)
    addFlowerPatch(group, gx + 2.05, 0.06, gz - 1.45, 'spring', Math.abs(Math.round(gx)) + 1, 0.78)
    addFlowerPatch(group, gx - 2.05, 0.06, gz + 1.45, 'warm', Math.abs(Math.round(gx)) + 2, 0.78)
  }

  // Block N1 (松园/海湾花园) Central Gazebo + Flower Planters
  addPocketGazebo(-51.0, -21.8, 0x4f845e)
  modelLib.mount(group, 'vox:flower-planter', { x: -46.8, y: 0.08, z: -21.8, scale: 0.72 })
  modelLib.mount(group, 'vox:flower-planter', { x: -55.2, y: 0.08, z: -21.8, scale: 0.72 })

  // Block N2 (枫岭苑 & 坡前小卖部) Maple Courtyard Gazebo + Benches
  addPocketGazebo(-26.0, -21.8, 0xb85642)
  modelLib.mount(group, 'vox:flower-planter', { x: -29.2, y: 0.08, z: -21.8, scale: 0.68 })

  // Block S1 (西住宅南社区) Pocket Fountain Square
  makeBox(4.8, 0.1, 4.4, matCampusStone, -50.8, 0.05, 22.0, { parent: group, cast: false })
  modelLib.mount(group, 'vox:fountain', { x: -50.8, y: 0.1, z: 22.0, scale: 0.78 })
  modelLib.mount(group, 'vox:bench', { x: -47.6, y: 0.08, z: 22.0, rotY: -Math.PI / 2, scale: 0.65 })
  addFloweringShrub(group, -53.6, 0.06, 20.1, 0xff9ab8, 0.72)
  addFlowerPatch(group, -53.6, 0.06, 23.9, 'spring', 31, 0.86)
  addFlowerPatch(group, -48.0, 0.06, 20.1, 'sakura', 37, 0.86)

  // Block C2 (大学城银杏里中心庭院) Campus Clock Plaza
  makeBox(4.4, 0.1, 3.8, matCampusStone, -25.8, 0.05, 64.2, { parent: group, cast: false })
  modelLib.mount(group, 'vox:street-clock', { x: -25.8, y: 0.1, z: 64.2, scale: 0.68 })
  modelLib.mount(group, 'vox:bench-modern', { x: -23.0, y: 0.08, z: 64.2, rotY: -Math.PI / 2, scale: 0.68 })
  addFloweringShrub(group, -28.4, 0.06, 62.3, 0xffa6c4, 0.72)
  addFlowerPatch(group, -28.4, 0.06, 66.1, 'sakura', 41, 0.88)
  addFlowerPatch(group, -23.2, 0.06, 66.1, 'spring', 43, 0.88)
  // 大学城 C3 图书馆庭院绿地草坪花草（避开中央步行道）
  addFlowerPatch(group, -3.0, 0.06, 62.0, 'sakura', 51, 0.9)
  addFloweringShrub(group, 1.5, 0.06, 62.0, 0xffe066, 0.75)
  addFlowerPatch(group, -8.8, 0.06, 62.0, 'spring', 53, 0.86)

  // =========================================================================
  // 6. RHYTHMIC SIDEWALK TREE PLANTERS FRAMING MAJOR AVENUES (collision-free with lamps & props!)
  // =========================================================================
  const vergeTreeSpots: Array<[number, number]> = [
    // Along 枫岭北街 (Z = -10, north curb -12.5)
    [-54, -12.6], [-47, -12.6], [-33, -12.6], [-10, -12.6], [8, -12.6], [24, -12.6], [47, -12.6],
    // Along 海湾中大道 (Z = +12, north curb +9.5)
    [-54, 9.4], [-47, 9.4], [-27, 9.4], [-9, 9.4], [3, 9.4], [22.8, 9.4], [41.2, 9.4],
    // Along 老街南路 (Z = +32, north curb +29.5)
    [-54, 29.4], [-47, 29.4], [-8.5, 29.4], [3.5, 29.4], [17.5, 29.4], [46.5, 29.4],
    // Along 大学城大道 (Z = +54, south curb +56.6)
    [-54, 56.6], [-46, 56.6], [-28, 56.6], [6, 56.6], [24, 56.6],
  ]
  for (const [vx, vz] of vergeTreeSpots) {
    modelLib.mount(group, 'vox:tree-planter', { x: vx, y: 0.08, z: vz, scale: 0.62 })
  }
}
