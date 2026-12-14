import * as THREE from 'three'
import type { FurnitureItem, HomeRoomData, InspectInfo, ProfileData, WorldSnapshot } from '../types/world'
import { modelLib } from './modelLibrary'
import { PaperActor, SpriteBank } from './paperSprites'
import {
  addOutline,
  canvasTex,
  makeBox,
  makeGlowSprite,
  makeTileTex,
  makeWoodPlankTex,
  toonMat,
} from './toonKit'

interface RoomZone {
  name: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  walkBounds: { minX: number; maxX: number; minZ: number; maxZ: number }
}

// 宽敞通透的两室一厅微缩公寓布局（20 × 13），每扇门洞前后均留足净空走道
const ROOM_ZONES: Record<string, RoomZone> = {
  卧室: {
    name: '卧室',
    minX: -10.0,
    maxX: -3.5,
    minZ: -6.5,
    maxZ: 0.0,
    walkBounds: { minX: -7.0, maxX: -4.8, minZ: -3.2, maxZ: -1.4 },
  },
  书房: {
    name: '书房',
    minX: -3.5,
    maxX: 3.5,
    minZ: -6.5,
    maxZ: 0.0,
    walkBounds: { minX: -2.0, maxX: 1.4, minZ: -3.6, maxZ: -1.5 },
  },
  卫生间: {
    name: '卫生间',
    minX: 3.5,
    maxX: 10.0,
    minZ: -6.5,
    maxZ: 0.0,
    walkBounds: { minX: 4.5, maxX: 7.2, minZ: -4.3, maxZ: -1.7 },
  },
  厨房: {
    name: '厨房',
    minX: -10.0,
    maxX: -5.0,
    minZ: 0.0,
    maxZ: 6.5,
    walkBounds: { minX: -7.8, maxX: -5.9, minZ: 2.3, maxZ: 5.0 },
  },
  客厅: {
    name: '客厅',
    minX: -5.0,
    maxX: 5.0,
    minZ: 0.0,
    maxZ: 6.5,
    walkBounds: { minX: -2.2, maxX: 2.6, minZ: 4.5, maxZ: 5.5 },
  },
  阳台: {
    name: '阳台',
    minX: 5.0,
    maxX: 10.0,
    minZ: 0.0,
    maxZ: 6.5,
    walkBounds: { minX: 6.0, maxX: 8.6, minZ: 2.4, maxZ: 5.0 },
  },
}

function tagInspect(obj: THREE.Object3D, info: InspectInfo): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.userData.inspect = info
    }
  })
}

export class HomeDiorama {
  readonly group = new THREE.Group()
  private furnitureGroup = new THREE.Group()
  private actorsGroup = new THREE.Group()
  private snowCapGroup = new THREE.Group()

  private warmLights: Array<{ light: THREE.PointLight; base: number }> = []
  private glowSprites: Array<{ sprite: THREE.Sprite; base: number }> = []
  private fishMeshes: Array<{ mesh: THREE.Mesh; center: THREE.Vector3; radius: number; speed: number; phase: number }> = []
  private tankBubbles: Array<{ mesh: THREE.Mesh; baseY: number; topY: number; speed: number }> = []
  private steamPuffs: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = []
  private windowGlassMats: THREE.MeshBasicMaterial[] = []

  private actors = new Map<string, PaperActor>()
  private lastFurnitureHash = ''
  private lastRoomName = '客厅'

  constructor() {
    this.buildArchitecture()
    this.group.add(this.furnitureGroup)
    this.group.add(this.actorsGroup)
    this.group.add(this.snowCapGroup)
  }

  /**
   * Builds a realistic interior doorway on a horizontal wall (along X at given z):
   * - Wooden door frame jambs + transom lintel up to wallH (so top wall is completely continuous!)
   * - Slightly ajar wooden door leaf with brass knob & optional frosted glass insert
   */
  private addHorizontalDoorway(
    xCenter: number,
    z: number,
    wallH: number,
    doorW: number,
    doorH: number,
    opts?: { frosted?: boolean; swingDir?: 1 | -1; openAngle?: number; leafColor?: number }
  ): void {
    const wallMat = toonMat(0xf4e7d2)
    const frameMat = toonMat(0x8e603b)
    const leafMat = toonMat(opts?.leafColor ?? 0xc89564)
    const knobMat = toonMat(0xf0ce72)

    // Wall header above door so wall top line stays 100% continuous
    const headerH = Math.max(0.18, wallH - doorH)
    makeBox(doorW, headerH, 0.18, wallMat, xCenter, doorH + headerH / 2, z, {
      parent: this.group,
      outline: 0.012,
    })
    makeBox(doorW + 0.06, 0.07, 0.24, frameMat, xCenter, wallH + 0.035, z, {
      parent: this.group,
      cast: false,
    })

    // Door frame jambs & lintel trim
    makeBox(0.08, doorH, 0.24, frameMat, xCenter - doorW / 2 + 0.04, doorH / 2, z, { parent: this.group })
    makeBox(0.08, doorH, 0.24, frameMat, xCenter + doorW / 2 - 0.04, doorH / 2, z, { parent: this.group })
    makeBox(doorW + 0.06, 0.09, 0.25, frameMat, xCenter, doorH, z, { parent: this.group })
    // Threshold sill
    makeBox(doorW - 0.08, 0.03, 0.22, toonMat(0xb68658), xCenter, 0.015, z, { parent: this.group, cast: false })

    // Hinge on left jamb; positive Y rotation swings door INWARD into the room (-Z)!
    const leafW = doorW - 0.16
    const pivot = new THREE.Group()
    pivot.position.set(xCenter - leafW / 2, 0, z)
    const angle = (opts?.openAngle ?? 0.65) * (opts?.swingDir ?? 1)
    pivot.rotation.y = angle
    this.group.add(pivot)

    makeBox(leafW, doorH - 0.06, 0.06, leafMat, leafW / 2, (doorH - 0.06) / 2 + 0.02, 0, {
      parent: pivot,
      outline: 0.012,
    })
    // Decorative door panel inset or bathroom frosted glass strip
    if (opts?.frosted) {
      makeBox(
        0.24,
        1.15,
        0.07,
        new THREE.MeshBasicMaterial({ color: 0xd8eef6, transparent: true, opacity: 0.85 }),
        leafW * 0.52,
        1.18,
        0,
        { parent: pivot, cast: false }
      )
    } else {
      makeBox(leafW * 0.66, 0.72, 0.072, toonMat(0xb88454), leafW / 2, 1.38, 0, { parent: pivot, cast: false })
      makeBox(leafW * 0.66, 0.56, 0.072, toonMat(0xb88454), leafW / 2, 0.52, 0, { parent: pivot, cast: false })
    }
    // Brass door knobs on both sides
    makeBox(0.07, 0.07, 0.14, knobMat, leafW - 0.14, 0.96, 0, { parent: pivot, cast: false })
  }

