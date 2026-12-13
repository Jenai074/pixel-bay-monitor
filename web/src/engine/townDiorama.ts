import * as THREE from 'three'
import type { InspectInfo, PlaceData, TravelMode, WorldSnapshot } from '../types/world'
import { MODEL_CATALOG, modelLib, type ModelKey } from './modelLibrary'
import { PaperActor, SpriteBank } from './paperSprites'
import { canvasTex, makeBox, makeGlowSprite, makeShopSignTex, makeTileTex, toonMat } from './toonKit'
import {
  addFlowerPatch,
  addGrassTuftCluster,
  addStylizedTree,
  buildPlaceBuilding,
  type PlacedBuilding,
} from './townBuildings'
import { DISTRICT_PINS, FILLER_BUILDINGS, H_ROADS, PLACE_LOTS, V_ROADS, type BuildingStyle } from './townLayout'
import { buildTownOutskirts, updateTownOutskirts, type OutskirtsRig } from './townOutskirts'
import {
  buildTravelRoute,
  PlayerVehicleRig,
  sampleTravelPose,
  TRAVEL_MODE_META,
  type ActiveTravelState,
} from './townTravel'
import { buildUrbanFabric } from './townUrbanFabric'

const OUTDOOR_STYLES = new Set<BuildingStyle>([
  'park',
  'coral',
  'yuji_garden',
  'ginkgo_avenue',
  'garden',
  'driving',
  'mountain_gate',
  'corridor',
  'valley',
  'peak',
  'nightmarket',
  'snack_street',
  'veg_market',
  'flea_market',
  'seafood',
  'fishmarket',
  'beach_pier',
  'beach_bay',
  'athletic_field',
  'construction',
  'transit_bus',
])

export interface LandmarkAnchor {
  id: string
  name: string
  kind: 'district' | 'place'
  pos: THREE.Vector3
  isOpen?: boolean
  info?: InspectInfo
}

interface TrafficCar {
  group: THREE.Group
  axis: 'h' | 'v'
  laneCoord: number // fixed Z (if 'h') or fixed X (if 'v')
  minPos: number
  maxPos: number
  speed: number
  phase: number
  dir: 1 | -1
}

function makeOrganicGrassTex(): THREE.CanvasTexture {
  return canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#84b366'
      g.fillRect(0, 0, w, h)
      // Gentle dappled meadow texture (no harsh graph-paper grid!)
      const spots = [
        '#7aa85c',
        '#8ebd6f',
        '#729f54',
        '#95c475',
      ]
      let seed = 1337
      const rnd = () => {
        seed = (seed * 16807) % 2147483647
        return (seed - 1) / 2147483646
      }
      for (let i = 0; i < 420; i++) {
        g.fillStyle = spots[Math.floor(rnd() * spots.length)]
        const sx = Math.floor(rnd() * w)
        const sy = Math.floor(rnd() * h)
        const sw = 4 + Math.floor(rnd() * 12)
        const sh = 4 + Math.floor(rnd() * 10)
        g.fillRect(sx, sy, sw, sh)
      }
      // Tiny subtle wildflower dots
      for (let i = 0; i < 24; i++) {
        g.fillStyle = i % 2 === 0 ? 'rgba(255,248,196,0.45)' : 'rgba(255,255,255,0.35)'
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 3, 3)
      }
    },
    { repeat: [26, 22], nearest: true }
  )
}

function makeSandTex(): THREE.CanvasTexture {
  return canvasTex(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = '#f2dcb0'
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 180; i++) {
        g.fillStyle = i % 2 === 0 ? 'rgba(218,188,136,0.45)' : 'rgba(255,248,224,0.42)'
        g.fillRect((i * 37) % w, (i * 53) % h, 4, 3)
      }
    },
    { repeat: [10, 18], nearest: true }
  )
}

/** 微缩沙盘陆地四周地质切面贴图（草根绿边 → 沃土棕 → 岩石灰） */
function makeSoilCrossSectionTex(): THREE.CanvasTexture {
  return canvasTex(
    128,
    64,
    (g, w, h) => {
      g.fillStyle = '#6c5a4c'
      g.fillRect(0, 0, w, h)
      // 底层岩石块
      g.fillStyle = '#5a504a'
      g.fillRect(0, Math.floor(h * 0.56), w, Math.ceil(h * 0.44))
      // 中层暖棕沃土
      g.fillStyle = '#825d41'
      g.fillRect(0, Math.floor(h * 0.14), w, Math.floor(h * 0.42))
      // 顶缘绿草覆土边
      g.fillStyle = '#6ca154'
      g.fillRect(0, 0, w, Math.floor(h * 0.14))
      // 像素级鹅卵石与土粒纹理
      for (let i = 0; i < 90; i++) {
        const px = (i * 29) % w
        const py = Math.floor(h * 0.16) + ((i * 19) % Math.floor(h * 0.78))
        g.fillStyle = py > h * 0.56 ? (i % 2 === 0 ? '#4d4642' : '#736a63') : i % 2 === 0 ? '#734f36' : '#966d4e'
        g.fillRect(px, py, 5, 3)
      }
    },
    { repeat: [0.055, 0.25], nearest: true }
  )
}

/** 动态像素波纹海面纹理（清透碧蓝基底 + 交错细密像素水波 + 柔光高光带） */
function makePixelWaterTex(): THREE.CanvasTexture {
  return canvasTex(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = '#2da3ce'
      g.fillRect(0, 0, w, h)
      // 柔和分层水色波带
      for (let y = 0; y < h; y += 8) {
        g.fillStyle = y % 16 === 0 ? 'rgba(116, 224, 245, 0.24)' : 'rgba(24, 118, 166, 0.22)'
        g.fillRect(0, y, w, 4)
      }
      // 像素化错落波光短线
      for (let i = 0; i < 64; i++) {
        const rx = (i * 37) % w
        const ry = (i * 23) % h
        const rw = 8 + (i % 4) * 5
        g.fillStyle = i % 3 === 0 ? 'rgba(235, 252, 255, 0.42)' : 'rgba(148, 236, 252, 0.30)'
        g.fillRect(rx, ry, rw, 2)
      }
    },
    { repeat: [18, 16], nearest: true }
  )
}

/** 树脂海水侧面剖面渐变贴图（上浅翡翠水光 → 下深海蔚蓝） */
function makeWaterSideTex(): THREE.CanvasTexture {
  return canvasTex(
    64,
    64,
    (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, '#6ce0ee')
      grad.addColorStop(0.28, '#36acd6')
      grad.addColorStop(1, '#1d6998')
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
      // 顶部一条清亮水面折射光边
      g.fillStyle = 'rgba(235, 253, 255, 0.55)'
      g.fillRect(0, 0, w, 4)
    },
    { repeat: [1, 1], nearest: false }
  )
}

/** 海底浅滩到深海岩床的柔和过渡底图（透过半透明海水呈现绝美水深层次！） */
function makeSeabedTex(): THREE.CanvasTexture {
  return canvasTex(
    256,
    256,
    (g, w, h) => {
      // X 对应世界 -116 .. +106，东岸约在 78% 处，越往东越深蓝
      const grad = g.createLinearGradient(w * 0.65, 0, w, 0)
      grad.addColorStop(0, '#e5d4a6')
      grad.addColorStop(0.32, '#86cfc8')
      grad.addColorStop(0.68, '#2d82a8')
      grad.addColorStop(1, '#1c577d')
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
      // 细腻海底沙纹点缀
      for (let i = 0; i < 160; i++) {
        g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(12,48,74,0.12)'
        g.fillRect((i * 41) % w, (i * 67) % h, 6, 3)
      }
    },
    { repeat: [1, 1], nearest: true }
  )
}

/**
 * Grand Cities: Skylines style Harbor City 3D World:
 * - Expanded ~175 × 145 world-unit coastal peninsula covering ALL 77 real places + 33 varied background buildings
 * - Sculpted multi-tier green mountain ridges with layered pine/maple/oak/ginkgo forests & mountain staircase
 * - Deep sea + turquoise coastal bay shelf + animated surf foam + golden beaches + offshore island + 5 sailboats
 * - 6 × 6 strict zero-collision urban road & elevated Metro Line 1 viaduct network
 * - Bespoke one-shop-one-personality storefronts combining KayKit, Kenney & Voxel 3D models + custom props
 * - Dense real Voxel street furniture (traffic lights, lamps, benches, fountains, planters) & 15 animated vehicles
 */
export class TownDiorama {
  readonly group = new THREE.Group()
  private buildingsGroup = new THREE.Group()
  private actorsGroup = new THREE.Group()
  private ambientGroup = new THREE.Group()
  private snowGroundOverlay = new THREE.Group()

  private placed: PlacedBuilding[] = []
  private landmarkAnchors: LandmarkAnchor[] = []
  private lampItems: Array<{ light?: THREE.PointLight; sprite: THREE.Sprite; base: number }> = []
  private sailboats: Array<{ group: THREE.Group; baseX: number; baseZ: number; phase: number }> = []
  private trafficCars: TrafficCar[] = []
  private trainMesh!: THREE.Group
  private metroCurve!: THREE.CatmullRomCurve3
  private waterMesh!: THREE.Mesh
  private waterTopTex!: THREE.CanvasTexture
  private foamMesh!: THREE.Mesh
  private foamOuterMesh!: THREE.Mesh
  private islandFoamRings: Array<{ mesh: THREE.Mesh; baseScale: number; phase: number }> = []
  private waterSparkles: Array<{ mesh: THREE.Mesh; phase: number; baseY: number }> = []

  private actors = new Map<string, PaperActor>()
  private ambientActors: PaperActor[] = []
  private lastPlacesHash = ''
  private showAmbient = true
  private snowVisible = false
  private outskirtsRig!: OutskirtsRig
  private selfFocusPos = new THREE.Vector3(-25.2, 0.2, -10)
  private ridgeMeshes: THREE.Mesh[] = []
  private terrainRaycaster = new THREE.Raycaster()
  private playerVehicle = new PlayerVehicleRig()
  private activeTravel: ActiveTravelState | null = null
  private lastStablePlaceId = ''
  private lastSyncedIndoor = { isIndoors: false, anchor: new THREE.Vector3(), placeName: '' }
  private lastSyncedCurbPos = new THREE.Vector3(-25.2, 0.12, -12.2)
  private onDemoFinish?: () => void

  constructor() {
    // Preload all staged 3D models in background immediately
    modelLib.preload(Object.keys(MODEL_CATALOG))

    this.buildCoastalLandscape()
    this.outskirtsRig = buildTownOutskirts(
      this.group,
      (pts, h, layers, snowable) => this.addSculptedRidge(pts, h, layers, snowable),
      (tx, tz, variant, scale) => this.placeMountainTree(tx, tz, variant, scale),
      this.lampItems,
      this.snowGroundOverlay
    )
    this.populateMountainForests()
    this.buildGrandRoadAndTransitGrid()
    this.buildBlockPlazasAndFillers()
    this.buildStreetFurnitureAndTraffic()

    this.group.add(this.buildingsGroup)
    this.group.add(this.actorsGroup)
    this.group.add(this.ambientGroup)
    this.group.add(this.playerVehicle.group)
    this.group.add(this.playerVehicle.getRouteLine())
    this.group.add(this.snowGroundOverlay)
    this.snowGroundOverlay.visible = this.snowVisible
  }