  /**
   * Builds a realistic sliding glass doorway on a vertical wall (along Z at given x).
   */
  private addVerticalSlidingDoor(x: number, zCenter: number, wallH: number, openW: number, frameColor: number): void {
    const wallMat = toonMat(0xf4e7d2)
    const frameMat = toonMat(frameColor)
    const doorH = 2.08
    const headerH = Math.max(0.18, wallH - doorH)

    makeBox(0.18, headerH, openW, wallMat, x, doorH + headerH / 2, zCenter, { parent: this.group, outline: 0.012 })
    makeBox(0.24, 0.07, openW + 0.06, toonMat(0x8e603b), x, wallH + 0.035, zCenter, { parent: this.group, cast: false })

    // Top & bottom slide tracks + side jambs
    makeBox(0.22, 0.08, openW + 0.04, frameMat, x, doorH, zCenter, { parent: this.group })
    makeBox(0.2, 0.03, openW, frameMat, x, 0.015, zCenter, { parent: this.group, cast: false })
    makeBox(0.22, doorH, 0.08, frameMat, x, doorH / 2, zCenter - openW / 2 + 0.04, { parent: this.group })
    makeBox(0.22, doorH, 0.08, frameMat, x, doorH / 2, zCenter + openW / 2 - 0.04, { parent: this.group })

    // One fixed glass panel + one half-slid panel
    const panelW = openW * 0.46
    const glassMat = new THREE.MeshBasicMaterial({
      color: 0xc4e7f7,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    })
    const addPanel = (pz: number, pxOff: number) => {
      makeBox(0.04, doorH - 0.12, panelW - 0.08, glassMat, x + pxOff, doorH / 2, pz, {
        parent: this.group,
        cast: false,
        recv: false,
      })
      makeBox(0.06, doorH - 0.08, 0.05, frameMat, x + pxOff, doorH / 2, pz - panelW / 2 + 0.03, { parent: this.group })
      makeBox(0.06, doorH - 0.08, 0.05, frameMat, x + pxOff, doorH / 2, pz + panelW / 2 - 0.03, { parent: this.group })
      makeBox(0.06, 0.05, panelW, frameMat, x + pxOff, doorH - 0.06, pz, { parent: this.group })
      makeBox(0.06, 0.06, panelW, frameMat, x + pxOff, 0.06, pz, { parent: this.group })
    }
    addPanel(zCenter - openW * 0.26, -0.03)
    addPanel(zCenter - openW * 0.06, 0.03)
  }

  private buildArchitecture(): void {
    // 1. 双层胡桃木微缩景观底座（适配 20 × 13 宽敞两室一厅）
    makeBox(21.2, 0.72, 14.2, toonMat(0x5d3e2a), 0, -0.42, 0, {
      parent: this.group,
      cast: false,
      outline: 0.03,
    })
    makeBox(22.0, 0.34, 15.0, toonMat(0x3a2519), 0, -0.95, 0, {
      parent: this.group,
      cast: false,
      outline: 0.03,
    })

    // 2. Textured room floors
    const warmWood = new THREE.MeshToonMaterial({
      map: makeWoodPlankTex('#dfb887', '#c2945f', [3, 3]),
      gradientMap: toonMat(0xffffff).gradientMap,
    })
    const lightOak = new THREE.MeshToonMaterial({
      map: makeWoodPlankTex('#e8cb9d', '#cba775', [3, 3]),
      gradientMap: toonMat(0xffffff).gradientMap,
    })
    const bathTile = new THREE.MeshToonMaterial({
      map: makeTileTex('#d8ece8', '#b4d0cb', 4, [3, 3]),
      gradientMap: toonMat(0xffffff).gradientMap,
    })
    const kitchenTile = new THREE.MeshToonMaterial({
      map: makeTileTex('#f1e6d2', '#d7c5a9', 4, [3, 3]),
      gradientMap: toonMat(0xffffff).gradientMap,
    })
    const deckWood = new THREE.MeshToonMaterial({
      map: makeWoodPlankTex('#c49464', '#9e7045', [2, 4]),
      gradientMap: toonMat(0xffffff).gradientMap,
    })

    const floorDefs: Array<[string, THREE.Material]> = [
      ['卧室', warmWood],
      ['书房', lightOak],
      ['卫生间', bathTile],
      ['厨房', kitchenTile],
      ['客厅', warmWood],
      ['阳台', deckWood],
    ]
    for (const [name, mat] of floorDefs) {
      const z = ROOM_ZONES[name]
      makeBox(z.maxX - z.minX, 0.12, z.maxZ - z.minZ, mat, (z.minX + z.maxX) / 2, -0.06, (z.minZ + z.maxZ) / 2, {
        parent: this.group,
        cast: false,
      })
    }

    // 卫生间洗手台防滑垫与入户门垫（客厅条纹地毯与卧室椭圆地毯由 KayKit 家具模型渲染）
    makeBox(1.6, 0.03, 1.0, toonMat(0xbbe0d8), 5.3, 0.015, -4.45, { parent: this.group, cast: false })
    makeBox(1.3, 0.03, 0.62, toonMat(0xba7c52), -2.0, 0.015, 5.9, { parent: this.group, cast: false })

    // 3. 完整封闭外墙（北墙/西墙全高，南墙/东墙半高切面便于俯视观察）
    const wallMat = toonMat(0xf7ecd8)
    const wallTrim = toonMat(0x8e603b)
    const baseboardMat = toonMat(0xb6875c)

    // 西外墙 (x = -10.12, 全高 3.4, 厨房窗在 z ∈ [2.6, 4.4])
    const westSegs: Array<[number, number, number, number]> = [
      [-6.74, 2.6, 0, 3.4],
      [2.6, 4.4, 0, 1.2],
      [2.6, 4.4, 2.5, 3.4],
      [4.4, 6.74, 0, 3.4],
    ]
    for (const [z0, z1, y0, y1] of westSegs) {
      makeBox(0.24, y1 - y0, z1 - z0, wallMat, -10.12, (y0 + y1) / 2, (z0 + z1) / 2, {
        parent: this.group,
        outline: 0.018,
      })
    }
    makeBox(0.3, 0.1, 13.48, wallTrim, -10.12, 3.45, 0, { parent: this.group, cast: false })
    makeBox(0.05, 0.16, 13.0, baseboardMat, -9.98, 0.08, 0, { parent: this.group, cast: false })
    const kPane = new THREE.MeshBasicMaterial({ color: 0x3b5888, transparent: true, opacity: 0.55 })
    this.windowGlassMats.push(kPane)
    makeBox(0.04, 1.24, 1.72, kPane, -10.14, 1.85, 3.5, { parent: this.group, cast: false, recv: false })
    makeBox(0.3, 0.08, 1.88, wallTrim, -10.12, 1.2, 3.5, { parent: this.group })
    makeBox(0.3, 0.08, 1.88, wallTrim, -10.12, 2.5, 3.5, { parent: this.group })

    // 北外墙 (z = -6.62, 全高 3.4, 三扇采光窗：卧室 -6.3 / 书房 0.0 / 卫生间 6.6)
    const northSegs: Array<[number, number, number, number]> = [
      [-10.0, -7.4, 0, 3.4],
      [-7.4, -5.2, 0, 1.1],
      [-7.4, -5.2, 2.55, 3.4],
      [-5.2, -1.1, 0, 3.4],
      [-1.1, 1.1, 0, 1.1],
      [-1.1, 1.1, 2.55, 3.4],
      [1.1, 5.9, 0, 3.4],
      [5.9, 7.3, 0, 1.75],
      [5.9, 7.3, 2.65, 3.4],
      [7.3, 10.24, 0, 3.4],
    ]
    for (const [x0, x1, y0, y1] of northSegs) {
      makeBox(x1 - x0, y1 - y0, 0.24, wallMat, (x0 + x1) / 2, (y0 + y1) / 2, -6.62, {
        parent: this.group,
        outline: 0.018,
      })
    }
    makeBox(20.48, 0.1, 0.3, wallTrim, 0, 3.45, -6.62, { parent: this.group, cast: false })
    makeBox(20.0, 0.16, 0.05, baseboardMat, 0, 0.08, -6.48, { parent: this.group, cast: false })

    // 卧室与书房带窗帘采光窗
    for (const wx of [-6.3, 0.0]) {
      makeBox(2.36, 0.1, 0.34, wallTrim, wx, 1.1, -6.6, { parent: this.group })
      makeBox(2.26, 0.08, 0.28, wallTrim, wx, 2.53, -6.62, { parent: this.group, cast: false })
      makeBox(0.08, 1.45, 0.28, wallTrim, wx - 1.09, 1.82, -6.62, { parent: this.group, cast: false })
      makeBox(0.08, 1.45, 0.28, wallTrim, wx + 1.09, 1.82, -6.62, { parent: this.group, cast: false })
      makeBox(0.06, 1.4, 0.12, toonMat(0xfaf0df), wx, 1.82, -6.62, { parent: this.group, cast: false })
      makeBox(2.12, 0.06, 0.12, toonMat(0xfaf0df), wx, 1.82, -6.62, { parent: this.group, cast: false })

      const paneMat = new THREE.MeshBasicMaterial({ color: 0x3b5888, transparent: true, opacity: 0.55 })
      this.windowGlassMats.push(paneMat)
      makeBox(2.1, 1.38, 0.04, paneMat, wx, 1.82, -6.64, { parent: this.group, cast: false, recv: false })

      const curMat = toonMat(0xf4c9a8)
      makeBox(0.32, 1.65, 0.1, curMat, wx - 1.0, 1.82, -6.44, { parent: this.group, cast: false })
      makeBox(0.32, 1.65, 0.1, curMat, wx + 1.0, 1.82, -6.44, { parent: this.group, cast: false })
    }
    // 卫生间高窗
    const bPane = new THREE.MeshBasicMaterial({ color: 0x3b5888, transparent: true, opacity: 0.55 })
    this.windowGlassMats.push(bPane)
    makeBox(1.32, 0.84, 0.04, bPane, 6.6, 2.2, -6.64, { parent: this.group, cast: false, recv: false })
    makeBox(1.46, 0.08, 0.28, wallTrim, 6.6, 1.75, -6.62, { parent: this.group })
    makeBox(1.46, 0.08, 0.28, wallTrim, 6.6, 2.65, -6.62, { parent: this.group })

    // 东侧卫生间低矮切面外墙 (x = +10.12, z: -6.5..0.12) & 南侧低矮切面外墙 (z = +6.62)
    const lowH = 0.72
    makeBox(0.24, 1.5, 6.62, wallMat, 10.12, 0.75, -3.19, { parent: this.group, outline: 0.015 })
    makeBox(0.28, 0.08, 6.7, wallTrim, 10.12, 1.54, -3.19, { parent: this.group, cast: false })

    // 南外墙与入户防盗门（门洞 x ∈ [-2.65, -1.35]）
    makeBox(7.35, lowH, 0.24, wallMat, -6.325, lowH / 2, 6.62, { parent: this.group, outline: 0.015 })
    makeBox(7.4, 0.08, 0.28, wallTrim, -6.325, lowH + 0.04, 6.62, { parent: this.group, cast: false })
    makeBox(6.35, lowH, 0.24, wallMat, 1.825, lowH / 2, 6.62, { parent: this.group, outline: 0.015 })
    makeBox(6.4, 0.08, 0.28, wallTrim, 1.825, lowH + 0.04, 6.62, { parent: this.group, cast: false })
    makeBox(1.3, 0.06, 0.26, toonMat(0x5a4638), -2.0, 0.03, 6.62, { parent: this.group })
    makeBox(0.1, lowH + 0.14, 0.28, toonMat(0x5c3c28), -2.62, (lowH + 0.14) / 2, 6.62, { parent: this.group })
    makeBox(0.1, lowH + 0.14, 0.28, toonMat(0x5c3c28), -1.38, (lowH + 0.14) / 2, 6.62, { parent: this.group })
    makeBox(1.16, lowH + 0.06, 0.1, toonMat(0x784a32), -2.0, (lowH + 0.06) / 2, 6.62, { parent: this.group, outline: 0.012 })

    // 4. 室内实墙隔断与全净空门洞（统一高度 2.35）
    const partMat = toonMat(0xf4e7d2)
    const wallH = 2.35
    const addSolidWall = (x: number, z: number, w: number, d: number) => {
      makeBox(w, wallH, d, partMat, x, wallH / 2, z, { parent: this.group, outline: 0.015 })
      makeBox(w + 0.04, 0.07, d + 0.04, wallTrim, x, wallH + 0.035, z, { parent: this.group, cast: false })
    }

    // 北排竖向实墙（卧室|书房 x=-3.5，书房|卫生间 x=+3.5）
    addSolidWall(-3.5, -3.25, 0.18, 6.5)
    addSolidWall(3.5, -3.25, 0.18, 6.5)

    // 中央横向隔墙 (z = 0.0, 跨度 -10.0..+10.0)：
    // [-10.0, -4.90] 厨房|卧室实墙
    // [-4.90, -3.65] 卧室门（中心 -4.275，宽 1.25，门前完全净空！）
    // [-3.65, -3.35] 连接竖墙实墙垛
    // [-3.35, -2.15] 书房门（中心 -2.75，宽 1.20，门前完全净空！）
    // [-2.15, +3.65] 客厅 5.80m 超级实墙背景（依次稳放落地灯、三人沙发、正面朝南鱼缸，绝不挡门！）
    // [+3.65, +4.85] 卫生间磨砂门（中心 +4.25，宽 1.20，门前完全净空！）
    // [+4.85, +10.0] 卫生间|阳台实墙
    addSolidWall(-7.45, 0.0, 5.1, 0.18)
    this.addHorizontalDoorway(-4.275, 0.0, wallH, 1.25, 2.02, { swingDir: 1, openAngle: 0.72 })
    addSolidWall(-3.5, 0.0, 0.3, 0.18)
    this.addHorizontalDoorway(-2.75, 0.0, wallH, 1.2, 2.02, { swingDir: 1, openAngle: 0.68 })
    addSolidWall(0.75, 0.0, 5.8, 0.18)
    this.addHorizontalDoorway(4.25, 0.0, wallH, 1.2, 2.02, {
      frosted: true,
      swingDir: 1,
      openAngle: 0.58,
      leafColor: 0xdccbb4,
    })
    addSolidWall(7.425, 0.0, 5.15, 0.18)

    // 厨房|客厅隔墙 (x = -5.0, z: 0.0..6.5)：推拉玻璃门设于北偏中 [1.15, 3.35]，南侧留 3.15m 实墙放玄关储物柜！
    addSolidWall(-5.0, 0.575, 0.18, 1.15)
    this.addVerticalSlidingDoor(-5.0, 2.25, wallH, 2.2, 0x454a54)
    addSolidWall(-5.0, 4.925, 0.18, 3.15)

    // 客厅|阳台隔墙 (x = +5.0, z: 0.0..6.5)：3.80m 宽落地玻璃推拉门 [1.35, 5.15]，内外 100% 畅通无遮挡！
    addSolidWall(5.0, 0.675, 0.18, 1.35)
    this.addVerticalSlidingDoor(5.0, 3.25, wallH, 3.8, 0x8e603b)
    addSolidWall(5.0, 5.825, 0.18, 1.35)

    // 阳台木+玻璃护栏（东侧 x=10.05 & 南侧 z=6.55）
    const railWood = toonMat(0x8a6042)
    const railGlass = new THREE.MeshBasicMaterial({ color: 0xbfe4f7, transparent: true, opacity: 0.28, depthWrite: false })
    makeBox(0.12, 0.1, 6.55, railWood, 10.05, 1.02, 3.275, { parent: this.group })
    makeBox(0.05, 0.92, 6.35, railGlass, 10.05, 0.5, 3.275, { parent: this.group, cast: false, recv: false })
    makeBox(5.05, 0.1, 0.12, railWood, 7.525, 1.02, 6.55, { parent: this.group })
    makeBox(4.9, 0.92, 0.05, railGlass, 7.525, 0.5, 6.55, { parent: this.group, cast: false, recv: false })
    for (const [px, pz] of [[10.05, 0.08], [10.05, 3.25], [10.05, 6.55], [7.5, 6.55], [5.0, 6.55]]) {
      makeBox(0.14, 1.06, 0.14, railWood, px, 0.53, pz, { parent: this.group })
    }

    // 客厅沙发正上方日落挂画（与沙发中心 x = +0.30 精准居中对齐）
    const artTex = canvasTex(96, 64, (g) => {
      g.fillStyle = '#f6dfc0'
      g.fillRect(0, 0, 96, 64)
      g.fillStyle = '#d87e5a'
      g.beginPath()
      g.arc(68, 22, 11, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#6c8e6b'
      g.fillRect(0, 42, 96, 22)
    })
    makeBox(1.45, 0.96, 0.07, wallTrim, 0.3, 1.56, 0.12, { parent: this.group, cast: false })
    makeBox(1.26, 0.78, 0.09, new THREE.MeshBasicMaterial({ map: artTex }), 0.3, 1.56, 0.13, {
      parent: this.group,
      cast: false,
    })

    // 阳台东南角精致盆栽（KayKit 仙人掌/绿植组合）
    modelLib.mount(this.group, 'kf:cactus-med', { x: 9.12, y: 0, z: 5.65, rotY: -0.4, scale: 1.08 })
    modelLib.mount(this.group, 'kf:cactus-small', { x: 9.18, y: 0, z: 4.65, rotY: 0.5, scale: 1.05 })

    // 雪天墙顶与护栏积雪
    const snowMat = toonMat(0xf4faff)
    makeBox(20.5, 0.16, 0.34, snowMat, 0, 3.56, -6.62, { parent: this.snowCapGroup, cast: false })
    makeBox(0.34, 0.16, 13.5, snowMat, -10.12, 3.56, 0, { parent: this.snowCapGroup, cast: false })
    makeBox(0.22, 0.1, 6.55, snowMat, 10.05, 1.1, 3.275, { parent: this.snowCapGroup, cast: false })
    makeBox(5.05, 0.1, 0.22, snowMat, 7.525, 1.1, 6.55, { parent: this.snowCapGroup, cast: false })

    // 室内暖光照明
    const livingPt = new THREE.PointLight(0xffcb82, 3.5, 19, 1.4)
    livingPt.position.set(0.3, 3.8, 3.0)
    this.group.add(livingPt)
    this.warmLights.push({ light: livingPt, base: 3.5 })

    const studyPt = new THREE.PointLight(0xffd496, 2.0, 14, 1.5)
    studyPt.position.set(0.0, 3.4, -3.4)
    this.group.add(studyPt)
    this.warmLights.push({ light: studyPt, base: 2.0 })
  }

  private clearFurniture(): void {
    while (this.furnitureGroup.children.length > 0) {
      this.furnitureGroup.remove(this.furnitureGroup.children[0])
    }
    this.fishMeshes = []
    this.tankBubbles = []
    this.steamPuffs = []
    this.warmLights = this.warmLights.slice(0, 2)
    this.glowSprites = []
  }

  private buildFurnitureFromProfile(profile: ProfileData | null): void {
    const rooms: HomeRoomData[] =
      profile?.rooms && profile.rooms.length > 0
        ? profile.rooms
        : [
            {
              name: '卧室',
              items: [
                { desc: '一张床', kind: 'bed' },
                { desc: '一个衣柜', kind: 'wardrobe' },
                { desc: '一盏床头灯', kind: 'lamp' },
                { desc: '一只给主人的盒子', kind: 'box' },
              ],
            },
            {
              name: '书房',
              items: [
                { desc: '一张书桌和椅子', kind: 'desk' },
                { desc: '一张沙发床', kind: 'sofabed' },
                { desc: '一只粉色的陶瓷小猪存钱罐', kind: 'piggy_bank' },
              ],
            },
            {
              name: '客厅',
              items: [
                { desc: '一张沙发', kind: 'sofa' },
                { desc: '一张茶几', kind: 'coffee_table' },
                { desc: '一个储物柜', kind: 'cabinet' },
                { desc: '一套茶盘', kind: 'tea_set' },
                { desc: '一台收音机', kind: 'radio' },
                { desc: '一只巴掌大的小兔子玩偶', kind: 'plushie' },
                { desc: '一个鱼缸，水草间冒着气泡', kind: 'fishtank' },
                { desc: '一张竹制折叠棋盘摊在茶几上，两盒玻璃棋子摆在旁边', kind: 'chessboard' },
              ],
            },
            {
              name: '厨房',
              items: [
                { desc: '灶台和锅', kind: 'stove' },
                { desc: '洗碗池', kind: 'sink' },
                { desc: '一台小冰箱', kind: 'fridge' },
              ],
            },
            {
              name: '卫生间',
              items: [
                { desc: '热水器', kind: 'heater' },
                { desc: '洗手池', kind: 'sink' },
                { desc: '一台洗衣机', kind: 'washer' },
                { desc: '一个奶油陶瓷大浴缸', kind: 'bathtub' },
              ],
            },
            { name: '阳台', items: [{ desc: '晾衣架', kind: 'drying_rack' }] },
          ]

    // 确保卫生间常驻奶油陶瓷浴缸（若服务器档案尚未返回浴缸则自动补充，避免重复）
    const normalizedRooms: HomeRoomData[] = rooms.map((r) => {
      if (r.name !== '卫生间') return r
      const hasTub = r.items.some((it) => it.kind === 'bathtub' || /浴缸|泡澡/.test(it.desc))
      if (hasTub) return r
      return {
        ...r,
        items: [...r.items, { desc: '一个奶油陶瓷大浴缸', kind: 'bathtub' }],
      }
    })

    const hash = JSON.stringify(normalizedRooms)
    if (hash === this.lastFurnitureHash) return
    this.lastFurnitureHash = hash
    this.clearFurniture()

    const extraSlotCounters: Record<string, number> = {}
    for (const room of normalizedRooms) {
      if (!ROOM_ZONES[room.name]) continue
      for (const item of room.items) {
        const obj = this.createFurnitureMesh(room.name, item, profile, extraSlotCounters)
        if (obj) this.furnitureGroup.add(obj)
      }
    }
  }

  private createFurnitureMesh(
    roomName: string,
    item: FurnitureItem,
    profile: ProfileData | null,
    extraSlotCounters: Record<string, number>
  ): THREE.Object3D {
    const g = new THREE.Group()
    const k = item.kind

    const inspect: InspectInfo = {
      kind: 'furniture',
      title: item.desc,
      subtitle: `${roomName} · 真实家具`,
      lines: [`所属房间：${roomName}`],
    }

    if (k === 'bed') {
      // KayKit CC0 精致双人木床 + 枕头被褥，床头紧贴卧室北墙
      modelLib.mount(g, 'kf:bed-double', { x: 0, y: 0, z: 0, scale: [0.84, 0.92, 0.96], inspect })
      // 卧室温馨椭圆编织地毯与北墙挂画点缀
      modelLib.mount(g, 'kf:rug-oval', { x: 1.7, y: 0.01, z: 1.75, scale: [0.78, 0.4, 0.74] })
      modelLib.mount(g, 'kf:frame-med', { x: 0, y: 1.62, z: -1.45, scale: 0.85 })
      g.position.set(-8.45, 0, -4.9)
    } else if (k === 'wardrobe') {
      // Sculta 精雕冠顶双门原木大衣柜，背贴卧室东隔墙 (x=-3.5) 偏北，远离南侧卧室门
      modelLib.mount(g, 'scu:home-wardrobe', { x: 0, y: 0, z: 0, rotY: -Math.PI / 2, scale: [1.08, 1.0, 1.0], inspect })
      g.position.set(-4.12, 0, -4.15)
      if (profile?.wardrobe?.length) {
        inspect.lines = ['衣柜里的衣服：', ...profile.wardrobe.map((w) => `• ${w.name}${w.wearing ? '（正穿着）' : ''}`)]
      }
    } else if (k === 'lamp') {
      // 温馨床头柜 + KayKit 精致台灯 + 柔和暖黄点光源
      makeBox(0.95, 0.68, 0.78, toonMat(0x9c6d45), 0, 0.34, 0, { parent: g, outline: 0.015 })
      makeBox(0.78, 0.22, 0.05, toonMat(0xb58459), 0, 0.45, 0.4, { parent: g, cast: false })
      makeBox(0.14, 0.06, 0.06, toonMat(0xebd07f), 0, 0.45, 0.43, { parent: g, cast: false })
      modelLib.mount(g, 'kf:lamp-table', { x: -0.18, y: 0.68, z: -0.08, scale: 0.62, inspect })
      const pt = new THREE.PointLight(0xffc975, 2.4, 8, 1.5)
      pt.position.set(-0.18, 1.28, -0.05)
      const spr = makeGlowSprite(0xffd584, 1.5, -0.18, 1.18, -0.05, 0.42, g)
      this.warmLights.push({ light: pt, base: 2.4 })
      this.glowSprites.push({ sprite: spr, base: 0.42 })
      g.add(pt)
      g.position.set(-6.35, 0, -5.98)
    } else if (k === 'box') {
      makeBox(0.38, 0.26, 0.34, toonMat(0xe59073), 0.22, 0.81, 0.08, { parent: g, outline: 0.012 })
      makeBox(0.4, 0.28, 0.08, toonMat(0xf8db8e), 0.22, 0.82, 0.08, { parent: g, cast: false })
      makeBox(0.08, 0.28, 0.36, toonMat(0xf8db8e), 0.22, 0.82, 0.08, { parent: g, cast: false })
      g.position.set(-6.35, 0, -5.98)
      inspect.lines.push('床头珍藏的小礼盒')
    } else if (k === 'desk') {
      // KayKit 原木长书桌 + 实木靠背椅 + 精装书叠 + 小盆栽 + 西墙靠北书架（远离书房门）
      modelLib.mount(g, 'kf:table-long', { x: 0, y: 0, z: 0, scale: [0.9, 0.88, 0.56], inspect })
      modelLib.mount(g, 'kf:chair-wood', { x: -0.2, y: 0, z: 0.94, rotY: Math.PI, scale: 0.94, inspect })
      modelLib.mount(g, 'kf:book-set', { x: -0.46, y: 0.88, z: -0.05, rotY: 0.18, scale: 0.68, inspect })
      modelLib.mount(g, 'kf:cactus-small', { x: -1.04, y: 0.88, z: -0.2, scale: 0.72, inspect })
      modelLib.mount(g, 'kf:shelf-large', { x: -2.96, y: 0, z: 2.15, rotY: Math.PI / 2, scale: 0.96, inspect })
      g.position.set(0.0, 0, -5.82)
      inspect.lines.push('每晚写日记、看书的原木书桌')
    } else if (k === 'piggy_bank') {
      // Sculta 精雕圆滚滚粉色小猪存钱罐（带投币口、猪鼻、尖耳）
      modelLib.mount(g, 'scu:home-piggy', { x: 0.78, y: 0.88, z: -0.14, rotY: -0.45, scale: 0.92, inspect })
      g.position.set(0.0, 0, -5.82)
    } else if (k === 'sofabed') {
      // KayKit 薄荷绿沙发床，背贴书房东墙朝向书房内
      modelLib.mount(g, 'kf:couch', { x: 0, y: 0, z: 0, rotY: -Math.PI / 2, scale: [0.86, 0.88, 0.82], tint: 0xb6dec0, inspect })
      g.position.set(2.68, 0, -3.05)
    } else if (k === 'sofa') {
      // KayKit 暖色抱枕三人沙发 + 左侧温馨落地灯（均稳放于北侧 5.8m 实墙前，远离书房门！）
      modelLib.mount(g, 'kf:couch-pillows', { x: 0, y: 0, z: 0, scale: [1.08, 0.94, 0.82], tint: 0xffead6, inspect })
      modelLib.mount(g, 'kf:lamp-standing', { x: -1.75, y: 0, z: -0.12, scale: 0.88, inspect })
      const standSpr = makeGlowSprite(0xffdc96, 1.35, -1.75, 2.05, -0.12, 0.34, g)
      this.glowSprites.push({ sprite: standSpr, base: 0.34 })
      g.position.set(0.3, 0, 0.82)
    } else if (k === 'coffee_table') {
      // KayKit 低矮木茶几（正对沙发居中）+ 客厅条纹编织地毯
      modelLib.mount(g, 'kf:table-low', { x: 0, y: 0, z: 0, scale: [1.06, 1.04, 0.86], inspect })
      modelLib.mount(g, 'kf:rug-stripes', { x: 0, y: 0.01, z: -0.05, scale: [1.32, 0.45, 1.32] })
      g.position.set(0.3, 0, 3.05)
    } else if (k === 'chessboard') {
      const boardTex = canvasTex(128, 128, (ctx) => {
        ctx.fillStyle = '#e7c47f'
        ctx.fillRect(0, 0, 128, 128)
        ctx.strokeStyle = '#6f4f28'
        ctx.lineWidth = 2
        for (let i = 12; i <= 116; i += 13) {
          ctx.beginPath()
          ctx.moveTo(i, 12)
          ctx.lineTo(i, 116)
          ctx.stroke()
          ctx.beginPath()
          ctx.moveTo(12, i)
          ctx.lineTo(116, i)
          ctx.stroke()
        }
        for (const [sx, sy, sc] of [[51, 51, '#262a34'], [64, 51, '#ffffff'], [64, 64, '#262a34'], [51, 64, '#ffffff']] as const) {
          ctx.fillStyle = sc
          ctx.beginPath()
          ctx.arc(sx, sy, 4.5, 0, Math.PI * 2)
          ctx.fill()
        }
      })
      makeBox(0.92, 0.05, 0.92, new THREE.MeshToonMaterial({ map: boardTex, gradientMap: toonMat(0xffffff).gradientMap }), 0.22, 0.555, 0, {
        parent: g,
        outline: 0.01,
      })
      const bowlB = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.12, 10), toonMat(0x373c4a))
      bowlB.position.set(0.86, 0.59, -0.22)
      const bowlW = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.12, 10), toonMat(0xf4f4f6))
      bowlW.position.set(0.86, 0.59, 0.22)
      g.add(bowlB, bowlW)
      g.position.set(0.3, 0, 3.05)
      inspect.lines.push('从福来棋牌室买回来的竹制折叠棋盘与两盒玻璃棋子')
    } else if (k === 'tea_set') {
      makeBox(0.64, 0.05, 0.46, toonMat(0x7b4f30), -0.82, 0.555, 0, { parent: g, outline: 0.01 })
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 10), toonMat(0xe5d7c4))
      pot.position.set(-0.92, 0.67, -0.02)
      const cup1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 8), toonMat(0xfff9f0))
      cup1.position.set(-0.65, 0.63, -0.09)
      const cup2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 8), toonMat(0xfff9f0))
      cup2.position.set(-0.65, 0.63, 0.09)
      g.add(pot, cup1, cup2)
      g.position.set(0.3, 0, 3.05)
    } else if (k === 'cabinet') {
      // 玄关储物柜稳贴厨房南段实墙 (x=-5.0, z∈[3.35, 6.5])，彻底远离卧室门与厨房推拉门！
      modelLib.mount(g, 'kf:cabinet-medium', { x: 0, y: 0, z: 0, rotY: Math.PI / 2, scale: [0.84, 1.0, 0.82], inspect })
      g.position.set(-4.42, 0, 4.92)
    } else if (k === 'radio') {
      // Sculta 精雕复古胡桃木收音机（置于玄关储物柜顶面北侧）
      modelLib.mount(g, 'scu:home-radio', { x: 0, y: 1.0, z: -0.38, rotY: Math.PI / 2, scale: 0.96, inspect })
      g.position.set(-4.42, 0, 4.92)
    } else if (k === 'plushie') {
      // Sculta 精雕软萌垂耳小兔子玩偶（置于玄关储物柜顶面南侧）
      modelLib.mount(g, 'scu:home-plushie', { x: 0, y: 1.0, z: 0.36, rotY: Math.PI / 2, scale: 0.96, inspect })
      g.position.set(-4.42, 0, 4.92)
    } else if (k === 'fishtank') {
      // 松间木作双层鱼缸移至沙发东侧北实墙前，正面朝南面向客厅！彻底解放阳台大玻璃推拉门与卫生间门！
      modelLib.mount(g, 'kf:cabinet-medium', { x: 0, y: 0, z: 0, rotY: -Math.PI / 2, scale: [0.88, 0.96, 0.84], tint: 0xe6c8a8, inspect })
      const waterMat = new THREE.MeshBasicMaterial({ color: 0x7ae2f2, transparent: true, opacity: 0.45, depthWrite: false })
      makeBox(0.74, 0.92, 1.54, waterMat, 0, 1.44, 0, { parent: g, cast: false, recv: false })
      makeBox(0.82, 0.09, 1.64, toonMat(0x5a3a23), 0, 1.94, 0, { parent: g, outline: 0.012 })
      makeBox(0.14, 0.52, 0.14, toonMat(0x4cb06d), 0.08, 1.24, -0.44, { parent: g, cast: false })
      makeBox(0.14, 0.44, 0.14, toonMat(0x64ca82), -0.1, 1.2, 0.42, { parent: g, cast: false })
      const tankLight = new THREE.PointLight(0x82ebff, 1.8, 6.5, 1.5)
      tankLight.position.set(-0.2, 1.55, 0)
      const tankGlow = makeGlowSprite(0x8cf0ff, 1.7, 0, 1.48, 0, 0.32, g)
      this.warmLights.push({ light: tankLight, base: 1.8 })
      this.glowSprites.push({ sprite: tankGlow, base: 0.32 })
      g.add(tankLight)

      for (let i = 0; i < 2; i++) {
        const fish = makeBox(0.11, 0.11, 0.22, new THREE.MeshBasicMaterial({ color: i === 0 ? 0xff7e3e : 0xffb84c }), 0, 1.38 + i * 0.18, 0, {
          parent: g,
          cast: false,
        })
        this.fishMeshes.push({
          mesh: fish,
          center: new THREE.Vector3(0, 1.38 + i * 0.18, 0),
          radius: 0.4 + i * 0.12,
          speed: 1.35 + i * 0.45,
          phase: i * Math.PI,
        })
      }
      for (let i = 0; i < 4; i++) {
        const bub = makeBox(0.06, 0.06, 0.06, new THREE.MeshBasicMaterial({ color: 0xeaffff }), 0, 1.05 + i * 0.18, -0.42 + i * 0.26, {
          parent: g,
          cast: false,
        })
        this.tankBubbles.push({ mesh: bub, baseY: 1.02, topY: 1.84, speed: 0.28 + i * 0.05 })
      }
      g.rotation.y = Math.PI / 2
      g.position.set(2.68, 0, 0.72)
      inspect.lines.push('松间木作双层鱼缸，两条小金鱼在水草间吐泡泡')
    } else if (k === 'stove') {
      // Sculta 精雕整体厨房灶台橱柜 + 亮红珐琅双耳汤锅 + 小煎锅（贴西墙北段避开西窗）
      modelLib.mount(g, 'scu:home-stove', { x: 0, y: 0, z: 0, rotY: Math.PI / 2, scale: [1.18, 1.0, 1.05], inspect })
      makeBox(0.62, 0.72, 2.0, toonMat(0xe5d3b7), -0.2, 2.45, -0.2, { parent: g, outline: 0.014 })
      for (let i = 0; i < 3; i++) {
        const puff = makeBox(
          0.16,
          0.16,
          0.16,
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }),
          0.02,
          1.55 + i * 0.22,
          0.42,
          { parent: g, cast: false }
        )
        this.steamPuffs.push({ mesh: puff, baseY: 1.52, phase: i * 1.1 })
      }
      g.position.set(-9.42, 0, 1.65)
    } else if (k === 'sink') {
      if (roomName === '厨房') {
        // Sculta 精雕凹槽陶瓷洗碗台 + 天鹅颈镀铬水龙头（西窗采光位）
        modelLib.mount(g, 'scu:home-sink', { x: 0, y: 0, z: 0, rotY: Math.PI / 2, scale: [1.45, 1.0, 1.1], inspect })
        g.position.set(-9.42, 0, 4.35)
      } else {
        // 卫生间 Sculta 精雕陶瓷洗手台 + 天鹅颈水龙头 + 壁挂木框浴镜
        modelLib.mount(g, 'scu:home-sink', { x: 0, y: 0, z: 0, rotY: 0, scale: [1.16, 1.0, 1.0], inspect })
        makeBox(1.2, 0.96, 0.08, toonMat(0x9a7554), 0, 1.84, -0.36, { parent: g })
        makeBox(1.04, 0.82, 0.1, new THREE.MeshBasicMaterial({ color: 0xcbe8f5 }), 0, 1.84, -0.34, { parent: g, cast: false })
        g.position.set(5.2, 0, -6.02)
      }
    } else if (k === 'fridge') {
      // Sculta 精雕圆角复古奶油双门冰箱（稳贴厨房北墙东角，绝不挡厨房推拉门）
      modelLib.mount(g, 'scu:home-fridge', { x: 0, y: 0, z: 0, rotY: 0, scale: 1.0, inspect })
      g.position.set(-6.05, 0, 0.64)
      const homeItems = (profile?.items || []).filter((it) => it.atHome || it.isDish)
      if (homeItems.length > 0) {
        inspect.lines = ['冰箱与家里食材/菜品：', ...homeItems.slice(0, 10).map((it) => `• ${it.name}`)]
      }
    } else if (k === 'heater') {
      // Sculta 精雕壁挂式圆角热水器（带发光温度屏与三根冷热水管）
      modelLib.mount(g, 'scu:home-heater', { x: 0, y: 1.56, z: 0, rotY: 0, scale: 1.0, inspect })
      g.position.set(8.55, 0, -6.24)
    } else if (k === 'washer') {
      // Sculta 精雕圆角滚筒洗衣机（凹嵌玻璃滚筒门 + 旋钮 + LED）
      modelLib.mount(g, 'scu:home-washer', { x: 0, y: 0, z: 0, rotY: 0, scale: 1.04, inspect })
      g.position.set(8.55, 0, -5.85)
    } else if (k === 'bathtub') {
      // Sculta 精雕复古奶油陶瓷大浴缸（黄铜爪足 + 鹅颈龙头 + 木置物板 + 温水泡泡 + 小黄鸭）
      // 沿东墙中段竖放（龙头朝北靠近热水器/洗衣机水路，默认斜俯全景 100% 无遮挡可见！）
      modelLib.mount(g, 'scu:home-bathtub', { x: 0, y: 0, z: 0, rotY: Math.PI / 2, scale: 1.0, inspect })
      // 浴缸西侧脚边铺一块浅薄荷防滑脚垫
      makeBox(0.68, 0.03, 1.42, toonMat(0xb6dfd6), -0.98, 0.015, 0.05, { parent: g, cast: false })
      // 柔和缓慢升起的温热水雾粒子
      for (let i = 0; i < 2; i++) {
        const puff = makeBox(
          0.14,
          0.14,
          0.14,
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }),
          0,
          0.86 + i * 0.16,
          -0.45 + i * 0.9,
          { parent: g, cast: false }
        )
        this.steamPuffs.push({ mesh: puff, baseY: 0.84, phase: i * 1.6 + 0.5 })
      }
      g.position.set(9.06, 0, -3.15)
      inspect.lines.push('复古奶油陶瓷大浴缸，放满温水泡泡与小黄鸭，冬天泡澡最舒服啦')
    } else if (k === 'drying_rack') {
      makeBox(0.08, 1.65, 0.08, toonMat(0xc6d0d8), -0.95, 0.825, 0, { parent: g })
      makeBox(0.08, 1.65, 0.08, toonMat(0xc6d0d8), 0.95, 0.825, 0, { parent: g })
      makeBox(2.05, 0.07, 0.07, toonMat(0xd6dfe6), 0, 1.6, 0, { parent: g })
      makeBox(0.46, 0.62, 0.12, toonMat(0x9fc2e6), -0.52, 1.24, 0, { parent: g, outline: 0.01 })
      makeBox(0.42, 0.56, 0.12, toonMat(0xf5c4b8), 0.02, 1.27, 0, { parent: g, outline: 0.01 })
      makeBox(0.4, 0.5, 0.12, toonMat(0xf8e1a6), 0.54, 1.3, 0, { parent: g, outline: 0.01 })
      modelLib.mount(g, 'kf:cactus-med', { x: 1.55, y: 0, z: 2.55, scale: 0.95 })
      g.position.set(7.5, 0, 1.05)
    } else {
      const zone = ROOM_ZONES[roomName] || ROOM_ZONES['客厅']
      const idx = extraSlotCounters[roomName] || 0
      extraSlotCounters[roomName] = idx + 1
      makeBox(0.7, 0.6, 0.7, toonMat(0xd6a474), 0, 0.3, 0, { parent: g, outline: 0.012 })
      makeBox(0.42, 0.34, 0.42, toonMat(0xf6cc9c), 0, 0.77, 0, { parent: g, outline: 0.01 })
      g.position.set(zone.minX + 1.1 + (idx % 3) * 1.1, 0, zone.maxZ - 0.85)
    }

    tagInspect(g, inspect)
    return g
  }

  setSnowVisible(show: boolean): void {
    this.snowCapGroup.visible = show
  }

  sync(snapshot: WorldSnapshot, bank: SpriteBank): void {
    this.buildFurnitureFromProfile(snapshot.profile)

    const weatherSky = snapshot.state?.weather?.sky || ''
    this.snowCapGroup.visible = /雪/.test(weatherSky)

    const roomName = snapshot.homeRoom || '客厅'
    const zone = ROOM_ZONES[roomName] || ROOM_ZONES['客厅']
    const asleep = snapshot.state?.figure?.asleep === true

    const selfId = snapshot.selfFish || snapshot.state?.fish || snapshot.profile?.name || '主角'
    const selfLabel = selfId.split('#')[0]
    let selfActor = this.actors.get('__self__')
    if (!selfActor) {
      selfActor = new PaperActor(bank, {
        id: selfId,
        label: selfLabel,
        variant: 'maoxipi',
        isSelf: true,
        height: 1.95,
        position: new THREE.Vector3(0.6, 0, 4.4),
        bounds: zone.walkBounds,
      })
      this.actors.set('__self__', selfActor)
      this.actorsGroup.add(selfActor.group)
    } else {
      selfActor.setIdentity(selfId, selfLabel)
      selfActor.refreshTextures(bank)
    }

    selfActor.asleep = asleep
    if (asleep) {
      selfActor.bounds = undefined
      selfActor.group.position.set(-8.45, 0.62, -4.8)
      selfActor.facingAngle = 0
    } else {
      selfActor.group.position.y = 0
      selfActor.bounds = zone.walkBounds
      if (roomName !== this.lastRoomName) {
        selfActor.group.position.set(
          (zone.walkBounds.minX + zone.walkBounds.maxX) / 2,
          0,
          (zone.walkBounds.minZ + zone.walkBounds.maxZ) / 2
        )
        selfActor.targetPos = null
      }
    }
    this.lastRoomName = roomName

    const activeIds = new Set<string>(['__self__'])
    const guests = Array.isArray(snapshot.state?.guests) ? snapshot.state!.guests! : []
    guests.forEach((guest, idx) => {
      if (!guest?.fish) return
      activeIds.add(guest.fish)
      let actor = this.actors.get(guest.fish)
      const shortName = guest.fish.split('#')[0]
      if (!actor) {
        const living = ROOM_ZONES['客厅']
        actor = new PaperActor(bank, {
          id: guest.fish,
          label: shortName,
          variant: 'other',
          role: 'guest',
          height: 1.85,
          position: new THREE.Vector3(1.6 + idx * 0.9, 0, 4.3 - idx * 0.35),
          bounds: living.walkBounds,
        })
        this.actors.set(guest.fish, actor)
        this.actorsGroup.add(actor.group)
      } else {
        actor.refreshTextures(bank)
      }
    })

    for (const [id, actor] of this.actors.entries()) {
      if (!activeIds.has(id)) {
        this.actorsGroup.remove(actor.group)
        this.actors.delete(id)
      }
    }
  }

  update(dt: number, elapsed: number, camera: THREE.Camera, warmFactor: number, isCooking: boolean): void {
    for (const f of this.fishMeshes) {
      const a = elapsed * f.speed + f.phase
      f.mesh.position.set(
        f.center.x + Math.sin(a) * 0.16,
        f.center.y + Math.sin(a * 1.6) * 0.05,
        f.center.z + Math.cos(a) * f.radius
      )
      f.mesh.rotation.y = a
    }

    for (const b of this.tankBubbles) {
      b.mesh.position.y += b.speed * dt
      if (b.mesh.position.y > b.topY) b.mesh.position.y = b.baseY
    }

    for (const s of this.steamPuffs) {
      const cycle = ((elapsed * 0.52 + s.phase) % 1 + 1) % 1
      s.mesh.position.y = s.baseY + cycle * 0.85
      ;(s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) * (isCooking ? 0.65 : 0.22)
    }

    for (const wl of this.warmLights) {
      wl.light.intensity = wl.base * (0.65 + warmFactor * 0.7)
    }
    for (const gs of this.glowSprites) {
      gs.sprite.material.opacity = gs.base * (0.55 + warmFactor * 0.75)
    }

    const winCol = warmFactor > 0.6 ? 0x263a62 : 0x87bee8
    for (const wm of this.windowGlassMats) {
      wm.color.setHex(winCol)
    }

    for (const actor of this.actors.values()) {
      actor.update(dt, elapsed, camera, true)
    }
  }

  getActors(): PaperActor[] {
    return [...this.actors.values()]
  }
}