  /**
   * Builds a smooth bevelled multi-tier topographic green mountain ridge with natural color gradient.
   */
  private addSculptedRidge(points: Array<[number, number]>, height: number, layers = 4, snowable = true): void {
    const palette = [0x6ea556, 0x5d944a, 0x4e843f, 0x437638]
    const cx = points.reduce((s, p) => s + p[0], 0) / points.length
    const cy = points.reduce((s, p) => s + p[1], 0) / points.length

    for (let l = 0; l < layers; l++) {
      const shrink = 1 - l * (0.62 / layers)
      const sh = new THREE.Shape()
      points.forEach(([px, py], idx) => {
        const sx = cx + (px - cx) * shrink
        const sy = cy + (py - cy) * shrink
        if (idx === 0) sh.moveTo(sx, -sy)
        else sh.lineTo(sx, -sy)
      })
      sh.closePath()
      const layerH = height / layers
      const geo = new THREE.ExtrudeGeometry(sh, {
        depth: layerH,
        bevelEnabled: true,
        bevelThickness: 0.32,
        bevelSize: 0.55,
        bevelSegments: 2,
      })
      geo.rotateX(-Math.PI / 2)
      const mesh = new THREE.Mesh(geo, toonMat(palette[l % palette.length]))
      mesh.position.y = l * layerH
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.updateMatrixWorld(true)
      this.group.add(mesh)
      this.ridgeMeshes.push(mesh)

      if (snowable && l === layers - 1) {
        const capGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false })
        capGeo.rotateX(-Math.PI / 2)
        const cap = new THREE.Mesh(capGeo, toonMat(0xf4f9ff))
        cap.position.y = height + 0.33
        this.snowGroundOverlay.add(cap)
      }
    }
  }

  /**
   * 通过向下射线精确探测指定坐标的山体地表高度（含 4 角点检测防止树干卡在陡崖边半悬空）。
   */
  private sampleRidgeSurface(x: number, z: number, footRadius = 0.36): {
    centerY: number
    minFootY: number
    spread: number
    onRidge: boolean
  } {
    const down = new THREE.Vector3(0, -1, 0)
    const castOne = (px: number, pz: number): { y: number; hit: boolean } => {
      this.terrainRaycaster.set(new THREE.Vector3(px, 40, pz), down)
      const hits = this.terrainRaycaster.intersectObjects(this.ridgeMeshes, false)
      if (hits.length > 0) return { y: hits[0].point.y, hit: true }
      return { y: 0.06, hit: false }
    }
    const c = castOne(x, z)
    const offsets: Array<[number, number]> = [
      [-footRadius, -footRadius],
      [footRadius, -footRadius],
      [-footRadius, footRadius],
      [footRadius, footRadius],
    ]
    let minY = c.y
    let maxY = c.y
    for (const [ox, oz] of offsets) {
      const s = castOne(x + ox, z + oz)
      if (s.y < minY) minY = s.y
      if (s.y > maxY) maxY = s.y
    }
    return { centerY: c.y, minFootY: minY, spread: maxY - minY, onRidge: c.hit }
  }

  /**
   * 射线贴地种植山地树木：若目标点落在陡崖台坎边缘则自动微调寻找最平坦台面，并将树根微埋入土中 14cm 彻底消灭浮空树。
   */
  private placeMountainTree(
    x: number,
    z: number,
    variant: 'oak' | 'pine' | 'maple' | 'ginkgo' | 'plum',
    scale = 1.15
  ): void {
    // 避让北山三处山顶/半山建筑占地，防止树木穿模进亭子或庙宇
    const summitClearance: Array<[number, number, number]> = [
      [-19, -59, 4.0], // 量汶峰
      [-6, -59, 4.2],  // 梁庙
      [-14, -54, 4.2], // 念远廊
    ]
    if (summitClearance.some(([lx, lz, rad]) => Math.hypot(x - lx, z - lz) < rad)) return

    let bestX = x
    let bestZ = z
    let best = this.sampleRidgeSurface(x, z)

    if (best.spread > 0.75) {
      const dirs = [
        [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4],
        [1.1, 1.1], [-1.1, 1.1], [1.1, -1.1], [-1.1, -1.1],
      ]
      for (const [dx, dz] of dirs) {
        const nx = x + dx
        const nz = z + dz
        if (summitClearance.some(([lx, lz, rad]) => Math.hypot(nx - lx, nz - lz) < rad)) continue
        const cand = this.sampleRidgeSurface(nx, nz)
        if (cand.onRidge && cand.spread < best.spread) {
          best = cand
          bestX = nx
          bestZ = nz
          if (best.spread < 0.25) break
        }
      }
    }

    const groundY = best.onRidge ? Math.max(0.06, best.minFootY - 0.14) : 0.06
    addStylizedTree(this.group, bestX, groundY, bestZ, variant, scale)
  }

  private buildCoastalLandscape(): void {
    // =========================================================================
    // 0. 精致长方形微缩景观沙盘底座（精确包围有建模区域 X ∈ [-116, +106], Z ∈ [-102, +100]）
    //    告别城外大片空旷草地与死蓝平海，打造收藏级立体微缩沙盘模型！
    // =========================================================================
    const BASE_CX = -5
    const BASE_CZ = -1
    const BASE_W = 222
    const BASE_D = 202

    // 深胡桃木微缩模型展台底座 + 香槟橡木精致装饰边框 + 内收底部脚座
    makeBox(BASE_W + 6, 4.2, BASE_D + 6, toonMat(0x4a3424), BASE_CX, -6.0, BASE_CZ, {
      parent: this.group,
      cast: false,
      recv: true,
      outline: 0.014,
    })
    makeBox(BASE_W + 3.0, 0.52, BASE_D + 3.0, toonMat(0xb89062), BASE_CX, -3.95, BASE_CZ, {
      parent: this.group,
      cast: false,
      recv: true,
    })
    makeBox(BASE_W - 10, 1.5, BASE_D - 10, toonMat(0x322318), BASE_CX, -8.85, BASE_CZ, {
      parent: this.group,
      cast: false,
    })

    // 底层海底浅滩→深海岩床（在半透明树脂海水下透出自然暖沙与深蓝水深层次！）
    const seabedTopMat = new THREE.MeshToonMaterial({
      map: makeSeabedTex(),
      gradientMap: toonMat(0xffffff).gradientMap,
    })
    const seabedSideMat = toonMat(0x4b535e)
    const seabedMesh = new THREE.Mesh(
      new THREE.BoxGeometry(BASE_W - 0.2, 2.05, BASE_D - 0.2),
      [seabedSideMat, seabedSideMat, seabedTopMat, seabedSideMat, seabedSideMat, seabedSideMat]
    )
    seabedMesh.position.set(BASE_CX, -2.85, BASE_CZ)
    seabedMesh.receiveShadow = true
    this.group.add(seabedMesh)

    // =========================================================================
    // 1. 晶莹树脂切面 + 动态像素波纹海水（严格收口于长方形底座内，边缘可见透明水体切面！）
    // =========================================================================
    this.waterTopTex = makePixelWaterTex()
    const waterTopMat = new THREE.MeshToonMaterial({
      map: this.waterTopTex,
      color: 0xffffff,
      gradientMap: toonMat(0xffffff).gradientMap,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
    const waterSideMat = new THREE.MeshBasicMaterial({
      map: makeWaterSideTex(),
      transparent: true,
      opacity: 0.78,
    })
    const waterGeo = new THREE.BoxGeometry(BASE_W - 0.4, 1.34, BASE_D - 0.4)
    this.waterMesh = new THREE.Mesh(waterGeo, [
      waterSideMat,
      waterSideMat,
      waterTopMat,
      waterSideMat,
      waterSideMat,
      waterSideMat,
    ])
    this.waterMesh.position.set(BASE_CX, -1.16, BASE_CZ)
    this.waterMesh.receiveShadow = true
    this.group.add(this.waterMesh)

    // 2. 近岸翡翠浅湾辉光层 + 细腻双层动态拍岸白浪泡沫（贴合弧形沙滩与港湾曲线！）
    const shelfShape = new THREE.Shape()
    shelfShape.moveTo(52, 101.6)
    shelfShape.quadraticCurveTo(68, 56, 71, 22)
    shelfShape.quadraticCurveTo(78, 4, 81, -5)
    shelfShape.quadraticCurveTo(79, -16, 72, -24)
    shelfShape.quadraticCurveTo(74, -44, 68, -68)
    shelfShape.quadraticCurveTo(60, -88, 46, -99.6)
    shelfShape.lineTo(34, -99.6)
    shelfShape.lineTo(34, 101.6)
    shelfShape.closePath()
    const shelfGeo = new THREE.ExtrudeGeometry(shelfShape, { depth: 0.14, bevelEnabled: false })
    shelfGeo.rotateX(-Math.PI / 2)
    const shelfMesh = new THREE.Mesh(
      shelfGeo,
      new THREE.MeshBasicMaterial({ color: 0x62e2e8, transparent: true, opacity: 0.36, depthWrite: false })
    )
    shelfMesh.position.set(0, -0.62, 0)
    this.group.add(shelfMesh)

    // 顺滑弧形拍岸浪花丝带（内/外双层错相呼吸推进，比整块多边形自然得多！）
    const shoreCurvePts = [
      new THREE.Vector3(60.5, -0.44, -99),
      new THREE.Vector3(64.5, -0.44, -68),
      new THREE.Vector3(66.0, -0.44, -36),
      new THREE.Vector3(67.2, -0.44, -18),
      new THREE.Vector3(74.8, -0.44, -2),
      new THREE.Vector3(77.0, -0.44, 6),
      new THREE.Vector3(75.5, -0.44, 15),
      new THREE.Vector3(68.2, -0.44, 22),
      new THREE.Vector3(68.0, -0.44, 34),
      new THREE.Vector3(70.5, -0.44, 44),
      new THREE.Vector3(67.5, -0.44, 60),
      new THREE.Vector3(62.2, -0.44, 78),
      new THREE.Vector3(48.5, -0.44, 98.5),
    ]
    const shoreCurve = new THREE.CatmullRomCurve3(shoreCurvePts)
    const innerFoamGeo = new THREE.TubeGeometry(shoreCurve, 64, 0.55, 6, false)
    innerFoamGeo.scale(1, 0.16, 1)
    this.foamMesh = new THREE.Mesh(
      innerFoamGeo,
      new THREE.MeshBasicMaterial({ color: 0xf0fcff, transparent: true, opacity: 0.65, depthWrite: false })
    )
    this.group.add(this.foamMesh)

    const outerFoamGeo = new THREE.TubeGeometry(shoreCurve, 64, 0.85, 6, false)
    outerFoamGeo.scale(1, 0.12, 1)
    this.foamOuterMesh = new THREE.Mesh(
      outerFoamGeo,
      new THREE.MeshBasicMaterial({ color: 0xbef5ff, transparent: true, opacity: 0.34, depthWrite: false })
    )
    this.foamOuterMesh.position.set(1.9, -0.02, 0)
    this.group.add(this.foamOuterMesh)

    // 36 颗柔和闪烁的像素海面阳光波光粒子（散布在东海湾、帆船与离岸双岛周围！）
    const sparkleSpots: Array<[number, number]> = [
      [74, -84], [86, -72], [96, -58], [76, -48], [84, -40], [100, -18],
      [78, -22], [86, -8], [94, -4], [82, 2], [96, 14], [84, 18],
      [76, 22], [90, 28], [100, 34], [78, 38], [88, 44], [98, 48],
      [72, 54], [78, 66], [96, 72], [72, 78], [86, 84], [64, 88],
      [54, 94], [76, 92], [94, 90], [98, -76], [70, -64], [82, -56],
      [92, 6], [78, -8], [82, 34], [70, 44], [64, 68], [94, 22],
    ]
    sparkleSpots.forEach(([sx, sz], idx) => {
      const sp = makeBox(
        idx % 3 === 0 ? 1.35 : 0.85,
        0.04,
        0.24,
        new THREE.MeshBasicMaterial({ color: 0xf4feff, transparent: true, opacity: 0.45, depthWrite: false }),
        sx,
        -0.46,
        sz,
        { parent: this.group, cast: false }
      )
      this.waterSparkles.push({ mesh: sp, phase: idx * 0.73, baseY: -0.46 })
    })

    // 3. 严格裁剪于长方形底座内的半岛翠绿陆地 + 分层地质土层剖面（y ∈ [-3.9, 0.0]！）
    const landShape = new THREE.Shape()
    landShape.moveTo(-116, 102)
    landShape.lineTo(58, 102)
    landShape.quadraticCurveTo(64, 52, 62, 22)
    landShape.quadraticCurveTo(67, 8, 74, -4) // 灯塔岬角 (Z ~ +4..+6)
    landShape.quadraticCurveTo(74, -14, 65, -20)
    landShape.quadraticCurveTo(62, -32, 66, -42) // 南湾海滩
    landShape.quadraticCurveTo(64, -64, 58, -82) // 海滨新城海堤
    landShape.quadraticCurveTo(51, -94, 38, -100) // 干净收口于南边缘 Z=+100！
    landShape.lineTo(-116, -100)
    landShape.closePath()

    const landGeo = new THREE.ExtrudeGeometry(landShape, { depth: 3.9, bevelEnabled: false })
    landGeo.rotateX(-Math.PI / 2)
    const landTopMat = new THREE.MeshToonMaterial({
      map: makeOrganicGrassTex(),
      gradientMap: toonMat(0xffffff).gradientMap,
    })
    const landSideMat = new THREE.MeshToonMaterial({
      map: makeSoilCrossSectionTex(),
      gradientMap: toonMat(0xffffff).gradientMap,
    })
    const landMesh = new THREE.Mesh(landGeo, [landTopMat, landSideMat])
    landMesh.position.set(0, -3.9, 0)
    landMesh.receiveShadow = true
    this.group.add(landMesh)

    // 4. 缓坡入水的金黄弧形沙滩（底部深埋水下 -1.78m，透出清澈见底的浅滩水色！）
    const beachShape = new THREE.Shape()
    beachShape.moveTo(57, 40)
    beachShape.quadraticCurveTo(66, 22, 65, 14)
    beachShape.quadraticCurveTo(72, 4, 75, -5)
    beachShape.quadraticCurveTo(75, -15, 67, -21)
    beachShape.quadraticCurveTo(65, -31, 69, -42)
    beachShape.quadraticCurveTo(67, -56, 61, -76)
    beachShape.lineTo(54, -76)
    beachShape.closePath()
    const beachGeo = new THREE.ExtrudeGeometry(beachShape, { depth: 1.68, bevelEnabled: false })
    beachGeo.rotateX(-Math.PI / 2)
    const beachMesh = new THREE.Mesh(
      beachGeo,
      new THREE.MeshToonMaterial({
        map: makeSandTex(),
        gradientMap: toonMat(0xffffff).gradientMap,
      })
    )
    beachMesh.position.set(0, -1.78, 0)
    beachMesh.receiveShadow = true
    this.group.add(beachMesh)

    // 5. 东北翡翠小岛 + 动态拍岸浪环 + 5 艘起伏帆船！
    const addIslandFoam = (ix: number, iz: number, rIn: number, rOut: number, phase: number) => {
      const ringGeo = new THREE.RingGeometry(rIn, rOut, 24)
      ringGeo.rotateX(-Math.PI / 2)
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: 0xebfcff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
      )
      ring.position.set(ix, -0.45, iz)
      this.group.add(ring)
      this.islandFoamRings.push({ mesh: ring, baseScale: 1, phase })
    }
    const islSand = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 10.6, 1.8, 18), toonMat(0xf2dcb0))
    islSand.position.set(92, -0.82, -32)
    const islGrass = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.8, 1.3, 16), toonMat(0x74aa59))
    islGrass.position.set(92, 0.5, -32)
    const islTop = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.6, 1.5, 14), toonMat(0x5c9448))
    islTop.position.set(92, 1.7, -32)
    this.group.add(islSand, islGrass, islTop)
    addIslandFoam(92, -32, 9.2, 10.5, 0)
    // 东南礁石岛与灯塔礁石的拍岸白浪环
    addIslandFoam(86, 60, 6.2, 7.3, 1.8)
    addIslandFoam(70.5, 6, 4.1, 5.1, 3.2)

    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      addStylizedTree(
        this.group,
        92 + Math.cos(a) * 3.4,
        2.3,
        -32 + Math.sin(a) * 3.0,
        i % 2 === 0 ? 'pine' : 'oak',
        1.05
      )
    }

    const boatSpots: Array<[number, number]> = [
      [82, -16],
      [88, 12],
      [78, 28],
      [84, 46],
      [75, -38],
    ]
    boatSpots.forEach(([bx, bz], i) => {
      const bg = new THREE.Group()
      bg.position.set(bx, -0.32, bz)
      makeBox(2.0, 0.44, 0.85, toonMat(0xf8f3ea), 0, 0.14, 0, { parent: bg, cast: false, outline: 0.015 })
      makeBox(0.1, 2.1, 0.1, toonMat(0x8e5f3b), 0, 1.18, 0, { parent: bg, cast: false })
      const sail = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.85, 3), toonMat(i % 2 === 0 ? 0xffffff : 0xffe9b6))
      sail.position.set(0.18, 1.35, 0)
      sail.rotation.y = Math.PI / 4
      bg.add(sail)
      this.group.add(bg)
      this.sailboats.push({ group: bg, baseX: bx, baseZ: bz, phase: i * 1.7 })
    })

    // 6. 西部拼布梯田农田 & 乡野红顶农舍（延展覆盖整个西侧与西南角 X ∈ [-115, -86], Z ∈ [-36, +90] 彻底告别空旷！）
    const farmCols = [0xb6cf7a, 0x9ec46a, 0xd8d47e, 0x8bb862, 0xc7d67a]
    for (let r = -1; r < 14; r++) {
      for (let c = 0; c < 4; c++) {
        const fx = -111.5 + c * 7.6
        const fz = -28 + r * 8.4
        // 避开风车、谷仓、灌溉池塘与西山脚
        if (fx > -88 && (fz < -32 || fz > 46)) continue
        makeBox(7.0, 0.16, 7.6, toonMat(farmCols[((r + 4) * 4 + c) % farmCols.length]), fx, 0.05, fz, {
          parent: this.group,
          cast: false,
        })
      }
    }
    // 乡野红顶农舍群（含西南角新增农舍与果树）
    for (const [fx, fz, treeDx] of [
      [-96, 12, 2.6],
      [-89, 18, 2.6],
      [-102, 34, -2.6],
      [-104, 68, 2.6],
      [-92, 82, -2.6],
    ] as const) {
      makeBox(3.4, 2.2, 2.8, toonMat(0xf6ead6), fx, 1.1, fz, { parent: this.group, outline: 0.018 })
      const r = new THREE.Mesh(new THREE.ConeGeometry(2.7, 1.3, 4), toonMat(0xc95e42))
      r.position.set(fx, 2.85, fz)
      r.rotation.y = Math.PI / 4
      this.group.add(r)
      const rSnow = new THREE.Mesh(new THREE.ConeGeometry(2.55, 1.2, 4), toonMat(0xf4f9ff))
      rSnow.position.set(fx, 2.94, fz)
      rSnow.rotation.y = Math.PI / 4
      this.snowGroundOverlay.add(rSnow)
      addStylizedTree(this.group, fx + treeDx, 0.06, fz + 1.1, 'oak', 0.95)
    }

    // 7. Sculpted Multi-Tier Mountain Ridges with Carved Valley Gorge & Continuous South Range!
    // A. North Mountain Ridge (北山脊) — Split around X in [-41, -29] to carve a REAL scenic U-shaped gorge for 量汶谷!
    // West North Cliff (west flank of 量汶谷)
    this.addSculptedRidge(
      [[-76, -45.5], [-42.5, -45.5], [-41.5, -56], [-43, -74], [-76, -74]],
      7.6,
      4,
      true
    )
    // Back Gorge Headwall connecting both flanks high behind the waterfall (Z <= -57.5)
    this.addSculptedRidge(
      [[-46, -57.5], [-24, -57.5], [-24, -74], [-46, -74]],
      8.0,
      4,
      true
    )
    // East Main North Ridge (量汶峰, 梁庙 & 念远廊)
    this.addSculptedRidge(
      [[-28.5, -45.5], [14, -45], [56, -47], [52, -74], [-28.5, -74]],
      7.8,
      4,
      true
    )
    // 量汶峰专属主峰台地：稳稳托起量汶峰观景台 (-19, -59) 与半山念远廊 (-14, -53) 消除山顶地标悬空！
    this.addSculptedRidge(
      [[-27.5, -47.5], [-4.5, -47.5], [-4.5, -70.5], [-27.5, -70.5]],
      7.8,
      4,
      true
    )
    // Winding Stone Mountain Stairway climbing East Main Ridge (每级台阶实时贴合山坡高度，零悬空！)
    for (let st = 0; st < 16; st++) {
      const t = st / 15
      const sx = -26.5 + t * 8.5 + Math.sin(t * Math.PI * 2) * 1.4
      const sz = -42.5 - t * 14.0
      const surf = this.sampleRidgeSurface(sx, sz, 0.2)
      const sy = surf.onRidge ? surf.centerY + 0.08 : 0.18
      makeBox(1.8, 0.45, 1.2, toonMat(0xd4c6b2), sx, sy, sz, { parent: this.group, cast: false })
    }

    // B. West Mountain Ridge (西山 — strictly X <= -69)
    this.addSculptedRidge(
      [[-80, -40], [-69, -32], [-69, 44], [-80, 52], [-84, 34], [-84, -30]],
      6.0,
      4,
      true
    )

    // C. ONE CONTINUOUS SWEEPING 南山脊 MOUNTAIN RANGE (X = -68 .. +54, Z = 35.8 .. 50.4)!
    // Zero slicing by roads — instead, ONLY TWO authentic arched mountain tunnels pierce cleanly beneath it at X=-14 and X=+36!
    this.addSculptedRidge(
      [
        [-68, 36.4], [-48, 35.6], [-24, 36.2], [-2, 35.5], [22, 36.2], [44, 36.5], [54, 38.2],
        [53, 49.4], [38, 50.4], [14, 50.0], [-10, 50.5], [-34, 49.8], [-58, 50.4], [-68, 49.0],
      ],
      5.2,
      3,
      true
    )
    // Higher sculpted sub-peaks crowning the continuous South Mountain Range (completely above the tunnel roofs!)
    this.addSculptedRidge(
      [[-58, 38.0], [-22, 37.6], [-22, 48.2], [-58, 48.6]],
      6.8,
      3,
      true
    )
    this.addSculptedRidge(
      [[-8, 37.8], [28, 38.0], [28, 48.4], [-8, 48.6]],
      6.5,
      3,
      true
    )
    // Cozy hilltop sea-view bench on the eastern coastal shoulder of 南山脊（射线贴地，彻底杜绝浮空！）
    const benchSurf = this.sampleRidgeSurface(44.5, 43.2, 0.45)
    modelLib.mount(this.group, 'vox:bench', {
      x: 44.5,
      y: benchSurf.onRidge ? benchSurf.minFootY : 0.1,
      z: 43.2,
      rotY: Math.PI / 2,
      scale: 0.72,
    })

    // District overview floating markers
    this.landmarkAnchors = DISTRICT_PINS.map((d) => ({
      id: d.id,
      name: d.name,
      kind: 'district' as const,
      pos: new THREE.Vector3(d.x, d.y, d.z),
    }))
  }

  /**
   * 待主城山体与外围山脊全部建好后，统一使用 Raycaster 贴地种植全山林木（松/枫/橡/银杏，100% 零浮空）。
   */
  private populateMountainForests(): void {
    const ridgeForest: Array<[number, number, 'pine' | 'oak' | 'maple' | 'ginkgo']> = [
      // 北山脊西崖 & 瀑布后崖壁
      [-64, -59, 'pine'], [-56, -55, 'maple'], [-49, -62, 'pine'], [-47, -51, 'oak'],
      [-60, -50, 'pine'], [-38, -64, 'pine'], [-31, -63, 'maple'],
      // 北山脊主峰（量汶峰 / 梁庙 / 东坡）
      [-24, -63, 'maple'], [-23, -53, 'oak'], [2, -60, 'pine'],
      [8, -57, 'maple'], [16, -61, 'pine'], [24, -58, 'oak'], [32, -60, 'maple'],
      [40, -57, 'pine'], [46, -61, 'oak'],
      [-4, -50, 'pine'], [10, -50, 'oak'], [22, -51, 'maple'], [35, -51, 'pine'],
      [-60, -47, 'pine'], [18, -46.5, 'oak'], [42, -47.5, 'pine'],
      // 西山主脊
      [-76, -28, 'pine'], [-75, -18, 'maple'], [-77, -8, 'oak'], [-75, 2, 'pine'],
      [-76, 12, 'maple'], [-75, 22, 'oak'], [-77, 32, 'pine'], [-75, 41, 'maple'],
      // 连绵南山脊（含双隧道山顶与东西两翼）
      [-62, 42, 'pine'], [-55, 41, 'pine'], [-49, 45, 'oak'], [-44, 40, 'maple'],
      [-39, 45, 'pine'], [-33, 41, 'ginkgo'], [-28, 45, 'maple'], [-25, 41, 'pine'],
      [-17, 43, 'pine'], [-12, 42, 'maple'],
      [-5, 41, 'pine'], [0, 45, 'maple'], [5, 40, 'oak'], [10, 45, 'ginkgo'],
      [15, 41, 'pine'], [20, 45, 'maple'], [24, 41, 'oak'],
      [32, 42, 'pine'], [38, 43, 'oak'],
      [43, 40, 'maple'], [49, 46, 'pine'], [45, 46, 'oak'],
    ]
    for (const [tx, tz, variant] of ridgeForest) {
      this.placeMountainTree(tx, tz, variant, 1.15)
    }
  }

  private buildGrandRoadAndTransitGrid(): void {
    const asphalt = toonMat(0x525a6a)
    const walkMat = new THREE.MeshToonMaterial({
      map: makeTileTex('#d9cebc', '#c2b5a0', 4, [32, 2]),
      gradientMap: toonMat(0xffffff).gradientMap,
    })

    // 1. Horizontal Avenues
    for (const hr of H_ROADS) {
      const len = hr.maxX - hr.minX
      const cx = (hr.minX + hr.maxX) / 2
      makeBox(len, 0.08, 5.4, walkMat, cx, 0.04, hr.z, { parent: this.group, cast: false })
      makeBox(len, 0.1, 3.4, asphalt, cx, 0.06, hr.z, { parent: this.group, cast: false })
      // Crisp dashed lane dividers (skip intersections cleanly!)
      for (let x = hr.minX + 2; x <= hr.maxX - 2; x += 3.6) {
        if (V_ROADS.some((vr) => Math.abs(x - vr.x) < 3.4)) continue
        makeBox(1.5, 0.02, 0.15, new THREE.MeshBasicMaterial({ color: 0xf4ecd8 }), x, 0.115, hr.z, {
          parent: this.group,
          cast: false,
        })
      }
    }

    // 2. Vertical Streets
    for (const vr of V_ROADS) {
      const len = vr.maxZ - vr.minZ
      const cz = (vr.minZ + vr.maxZ) / 2
      makeBox(5.4, 0.08, len, walkMat, vr.x, 0.04, cz, { parent: this.group, cast: false })
      makeBox(3.4, 0.1, len, asphalt, vr.x, 0.06, cz, { parent: this.group, cast: false })
      for (let z = vr.minZ + 2; z <= vr.maxZ - 2; z += 3.6) {
        if (z > 34.5 && z < 51.5) continue
        if (H_ROADS.some((hr) => Math.abs(z - hr.z) < 3.4)) continue
        makeBox(0.15, 0.02, 1.5, new THREE.MeshBasicMaterial({ color: 0xf4ecd8 }), vr.x, 0.115, z, {
          parent: this.group,
          cast: false,
        })
      }
    }

    // 3. Zebra Crosswalks at core intersections (skip endpoints that don't actually intersect!)
    for (const vr of V_ROADS) {
      for (const hr of H_ROADS) {
        if (vr.x < hr.minX || vr.x > hr.maxX || hr.z < vr.minZ || hr.z > vr.maxZ) continue
        for (let k = -2; k <= 2; k++) {
          if (hr.z + 2.8 <= vr.maxZ) {
            makeBox(0.24, 0.02, 2.2, new THREE.MeshBasicMaterial({ color: 0xf6f2e6 }), vr.x + k * 0.52, 0.12, hr.z + 2.8, {
              parent: this.group,
              cast: false,
            })
          }
          if (vr.x - 2.8 >= hr.minX) {
            makeBox(2.2, 0.02, 0.24, new THREE.MeshBasicMaterial({ color: 0xf6f2e6 }), vr.x - 2.8, 0.12, hr.z + k * 0.52, {
              parent: this.group,
              cast: false,
            })
          }
        }
      }
    }

    // 3b. TWO Authentic Arched Mountain Tunnel Portals piercing the continuous 南山脊 (X = -14 West Tunnel & X = +36 East Tunnel!)
    this.buildMountainTunnelPortals(-14, '南山隧道 · 地铁1号线', '#32388c')
    this.buildMountainTunnelPortals(36, '海滨穿山隧道', '#24526e')

    // 4. Route 37 Orange Bus Express Line along 海湾中大道 (Z = +12)
    makeBox(112, 0.03, 0.36, new THREE.MeshBasicMaterial({ color: 0xf48c36 }), -4, 0.12, 12, {
      parent: this.group,
      cast: false,
    })

    // 5. Metro Line 1 Purple-Blue Elevated Track gliding down into the West Mountain Tunnel at X = -14!
    const metroPts = [
      new THREE.Vector3(-56, 2.6, 10.6),
      new THREE.Vector3(-14, 2.6, 10.6),
      new THREE.Vector3(-14, 2.5, 25.0),
      new THREE.Vector3(-14, 1.45, 34.5), // Descends neatly into the north tunnel portal!
      new THREE.Vector3(-14, 1.45, 51.5), // Runs cleanly inside the mountain tunnel!
      new THREE.Vector3(-14, 2.4, 54.0),  // Emerges cleanly at University Town Station!
      new THREE.Vector3(-8, 2.4, 54.0),
    ]
    this.metroCurve = new THREE.CatmullRomCurve3(metroPts, false, 'catmullrom', 0.12)
    const railPts = this.metroCurve.getPoints(78)
    for (let i = 0; i < railPts.length - 1; i++) {
      const a = railPts[i]
      const b = railPts[i + 1]
      const mid = a.clone().lerp(b, 0.5)
      // Don't draw protruding external viaduct inside solid mountain tunnel interior (Z in [36.2, 49.8])
      if (mid.z > 36.2 && mid.z < 49.8) continue
      const seg = makeBox(1.15, 0.32, a.distanceTo(b) + 0.08, toonMat(0x5c64cc), mid.x, mid.y, mid.z, {
        parent: this.group,
        cast: true,
      })
      seg.lookAt(b.x, mid.y, b.z)
      if (i % 7 === 3 && mid.y > 2.0) {
        makeBox(0.55, mid.y - 0.1, 0.55, toonMat(0x8892a2), mid.x, (mid.y - 0.1) / 2, mid.z, { parent: this.group })
      }
    }

    // Sleek 3-car Elevated Metro Line 1 Train
    this.trainMesh = new THREE.Group()
    makeBox(0.95, 0.82, 4.4, toonMat(0x747be6), 0, 0.55, 0, { parent: this.trainMesh, outline: 0.016 })
    makeBox(1.0, 0.3, 4.0, new THREE.MeshBasicMaterial({ color: 0xfff2cc }), 0, 0.65, 0, { parent: this.trainMesh, cast: false })
    this.group.add(this.trainMesh)
  }

  /**
   * Builds concrete arched Mountain Tunnel Portals on BOTH North (Z=35.4) and South (Z=50.6) slopes of 南山脊!
   * Traffic & Metro Line 1 pass smoothly right into the dark tunnel mouth and emerge on the other side!
   */
  private buildMountainTunnelPortals(tunnelX: number, label: string, signBg: string): void {
    const concrete = toonMat(0xb8c0ca)
    const darkStone = toonMat(0x7e8794)
    const mouthVoid = new THREE.MeshBasicMaterial({ color: 0x10141f })
    const signTex = makeShopSignTex(label, signBg, '#ffe082', '#ffffff')

    const portals: Array<{ z: number; faceSign: number }> = [
      { z: 35.5, faceSign: -1 }, // North slope portal facing -Z (toward Old Town)
      { z: 50.6, faceSign: 1 },  // South slope portal facing +Z (toward University Town)
    ]

    for (const p of portals) {
      const pg = new THREE.Group()
      pg.position.set(tunnelX, 0.06, p.z)
      if (p.faceSign < 0) pg.rotation.y = Math.PI

      // Left & right thick concrete portal piers + wing retaining walls
      makeBox(1.25, 4.35, 2.2, concrete, -2.55, 2.18, 0, { parent: pg, outline: 0.018 })
      makeBox(1.25, 4.35, 2.2, concrete, 2.55, 2.18, 0, { parent: pg, outline: 0.018 })
      // Sloped stone wing walls anchoring cleanly into the green mountain flank
      makeBox(1.4, 2.6, 1.3, darkStone, -3.65, 1.3, -0.3, { parent: pg })
      makeBox(1.4, 2.6, 1.3, darkStone, 3.65, 1.3, -0.3, { parent: pg })
      // Heavy concrete lintel beam & top parapet cap
      makeBox(6.4, 1.35, 2.4, concrete, 0, 3.85, 0, { parent: pg, outline: 0.018 })
      makeBox(6.7, 0.34, 2.65, darkStone, 0, 4.65, 0, { parent: pg })
      // 隧道门楼顶部积雪层
      makeBox(6.45, 0.12, 2.45, toonMat(0xf4f9ff), tunnelX, 4.92, p.z, {
        parent: this.snowGroundOverlay,
        cast: false,
      })
      // Rounded arch corners framing the tunnel bore
      makeBox(0.75, 0.75, 2.25, concrete, -1.72, 2.95, 0, { parent: pg }).rotation.z = Math.PI / 4
      makeBox(0.75, 0.75, 2.25, concrete, 1.72, 2.95, 0, { parent: pg }).rotation.z = Math.PI / 4
      // Deep dark tunnel void opening so road & vehicles visibly disappear inside the mountain!
      makeBox(3.9, 3.2, 0.25, mouthVoid, 0, 1.6, 0.75, { parent: pg, cast: false })
      // Crisp overhead Tunnel Name Signboard + Warm Amber Tunnel Safety Lights!
      makeBox(4.0, 0.68, 0.16, new THREE.MeshBasicMaterial({ map: signTex }), 0, 3.92, 1.24, {
        parent: pg,
        cast: false,
      })
      for (const lx of [-2.4, 2.4]) {
        makeBox(0.32, 0.22, 0.22, new THREE.MeshBasicMaterial({ color: 0xffd26a }), lx, 3.25, 1.18, {
          parent: pg,
          cast: false,
        })
        const spr = makeGlowSprite(0xffcb66, 2.1, lx, 3.25, 1.45, 0.42, pg)
        this.lampItems.push({ sprite: spr, base: 0 })
      }
      this.group.add(pg)
    }
  }

  private buildBlockPlazasAndFillers(): void {
    // 1. Full 19-Block Cohesive Urban Fabric (zoned hardscaping, seamless doorstep aprons,
    //    inter-building gap walls/hedges/flowers/props, overhead fairy lights, parking lots & pocket gardens!)
    buildUrbanFabric(this.group, this.lampItems, this.snowGroundOverlay)

    // Central Old Town Plaza Fountain & Street Clock!
    modelLib.mount(this.group, 'vox:fountain', { x: -1.0, y: 0.07, z: -21.8, scale: 0.85 })
    modelLib.mount(this.group, 'vox:street-clock', { x: -1.0, y: 0.07, z: 22.0, scale: 0.72 })

    // 2. Mount ALL 33 Urban Background Filler Buildings (measure exact loaded roof height before mounting roof props!)
    for (const f of FILLER_BUILDINGS) {
      const fScale = f.scale ?? 1
      modelLib.mount(this.group, f.model, {
        x: f.x,
        y: 0.08,
        z: f.z,
        rotY: f.rotY,
        scale: fScale,
        tint: f.tint,
        onReady: f.roofProp
          ? (clone, holder) => {
              holder.updateMatrixWorld(true)
              const worldBox = new THREE.Box3().setFromObject(clone)
              const roofY = worldBox.isEmpty() ? 1.4 : (worldBox.max.y - holder.position.y) / fScale - 0.02
              const propScale = Math.min(0.42, 0.55 / Math.max(1, fScale))
              modelLib.mount(holder, f.roofProp!, { x: 0.15, y: roofY, z: -0.05, scale: propScale })
            }
          : undefined,
      })
    }

    // 3. 城区街区庭院树木：严格区分“纯绿草坪/花坛绿岛”与“硬质铺装广场石砌树池”，彻底消除裸树插地板！
    const blockTrees: Array<{
      x: number
      y: number
      z: number
      variant: 'oak' | 'pine' | 'maple' | 'ginkgo' | 'plum'
      planter?: boolean
    }> = [
      // 住宅区（精准避开十字石板步道与凉亭/喷泉，种在步道旁纯绿草坪带内！）
      { x: -56.2, y: 0.06, z: -19.8, variant: 'pine' },
      { x: -45.2, y: 0.06, z: -19.8, variant: 'oak' },
      { x: -55.6, y: 0.06, z: 3.1, variant: 'oak' },
      { x: -46.2, y: 0.06, z: 3.1, variant: 'plum' },
      { x: -54.4, y: 0.06, z: 23.8, variant: 'pine' },
      { x: -47.2, y: 0.06, z: 23.8, variant: 'oak' },
      // 北山生活街区 N2（种在中央步道南北两侧纯绿草坪角，避开矮灌木与石板路）
      { x: -34.2, y: 0.06, z: -23.6, variant: 'maple' },
      { x: -18.0, y: 0.06, z: -23.6, variant: 'maple' },
      { x: -34.2, y: 0.06, z: -20.2, variant: 'oak' },
      // 住宅区 M2（种在中央步道南侧纯绿草坪带内，错开暖潮洗浴与拾力健身）
      { x: -28.4, y: 0.06, z: 3.1, variant: 'oak' },
      { x: -21.2, y: 0.06, z: 3.1, variant: 'maple' },
      // 老城区全硬化广场（统一配正规石砌树池，避让中央红砖步行道、喷泉与停车场）
      { x: -8.6, y: 0.06, z: -20.2, variant: 'oak', planter: true },
      { x: -5.0, y: 0.06, z: -23.6, variant: 'maple', planter: true },
      { x: -6.2, y: 0.06, z: 2.6, variant: 'maple', planter: true },
      { x: 5.2, y: 0.06, z: -0.6, variant: 'oak', planter: true },
      { x: -25.0, y: 0.06, z: 23.8, variant: 'maple', planter: true },
      { x: 4.2, y: 0.06, z: 23.6, variant: 'oak', planter: true },
      { x: -4.4, y: 0.06, z: 20.4, variant: 'maple', planter: true },
      // 海滨区 N4 / N5 / S4 / S5：稳立于中央抬高绿色花坛绿岛顶面 (y=0.19)
      { x: 21.0, y: 0.19, z: -22.0, variant: 'oak' },
      { x: 28.5, y: 0.19, z: -22.0, variant: 'oak' },
      { x: 46.0, y: 0.19, z: -22.0, variant: 'oak' },
      { x: 19.5, y: 0.19, z: 22.0, variant: 'oak' },
      { x: 29.5, y: 0.19, z: 22.0, variant: 'oak' },
      { x: 46.0, y: 0.19, z: 22.0, variant: 'oak' },
      // 海滨区 M4 / M5 停车场两侧石材广场：配正规石砌树池
      { x: 17.0, y: 0.06, z: 1.0, variant: 'oak', planter: true },
      { x: 31.2, y: 0.06, z: 1.0, variant: 'oak', planter: true },
      { x: 40.4, y: 0.06, z: 1.0, variant: 'oak', planter: true },
      { x: 51.4, y: 0.06, z: 1.0, variant: 'oak', planter: true },
      // 大学城 C1 美食广场：配正规石砌树池且避让中央步行道
      { x: -52.2, y: 0.06, z: 62.5, variant: 'ginkgo', planter: true },
      { x: -45.4, y: 0.06, z: 65.5, variant: 'ginkgo', planter: true },
      // 大学城 C2 / C3 校园绿草庭院 & 教学楼南草坪：种在纯绿草坪内！
      { x: -29.2, y: 0.06, z: 62.0, variant: 'ginkgo' },
      { x: -21.2, y: 0.06, z: 62.0, variant: 'ginkgo' },
      { x: -6.2, y: 0.06, z: 62.0, variant: 'ginkgo' },
      { x: 4.6, y: 0.06, z: 62.0, variant: 'plum' },
      { x: -40.0, y: 0.06, z: 81.5, variant: 'ginkgo' },
      { x: -18.0, y: 0.06, z: 81.5, variant: 'ginkgo' },
      { x: 4.0, y: 0.06, z: 81.5, variant: 'ginkgo' },
    ]
    blockTrees.forEach((bt, idx) => {
      addStylizedTree(this.group, bt.x, bt.y, bt.z, bt.variant, 0.9, bt.planter ? { planter: true } : undefined)
      // 为所有草坪与绿岛树脚点缀一簇缤纷野花或青草，让树下层次更丰富（严格落在草地/绿岛上，绝不溢到地板！）
      if (!bt.planter) {
        const isIsland = bt.y > 0.12
        const ox = idx % 2 === 0 ? 0.72 : -0.72
        const oz = isIsland ? 0 : idx % 3 === 0 ? 0.32 : -0.32
        if (idx % 2 === 0) {
          addFlowerPatch(
            this.group,
            bt.x + ox,
            bt.y,
            bt.z + oz,
            bt.z > 50 ? 'sakura' : bt.x > 14 ? 'coastal' : 'spring',
            idx + 9,
            0.78
          )
        } else {
          addGrassTuftCluster(this.group, bt.x + ox, bt.y, bt.z + oz, idx + 5)
        }
      }
    })

    // Coastal Beach Umbrellas & Scenic Rocks along the East Golden Beach
    for (const [ux, uz, key] of [
      [60.5, -4, 'ken:parasol-a'],
      [61.5, 14, 'ken:parasol-b'],
      [61.0, 32, 'ken:parasol-a'],
      [60.5, -24, 'ken:parasol-b'],
    ] as const) {
      modelLib.mount(this.group, key, { x: ux, y: -0.08, z: uz, scale: 3.8 })
    }
  }

  private buildStreetFurnitureAndTraffic(): void {
    // 1. Real Voxel Traffic Light Arms at Major Intersections!
    // traffic_light_arm.glb 在 scale=0.62 居中后：立柱中心位于局部 x=-1.21m，悬臂向 +X 延伸至 +1.40m（跨度 2.61m），灯面朝 +Z。
    // 路口柏油半宽 1.7m、人行道转角位于 (ix ± 2.30, iz ± 2.30)：
    // - SW 转角 + rotY=0：立柱在 (ix-2.30, iz+2.30) -> origin=(ix-1.09, iz+2.30)，悬臂自西向东正跨南北车道，灯面朝南迎向北行车流；
    // - SE 转角 + rotY=+PI/2：立柱在 (ix+2.30, iz+2.30) -> origin=(ix+2.30, iz+1.09)，悬臂自南向北正跨东西车道（在 (-14,12) 避开地铁1号线高架）。
    const POLE_OFFSET = 1.21
    const CURB = 2.3
    const swOverVertical = (ix: number, iz: number): [number, number, number] => [
      ix - CURB + POLE_OFFSET,
      iz + CURB,
      0,
    ]
    const seOverHorizontal = (ix: number, iz: number): [number, number, number] => [
      ix + CURB,
      iz + CURB - POLE_OFFSET,
      Math.PI / 2,
    ]
    const trafficCorners: Array<[number, number, number]> = [
      // 枫岭北街 (Z = -10) 沿线 4 处主路口
      swOverVertical(-38, -10),
      swOverVertical(-14, -10),
      swOverVertical(12, -10),
      swOverVertical(36, -10),
      // 海湾中大道 (Z = +12) 沿线 4 处主路口（(-14,12) 用东南角横跨大道以避开地铁1号线高架）
      swOverVertical(-38, 12),
      seOverHorizontal(-14, 12),
      swOverVertical(12, 12),
      swOverVertical(36, 12),
      // 大学城大道 (Z = +54) 沿线 2 处主路口
      swOverVertical(-14, 54),
      swOverVertical(12, 54),
    ]
    for (const [tx, tz, rot] of trafficCorners) {
      modelLib.mount(this.group, 'vox:traffic-arm', { x: tx, y: 0.08, z: tz, rotY: rot, scale: 0.62 })
    }

    // 2. Real Voxel Streetlamps with Warm Nighttime Glow Sprites & Selective PointLights!
    const lampSpots: Array<[number, number, number]> = []
    for (const hr of H_ROADS.slice(0, 5)) {
      for (const lx of [-58, -44, -30, -20, -6, 6, 20, 30, 44, 52]) {
        lampSpots.push([lx, hr.z - 2.45, 0])
      }
    }
    lampSpots.forEach(([lx, lz, rot], idx) => {
      modelLib.mount(this.group, 'vox:lamp', { x: lx, y: 0.08, z: lz, rotY: rot, scale: 0.62, castShadow: false })
      const spr = makeGlowSprite(0xffd88a, 1.9, lx, 3.05, lz, 0.36, this.group)
      let pt: THREE.PointLight | undefined
      // Keep real GPU PointLights selective (~10 lights) for crisp 60fps performance!
      if (idx % 5 === 0) {
        pt = new THREE.PointLight(0xffcb77, 4.2, 19, 1.45)
        pt.position.set(lx, 3.0, lz)
        this.group.add(pt)
      }
      this.lampItems.push({ light: pt, sprite: spr, base: pt ? 4.2 : 0 })
    })

    // 3. Real Voxel Sidewalk Props (Benches, Phone Booths, Mailboxes, Hydrants, Tree Planters!)
    const sidewalkProps: Array<[ModelKey, number, number, number]> = [
      ['vox:phone-booth', -22.2, -12.6, 0],
      ['vox:mailbox', -28.0, -12.6, 0],
      ['vox:hydrant', -16.8, -12.5, 0],
      ['vox:bench', -4.0, -12.6, 0],
      ['vox:tree-planter', 3.5, -12.6, 0],
      ['vox:phone-booth', 16.5, 9.4, 0],
      ['vox:bench-modern', 24.5, 9.4, 0],
      ['vox:mailbox', 48.0, 9.4, 0],
      ['vox:hydrant', 38.6, 9.4, 0],
      ['vox:tree-planter', -33.0, 9.4, 0],
      ['vox:tree-planter', -21.0, 9.4, 0],
      ['vox:bench', -26.5, 29.4, 0],
      ['vox:trash-bin', -16.5, 29.4, 0],
      ['vox:bench-modern', 24.0, 29.4, 0],
      ['vox:tree-planter', -3.0, 56.6, Math.PI],
      ['vox:bench', -18.5, 56.6, Math.PI],
      ['vox:mailbox', -34.5, 56.6, Math.PI],
      ['vox:hydrant', 15.5, 56.6, Math.PI],
    ]
    for (const [key, px, pz, rot] of sidewalkProps) {
      modelLib.mount(this.group, key, { x: px, y: 0.08, z: pz, rotY: rot })
    }

    // 4. Multi-Route Animated Real Voxel Traffic (15 Vehicles Cruising All Major Avenues & Streets!)
    const trafficPlan: Array<{
      model: ModelKey
      axis: 'h' | 'v'
      road: number
      min: number
      max: number
      speed: number
      phase: number
      dir: 1 | -1
      scale?: number
    }> = [
      // Route 37 Bus & Taxis on Central Grand Ave (Z = +12)
      { model: 'veh:bus', axis: 'h', road: 12, min: -60, max: 54, speed: 5.2, phase: 0.1, dir: 1, scale: 0.56 },
      { model: 'veh:taxi', axis: 'h', road: 12, min: -60, max: 54, speed: 7.4, phase: 0.48, dir: -1 },
      { model: 'veh:sedan-blue', axis: 'h', road: 12, min: -60, max: 54, speed: 6.5, phase: 0.78, dir: 1 },
      // Maple Ave (Z = -10)
      { model: 'veh:coupe-orange', axis: 'h', road: -10, min: -60, max: 54, speed: 6.8, phase: 0.22, dir: 1 },
      { model: 'veh:suv-white', axis: 'h', road: -10, min: -60, max: 54, speed: 6.1, phase: 0.65, dir: -1 },
      // North Foothill Ring (Z = -34)
      { model: 'veh:hatch-green', axis: 'h', road: -34, min: -60, max: 54, speed: 5.8, phase: 0.35, dir: 1 },
      { model: 'veh:van', axis: 'h', road: -34, min: -60, max: 54, speed: 5.5, phase: 0.85, dir: -1 },
      // Old Town South Ave (Z = +32)
      { model: 'veh:sedan-red', axis: 'h', road: 32, min: -60, max: 54, speed: 6.2, phase: 0.15, dir: -1 },
      { model: 'veh:delivery-bike', axis: 'h', road: 32, min: -60, max: 54, speed: 4.8, phase: 0.55, dir: 1, scale: 0.72 },
      // University Town Grand Boulevard (Z = +54)
      { model: 'veh:bus', axis: 'h', road: 54, min: -60, max: 54, speed: 5.0, phase: 0.3, dir: -1, scale: 0.54 },
      { model: 'veh:hatch-yellow', axis: 'h', road: 54, min: -60, max: 54, speed: 6.6, phase: 0.72, dir: 1 },
      // Vertical Streets: north-only segments stay cleanly north of South Ridge; Tunnel routes pass straight through!
      { model: 'veh:police', axis: 'v', road: -38, min: -32, max: 30, speed: 6.4, phase: 0.2, dir: 1 },
      { model: 'veh:taxi', axis: 'v', road: 12, min: -32, max: 30, speed: 6.0, phase: 0.5, dir: -1 },
      { model: 'veh:sports', axis: 'v', road: 56, min: -32, max: 30, speed: 7.4, phase: 0.4, dir: -1 },
      // Tunnel Traffic piercing right through the West & East Mountain Tunnels!
      { model: 'veh:sedan-silver', axis: 'v', road: -14, min: -32, max: 72, speed: 6.2, phase: 0.18, dir: 1 },
      { model: 'veh:suv-navy', axis: 'v', road: 36, min: -32, max: 72, speed: 6.0, phase: 0.78, dir: -1 },
    ]

    for (const tc of trafficPlan) {
      const holder = new THREE.Group()
      modelLib.mount(holder, tc.model, { scale: tc.scale })
      // Right-hand driving lane offset = ±0.88m from road centerline
      const laneOffset = tc.axis === 'h' ? (tc.dir > 0 ? 0.88 : -0.88) : (tc.dir > 0 ? -0.88 : 0.88)
      const laneCoord = tc.road + laneOffset
      holder.position.y = 0.12
      if (tc.axis === 'h') {
        holder.rotation.y = tc.dir > 0 ? Math.PI / 2 : -Math.PI / 2
      } else {
        holder.rotation.y = tc.dir > 0 ? 0 : Math.PI
      }
      this.group.add(holder)
      this.trafficCars.push({
        group: holder,
        axis: tc.axis,
        laneCoord,
        minPos: tc.min,
        maxPos: tc.max,
        speed: tc.speed,
        phase: tc.phase,
        dir: tc.dir,
      })
    }
  }

  private buildBuildingsFromPlaces(places: PlaceData[]): void {
    const list = places.length > 0 ? places : []
    const hash = list.map((p) => `${p.id}:${p.isOpen ? 1 : 0}`).join('|')
    if (hash === this.lastPlacesHash && this.placed.length > 0) return
    this.lastPlacesHash = hash

    modelLib.unregisterSnowCapsUnder(this.buildingsGroup)
    while (this.buildingsGroup.children.length > 0) {
      this.buildingsGroup.remove(this.buildingsGroup.children[0])
    }
    this.placed = []

    const byId = new Map<string, PlaceData>()
    for (const p of list) byId.set(p.id, p)

    for (const [id, lot] of Object.entries(PLACE_LOTS)) {
      const p: PlaceData = byId.get(id) || {
        id,
        name: lot.fallbackName,
        region: lot.region,
        regionName: lot.region,
        tags: '',
        category: 'shop',
        openRange: null,
        walkMin: null,
        isOpen: true,
        learnedCoord: null,
        raw: '',
      }
      const isSummit = lot.style === 'peak' || lot.style === 'temple' || lot.style === 'corridor'
      const groundY = isSummit ? this.sampleRidgeSurface(lot.x, lot.z, 1.1).minFootY - 0.04 : undefined
      const built = buildPlaceBuilding(p, lot, groundY)
      built.info.snowRoof.visible = this.snowVisible
      this.buildingsGroup.add(built.mesh)
      this.placed.push(built.info)
    }
  }

  private ensureAmbientWalkers(bank: SpriteBank): void {
    if (this.ambientActors.length > 0) {
      for (const a of this.ambientActors) a.refreshTextures(bank)
      return
    }
    // 18 lively ambient pedestrians strictly strolling along avenue sidewalks!
    const lanes = [
      { minX: -58, maxX: 50, minZ: -31.8, maxZ: -31.2 },
      { minX: -58, maxX: 50, minZ: -12.6, maxZ: -12.0 },
      { minX: -58, maxX: 50, minZ: -7.8, maxZ: -7.2 },
      { minX: -58, maxX: 50, minZ: 9.4, maxZ: 10.0 },
      { minX: -58, maxX: 50, minZ: 14.2, maxZ: 14.8 },
      { minX: -58, maxX: 50, minZ: 29.4, maxZ: 30.0 },
      { minX: -58, maxX: 34, minZ: 56.2, maxZ: 56.8 },
    ]
    for (let i = 0; i < 18; i++) {
      const lane = lanes[i % lanes.length]
      const actor = new PaperActor(bank, {
        id: `ambient-${i}`,
        label: '',
        variant: 'other',
        isAmbient: true,
        height: 1.55,
        position: new THREE.Vector3(
          lane.minX + Math.random() * (lane.maxX - lane.minX),
          0.12,
          (lane.minZ + lane.maxZ) / 2
        ),
        bounds: lane,
      })
      this.ambientActors.push(actor)
      this.ambientGroup.add(actor.group)
    }
  }

  setShowAmbient(show: boolean): void {
    this.showAmbient = show
    this.ambientGroup.visible = show
  }

  setSnowVisible(show: boolean): void {
    this.snowVisible = show
    this.snowGroundOverlay.visible = show
    modelLib.setSnowVisible(show)
    for (const b of this.placed) {
      b.snowRoof.visible = show
    }
  }

  getSelfWorldPosition(): THREE.Vector3 {
    return this.selfFocusPos.clone()
  }

  isTraveling(): boolean {
    return Boolean(this.activeTravel && !this.activeTravel.finished)
  }

  /** 启动一段真实路网出行动画（用于实时在途、换地点平滑过渡、或本地一键预览演示） */
  private launchTravel(params: {
    id: string
    fromId: string
    toId: string
    toName: string
    mode: TravelMode
    line?: string | null
    nextStop?: string | null
    isDemo: boolean
    startAtMs?: number
    arriveAtMs?: number
    durationSec?: number
  }): void {
    const segments = buildTravelRoute(params.fromId, params.toId, params.mode, this.metroCurve, (x, z) =>
      this.sampleRidgeSurface(x, z, 0.3).centerY
    )
    const totalLength = segments.reduce((s, seg) => s + seg.length, 0)
    if (totalLength < 0.8) {
      this.activeTravel = null
      this.playerVehicle.hide()
      return
    }
    const meta = TRAVEL_MODE_META[params.mode]
    const autoDur = Math.max(6.5, Math.min(20, totalLength / (5.8 * meta.speedMul)))
    this.activeTravel = {
      id: params.id,
      fromId: params.fromId,
      toId: params.toId,
      toName: params.toName,
      mode: params.mode,
      line: params.line ?? null,
      nextStop: params.nextStop ?? null,
      isDemo: params.isDemo,
      startAtMs: params.startAtMs,
      arriveAtMs: params.arriveAtMs,
      durationSec: params.durationSec ?? autoDur,
      elapsedSec: 0,
      segments,
      totalLength,
      finished: false,
    }
    this.playerVehicle.setRoutePreview(segments)
    // 立刻将焦点放到起点，方便镜头平稳切入跟踪
    const startPose = sampleTravelPose(this.activeTravel, 0)
    this.selfFocusPos.copy(startPose.pos)
  }

  /** 本地纯净出行演示（不触发任何远端接口，零干扰本体！） */
  startDemoTravel(mode: TravelMode, destId: string, onFinish?: () => void): void {
    this.onDemoFinish = onFinish
    const fromId = this.lastStablePlaceId && this.lastStablePlaceId !== destId ? this.lastStablePlaceId : 'area-maple'
    const destLot = PLACE_LOTS[destId] || PLACE_LOTS['beach-s']
    this.launchTravel({
      id: `demo-${mode}-${destId}-${Date.now()}`,
      fromId,
      toId: destId,
      toName: destLot.fallbackName,
      mode,
      isDemo: true,
    })
  }

  stopDemoTravel(): void {
    if (this.activeTravel?.isDemo) {
      this.activeTravel = null
      this.playerVehicle.hide()
      const selfActor = this.actors.get('__self__')
      if (selfActor) {
        selfActor.clearTravelPose()
        selfActor.group.position.copy(this.lastSyncedCurbPos)
        selfActor.setIndoorState(
          this.lastSyncedIndoor.isIndoors,
          this.lastSyncedIndoor.anchor,
          this.lastSyncedIndoor.placeName
        )
      }
      if (this.lastSyncedIndoor.isIndoors) {
        this.selfFocusPos.copy(this.lastSyncedIndoor.anchor)
      } else {
        this.selfFocusPos.copy(this.lastSyncedCurbPos)
      }
    }
  }

  getLandmarks(): LandmarkAnchor[] {
    const out: LandmarkAnchor[] = [...this.landmarkAnchors]
    for (const b of this.placed) {
      out.push({
        id: b.place.id,
        name: b.place.name,
        kind: 'place',
        pos: new THREE.Vector3(b.pos.x, b.pos.y + b.labelY, b.pos.z),
        isOpen: b.place.isOpen,
        info: b.info,
      })
    }
    return out
  }

  sync(snapshot: WorldSnapshot, bank: SpriteBank): void {
    this.buildBuildingsFromPlaces(snapshot.places || [])
    this.ensureAmbientWalkers(bank)
    this.ambientGroup.visible = this.showAmbient

    const where = snapshot.state?.where
    const targetId = where?.place?.id || where?.area?.id || (where?.kind === 'home' ? 'area-maple' : '')
    const matched =
      this.placed.find((b) => b.place.id === targetId) ||
      this.placed.find((b) => where?.text && b.place.name.includes(where.text)) ||
      this.placed.find((b) => b.place.id === 'area-maple') ||
      this.placed[0]
    const matchedLot = matched ? PLACE_LOTS[matched.place.id] : undefined

    // Determine whether 猫熙痞 is inside an enclosed building (vs walking outside / in an open-air plaza/park)
    const isTransitOrRoad = Boolean(where?.kind && /road|street|walk|commute|bus|metro|taxi|bike/.test(where.kind))
    const isOutdoorPlace = matchedLot ? OUTDOOR_STYLES.has(matchedLot.style) : false
    const isHome = snapshot.isHome || where?.kind === 'home'
    const isIndoors =
      Boolean(matched) &&
      !isTransitOrRoad &&
      (isHome || (snapshot.state?.body?.outside === false && !isOutdoorPlace) || (where?.kind === 'place' && !isOutdoorPlace && snapshot.state?.body?.outside !== true))

    // Stand 猫熙痞 cleanly on the sidewalk/plaza when outdoors (handling H-street, V-street & mountain summits!),
    // or pin her avatar badge onto the building when indoors!
    let anchorX = -25.2
    let anchorZ = -12.2
    const anchorY = matched ? matched.pos.y : 0.12
    if (matched) {
      if (matched.pos.y > 2.0) {
        // Mountain summit/corridor scenic plaza
        anchorX = matched.pos.x
        anchorZ = matched.pos.z + 2.4
      } else if (Math.abs(matched.pos.z - matched.streetZ) < 0.5) {
        // East/West-facing vertical street (e.g. tackle, beach-n, lighthouse, beach-s)
        anchorX = matched.pos.x < matched.streetX ? matched.streetX - 2.25 : matched.streetX + 2.25
        anchorZ = matched.streetZ
      } else {
        // North/South-facing horizontal avenue
        anchorX = matched.streetX
        anchorZ = matched.pos.z < matched.streetZ ? matched.streetZ - 2.25 : matched.streetZ + 2.25
      }
    }

    const indoorAnchorBase = matched
      ? new THREE.Vector3(matched.pos.x, matched.pos.y + Math.min(matched.labelY * 0.72, 5.2), matched.pos.z)
      : new THREE.Vector3(anchorX, anchorY + 3.2, anchorZ)

    if (isIndoors && matched) {
      this.selfFocusPos.set(matched.pos.x, matched.pos.y + 1.2, matched.pos.z)
    } else {
      this.selfFocusPos.set(anchorX, anchorY, anchorZ)
    }

    const selfBounds = {
      minX: anchorX - 2.6,
      maxX: anchorX + 2.6,
      minZ: anchorZ - 0.35,
      maxZ: anchorZ + 0.35,
    }

    this.lastSyncedCurbPos.set(anchorX, anchorY, anchorZ)
    this.lastSyncedIndoor = {
      isIndoors,
      anchor: indoorAnchorBase.clone(),
      placeName: matched?.place.name || '',
    }

    const selfId = snapshot.selfFish || snapshot.state?.fish || snapshot.profile?.name || '主角'
    const selfLabel = selfId.split('#')[0]
    let selfActor = this.actors.get('__self__')
    if (!selfActor) {
      selfActor = new PaperActor(bank, {
        id: selfId,
        label: selfLabel,
        variant: 'maoxipi',
        isSelf: true,
        height: 2.1,
        position: new THREE.Vector3(anchorX, anchorY, anchorZ),
        bounds: selfBounds,
      })
      this.actors.set('__self__', selfActor)
      this.actorsGroup.add(selfActor.group)
    } else {
      selfActor.setIdentity(selfId, selfLabel)
      selfActor.refreshTextures(bank)
      selfActor.bounds = selfBounds
    }

    // =========================================================================
    // 真实路网出行过程联动（绝不瞬移！）：
    // 1. 若正在播放本地「出行演示」，不打断演示；
    // 2. 若后端 snapshot.trip.active 为真，按真实出发/到达时间戳实时沿路网行进；
    // 3. 若刚切换到一个新地点（距离 > 6m），自动按对应交通方式平滑走/骑/开过去！
    // =========================================================================
    const trip = snapshot.trip
    const matchedId = matched?.place.id || 'area-maple'
    if (!this.activeTravel?.isDemo) {
      if (trip?.active && trip.toPlaceId && trip.fromPlaceId !== trip.toPlaceId) {
        const tripKey = `live-${trip.fromPlaceId}-${trip.toPlaceId}-${trip.mode}-${trip.startAt}`
        if (!this.activeTravel || this.activeTravel.id !== tripKey) {
          this.launchTravel({
            id: tripKey,
            fromId: trip.fromPlaceId,
            toId: trip.toPlaceId,
            toName: trip.toPlaceName || PLACE_LOTS[trip.toPlaceId]?.fallbackName || '目的地',
            mode: trip.mode,
            line: trip.line ?? null,
            nextStop: trip.nextStop ?? null,
            isDemo: false,
            startAtMs: trip.startAt,
            arriveAtMs: trip.arriveAt,
          })
        } else {
          this.activeTravel.arriveAtMs = trip.arriveAt
          this.activeTravel.line = trip.line ?? null
          this.activeTravel.nextStop = trip.nextStop ?? null
        }
      } else if (this.lastStablePlaceId && this.lastStablePlaceId !== matchedId) {
        // 真实地点发生变化 -> 启动平滑到达路网动画（告别生硬瞬移！）
        const fromId = this.lastStablePlaceId
        const mode: TravelMode = trip?.toPlaceId === matchedId && trip?.mode ? trip.mode : 'walk'
        this.launchTravel({
          id: `arrive-${fromId}-${matchedId}-${Date.now()}`,
          fromId,
          toId: matchedId,
          toName: matched?.place.name || PLACE_LOTS[matchedId]?.fallbackName || '目的地',
          mode,
          isDemo: false,
          durationSec: mode === 'walk' ? 11 : 9,
        })
      } else if (!this.activeTravel || this.activeTravel.finished) {
        selfActor.clearTravelPose()
        if (selfActor.group.position.distanceTo(this.lastSyncedCurbPos) > 6) {
          selfActor.group.position.copy(this.lastSyncedCurbPos)
          selfActor.targetPos = null
        }
        selfActor.setIndoorState(isIndoors, indoorAnchorBase, matched?.place.name)
      }
      if (!trip?.active) {
        this.lastStablePlaceId = matchedId
      }
    }

    const activeIds = new Set<string>(['__self__'])
    const nearby = (snapshot.nearbyPeople || []).slice(0, 6)
    nearby.forEach((p, idx) => {
      activeIds.add(p.fish)
      let actor = this.actors.get(p.fish)
      const shortName = p.fish.split('#')[0]
      if (!actor) {
        const angle = (idx / Math.max(1, nearby.length)) * Math.PI * 1.4 - 0.7
        actor = new PaperActor(bank, {
          id: p.fish,
          label: shortName,
          variant: 'other',
          role: p.role,
          height: 1.95,
          position: new THREE.Vector3(anchorX + Math.cos(angle) * 2.0, anchorY, anchorZ + Math.sin(angle) * 0.4),
          bounds: selfBounds,
        })
        this.actors.set(p.fish, actor)
        this.actorsGroup.add(actor.group)
      } else {
        actor.refreshTextures(bank)
        actor.bounds = selfBounds
      }
      const friendAnchor = indoorAnchorBase.clone().add(new THREE.Vector3((idx + 1) * 1.9, -0.35, 0.3))
      actor.setIndoorState(isIndoors, friendAnchor, matched?.place.name)
    })

    for (const [id, actor] of this.actors.entries()) {
      if (!activeIds.has(id)) {
        this.actorsGroup.remove(actor.group)
        this.actors.delete(id)
      }
    }
  }

  update(dt: number, elapsed: number, camera: THREE.Camera, warmFactor: number): void {
    // 动态像素波纹海水流动 + 双层错相拍岸白浪 + 离岸岛浪环 + 海面阳光波光！
    const tideY = Math.sin(elapsed * 1.15) * 0.045
    this.waterMesh.position.y = -1.16 + tideY
    this.waterTopTex.offset.x = -(elapsed * 0.025) % 1
    this.waterTopTex.offset.y = (elapsed * 0.012) % 1

    const wave1 = Math.sin(elapsed * 1.45)
    const wave2 = Math.sin(elapsed * 1.45 - 1.35)
    this.foamMesh.position.set(wave1 * 0.55, tideY, 0)
    ;(this.foamMesh.material as THREE.MeshBasicMaterial).opacity = 0.45 + (wave1 * 0.5 + 0.5) * 0.34
    this.foamOuterMesh.position.set(1.9 + wave2 * 0.72, -0.02 + tideY, 0)
    ;(this.foamOuterMesh.material as THREE.MeshBasicMaterial).opacity = 0.18 + (wave2 * 0.5 + 0.5) * 0.28

    for (const r of this.islandFoamRings) {
      const w = Math.sin(elapsed * 1.55 + r.phase)
      const sc = r.baseScale + w * 0.05
      r.mesh.scale.set(sc, 1, sc)
      r.mesh.position.y = -0.45 + tideY
      ;(r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.28 + (w * 0.5 + 0.5) * 0.42
    }
    for (const sp of this.waterSparkles) {
      const shimmer = Math.sin(elapsed * 2.4 + sp.phase) * 0.5 + 0.5
      sp.mesh.position.y = sp.baseY + tideY
      ;(sp.mesh.material as THREE.MeshBasicMaterial).opacity = 0.12 + shimmer * 0.62
      sp.mesh.scale.x = 0.7 + shimmer * 0.55
    }

    for (const sb of this.sailboats) {
      sb.group.position.y = -0.32 + Math.sin(elapsed * 1.5 + sb.phase) * 0.1
      sb.group.rotation.z = Math.sin(elapsed * 1.05 + sb.phase) * 0.065
    }

    updateTownOutskirts(this.outskirtsRig, elapsed)

    // Multi-route Voxel Vehicle Traffic cruising smoothly in right-hand lanes (cleanly entering mountain tunnels!)
    for (const car of this.trafficCars) {
      const span = car.maxPos - car.minPos
      const raw = (elapsed * car.speed + car.phase * span) % span
      const pos = car.dir > 0 ? car.minPos + raw : car.maxPos - raw
      if (car.axis === 'h') {
        car.group.position.x = pos
        car.group.position.z = car.laneCoord
        car.group.visible = true
      } else {
        car.group.position.x = car.laneCoord
        car.group.position.z = pos
        car.group.visible = !(pos > 35.0 && pos < 51.1)
      }
    }

    // Metro Line 1 elevated train gliding smoothly into & out of the West Mountain Tunnel!
    const mCycle = (elapsed * 0.032) % 2
    const mT = mCycle < 1 ? mCycle : 2 - mCycle
    const pt = this.metroCurve.getPoint(mT)
    const nextPt = this.metroCurve.getPoint(Math.min(1, Math.max(0, mT + (mCycle < 1 ? 0.015 : -0.015))))
    this.trainMesh.position.copy(pt)
    this.trainMesh.lookAt(nextPt)
    this.trainMesh.visible = !(pt.z > 35.0 && pt.z < 51.1)

    for (const item of this.lampItems) {
      if (item.light) item.light.intensity = item.base * (0.18 + warmFactor * 1.2)
      item.sprite.material.opacity = 0.08 + warmFactor * 0.48
    }

    // Animated building props: rising steam puffs, rotating tower crane, sweeping lighthouse beam, bobbing kite!
    for (const b of this.placed) {
      for (const ap of b.animProps) {
        if (ap.kind === 'puff') {
          const cycle = ((elapsed * 0.42 + ap.phase) % 1 + 1) % 1
          ap.obj.position.y = ap.baseY + cycle * 1.65
          const mat = (ap.obj as THREE.Mesh).material as THREE.MeshBasicMaterial
          mat.opacity = (1 - cycle) * 0.56
        } else if (ap.kind === 'crane') {
          ap.obj.rotation.y = Math.sin(elapsed * 0.25) * 0.9
        } else if (ap.kind === 'beam') {
          ap.obj.rotation.y = elapsed * 0.75
        } else if (ap.kind === 'kite') {
          ap.obj.position.y = ap.baseY + Math.sin(elapsed * 1.8 + ap.phase) * 0.42
          ap.obj.rotation.y = Math.sin(elapsed * 1.1) * 0.35
        }
      }
    }

    // 推进真实路网出行 / 演示出行动画（含步行、自行车、电瓶车、打车、公交、地铁与隧道穿行！）
    const selfActor = this.actors.get('__self__')
    if (this.activeTravel && !this.activeTravel.finished && selfActor) {
      const tr = this.activeTravel
      tr.elapsedSec += dt
      let progress = 0
      if (!tr.isDemo && tr.startAtMs && tr.arriveAtMs && tr.arriveAtMs > tr.startAtMs) {
        progress = Math.max(0, Math.min(1, (Date.now() - tr.startAtMs) / (tr.arriveAtMs - tr.startAtMs)))
      } else {
        progress = Math.max(0, Math.min(1, tr.elapsedSec / Math.max(1, tr.durationSec)))
      }

      const pose = sampleTravelPose(tr, progress)
      const meta = TRAVEL_MODE_META[pose.segMode]
      const remainMin =
        !tr.isDemo && tr.arriveAtMs
          ? Math.max(1, Math.ceil((tr.arriveAtMs - Date.now()) / 60000))
          : null
      const modeLabel =
        pose.segMode === 'bus' && tr.line
          ? `坐${tr.line}`
          : pose.segMode === 'metro' && tr.line
            ? `乘${tr.line}`
            : meta.label
      const nextHint = !tr.isDemo && tr.nextStop && (pose.segMode === 'bus' || pose.segMode === 'metro') ? ` · 下站 ${tr.nextStop}` : ''
      const tagText = remainMin
        ? `${meta.icon} ${modeLabel}前往 ${tr.toName}（约 ${remainMin} 分${nextHint}）`
        : `${meta.icon} ${modeLabel}前往 ${tr.toName}`

      this.playerVehicle.update(pose.segMode, pose.pos, pose.dir, !pose.inTunnel, elapsed)
      const rideLift = pose.segMode === 'bike' || pose.segMode === 'ebike' ? 0.36 : 0
      const badgeY = pose.segMode === 'bus' ? 2.65 : pose.segMode === 'metro' ? 1.85 : 2.15
      selfActor.setTravelPose({
        pos: pose.pos,
        dir: pose.dir,
        walking: true,
        rideLiftY: rideLift,
        inVehicle: meta.inVehicle,
        inTunnel: pose.inTunnel,
        statusTag: meta.inVehicle ? undefined : tagText,
        vehicleBadgeText: meta.inVehicle ? tagText : undefined,
        badgeAnchorY: badgeY,
      })
      this.selfFocusPos.copy(pose.pos)

      if (progress >= 1) {
        if (tr.isDemo) {
          // 演示抵达终点后停留 1.8 秒展示到达效果，然后优雅收尾回到实况
          if (tr.elapsedSec >= tr.durationSec + 1.8) {
            this.stopDemoTravel()
            this.onDemoFinish?.()
          } else {
            selfActor.setTravelPose({
              pos: pose.pos,
              dir: pose.dir,
              walking: false,
              rideLiftY: 0,
              inVehicle: false,
              inTunnel: false,
              statusTag: `✨ 已抵达 ${tr.toName}！`,
            })
            this.playerVehicle.hide()
          }
        } else if (!tr.arriveAtMs || Date.now() >= tr.arriveAtMs) {
          tr.finished = true
          this.activeTravel = null
          this.playerVehicle.hide()
          selfActor.clearTravelPose()
          selfActor.group.position.copy(this.lastSyncedCurbPos)
          selfActor.setIndoorState(
            this.lastSyncedIndoor.isIndoors,
            this.lastSyncedIndoor.anchor,
            this.lastSyncedIndoor.placeName
          )
        }
      }
    }

    for (const actor of this.actors.values()) {
      actor.update(dt, elapsed, camera, true)
    }

    if (this.showAmbient) {
      for (const a of this.ambientActors) {
        a.update(dt, elapsed, camera, true)
      }
    }
  }

  getActors(): PaperActor[] {
    return [...this.actors.values()]
  }
}
