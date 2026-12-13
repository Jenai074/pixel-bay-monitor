import * as THREE from 'three'
import type { InspectInfo, PlaceData } from '../types/world'
import { modelLib } from './modelLibrary'
import {
  addOutline,
  canvasTex,
  makeBox,
  makeGlowSprite,
  makeShelfTex,
  makeShopSignTex,
  toonMat,
} from './toonKit'
import type { LotSpec } from './townLayout'

export interface AnimatedProp {
  kind: 'puff' | 'crane' | 'beam' | 'kite'
  obj: THREE.Object3D
  baseY: number
  phase: number
}

export interface PlacedBuilding {
  place: PlaceData
  pos: THREE.Vector3
  streetX: number
  streetZ: number
  labelY: number
  snowRoof: THREE.Object3D
  animProps: AnimatedProp[]
  info: InspectInfo
}

function tagInspect(obj: THREE.Object3D, info: InspectInfo): void {
  obj.userData.inspect = info
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.userData.inspect = info
    }
  })
}

export function addStylizedTree(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  variant: 'oak' | 'pine' | 'maple' | 'ginkgo' | 'plum' = 'oak',
  scale = 1,
  options?: { planter?: boolean }
): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.scale.setScalar(scale)

  let trunkBaseOffset = 0
  if (options?.planter) {
    // 铺装广场正规石砌树池（米灰石围边 + 深棕土壤 + 嫩绿草苔与点缀小花，杜绝裸树干插地板）
    makeBox(1.24, 0.22, 1.24, toonMat(0xc8bfb0), 0, 0.11, 0, { parent: g, cast: false })
    makeBox(1.0, 0.25, 1.0, toonMat(0x6e4e35), 0, 0.13, 0, { parent: g, cast: false })
    makeBox(0.32, 0.14, 0.28, toonMat(0x5d994e), -0.3, 0.28, 0.26, { parent: g, cast: false })
    makeBox(0.28, 0.12, 0.3, toonMat(0x6aa859), 0.32, 0.27, -0.24, { parent: g, cast: false })
    makeBox(0.14, 0.12, 0.14, toonMat(0xffdf6b), -0.32, 0.37, 0.28, { parent: g, cast: false })
    makeBox(0.13, 0.11, 0.13, toonMat(0xff9bb5), 0.34, 0.36, -0.22, { parent: g, cast: false })
    trunkBaseOffset = 0.22
  }

  if (variant === 'pine') {
    makeBox(0.28, 0.95, 0.28, toonMat(0x6b452e), 0, trunkBaseOffset + 0.48, 0, { parent: g })
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.45, 7), toonMat(0x3a6f46))
    c1.position.y = trunkBaseOffset + 1.45
    c1.castShadow = true
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.35, 7), toonMat(0x478252))
    c2.position.y = trunkBaseOffset + 2.25
    c2.castShadow = true
    const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.05, 7), toonMat(0x569660))
    c3.position.y = trunkBaseOffset + 2.95
    c3.castShadow = true
    g.add(c1, c2, c3)
  } else {
    const colorMap = {
      oak: [0x58964c, 0x6ba85a],
      maple: [0xd4583c, 0xe87a4e],
      ginkgo: [0xe8b838, 0xf6d258],
      plum: [0xe68da6, 0xf5b4c6],
    }
    const [cLow, cTop] = colorMap[variant]
    makeBox(0.26, 1.05, 0.26, toonMat(0x754e34), 0, trunkBaseOffset + 0.52, 0, { parent: g })
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), toonMat(cLow))
    crown1.position.set(0, trunkBaseOffset + 1.55, 0)
    crown1.scale.set(1.15, 0.85, 1.15)
    crown1.castShadow = true
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), toonMat(cTop))
    crown2.position.set(0.24, trunkBaseOffset + 2.15, -0.15)
    crown2.castShadow = true
    g.add(crown1, crown2)
  }
  parent.add(g)
  return g
}

export type FlowerPalette = 'spring' | 'coastal' | 'warm' | 'sakura'

const FLOWER_PALETTES: Record<FlowerPalette, number[]> = {
  spring: [0xff9eb8, 0xffe066, 0xfff8e6, 0xffb38a],
  coastal: [0x7cc8ff, 0xb8a2ff, 0xfff9f0, 0xffe484],
  warm: [0xff7e62, 0xffc852, 0xff9ea8, 0xfff4d4],
  sakura: [0xffa6c4, 0xffd0e2, 0xd4a6ff, 0xfff8f5],
}

/**
 * 像素微缩野花草丛：多簇错落绿叶 + 多彩小花苞，丰富建筑间绿地与草坪细节。
 */
export function addFlowerPatch(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  palette: FlowerPalette = 'spring',
  seed = 1,
  scale = 1
): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.scale.setScalar(scale)
  const cols = FLOWER_PALETTES[palette]
  const greens = [0x589c4c, 0x6ab05a, 0x4b8c42]

  const spots: Array<[number, number, number]> = [
    [-0.36, -0.22, 0.34],
    [0.28, -0.18, 0.30],
    [-0.12, 0.28, 0.36],
    [0.34, 0.24, 0.28],
    [0.04, -0.02, 0.40],
  ]
  spots.forEach(([ox, oz, h], idx) => {
    const jx = ox + (((seed * 17 + idx * 31) % 7) - 3) * 0.03
    const jz = oz + (((seed * 23 + idx * 19) % 7) - 3) * 0.03
    const leafCol = greens[(seed + idx) % greens.length]
    makeBox(0.32, h, 0.32, toonMat(leafCol), jx, h / 2, jz, { parent: g, cast: false })
    // 顶部俏皮彩色小花朵
    const bloom = cols[(seed + idx) % cols.length]
    makeBox(0.16, 0.14, 0.16, toonMat(bloom), jx + 0.04, h + 0.06, jz - 0.03, { parent: g, cast: false })
    if (idx % 2 === 0) {
      makeBox(0.12, 0.12, 0.12, toonMat(cols[(seed + idx + 2) % cols.length]), jx - 0.09, h + 0.03, jz + 0.08, {
        parent: g,
        cast: false,
      })
    }
  })
  parent.add(g)
  return g
}

/**
 * 饱满低多边形开花圆灌木球：双层绿冠 + 5 朵饱满彩花点缀，适合建筑侧缝与街角软化衔接。
 */
export function addFloweringShrub(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  bloomColor = 0xff98b4,
  scale = 1
): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.scale.setScalar(scale)

  const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), toonMat(0x4d8e46))
  b1.scale.set(1.18, 0.82, 1.15)
  b1.position.set(0, 0.34, 0)
  b1.castShadow = true
  const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), toonMat(0x63a656))
  b2.position.set(0.24, 0.28, 0.16)
  g.add(b1, b2)

  const flowerOffsets: Array<[number, number, number]> = [
    [-0.24, 0.52, 0.22],
    [0.12, 0.62, -0.14],
    [0.34, 0.44, 0.24],
    [-0.14, 0.48, -0.28],
    [0.02, 0.56, 0.26],
  ]
  const fMat = toonMat(bloomColor)
  for (const [fx, fy, fz] of flowerOffsets) {
    makeBox(0.15, 0.14, 0.15, fMat, fx, fy, fz, { parent: g, cast: false })
  }
  parent.add(g)
  return g
}

/**
 * 贴墙/贴栏杆条形木花箱：种满翠绿植物与成排多彩小花，衔接建筑墙脚与硬质广场地板。
 */
export function addWindowFlowerBox(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  palette: FlowerPalette = 'spring'
): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = rotY
  const cols = FLOWER_PALETTES[palette]

  makeBox(1.38, 0.34, 0.48, toonMat(0x8c5d3c), 0, 0.17, 0, { parent: g, cast: false })
  makeBox(1.24, 0.16, 0.36, toonMat(0x529248), 0, 0.38, 0, { parent: g, cast: false })
  for (let i = 0; i < 4; i++) {
    const fx = -0.45 + i * 0.3
    makeBox(0.18, 0.18, 0.18, toonMat(cols[i % cols.length]), fx, 0.52, (i % 2 === 0 ? 0.05 : -0.05), {
      parent: g,
      cast: false,
    })
  }
  parent.add(g)
  return g
}

/**
 * 自然柔软的微缩青草簇（含零星小白/小黄野花），打破草坪单调感。
 */
export function addGrassTuftCluster(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  seed = 1
): THREE.Group {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  const greens = [0x60a352, 0x74b862, 0x4f9145]
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + seed * 0.7
    const r = 0.22 + ((seed + i) % 3) * 0.14
    const h = 0.22 + ((seed * 3 + i) % 3) * 0.09
    makeBox(0.16, h, 0.16, toonMat(greens[(seed + i) % greens.length]), Math.cos(a) * r, h / 2, Math.sin(a) * r, {
      parent: g,
      cast: false,
    })
  }
  if (seed % 2 === 0) {
    makeBox(0.12, 0.1, 0.12, toonMat(seed % 4 === 0 ? 0xfff7cf : 0xffb6ca), 0.08, 0.34, -0.06, {
      parent: g,
      cast: false,
    })
  }
  parent.add(g)
  return g
}

function addStripedAwning(
  parent: THREE.Object3D,
  w: number,
  d: number,
  x: number,
  y: number,
  z: number,
  c1: string,
  c2: string
): void {
  const tex = canvasTex(128, 64, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? c1 : c2
      ctx.fillRect(i * 16, 0, 16, 64)
    }
  })
  const m = makeBox(w, 0.14, d, toonMat(0xffffff, { map: tex }), x, y, z, {
    parent,
    outline: 0.012,
  })
  m.rotation.x = 0.22
}

function addLantern(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  color = 0xe84838,
  lit = true
): void {
  const mat = lit ? new THREE.MeshBasicMaterial({ color }) : toonMat(color)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat)
  body.scale.set(1, 1.25, 1)
  body.position.set(x, y, z)
  parent.add(body)
  makeBox(0.16, 0.06, 0.16, toonMat(0x2d2420), x, y + 0.27, z, { parent, cast: false })
  makeBox(0.16, 0.06, 0.16, toonMat(0x2d2420), x, y - 0.27, z, { parent, cast: false })
  if (lit) makeGlowSprite(0xffae66, 0.95, x, y, z, 0.26, parent)
}

function addSteamStack(
  parent: THREE.Object3D,
  animProps: AnimatedProp[],
  x: number,
  y: number,
  z: number,
  count = 3
): void {
  for (let i = 0; i < count; i++) {
    const puff = makeBox(
      0.24,
      0.24,
      0.24,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }),
      x,
      y + i * 0.38,
      z,
      { parent, cast: false }
    )
    animProps.push({ kind: 'puff', obj: puff, baseY: y, phase: i * 0.85 })
  }
}

function addVerticalBanner(
  parent: THREE.Object3D,
  char: string,
  x: number,
  y: number,
  z: number,
  bg: string,
  fg: string
): void {
  const tex = canvasTex(96, 192, (ctx) => {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 96, 192)
    ctx.strokeStyle = fg
    ctx.lineWidth = 6
    ctx.strokeRect(5, 5, 86, 182)
    ctx.fillStyle = fg
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 54px "Microsoft YaHei", sans-serif'
    const chars = [...char].slice(0, 2)
    if (chars.length === 1) {
      ctx.fillText(chars[0], 48, 96)
    } else {
      ctx.fillText(chars[0], 48, 62)
      ctx.fillText(chars[1], 48, 134)
    }
  })
  makeBox(0.1, 1.35, 0.58, new THREE.MeshBasicMaterial({ map: tex }), x, y, z, {
    parent,
    cast: false,
    outline: 0.01,
  })
}

/**
 * Builds one bespoke, unmistakable Harbor City building or landmark for a given place + lot.
 * Every distinct shop archetype gets its own architectural silhouette, color story, and signature props!
 */
export function buildPlaceBuilding(
  place: PlaceData,
  lot: LotSpec,
  groundY?: number
): { mesh: THREE.Group; info: PlacedBuilding } {
  const g = new THREE.Group()
  const baseY =
    groundY != null
      ? groundY
      : lot.style === 'peak' || lot.style === 'temple' || lot.style === 'corridor'
        ? 8.12
        : 0.08
  g.position.set(lot.x, baseY, lot.z)
  g.rotation.y = lot.rotY

  const snowRoof = new THREE.Group()
  const snowMat = toonMat(0xf4f9ff)
  /** 在平屋顶顶面铺设严丝合缝的积雪层 */
  const addFlatSnow = (w: number, d: number, topY: number, z = 0, x = 0, thick = 0.085) => {
    makeBox(w, thick, d, snowMat, x, topY + thick / 2, z, { parent: snowRoof, cast: false })
  }
  /** 为四棱锥/八棱锥尖顶创建同形贴合雪帽（稍抬高并略缩露出精致原色檐边，绝不穿模！） */
  const addPitchedSnowCap = (
    radius: number,
    height: number,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sz = 1,
    sides = 4,
    rotY = Math.PI / 4
  ) => {
    const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.94, height * 0.92, sides), snowMat)
    cap.position.set(x, y + height * 0.075, z)
    cap.rotation.y = rotY
    cap.scale.set(sx, 1, sz)
    cap.receiveShadow = true
    snowRoof.add(cap)
  }
  const animProps: AnimatedProp[] = []
  const isOpen = place.isOpen
  const winMat = isOpen ? new THREE.MeshBasicMaterial({ color: 0xffe49c }) : toonMat(0x414d64)
  let labelY = 5.2

  /** Adds 360° back-facade windows, trim band, rear door & AC unit so buildings never look blank from behind! */
  const addRearDetails = (w: number, h: number, backZ: number, trimCol = 0x7c5a3e, rows = 1) => {
    const z = backZ - 0.05
    // Horizontal architectural cornice/wainscot trim strip
    makeBox(w + 0.08, 0.16, 0.12, toonMat(trimCol), 0, Math.min(h * 0.42, 1.35), z, { parent: g })
    // Framed rear windows (1 or 2 stories)
    for (let r = 0; r < rows; r++) {
      const wy = rows === 1 ? Math.min(h * 0.58, 1.65) : 1.35 + r * 1.35
      for (const wx of [-w * 0.28, w * 0.28]) {
        makeBox(0.92, 0.72, 0.1, toonMat(trimCol), wx, wy, z, { parent: g })
        makeBox(0.76, 0.56, 0.12, winMat, wx, wy, z - 0.02, { parent: g, cast: false })
        makeBox(0.98, 0.12, 0.22, toonMat(trimCol), wx, wy - 0.36, z - 0.05, { parent: g })
      }
    }
    // Service back door + outdoor AC unit
    makeBox(0.78, 1.48, 0.1, toonMat(0x6e4e38), 0, 0.74, z, { parent: g })
    makeBox(0.68, 0.48, 0.36, toonMat(0xdce2ea), w * 0.32, 0.65, z - 0.18, { parent: g })
  }

  const inspectInfo: InspectInfo = {
    kind: 'place',
    title: place.name,
    subtitle: `${place.regionName || lot.region} · ${place.isOpen ? '营业中' : '已打烊'}`,
    lines: [
      place.tags ? `特色：${place.tags}` : '海湾城地标建筑',
      place.openRange ? `营业时间：${place.openRange.start} – ${place.openRange.end}` : '全天开放',
      place.walkMin != null ? `步行约 ${place.walkMin} 分钟` : '',
    ].filter(Boolean),
  }
  g.userData.inspect = inspectInfo

  const addSign = (w: number, h: number, y: number, z: number, bg: string, border: string, sub = '') => {
    const tex = makeShopSignTex(place.name, bg, border, '#fff9ee', sub)
    const mat = isOpen
      ? new THREE.MeshBasicMaterial({ map: tex })
      : new THREE.MeshBasicMaterial({ map: tex, color: 0x6b7285 })
    makeBox(w, h, 0.14, mat, 0, y, z, { parent: g, cast: false, outline: 0.014 })
    if (isOpen) makeGlowSprite(0xffe0a8, Math.max(1.8, w * 0.65), 0, y, z + 0.35, 0.2, g)
  }

  const s = lot.style

  // =========================================================================
  // A. 潮信渔具 — Nautical Blue-White Wooden Fisherman Cabin + Rod Rack + Buoys!
  // =========================================================================
  if (s === 'tackle') {
    labelY = 4.9
    // Elevated boardwalk deck
    makeBox(5.2, 0.24, 4.4, toonMat(0xb88b5e), 0, 0.12, 0.25, { parent: g, outline: 0.014 })
    // Coastal clapboard cabin
    makeBox(4.4, 2.75, 3.1, toonMat(0xeef6fa), 0, 1.56, -0.15, { parent: g, outline: 0.022 })
    // Blue wainscot band
    makeBox(4.48, 0.85, 3.18, toonMat(0x2d6d9a), 0, 0.65, -0.15, { parent: g })
    // Steep pitched navy-blue coastal roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.45, 1.5, 4), toonMat(0x235982))
    roof.position.set(0, 3.68, -0.15)
    roof.rotation.y = Math.PI / 4
    roof.scale.set(1.06, 1, 0.82)
    roof.castShadow = true
    addOutline(roof, 0.018)
    g.add(roof)
    // Blue & white striped awning
    addStripedAwning(g, 4.4, 1.05, 0, 2.4, 1.75, '#2b75ad', '#f7fbff')
    // Tackle shop window & door
    makeBox(1.85, 1.15, 0.1, winMat, -0.75, 1.48, 1.44, { parent: g, cast: false })
    makeBox(0.95, 1.85, 0.12, toonMat(0x3a6484), 1.1, 1.16, 1.44, { parent: g })
    // SIGNATURE PROP 1: Standing Fishing Rod Display Rack (5 colorful rods!)
    makeBox(1.35, 0.42, 0.45, toonMat(0x7c5434), -1.45, 0.45, 1.95, { parent: g })
    const rodColors = [0xff6b4a, 0x3ad1b2, 0xf2c94c, 0x4aa3f0, 0xf07ab8]
    rodColors.forEach((rc, idx) => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 2.15, 6), toonMat(rc))
      rod.position.set(-1.95 + idx * 0.25, 1.38, 1.98)
      rod.rotation.x = 0.14
      rod.rotation.z = (idx - 2) * 0.04
      g.add(rod)
    })
    // SIGNATURE PROP 2: Two Blue Bait Cooler Chests & Wooden Fish Crate
    makeBox(0.75, 0.48, 0.5, toonMat(0x3ea4dc), 1.78, 0.48, 1.88, { parent: g, outline: 0.01 })
    makeBox(0.78, 0.1, 0.52, toonMat(0xf4f9fc), 1.78, 0.74, 1.88, { parent: g })
    // SIGNATURE PROP 3: Red-White Lifebuoy Ring mounted on right facade + Rear Coastal Porthole Windows!
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.1, 8, 14), toonMat(0xe64d3d))
    buoy.position.set(1.75, 1.72, 1.46)
    g.add(buoy)
    addRearDetails(4.4, 2.75, -1.7, 0x2d6d9a, 1)
    addSign(3.8, 0.62, 2.95, 1.65, '#133d5c', '#7fe5ff', '鱼竿·鱼饵')
    addPitchedSnowCap(3.45, 1.5, 0, 3.68, -0.15, 1.06, 0.82)

  // =========================================================================
  // B. 枫岭米粉 / 榕下米粉 — Traditional Southern Chinese Steaming Rice Noodle House!
  // =========================================================================
  } else if (s === 'rice_noodle') {
    labelY = 5.1
    // Warm timber & cream 2-story noodle shop
    makeBox(4.5, 2.8, 3.2, toonMat(0xf7ead4), 0, 1.4, -0.1, { parent: g, outline: 0.022 })
    // Dark wood corner columns
    for (const cx of [-2.18, 2.18]) {
      makeBox(0.24, 2.8, 0.24, toonMat(0x6e4128), cx, 1.4, 1.48, { parent: g })
    }
    // Curved grey-terracotta tiered Chinese pitched eaves
    makeBox(5.1, 0.32, 3.85, toonMat(0x525e6d), 0, 2.95, -0.1, { parent: g, outline: 0.018 })
    makeBox(4.1, 0.45, 2.85, toonMat(0x606e7e), 0, 3.3, -0.1, { parent: g, outline: 0.014 })
    makeBox(4.3, 0.16, 0.24, toonMat(0xc9623c), 0, 3.58, -0.1, { parent: g })
    // Lattice serving window & warm wood door
    makeBox(2.0, 1.25, 0.1, winMat, -0.75, 1.35, 1.52, { parent: g, cast: false })
    makeBox(0.95, 1.9, 0.12, toonMat(0x8a4d2c), 1.2, 0.96, 1.52, { parent: g })
    // SIGNATURE PROP 1: Steaming Soup Broth Boiler Stove right at entrance!
    makeBox(0.9, 0.85, 0.72, toonMat(0xa8523a), -1.45, 0.42, 1.92, { parent: g, outline: 0.012 })
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.36, 10), toonMat(0xd4dce4))
    pot.position.set(-1.45, 0.98, 1.92)
    g.add(pot)
    if (isOpen) addSteamStack(g, animProps, -1.45, 1.25, 1.92, 3)
    // SIGNATURE PROP 2: Outdoor rustic wood dining table + 2 stools!
    makeBox(1.1, 0.62, 0.7, toonMat(0xb67b48), 0.75, 0.31, 2.15, { parent: g, outline: 0.01 })
    makeBox(0.34, 0.38, 0.34, toonMat(0x9a6236), 0.05, 0.19, 2.15, { parent: g })
    makeBox(0.34, 0.38, 0.34, toonMat(0x9a6236), 1.45, 0.19, 2.15, { parent: g })
    // SIGNATURE PROP 3: Hanging glowing lanterns & Vertical "米粉" flag banner!
    addLantern(g, -1.9, 2.38, 1.78, 0xf28c38, isOpen)
    addLantern(g, 1.9, 2.38, 1.78, 0xf28c38, isOpen)
    addVerticalBanner(g, '米粉', 2.48, 1.95, 1.35, '#a82a20', '#ffe388')
    addRearDetails(4.5, 2.8, -1.7, 0x6e4128, 1)
    addSign(3.5, 0.58, 2.52, 1.66, '#7a341c', '#ffd778', '汤粉·卤粉')
    // 双层瓦檐精准贴合积雪（不悬空、不埋屋脊）
    addFlatSnow(4.92, 3.68, 3.11, -0.1, 0, 0.075)
    addFlatSnow(3.94, 2.70, 3.525, -0.1, 0, 0.075)

  // =========================================================================
  // C. 老街面馆 — Historic Red-Brick Qilou Old-Town Noodle Shop!
  // =========================================================================
  } else if (s === 'old_noodle') {
    labelY = 5.6
    // Two-story vintage warm-brick qilou facade
    makeBox(4.6, 4.1, 3.2, toonMat(0xc46b4c), 0, 2.05, -0.1, { parent: g, outline: 0.024 })
    makeBox(4.7, 1.75, 3.26, toonMat(0xe8d4b6), 0, 0.88, -0.1, { parent: g })
    // Slate gable roof with brick chimney
    makeBox(5.0, 0.38, 3.6, toonMat(0x475262), 0, 4.25, -0.1, { parent: g, outline: 0.018 })
    makeBox(0.45, 1.0, 0.45, toonMat(0x7c4534), 1.4, 4.8, -0.5, { parent: g })
    if (isOpen) addSteamStack(g, animProps, 1.4, 5.4, -0.5, 3)
    // Bamboo-striped awning + second-floor glowing windows
    addStripedAwning(g, 4.4, 0.95, 0, 2.18, 1.85, '#c6995a', '#f6e8cc')
    for (const wx of [-1.25, 0, 1.25]) {
      makeBox(0.75, 0.85, 0.1, winMat, wx, 3.25, 1.54, { parent: g, cast: false })
    }
    makeBox(2.4, 1.3, 0.1, winMat, -0.45, 0.95, 1.56, { parent: g, cast: false })
    makeBox(0.92, 1.75, 0.12, toonMat(0x6e3a22), 1.35, 0.88, 1.56, { parent: g })
    addLantern(g, -2.0, 2.0, 1.85, 0xe83b2e, isOpen)
    addLantern(g, 2.0, 2.0, 1.85, 0xe83b2e, isOpen)
    addVerticalBanner(g, '老面', -2.48, 2.8, 1.25, '#5e1a16', '#f7cf74')
    modelLib.mount(g, 'vox:bench', { x: -1.1, y: 0, z: 2.15, scale: 0.62, inspect: inspectInfo })
    addRearDetails(4.6, 4.1, -1.7, 0x6e3a22, 2)
    addSign(3.6, 0.62, 2.6, 1.66, '#5c1e16', '#f5ce74', '老字号')
    addFlatSnow(4.78, 3.40, 4.44, -0.1, 0, 0.09)

  // =========================================================================
  // D. 北坡包子铺 / 早春包子铺 — Morning Bamboo-Steamer Breakfast Stall!
  // =========================================================================
  } else if (s === 'buns') {
    labelY = 4.6
    makeBox(4.2, 2.55, 3.0, toonMat(0xf6eedf), 0, 1.28, -0.15, { parent: g, outline: 0.02 })
    makeBox(4.7, 0.36, 3.5, toonMat(0x526b7c), 0, 2.7, -0.15, { parent: g, outline: 0.018 })
    makeBox(3.6, 0.32, 2.5, toonMat(0x465d6d), 0, 3.0, -0.15, { parent: g })
    // Wide open counter window
    makeBox(2.6, 1.15, 0.1, winMat, -0.35, 1.22, 1.38, { parent: g, cast: false })
    // SIGNATURE PROP: Tall 4-tier stacked Bamboo Steamers (蒸笼) actively steaming!
    for (let st = 0; st < 4; st++) {
      const basket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 0.22, 10),
        toonMat(st % 2 === 0 ? 0xd8b272 : 0xc79d5c)
      )
      basket.position.set(-1.35, 0.82 + st * 0.23, 1.85)
      g.add(basket)
    }
    const lid = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.18, 10), toonMat(0xc49854))
    lid.position.set(-1.35, 1.78, 1.85)
    g.add(lid)
    makeBox(0.95, 0.72, 0.7, toonMat(0xa57a52), -1.35, 0.36, 1.85, { parent: g })
    addSteamStack(g, animProps, -1.35, 1.98, 1.85, 3)
    // Second steamer + breakfast soy milk table + rear windows & glowing sign band!
    makeBox(1.2, 0.58, 0.7, toonMat(0xe5c79e), 1.15, 0.29, 1.98, { parent: g })
    addRearDetails(4.2, 2.55, -1.65, 0x526b7c, 1)
    addSign(3.4, 0.56, 2.28, 1.54, '#7d4420', '#ffe082', '包子·豆浆')
    addFlatSnow(4.52, 3.34, 2.88, -0.15, 0, 0.075)
    addFlatSnow(3.44, 2.36, 3.16, -0.15, 0, 0.085)

  // =========================================================================
  // E. 坡前小卖部 — Real Voxel Corner Store + Vending Machines + Newspaper Boxes!
  // =========================================================================
  } else if (s === 'konbini_corner') {
    labelY = 7.4
    modelLib.mount(g, 'vox:corner-store', { x: 0, y: 0, z: -0.2, scale: 0.76, inspect: inspectInfo })
    modelLib.mount(g, 'vox:vending', { x: 2.38, y: 0, z: 0.8, rotY: 0, scale: 0.74, inspect: inspectInfo })
    modelLib.mount(g, 'vox:newspaper', { x: -2.35, y: 0, z: 1.45, rotY: 0, scale: 0.72, inspect: inspectInfo })
    addSign(3.7, 0.6, 2.95, 2.05, '#192a4a', '#52e4ff', '零食·饮料')

  // =========================================================================
  // F. 便利店 — Sleek Modern 24H Konbini (Kenney Building-K + Shelf Window + Vending)
  // =========================================================================
  } else if (s === 'konbini_modern') {
    labelY = 5.4
    modelLib.mount(g, 'ken:building-k', { x: 0, y: 0, z: -0.2, scale: 2.35, tint: 0xf6fbff, inspect: inspectInfo })
    // Bright cyan-green-orange convenience fascia ribbon
    makeBox(4.8, 0.22, 0.18, new THREE.MeshBasicMaterial({ color: 0x35c98a }), 0, 2.28, 1.15, { parent: g, cast: false })
    makeBox(4.8, 0.14, 0.18, new THREE.MeshBasicMaterial({ color: 0xf48c36 }), 0, 2.08, 1.15, { parent: g, cast: false })
    makeBox(2.2, 1.25, 0.1, new THREE.MeshBasicMaterial({ map: makeShelfTex(145) }), -0.8, 0.92, 1.14, { parent: g, cast: false })
    modelLib.mount(g, 'vox:vending', { x: 2.15, y: 0, z: 1.55, scale: 0.72, inspect: inspectInfo })
    modelLib.mount(g, 'vox:trash-bin', { x: -2.2, y: 0, z: 1.6, scale: 0.68, inspect: inspectInfo })
    addSign(3.4, 0.56, 2.75, 1.28, '#145a46', '#72ffc6', '24H')

  // =========================================================================
  // G. 街角咖啡 — Forest-Green Bistro + Rooftop Giant Coffee Cup + Umbrella Patio!
  // =========================================================================
  } else if (s === 'cafe') {
    labelY = 5.5
    makeBox(4.3, 3.1, 3.1, toonMat(0x2d4f40), 0, 1.55, -0.2, { parent: g, outline: 0.022 })
    makeBox(4.6, 0.32, 3.4, toonMat(0x1f382d), 0, 3.24, -0.2, { parent: g, outline: 0.018 })
    addStripedAwning(g, 4.3, 1.0, 0, 2.35, 1.65, '#2b6149', '#f6ecd8')
    makeBox(2.9, 1.55, 0.1, winMat, 0, 1.12, 1.38, { parent: g, cast: false })
    // SIGNATURE PROP: Giant 3D Porcelain Coffee Cup & Saucer on Roof!
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.72, 0.12, 12), toonMat(0xf8f3ea))
    saucer.position.set(0, 3.46, -0.1)
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.54, 0.85, 12), toonMat(0xfff9f0))
    cup.position.set(0, 3.92, -0.1)
    const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 12), toonMat(0x52311c))
    coffee.position.set(0, 4.32, -0.1)
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 6, 10, Math.PI), toonMat(0xfff9f0))
    handle.position.set(0.66, 3.92, -0.1)
    handle.rotation.z = -Math.PI / 2
    g.add(saucer, cup, coffee, handle)
    if (isOpen) addSteamStack(g, animProps, 0, 4.5, -0.1, 2)
    // Outdoor cafe umbrella tables + menu easel + flowers
    modelLib.mount(g, 'vox:cafe-table', { x: -1.4, y: 0, z: 2.15, scale: 0.75, inspect: inspectInfo })
    modelLib.mount(g, 'vox:cafe-table', { x: 1.4, y: 0, z: 2.15, scale: 0.75, inspect: inspectInfo })
    modelLib.mount(g, 'vox:sandwich-board', { x: 0.0, y: 0, z: 2.1, scale: 0.7, inspect: inspectInfo })
    addSign(3.5, 0.56, 2.75, 1.5, '#1d362a', '#f7d58b', 'CAFE')
    addFlatSnow(4.38, 3.18, 3.40, -0.2, 0, 0.065)

  // =========================================================================
  // H. 浅滩奶茶 — Pastel Cream-Pink Boba House + Giant 3D Milk Tea Cup Sculpture!
  // =========================================================================
  } else if (s === 'milktea') {
    labelY = 5.4
    makeBox(4.1, 2.9, 3.0, toonMat(0xfdf0ec), 0, 1.45, -0.15, { parent: g, outline: 0.02 })
    makeBox(4.4, 0.34, 3.3, toonMat(0xf09eb0), 0, 3.06, -0.15, { parent: g, outline: 0.018 })
    addStripedAwning(g, 4.1, 0.92, 0, 2.25, 1.65, '#f293aa', '#fff8f5')
    makeBox(2.6, 1.4, 0.1, winMat, 0, 1.08, 1.38, { parent: g, cast: false })
    // SIGNATURE PROP: Giant 3D Bubble Tea Cup with Dome Lid & Angled Straw!
    const bobaCup = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.45, 1.1, 12), toonMat(0xf5cfa0))
    bobaCup.position.set(0, 3.78, -0.1)
    const domeLid = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toonMat(0xffe6ee))
    domeLid.position.set(0, 4.32, -0.1)
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 8), toonMat(0xe85a82))
    straw.position.set(0.18, 4.78, -0.1)
    straw.rotation.z = -0.26
    g.add(bobaCup, domeLid, straw)
    modelLib.mount(g, 'vox:cafe-table', { x: -1.35, y: 0, z: 2.05, scale: 0.7, inspect: inspectInfo })
    modelLib.mount(g, 'vox:sandwich-board', { x: 1.45, y: 0, z: 1.95, scale: 0.72, inspect: inspectInfo })
    addRearDetails(4.1, 2.9, -1.65, 0xe88ca2, 1)
    addSign(3.4, 0.56, 2.66, 1.52, '#c74d72', '#fff1b8', '奶茶·果茶')
    addFlatSnow(4.18, 3.08, 3.23, -0.15, 0, 0.065)

  // =========================================================================
  // I. 浪花汉堡 — Retro Red-Cream Diner + Giant 3D Cheeseburger + Delivery Bike!
  // =========================================================================
  } else if (s === 'burger') {
    labelY = 5.4
    makeBox(4.3, 2.85, 3.0, toonMat(0xfaefe0), 0, 1.42, -0.15, { parent: g, outline: 0.022 })
    makeBox(4.65, 0.36, 3.35, toonMat(0xd64034), 0, 3.0, -0.15, { parent: g, outline: 0.018 })
    addStripedAwning(g, 4.35, 0.9, 0, 2.25, 1.65, '#d83f32', '#fff7e8')
    makeBox(3.1, 1.35, 0.1, winMat, 0, 1.05, 1.38, { parent: g, cast: false })
    // Giant 3D Cheeseburger Sculpture on Roof
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.7, 0.24, 12), toonMat(0xe8a852))
    b1.position.set(0, 3.3, -0.1)
    const lettuce = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.12, 10), toonMat(0x5ec962))
    lettuce.position.set(0, 3.48, -0.1)
    const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.22, 12), toonMat(0x6e3620))
    patty.position.set(0, 3.65, -0.1)
    const cheese = makeBox(1.3, 0.08, 1.3, toonMat(0xffd242), 0, 3.78, -0.1, { parent: g })
    cheese.rotation.y = Math.PI / 4
    const topBun = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toonMat(0xeaa84c))
    topBun.position.set(0, 3.82, -0.1)
    g.add(b1, lettuce, patty, topBun)
    modelLib.mount(g, 'veh:delivery-bike', { x: 1.85, y: 0, z: 2.0, rotY: -0.6, scale: 0.7, inspect: inspectInfo })
    addSign(3.7, 0.6, 2.66, 1.54, '#c42e24', '#ffe066', '24H BURGER')
    addFlatSnow(4.42, 3.14, 3.18, -0.15, 0, 0.065)

  // =========================================================================
  // J. 铜炉记 — Vermilion Chinese Copper Hotpot Pavilion + Giant Brass Cauldron!
  // =========================================================================
  } else if (s === 'hotpot') {
    labelY = 5.8
    makeBox(4.5, 3.2, 3.2, toonMat(0x8e2822), 0, 1.6, -0.1, { parent: g, outline: 0.024 })
    // Golden trim & dark palace tiered roof
    makeBox(5.1, 0.36, 3.8, toonMat(0x3a3538), 0, 3.35, -0.1, { parent: g, outline: 0.02 })
    makeBox(4.2, 0.34, 3.0, toonMat(0x4a4246), 0, 3.7, -0.1, { parent: g })
    makeBox(2.9, 1.45, 0.1, winMat, 0, 1.15, 1.52, { parent: g, cast: false })
    // SIGNATURE PROP: Giant Brass Copper Hotpot Cauldron on Roof with Steam!
    const potBase = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.65, 0.62, 12), toonMat(0xdba246))
    potBase.position.set(0, 4.18, -0.1)
    const potChimney = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.95, 10), toonMat(0xe8b558))
    potChimney.position.set(0, 4.78, -0.1)
    g.add(potBase, potChimney)
    if (isOpen) addSteamStack(g, animProps, 0, 5.38, -0.1, 3)
    addLantern(g, -2.05, 2.6, 1.72, 0xff4433, isOpen)
    addLantern(g, 2.05, 2.6, 1.72, 0xff4433, isOpen)
    addSign(3.5, 0.62, 2.7, 1.66, '#5c1412', '#ffda6b', '铜锅涮肉')
    addFlatSnow(4.90, 3.60, 3.53, -0.1, 0, 0.075)
    addFlatSnow(4.00, 2.82, 3.87, -0.1, 0, 0.065)

  // =========================================================================
  // K. 渔火烧烤 — Late-Night Charcoal Skewer Stall + Food Truck + Glowing Grill!
  // =========================================================================
  } else if (s === 'bbq') {
    labelY = 4.6
    // Open-air wooden/iron night stall structure
    makeBox(4.4, 2.45, 2.8, toonMat(0x524038), 0, 1.22, -0.35, { parent: g, outline: 0.02 })
    makeBox(4.9, 0.28, 3.6, toonMat(0x9e3e2e), 0, 2.58, -0.1, { parent: g, outline: 0.016 })
    // Glowing Charcoal Grill right in front!
    makeBox(1.8, 0.82, 0.58, toonMat(0x3a3e48), -1.1, 0.41, 1.55, { parent: g, outline: 0.012 })
    makeBox(1.58, 0.1, 0.4, new THREE.MeshBasicMaterial({ color: isOpen ? 0xff6b2e : 0x333 }), -1.1, 0.85, 1.55, { parent: g, cast: false })
    if (isOpen) {
      addSteamStack(g, animProps, -1.1, 1.05, 1.55, 3)
      makeGlowSprite(0xff7838, 1.8, -1.1, 1.05, 1.55, 0.35, g)
    }
    // Parked food-truck / patio seating
    modelLib.mount(g, 'vox:cafe-table', { x: 1.3, y: 0, z: 1.75, scale: 0.72, inspect: inspectInfo })
    addLantern(g, -2.0, 2.18, 1.55, 0xff5a36, isOpen)
    addLantern(g, 0.0, 2.18, 1.55, 0xffa638, isOpen)
    addLantern(g, 2.0, 2.18, 1.55, 0xff5a36, isOpen)
    addSign(3.6, 0.6, 2.96, 1.48, '#5c1814', '#ffb84d', '深夜烤串')
    addFlatSnow(4.72, 3.42, 2.72, -0.1, 0, 0.085)

  // =========================================================================
  // L. 红汤记麻辣烫 — Spicy Red-Orange Self-Serve Display Counter Shop!
  // =========================================================================
  } else if (s === 'malatang') {
    labelY = 5.0
    modelLib.mount(g, 'kay:building-f', { x: 0, y: 0, z: -0.2, scale: 2.05, tint: 0xffe4d8, inspect: inspectInfo })
    // Chilled colorful ingredient showcase counter right outside
    makeBox(2.4, 0.92, 0.65, new THREE.MeshBasicMaterial({ map: makeShelfTex(15) }), -0.6, 0.46, 1.55, { parent: g, cast: false })
    makeBox(2.5, 0.12, 0.72, toonMat(0xd64030), -0.6, 0.95, 1.55, { parent: g })
    modelLib.mount(g, 'veh:delivery-bike', { x: 1.65, y: 0, z: 1.7, rotY: -0.5, scale: 0.68, inspect: inspectInfo })
    addSteamStack(g, animProps, -1.2, 1.35, 1.4, 2)
    addSign(3.5, 0.56, 2.45, 1.45, '#9e1c18', '#ffe074', '麻辣烫·拌')

  // =========================================================================
  // M. 湾里人家 — Cozy Home-Style Eatery (4-sided Kenney-A + Awning + Planters + Easel)
  // =========================================================================
  } else if (s === 'kitchen') {
    labelY = 6.0
    modelLib.mount(g, 'ken:building-a', { x: 0, y: 0, z: -0.2, scale: 3.7, tint: 0xffefe0, inspect: inspectInfo })
    addStripedAwning(g, 3.6, 0.85, 0, 2.05, 2.05, '#c94f3d', '#fff6e8')
    modelLib.mount(g, 'vox:flower-planter', { x: -1.65, y: 0, z: 2.05, scale: 0.68, inspect: inspectInfo })
    modelLib.mount(g, 'vox:sandwich-board', { x: 1.6, y: 0, z: 2.05, scale: 0.72, inspect: inspectInfo })
    addSign(3.4, 0.56, 2.55, 1.9, '#6e3b1f', '#ffd884', '家常菜')

  // =========================================================================
  // N. 青屿大学二食堂 — Spacious Campus Canteen + Bike Racks & Student Bicycles!
  // =========================================================================
  } else if (s === 'canteen') {
    labelY = 5.4
    modelLib.mount(g, 'ken:building-k', { x: 0, y: 0, z: -0.25, scale: 2.5, tint: 0xfff7ec, inspect: inspectInfo })
    modelLib.mount(g, 'vox:bike-rack', { x: -1.35, y: 0, z: 1.75, scale: 0.72, inspect: inspectInfo })
    modelLib.mount(g, 'veh:bicycle', { x: -1.8, y: 0, z: 1.85, rotY: 0.2, scale: 0.64, inspect: inspectInfo })
    modelLib.mount(g, 'veh:bicycle', { x: -0.95, y: 0, z: 1.85, rotY: -0.15, scale: 0.64, inspect: inspectInfo })
    modelLib.mount(g, 'vox:bench-modern', { x: 1.45, y: 0, z: 1.85, scale: 0.7, inspect: inspectInfo })
    addSign(3.8, 0.6, 2.85, 1.35, '#8c4218', '#ffe384', '大学二食堂')

  // =========================================================================
  // O. 老城电影院 — Vintage Art-Deco Cinema + Illuminated Movie Posters + Marquee!
  // =========================================================================
  } else if (s === 'cinema') {
    labelY = 5.8
    makeBox(4.8, 4.3, 3.3, toonMat(0x6e3136), 0, 2.15, -0.15, { parent: g, outline: 0.026 })
    // Art-deco stepped crown
    makeBox(5.1, 0.42, 3.6, toonMat(0x471d22), 0, 4.45, -0.15, { parent: g, outline: 0.02 })
    makeBox(3.4, 0.55, 2.4, toonMat(0x5c272c), 0, 4.88, -0.15, { parent: g })
    // Glowing projecting marquee canopy
    makeBox(4.2, 0.36, 1.15, toonMat(0xc43b33), 0, 2.45, 1.88, { parent: g, outline: 0.016 })
    makeBox(4.26, 0.1, 1.2, new THREE.MeshBasicMaterial({ color: 0xffe47a }), 0, 2.66, 1.88, { parent: g, cast: false })
    // 3 Vibrant Movie Poster Cases
    const posterCols = ['#e87842', '#3f84d6', '#d8a63c']
    posterCols.forEach((c, idx) => {
      makeBox(0.92, 1.32, 0.1, toonMat(0x2d181a), -1.45 + idx * 1.45, 1.22, 1.54, { parent: g })
      makeBox(0.78, 1.18, 0.12, new THREE.MeshBasicMaterial({ color: c }), -1.45 + idx * 1.45, 1.22, 1.56, { parent: g, cast: false })
    })
    // Red carpet entrance strip + rear brick wall details
    makeBox(1.4, 0.04, 1.2, toonMat(0xb82e2e), 0, 0.04, 2.1, { parent: g, cast: false })
    addRearDetails(4.8, 4.3, -1.8, 0x471d22, 2)
    addSign(4.2, 0.72, 3.55, 1.62, '#3a141a', '#ffd966', 'CINEMA')
    addFlatSnow(4.90, 3.42, 4.66, -0.15, 0, 0.075)
    addFlatSnow(3.24, 2.24, 5.155, -0.15, 0, 0.085)
    addFlatSnow(4.02, 1.02, 2.71, 1.88, 0, 0.065)

  // =========================================================================
  // P. 福来棋牌室 — 4-Sided Brick Parlor + Red Lanterns + Outdoor Tea Table!
  // =========================================================================
  } else if (s === 'cards') {
    labelY = 6.0
    modelLib.mount(g, 'ken:building-b', { x: 0, y: 0, z: -0.2, scale: 3.7, tint: 0xffece0, inspect: inspectInfo })
    addLantern(g, -1.55, 2.2, 1.95, 0xe84232, isOpen)
    addLantern(g, 1.55, 2.2, 1.95, 0xe84232, isOpen)
    modelLib.mount(g, 'vox:bench', { x: 0, y: 0, z: 2.15, scale: 0.68, inspect: inspectInfo })
    addVerticalBanner(g, '棋牌', 2.05, 2.7, 1.2, '#781d18', '#ffd966')
    addSign(3.4, 0.56, 2.65, 1.92, '#6e1e18', '#ffd86b', '牌桌·大麦茶')

  // =========================================================================
  // Q. 织岸服装店 — 4-Sided Chic Boutique + Glass Mannequin Showcase + Flowers!
  // =========================================================================
  } else if (s === 'clothes') {
    labelY = 5.6
    modelLib.mount(g, 'ken:building-h', { x: 0, y: 0, z: -0.2, scale: 3.6, tint: 0xffeef4, inspect: inspectInfo })
    addStripedAwning(g, 3.6, 0.85, 0, 2.1, 2.0, '#d87094', '#fff7fa')
    // Showcase window box with 3 colorful miniature mannequins!
    makeBox(2.5, 1.35, 0.6, toonMat(0xfff5f8, { transparent: true, opacity: 0.35 }), 0, 0.72, 2.05, { parent: g, cast: false })
    ;[0xe86c88, 0x62a8db, 0xf2c652].forEach((dressCol, i) => {
      const mx = -0.7 + i * 0.7
      const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.65, 8), toonMat(dressCol))
      skirt.position.set(mx, 0.42, 2.05)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), toonMat(0xfae2d2))
      head.position.set(mx, 0.9, 2.05)
      g.add(skirt, head)
    })
    modelLib.mount(g, 'vox:flower-planter', { x: -1.85, y: 0, z: 2.1, scale: 0.68, inspect: inspectInfo })
    addSign(3.5, 0.56, 2.75, 1.92, '#6e2d48', '#ffd0de', 'BOUTIQUE')

  // =========================================================================
  // Q2. 泽木服饰 — Warm Natural-Wood Fashion & Footwear Boutique + Fitting Room!
  // =========================================================================
  } else if (s === 'zemu_fashion') {
    labelY = 5.6
    // 奶油米白墙体 + 深胡桃木底座与挑檐
    makeBox(4.7, 3.55, 3.2, toonMat(0xf5eee2), 0, 1.78, -0.15, { parent: g, outline: 0.022 })
    makeBox(4.78, 0.28, 3.28, toonMat(0x6e4e35), 0, 0.14, -0.15, { parent: g })
    makeBox(5.05, 0.36, 3.58, toonMat(0x5a3e28), 0, 3.68, -0.15, { parent: g, outline: 0.018 })
    // 标志性「泽木」竖向原木格栅立面装饰条（二层立面）
    for (let i = -3; i <= 3; i++) {
      makeBox(0.12, 1.15, 0.14, toonMat(0xa5754a), i * 0.58, 2.86, 1.48, { parent: g })
    }
    // 二层暖光试衣间落地窗 + 米杏拉帘轮廓
    makeBox(2.8, 0.92, 0.1, winMat, 0, 2.86, 1.44, { parent: g, cast: false })
    makeBox(0.65, 0.92, 0.12, toonMat(0xe6d2b5), -1.05, 2.86, 1.45, { parent: g, cast: false })
    makeBox(0.65, 0.92, 0.12, toonMat(0xe6d2b5), 1.05, 2.86, 1.45, { parent: g, cast: false })
    // 一层超大落地时尚玻璃橱窗（左侧挂衣架 + 右侧阶梯鞋履陈列架）
    makeBox(3.75, 1.55, 0.12, toonMat(0x4a3525), 0, 1.05, 1.46, { parent: g })
    makeBox(3.55, 1.38, 0.14, isOpen ? new THREE.MeshBasicMaterial({ color: 0xfff0cc }) : toonMat(0x3a4458), 0, 1.05, 1.48, {
      parent: g,
      cast: false,
    })
    // 入口木框雨篷
    makeBox(4.65, 0.16, 0.85, toonMat(0x8e623d), 0, 2.02, 1.78, { parent: g, outline: 0.012 })
    // 橱窗前突出式服装挂杆（4件原木色系/雾霾蓝大衣）
    makeBox(1.55, 0.06, 0.06, toonMat(0x3c3430), -1.05, 1.42, 1.72, { parent: g })
    ;[0xc99c6e, 0x6f8fa8, 0xe8dfd0, 0x748f6e].forEach((col, i) => {
      makeBox(0.28, 0.68, 0.14, toonMat(col), -1.55 + i * 0.34, 1.05, 1.72, { parent: g })
    })
    // 右侧阶梯鞋履陈列架（红/白/焦糖微缩鞋靴）
    makeBox(1.25, 0.42, 0.36, toonMat(0xb88656), 1.15, 0.44, 1.74, { parent: g })
    makeBox(1.1, 0.28, 0.24, toonMat(0xcfa070), 1.15, 0.78, 1.68, { parent: g })
    ;[0xffffff, 0xb8523e, 0x3b485c].forEach((sc, i) => {
      makeBox(0.22, 0.14, 0.28, toonMat(sc), 0.78 + i * 0.36, 0.72, 1.78, { parent: g })
      makeBox(0.22, 0.16, 0.24, toonMat(i === 1 ? 0xd9a86c : 0xf4f0e8), 0.78 + i * 0.36, 0.98, 1.68, { parent: g })
    })
    // 门口时尚立牌 + 原木花箱 + 360° 背面窗户细节
    modelLib.mount(g, 'vox:sandwich-board', { x: -2.05, y: 0, z: 1.95, scale: 0.68, inspect: inspectInfo })
    addWindowFlowerBox(g, 1.65, 0, 2.02, 0, 'warm')
    addRearDetails(4.7, 3.55, -1.75, 0x6e4e35, 2)
    addSign(3.7, 0.6, 2.38, 1.62, '#4a311e', '#f5dca4', '服饰·鞋履·试衣')
    // 主顶与入口雨篷双层贴合积雪
    addFlatSnow(4.86, 3.40, 3.86, -0.15, 0, 0.085)
    addFlatSnow(4.48, 0.72, 2.10, 1.78, 0, 0.06)

  // =========================================================================
  // R. 旧书店 — Warm Timber Literary Bookshop + Bookshelf Window + Outdoor Newsstand!
  // =========================================================================
  } else if (s === 'bookstore') {
    labelY = 5.2
    makeBox(4.3, 3.0, 3.1, toonMat(0xeedcc2), 0, 1.5, -0.15, { parent: g, outline: 0.022 })
    // Pitched warm brown wooden gable roof
    const gable = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.35, 4), toonMat(0x745036))
    gable.position.set(0, 3.68, -0.15)
    gable.rotation.y = Math.PI / 4
    gable.scale.set(1.06, 1, 0.82)
    gable.castShadow = true
    addOutline(gable, 0.018)
    g.add(gable)
    // Glowing wall-to-wall bookshelf showcase window
    makeBox(2.7, 1.55, 0.1, new THREE.MeshBasicMaterial({ map: makeShelfTex(22) }), -0.45, 1.08, 1.44, { parent: g, cast: false })
    makeBox(0.95, 1.85, 0.12, toonMat(0x5e3c24), 1.35, 0.94, 1.44, { parent: g })
    // Outdoor secondhand book stand + cozy bench
    modelLib.mount(g, 'vox:newsstand', { x: -1.45, y: 0, z: 2.05, scale: 0.62, inspect: inspectInfo })
    modelLib.mount(g, 'vox:bench', { x: 1.25, y: 0, z: 2.05, scale: 0.66, inspect: inspectInfo })
    addSign(3.4, 0.56, 2.55, 1.54, '#4c3220', '#f4cc84', '旧书·连环画')
    addPitchedSnowCap(3.4, 1.35, 0, 3.68, -0.15, 1.06, 0.82)

  // =========================================================================
  // S. 南枝花坊 — Translucent Botanical Glass Conservatory + 4 Overflowing Flowerbeds!
  // =========================================================================
  } else if (s === 'flowers') {
    labelY = 4.6
    // Brick base plinth + Mint-tinted Glass Greenhouse Walls & Pitched Glass Roof!
    makeBox(4.4, 0.72, 3.2, toonMat(0xeedcc8), 0, 0.36, -0.15, { parent: g, outline: 0.018 })
    makeBox(
      4.2,
      2.15,
      3.0,
      new THREE.MeshToonMaterial({ color: 0xcbf2e2, transparent: true, opacity: 0.55, gradientMap: toonMat(0xffffff).gradientMap }),
      0,
      1.78,
      -0.15,
      { parent: g, cast: false }
    )
    // White conservatory ribs
    for (const fx of [-2.1, -0.7, 0.7, 2.1]) {
      makeBox(0.1, 2.2, 0.1, toonMat(0xfaf8f2), fx, 1.8, 1.36, { parent: g })
    }
    const glassRoof = new THREE.Mesh(
      new THREE.ConeGeometry(3.25, 1.25, 4),
      new THREE.MeshToonMaterial({ color: 0xb6ecd8, transparent: true, opacity: 0.65, gradientMap: toonMat(0xffffff).gradientMap })
    )
    glassRoof.position.set(0, 3.48, -0.15)
    glassRoof.rotation.y = Math.PI / 4
    glassRoof.scale.set(1.06, 1, 0.82)
    g.add(glassRoof)
    // Lush indoor blooms visible inside greenhouse
    for (const [bx, bz, bc] of [[-1.1, 0, 0xf2789b], [0, -0.3, 0x62b86a], [1.1, 0.1, 0xffd25a]] as const) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), toonMat(bc))
      bush.position.set(bx, 1.15, bz)
      g.add(bush)
    }
    // 3 Voxel flower planters bursting with blooms out front!
    modelLib.mount(g, 'vox:flower-planter', { x: -1.5, y: 0, z: 1.9, scale: 0.78, inspect: inspectInfo })
    modelLib.mount(g, 'vox:flower-planter', { x: 0.0, y: 0, z: 1.9, scale: 0.78, inspect: inspectInfo })
    modelLib.mount(g, 'vox:flower-planter', { x: 1.5, y: 0, z: 1.9, scale: 0.78, inspect: inspectInfo })
    addSign(3.4, 0.56, 2.72, 1.5, '#2b6a4e', '#ffd4e6', '鲜花·盆栽')
    // 温室尖顶顶部轻薄霜雪帽（保留通透薄荷玻璃檐边）
    addPitchedSnowCap(2.9, 1.05, 0, 3.58, -0.15, 1.04, 0.8)

  // =========================================================================
  // T. 车行 / 铁马修车铺 — Steel Garage Workshop + Lined-Up Bicycles, Scooters & Moto!
  // =========================================================================
  } else if (s === 'bikeshop') {
    labelY = 4.6
    makeBox(4.6, 2.85, 3.1, toonMat(0xdce6ee), 0, 1.42, -0.2, { parent: g, outline: 0.022 })
    makeBox(4.85, 0.34, 3.4, toonMat(0x3a648a), 0, 2.98, -0.2, { parent: g, outline: 0.018 })
    // Corrugated steel roll-up shutter garage door!
    const shutterTex = canvasTex(128, 128, (ctx) => {
      ctx.fillStyle = '#7c8a9a'
      ctx.fillRect(0, 0, 128, 128)
      for (let y = 0; y < 128; y += 12) {
        ctx.fillStyle = '#5a6676'
        ctx.fillRect(0, y, 128, 4)
      }
    })
    makeBox(2.4, 1.9, 0.14, toonMat(0xffffff, { map: shutterTex }), -0.75, 0.96, 1.38, { parent: g })
    makeBox(1.1, 1.2, 0.1, winMat, 1.35, 1.25, 1.38, { parent: g, cast: false })
    // SIGNATURE PROPS: Real Voxel Bicycles, Scooter & Motorcycle lined up out front!
    modelLib.mount(g, 'vox:bike-rack', { x: -1.1, y: 0, z: 2.0, scale: 0.72, inspect: inspectInfo })
    modelLib.mount(g, 'veh:bicycle', { x: -1.7, y: 0, z: 2.05, rotY: 0.3, scale: 0.72, inspect: inspectInfo })
    modelLib.mount(g, 'veh:scooter', { x: -0.2, y: 0, z: 2.05, rotY: -0.25, scale: 0.72, inspect: inspectInfo })
    modelLib.mount(g, 'veh:moto', { x: 1.35, y: 0, z: 2.05, rotY: 0.45, scale: 0.72, inspect: inspectInfo })
    addRearDetails(4.6, 2.85, -1.75, 0x3a648a, 1)
    addSign(3.5, 0.58, 2.52, 1.5, '#1e3c5c', '#8ce0ff', '修车·充电')
    addFlatSnow(4.64, 3.20, 3.15, -0.2, 0, 0.085)

  // =========================================================================
  // U. 药房 (北山药房 / 湾口药房 / 杏安药房) — Clean Kenney-C + Glowing Green Cross!
  // =========================================================================
  } else if (s === 'pharmacy') {
    labelY = 5.4
    modelLib.mount(g, 'ken:building-c', { x: 0, y: 0, z: -0.15, scale: 3.9, tint: 0xf4fff9, inspect: inspectInfo })
    // Iconic Glowing 3D Green Medical Cross!
    const crossMat = new THREE.MeshBasicMaterial({ color: isOpen ? 0x3ef095 : 0x366650 })
    makeBox(0.75, 0.24, 0.18, crossMat, 1.45, 3.1, 1.85, { parent: g, cast: false })
    makeBox(0.24, 0.75, 0.18, crossMat, 1.45, 3.1, 1.85, { parent: g, cast: false })
    if (isOpen) makeGlowSprite(0x4effa6, 1.7, 1.45, 3.1, 2.05, 0.32, g)
    addSign(3.3, 0.56, 2.45, 1.98, '#176647', '#8affcc', '药房')

  // =========================================================================
  // V. 湾口动物医院 — Kenney-F Clinic + Paw/Cross Sign + Rescue Van!
  // =========================================================================
  } else if (s === 'vet_clinic') {
    labelY = 6.4
    modelLib.mount(g, 'ken:building-f', { x: -0.5, y: 0, z: -0.2, scale: 3.35, tint: 0xf0fcff, inspect: inspectInfo })
    modelLib.mount(g, 'veh:ambulance', { x: 1.95, y: 0, z: 1.65, rotY: 0.4, scale: 0.54, inspect: inspectInfo })
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xff6b7a })
    makeBox(0.65, 0.2, 0.16, crossMat, -0.5, 3.5, 1.65, { parent: g, cast: false })
    makeBox(0.2, 0.65, 0.16, crossMat, -0.5, 3.5, 1.65, { parent: g, cast: false })
    addSign(3.7, 0.58, 2.65, 1.75, '#1b5a78', '#ffd2de', '动物医院')

  // =========================================================================
  // W. 毛孩子宠物 & 暖爪宠物收容所 — Honey Wood Pet House + Fenced Yard + Doghouse!
  // =========================================================================
  } else if (s === 'petshop' || s === 'pet_shelter') {
    labelY = 4.9
    const isShelter = s === 'pet_shelter'
    makeBox(4.2, 2.75, 2.9, toonMat(isShelter ? 0xf6f8ef : 0xfdf0cf), 0, 1.38, -0.35, { parent: g, outline: 0.022 })
    makeBox(4.55, 0.36, 3.25, toonMat(isShelter ? 0x5ca88a : 0xe4924b), 0, 2.9, -0.35, { parent: g, outline: 0.018 })
    makeBox(2.4, 1.25, 0.1, winMat, -0.4, 1.1, 1.14, { parent: g, cast: false })
    // Cute Fenced Front Play-Yard + Miniature Red-Roofed Doghouse!
    makeBox(4.3, 0.08, 1.5, toonMat(0x88c26e), 0, 0.04, 1.85, { parent: g, cast: false })
    for (const fx of [-2.0, -1.0, 1.0, 2.0]) {
      makeBox(0.1, 0.55, 0.1, toonMat(0xf8f2e6), fx, 0.28, 2.55, { parent: g })
    }
    makeBox(4.1, 0.08, 0.08, toonMat(0xf8f2e6), 0, 0.45, 2.55, { parent: g })
    // Miniature Doghouse inside yard
    makeBox(0.75, 0.62, 0.72, toonMat(0xe8c48e), -1.3, 0.35, 1.85, { parent: g, outline: 0.01 })
    const dogRoof = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.42, 4), toonMat(0xd85542))
    dogRoof.position.set(-1.3, 0.86, 1.85)
    dogRoof.rotation.y = Math.PI / 4
    g.add(dogRoof)
    modelLib.mount(g, 'vox:flower-planter', { x: 1.25, y: 0, z: 1.85, scale: 0.68, inspect: inspectInfo })
    addSign(3.8, 0.58, 2.48, 1.22, isShelter ? '#24664e' : '#8a4a1a', '#ffe696', isShelter ? '领养猫狗' : '宠物生活')
    addFlatSnow(4.35, 3.06, 3.08, -0.35, 0, 0.085)
    addPitchedSnowCap(0.65, 0.42, -1.3, 0.86, 1.85, 1, 1)

  // =========================================================================
  // X. 坡东家居城 — Wide Showroom (Kenney-E) + Delivery Box Truck!
  // =========================================================================
  } else if (s === 'furniture') {
    labelY = 5.0
    modelLib.mount(g, 'ken:building-e', { x: -0.5, y: 0, z: -0.2, scale: 3.1, tint: 0xfff6ea, inspect: inspectInfo })
    modelLib.mount(g, 'veh:box-truck', { x: 2.3, y: 0, z: 1.55, rotY: 0.35, scale: 0.56, inspect: inspectInfo })
    addSign(4.2, 0.64, 2.95, 1.48, '#6e4222', '#ffe088', '家具·家电')

  // =========================================================================
  // Y. 潮汐生活超市 / 青禾超市 — Kenney-I Supermarket + Delivery Van + Vending!
  // =========================================================================
  } else if (s === 'supermarket') {
    labelY = 6.2
    modelLib.mount(g, 'ken:building-i', { x: -0.3, y: 0, z: -0.2, scale: 3.15, inspect: inspectInfo })
    modelLib.mount(g, 'veh:van', { x: 2.2, y: 0, z: 1.85, rotY: -0.45, scale: 0.55, inspect: inspectInfo })
    modelLib.mount(g, 'vox:vending', { x: -2.1, y: 0, z: 1.8, scale: 0.7, inspect: inspectInfo })
    addSign(4.1, 0.64, 3.05, 1.98, '#1a4f78', '#ffe37a', '生活超市')

  // =========================================================================
  // Z. 海湾证券交易所 — Neoclassical Colonnade + Live LED Stock Ticker + Plaza Clock!
  // =========================================================================
  } else if (s === 'exchange') {
    labelY = 7.8
    modelLib.mount(g, 'ken:building-l', { x: 0, y: 0, z: -0.5, scale: 3.1, tint: 0xf5f0e6, inspect: inspectInfo })
    // Neoclassical front portico & 4 Roman columns
    makeBox(4.8, 0.35, 1.6, toonMat(0xdcd3c2), 0, 0.18, 1.7, { parent: g })
    for (const cx of [-1.8, -0.6, 0.6, 1.8]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.2, 10), toonMat(0xf4efe4))
      col.position.set(cx, 1.9, 2.15)
      col.castShadow = true
      g.add(col)
    }
    makeBox(4.8, 0.45, 1.4, toonMat(0xe4dac8), 0, 3.68, 1.85, { parent: g, outline: 0.016 })
    // Live LED Stock Market Ticker Screen!
    const tickerTex = canvasTex(256, 96, (ctx) => {
      ctx.fillStyle = '#0e1726'
      ctx.fillRect(0, 0, 256, 96)
      ctx.fillStyle = '#ff5a52'
      ctx.font = 'bold 26px monospace'
      ctx.fillText('BAY +2.4% ▲', 14, 38)
      ctx.fillStyle = '#4ad888'
      ctx.fillText('FISH -0.8% ▼', 14, 76)
    })
    makeBox(3.2, 1.05, 0.14, new THREE.MeshBasicMaterial({ map: tickerTex }), 0, 2.45, 2.34, { parent: g, cast: false })
    modelLib.mount(g, 'vox:street-clock', { x: 2.55, y: 0, z: 2.2, scale: 0.72, inspect: inspectInfo })
    addSign(4.2, 0.64, 4.25, 2.28, '#1a2b48', '#f0ca6b', 'EXCHANGE')

  // =========================================================================
  // AA. 温汐酒店（海滨店）— Coastal Skyscraper Hotel + Fountain Forecourt + Taxi!
  // =========================================================================
  } else if (s === 'hotel') {
    labelY = 10.6
    modelLib.mount(g, 'ken:sky-a', { x: 0, y: 0, z: -0.35, scale: 3.15, tint: 0xf4faff, inspect: inspectInfo })
    // Grand entrance canopy
    makeBox(3.6, 0.24, 1.5, toonMat(0x285680), 0, 2.15, 2.25, { parent: g, outline: 0.015 })
    modelLib.mount(g, 'veh:taxi', { x: 2.0, y: 0, z: 2.45, rotY: -0.9, scale: 0.58, inspect: inspectInfo })
    modelLib.mount(g, 'vox:flower-planter', { x: -1.85, y: 0, z: 2.3, scale: 0.72, inspect: inspectInfo })
    addSign(4.0, 0.68, 9.2, 1.85, '#193d64', '#9be0ff', 'HOTEL')

  // =========================================================================
  // AB. 彩票站 — Lucky Red & Gold Street Kiosk (Voxel Newsstand + Lantern Canopy)
  // =========================================================================
  } else if (s === 'lottery') {
    labelY = 4.2
    makeBox(3.4, 0.16, 2.6, toonMat(0xe5d4be), 0, 0.08, 0, { parent: g })
    modelLib.mount(g, 'vox:newsstand', { x: 0, y: 0.12, z: -0.1, scale: 0.92, tint: 0xffe4cc, inspect: inspectInfo })
    makeBox(3.2, 0.22, 2.2, toonMat(0xd9382e), 0, 3.05, -0.1, { parent: g, outline: 0.014 })
    modelLib.mount(g, 'vox:sandwich-board', { x: 1.45, y: 0.1, z: 1.05, scale: 0.7, inspect: inspectInfo })
    addSign(3.1, 0.56, 3.45, 0.95, '#b82018', '#ffe45e', '幸运彩票')
    addFlatSnow(3.04, 2.04, 3.16, -0.1, 0, 0.08)

  // =========================================================================
  // AC. 暖潮洗浴中心 — Coastal Japanese Sento Bathhouse + Blue "汤" Noren + Steam Chimney!
  // =========================================================================
  } else if (s === 'bathhouse') {
    labelY = 5.6
    makeBox(4.6, 3.1, 3.3, toonMat(0xf4ead8), 0, 1.55, -0.1, { parent: g, outline: 0.022 })
    // Deep indigo coastal tiled roof
    const bRoof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.4, 4), toonMat(0x2c4b6e))
    bRoof.position.set(0, 3.8, -0.1)
    bRoof.rotation.y = Math.PI / 4
    bRoof.scale.set(1.08, 1, 0.85)
    bRoof.castShadow = true
    addOutline(bRoof, 0.018)
    g.add(bRoof)
    // Tall red-brick bathhouse chimney puffing generous cozy steam!
    const chim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 3.2, 10), toonMat(0xa64e3d))
    chim.position.set(1.75, 4.1, -0.85)
    chim.castShadow = true
    g.add(chim)
    addSteamStack(g, animProps, 1.75, 5.85, -0.85, 4)
    // SIGNATURE PROP: Indigo "汤" Noren Entrance Curtain!
    const norenTex = canvasTex(192, 96, (ctx) => {
      ctx.fillStyle = '#244b7a'
      ctx.fillRect(0, 0, 192, 96)
      ctx.fillStyle = '#0e1e36'
      ctx.fillRect(62, 22, 6, 74)
      ctx.fillRect(124, 22, 6, 74)
      ctx.fillStyle = '#fff8ea'
      ctx.font = 'bold 54px "Microsoft YaHei", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('汤', 96, 52)
    })
    makeBox(2.2, 1.1, 0.1, new THREE.MeshBasicMaterial({ map: norenTex }), 0, 1.48, 1.62, { parent: g, cast: false })
    addLantern(g, -1.55, 1.95, 1.75, 0xffd074, true)
    addLantern(g, 1.55, 1.95, 1.75, 0xffd074, true)
    addSign(3.8, 0.6, 2.75, 1.66, '#1c3b62', '#8ce0ff', '24H 暖汤')
    addPitchedSnowCap(3.6, 1.4, 0, 3.8, -0.1, 1.08, 0.85)

  // =========================================================================
  // AD. 拾力健身 (3 Distinct Branches: Residential / Seaside Pool / Campus Climbing Wall!)
  // =========================================================================
  } else if (s === 'gym_res' || s === 'gym_sea' || s === 'gym_campus') {
    const key = s === 'gym_sea' ? 'ken:building-m' : s === 'gym_campus' ? 'ken:building-d' : 'ken:building-h'
    const sc = s === 'gym_sea' ? 2.6 : 3.55
    const topY = s === 'gym_sea' ? 8.3 : 4.75
    labelY = topY + 1.4
    modelLib.mount(g, key, { x: s === 'gym_sea' ? -0.9 : 0, y: 0, z: -0.2, scale: sc, inspect: inspectInfo })
    // SIGNATURE PROP: Giant 3D Fitness Barbell Sculpture on Roof!
    const bx = s === 'gym_sea' ? -0.9 : 0
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.5, 8), toonMat(0xdce4ee))
    bar.rotation.z = Math.PI / 2
    bar.position.set(bx, topY + 0.55, -0.2)
    const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 10), toonMat(0x2e3646))
    w1.rotation.z = Math.PI / 2
    w1.position.set(bx - 1.0, topY + 0.55, -0.2)
    const w2 = w1.clone()
    w2.position.set(bx + 1.0, topY + 0.55, -0.2)
    g.add(bar, w1, w2)
    if (s === 'gym_sea') {
      // Seaside Branch Exclusive: Sparkling Turquoise Swimming Pool Deck!
      makeBox(2.8, 0.22, 3.6, toonMat(0xebe4d6), 1.9, 0.11, 0.2, { parent: g })
      makeBox(2.2, 0.26, 3.0, new THREE.MeshBasicMaterial({ color: 0x52d4f0 }), 1.9, 0.14, 0.2, { parent: g, cast: false })
      modelLib.mount(g, 'ken:parasol-a', { x: 2.1, y: 0.2, z: -0.9, scale: 2.8, inspect: inspectInfo })
    } else if (s === 'gym_campus') {
      // Campus Branch Exclusive: Colorful Outdoor Bouldering / Climbing Wall!
      makeBox(0.35, 3.8, 2.6, toonMat(0xe8d5b8), 1.95, 1.9, -0.1, { parent: g, outline: 0.015 })
      const holdCols = [0xe84c3d, 0x3da8e6, 0xf2c94c, 0x56c268, 0x9b59b6]
      for (let i = 0; i < 12; i++) {
        makeBox(0.16, 0.16, 0.16, toonMat(holdCols[i % holdCols.length]), 2.15, 0.65 + (i % 4) * 0.85, -0.95 + Math.floor(i / 4) * 0.9, { parent: g })
      }
    }
    addSign(3.8, 0.6, 2.8, 1.8, '#17544d', '#7affd4', s === 'gym_sea' ? '健身·泳池' : s === 'gym_campus' ? '健身·攀岩' : '健身房')

  // =========================================================================
  // AE. 废品回收站 — Fenced Scrapyard + Blue Tin Shed + Dumpsters + Pickup Truck!
  // =========================================================================
  } else if (s === 'recycle') {
    labelY = 4.2
    makeBox(5.6, 0.12, 4.4, toonMat(0x9a968e), 0, 0.06, 0, { parent: g, cast: false })
    makeBox(2.8, 2.2, 2.2, toonMat(0x4b779e), -1.2, 1.15, -0.8, { parent: g, outline: 0.018 })
    makeBox(3.1, 0.2, 2.5, toonMat(0x3a5f80), -1.2, 2.32, -0.8, { parent: g })
    modelLib.mount(g, 'vox:dumpster', { x: 1.5, y: 0.08, z: -0.9, rotY: 0, scale: 0.78, inspect: inspectInfo })
    modelLib.mount(g, 'vox:recycling', { x: -1.4, y: 0.08, z: 1.2, rotY: 0, scale: 0.78, inspect: inspectInfo })
    modelLib.mount(g, 'veh:pickup', { x: 1.35, y: 0.08, z: 1.1, rotY: -0.4, scale: 0.56, inspect: inspectInfo })
    addSign(3.5, 0.56, 2.1, 0.4, '#364d63', '#ffd866', '老马过秤')
    addFlatSnow(2.92, 2.34, 2.42, -0.8, -1.2, 0.08)

  // =========================================================================
  // AF. 稳途驾校 — Real Asphalt Driving Practice Track + Orange Cones + Cars!
  // =========================================================================
  } else if (s === 'driving') {
    labelY = 4.6
    makeBox(8.6, 0.14, 5.2, toonMat(0x4a5264), 0, 0.07, 0, { parent: g, cast: false })
    // Crisp white reverse-parking bay markings
    makeBox(3.4, 0.03, 0.14, new THREE.MeshBasicMaterial({ color: 0xf4f0e4 }), 1.8, 0.15, -1.6, { parent: g, cast: false })
    makeBox(3.4, 0.03, 0.14, new THREE.MeshBasicMaterial({ color: 0xf4f0e4 }), 1.8, 0.15, 1.6, { parent: g, cast: false })
    makeBox(0.14, 0.03, 3.3, new THREE.MeshBasicMaterial({ color: 0xf4f0e4 }), 0.1, 0.15, 0, { parent: g, cast: false })
    // Enrollment office + 2-pillar entrance gate holding the sign cleanly + 2 training cars + 4 cones!
    makeBox(2.6, 2.3, 2.3, toonMat(0xeef4fa), -2.6, 1.2, -0.9, { parent: g, outline: 0.018 })
    makeBox(2.85, 0.26, 2.55, toonMat(0x305a8e), -2.6, 2.45, -0.9, { parent: g })
    makeBox(1.4, 1.0, 0.1, winMat, -2.6, 1.25, 0.28, { parent: g, cast: false })
    // Entrance Gate Pillars supporting the signboard (zero floating!)
    makeBox(0.24, 2.45, 0.24, toonMat(0x284e82), -1.85, 1.25, 2.38, { parent: g })
    makeBox(0.24, 2.45, 0.24, toonMat(0x284e82), 1.85, 1.25, 2.38, { parent: g })
    makeBox(4.0, 0.2, 0.26, toonMat(0x284e82), 0, 2.4, 2.38, { parent: g })
    modelLib.mount(g, 'veh:hatch-yellow', { x: 1.6, y: 0.12, z: -0.5, rotY: 0.25, scale: 0.56, inspect: inspectInfo })
    modelLib.mount(g, 'veh:sedan-blue', { x: 2.3, y: 0.12, z: 1.2, rotY: -1.4, scale: 0.56, inspect: inspectInfo })
    for (const [cx, cz] of [[0.2, -1.5], [0.2, 1.5], [3.4, -1.5], [3.4, 1.5]] as const) {
      modelLib.mount(g, 'vox:cone', { x: cx, y: 0.12, z: cz, scale: 0.72, inspect: inspectInfo })
    }
    addSign(3.5, 0.58, 2.66, 2.42, '#1f4478', '#ffdf66', '学车·考驾照')

  // =========================================================================
  // AG. Four Distinct Markets: Night Market / Snack Street / Veg Market / Flea Market
  // =========================================================================
  } else if (s === 'nightmarket' || s === 'snack_street') {
    labelY = 4.6
    makeBox(6.8, 0.14, 4.4, toonMat(0xd5c4ae), 0, 0.07, 0, { parent: g, cast: false })
    modelLib.mount(g, 'veh:food-truck', { x: -1.9, y: 0.12, z: -0.4, rotY: 0.15, scale: 0.56, inspect: inspectInfo })
    modelLib.mount(g, 'vox:hotdog-cart', { x: 0.6, y: 0.12, z: -0.6, rotY: 0, scale: 0.76, inspect: inspectInfo })
    modelLib.mount(g, 'vox:hotdog-cart', { x: 2.3, y: 0.12, z: -0.4, rotY: -0.25, scale: 0.74, inspect: inspectInfo })
    modelLib.mount(g, 'vox:cafe-table', { x: 0.3, y: 0.12, z: 1.35, scale: 0.72, inspect: inspectInfo })
    modelLib.mount(g, 'vox:cafe-table', { x: 2.1, y: 0.12, z: 1.35, scale: 0.72, inspect: inspectInfo })
    // Overhead festive lantern arch!
    makeBox(0.16, 3.1, 0.16, toonMat(0x8e2c24), -2.9, 1.55, 1.9, { parent: g })
    makeBox(0.16, 3.1, 0.16, toonMat(0x8e2c24), 2.9, 1.55, 1.9, { parent: g })
    makeBox(6.1, 0.22, 0.22, toonMat(0x8e2c24), 0, 3.05, 1.9, { parent: g })
    for (let lx = -2.0; lx <= 2.0; lx += 1.0) addLantern(g, lx, 2.7, 1.9, lx % 2 === 0 ? 0xff4c38 : 0xffb838, isOpen)
    addSign(3.8, 0.62, 3.45, 1.92, '#781d18', '#ffe066', s === 'nightmarket' ? '老街夜市' : '美食小吃')
  } else if (s === 'veg_market') {
    labelY = 4.5
    makeBox(5.6, 0.14, 4.2, toonMat(0xcac4b8), 0, 0.07, 0, { parent: g, cast: false })
    // Vaulted green-blue farmers market roof canopy on steel posts
    for (const [px, pz] of [[-2.4, -1.6], [2.4, -1.6], [-2.4, 1.2], [2.4, 1.2]] as const) {
      makeBox(0.18, 2.7, 0.18, toonMat(0x526478), px, 1.35, pz, { parent: g })
    }
    makeBox(5.4, 0.32, 3.4, toonMat(0x3a8c6e), 0, 2.82, -0.2, { parent: g, outline: 0.018 })
    // Vibrant produce crates (green veggies, orange carrots, red tomatoes!)
    const prodCols = [0x62be5e, 0xf29438, 0xe85648, 0xf2d04e]
    for (let i = 0; i < 4; i++) {
      makeBox(1.0, 0.72, 1.0, toonMat(0x9a6d44), -1.65 + i * 1.1, 0.44, -0.2, { parent: g })
      makeBox(0.84, 0.24, 0.84, toonMat(prodCols[i]), -1.65 + i * 1.1, 0.88, -0.2, { parent: g })
    }
    modelLib.mount(g, 'veh:pickup-red', { x: 1.9, y: 0.12, z: 1.6, rotY: -1.35, scale: 0.52, inspect: inspectInfo })
    addSign(3.4, 0.58, 3.2, 1.48, '#23684c', '#fff096', '新鲜果蔬')
  } else if (s === 'flea_market') {
    labelY = 4.2
    makeBox(5.8, 0.14, 4.2, toonMat(0xd6c7b2), 0, 0.07, 0, { parent: g, cast: false })
    const tentCols = [0xd69652, 0x6292a8, 0xc96c54]
    for (let i = -1; i <= 1; i++) {
      const tx = i * 1.85
      makeBox(1.5, 0.75, 1.3, toonMat(0x8e623c), tx, 0.45, -0.2, { parent: g })
      makeBox(1.65, 0.22, 1.55, toonMat(tentCols[i + 1]), tx, 1.98, -0.2, { parent: g, outline: 0.012 })
      makeBox(0.08, 1.9, 0.08, toonMat(0x6e4d32), tx - 0.72, 0.98, -0.85, { parent: g })
      makeBox(0.08, 1.9, 0.08, toonMat(0x6e4d32), tx + 0.72, 0.98, -0.85, { parent: g })
    }
    modelLib.mount(g, 'kay:box-a', { x: -1.6, y: 0.12, z: 1.25, scale: 2.0, inspect: inspectInfo })
    modelLib.mount(g, 'vox:bench', { x: 1.2, y: 0.12, z: 1.35, scale: 0.7, inspect: inspectInfo })
    addSign(3.6, 0.56, 2.55, 0.8, '#6e4926', '#ffe38c', '淘旧货·摆摊')

  // =========================================================================
  // AH. 海鲜排档 & 强盛鱼市 — Waterfront Seafood Patio vs Harbor Wholesale Fish Shed!
  // =========================================================================
  } else if (s === 'seafood') {
    labelY = 4.8
    makeBox(7.2, 0.18, 4.8, toonMat(0xc8d8e0), 0, 0.09, 0, { parent: g, cast: false })
    // Ocean-blue & coral kitchen pavilion
    makeBox(3.6, 2.6, 2.2, toonMat(0xf4f8fc), -1.5, 1.4, -1.0, { parent: g, outline: 0.02 })
    addStripedAwning(g, 3.8, 1.1, -1.5, 2.5, 0.45, '#2b7db8', '#ffffff')
    // Glowing Turquoise Live Seafood Glass Tank!
    makeBox(2.2, 1.05, 0.75, new THREE.MeshBasicMaterial({ color: 0x4de0f5 }), 1.85, 0.65, -1.1, { parent: g, cast: false })
    makeBox(2.3, 0.14, 0.85, toonMat(0x285a7a), 1.85, 1.2, -1.1, { parent: g })
    // Outdoor patio umbrella tables
    modelLib.mount(g, 'vox:cafe-table', { x: -1.9, y: 0.14, z: 1.4, scale: 0.78, inspect: inspectInfo })
    modelLib.mount(g, 'vox:cafe-table', { x: 0.3, y: 0.14, z: 1.4, scale: 0.78, inspect: inspectInfo })
    modelLib.mount(g, 'vox:cafe-table', { x: 2.3, y: 0.14, z: 1.4, scale: 0.78, inspect: inspectInfo })
    addLantern(g, -2.5, 2.4, 0.9, 0xffae4a, isOpen)
    addLantern(g, 0.5, 2.4, 0.9, 0xff6b4a, isOpen)
    addSign(3.8, 0.62, 3.05, 0.15, '#13446c', '#ffe074', '鲜活海鲜')
  } else if (s === 'fishmarket') {
    labelY = 4.8
    makeBox(6.8, 0.16, 4.6, toonMat(0x9fb0bc), 0, 0.08, 0, { parent: g, cast: false })
    // Large blue-steel harbor corrugated fish market canopy
    for (const [px, pz] of [[-2.9, -1.7], [2.9, -1.7], [-2.9, 1.1], [2.9, 1.1]] as const) {
      makeBox(0.22, 3.0, 0.22, toonMat(0x3e556b), px, 1.5, pz, { parent: g })
    }
    makeBox(6.4, 0.34, 3.6, toonMat(0x2f6c98), 0, 3.12, -0.3, { parent: g, outline: 0.018 })
    // 4 Blue Ice-Filled Fresh Fish Troughs with Silver Fish!
    for (let i = 0; i < 4; i++) {
      const fx = -2.1 + i * 1.4
      makeBox(1.15, 0.68, 1.1, toonMat(0x3a88c2), fx, 0.44, -0.35, { parent: g, outline: 0.01 })
      makeBox(0.98, 0.14, 0.92, toonMat(0xdff7ff), fx, 0.82, -0.35, { parent: g })
      makeBox(0.45, 0.1, 0.18, toonMat(0x96a8ba), fx - 0.12, 0.92, -0.45, { parent: g })
      makeBox(0.42, 0.1, 0.16, toonMat(0xb2c4d4), fx + 0.14, 0.92, -0.18, { parent: g })
    }
    modelLib.mount(g, 'veh:pickup-red', { x: 2.0, y: 0.12, z: 1.75, rotY: -1.45, scale: 0.56, inspect: inspectInfo })
    addSign(3.8, 0.62, 3.55, 1.5, '#164266', '#94ebff', '早市鲜鱼')

  // =========================================================================
  // AI. Multi-Building Landscaped Residential Compounds!
  // =========================================================================
  } else if (s === 'apartment_maple' || s === 'apartment_pine' || s === 'apartment_bay' || s === 'apartment_ginkgo') {
    labelY = 8.4
    // 住宅小区绿化台基 + 中央石板入户前坪（两侧留出独立草坪种植枫/松/橡/银杏，不再把树插在石板上）
    makeBox(8.2, 0.14, 5.4, toonMat(0x9fc284), 0, 0.07, 0, { parent: g, cast: false })
    makeBox(5.4, 0.16, 1.4, toonMat(0xd8cab6), 0, 0.09, 1.85, { parent: g, cast: false })
    if (s === 'apartment_maple') {
      // 猫熙痞的家：枫岭苑 5 栋! 4-sided warm apartment towers + Vivid Red Maple Trees + Archway Gate!
      modelLib.mount(g, 'ken:building-m', { x: -2.0, y: 0.1, z: -0.5, scale: 2.65, tint: 0xffeede, inspect: inspectInfo })
      modelLib.mount(g, 'ken:building-g', { x: 2.0, y: 0.1, z: -0.4, scale: 3.45, tint: 0xfff0e0, inspect: inspectInfo })
      addStylizedTree(g, -3.5, 0.12, 1.75, 'maple', 1.0)
      addStylizedTree(g, 3.5, 0.12, 1.75, 'maple', 0.95)
      addSign(3.6, 0.6, 2.2, 2.45, '#783422', '#ffcf74', '枫岭苑 · 5栋')
    } else if (s === 'apartment_pine') {
      modelLib.mount(g, 'ken:building-g', { x: -2.0, y: 0.1, z: -0.5, scale: 3.6, inspect: inspectInfo })
      modelLib.mount(g, 'ken:building-l', { x: 2.0, y: 0.1, z: -0.4, scale: 2.85, inspect: inspectInfo })
      addStylizedTree(g, -3.4, 0.12, 1.6, 'pine', 1.05)
      addStylizedTree(g, 3.4, 0.12, 1.6, 'pine', 0.98)
      addSign(3.3, 0.56, 2.1, 2.45, '#2b593c', '#f5df8c', '松园小区')
    } else if (s === 'apartment_bay') {
      modelLib.mount(g, 'ken:building-n', { x: -1.8, y: 0.1, z: -0.5, scale: 2.35, tint: 0xf4faff, inspect: inspectInfo })
      modelLib.mount(g, 'ken:building-a', { x: 2.2, y: 0.1, z: -0.4, scale: 3.6, tint: 0xf0f8ff, inspect: inspectInfo })
      modelLib.mount(g, 'vox:flower-planter', { x: 0.2, y: 0.12, z: 1.85, scale: 0.78, inspect: inspectInfo })
      addStylizedTree(g, -3.4, 0.12, 1.65, 'oak', 0.92)
      addSign(3.3, 0.56, 2.1, 2.45, '#235678', '#a6e8ff', '海湾花园')
    } else {
      modelLib.mount(g, 'kay:building-d', { x: -2.0, y: 0.1, z: -0.5, scale: 2.35, tint: 0xfff8e6, inspect: inspectInfo })
      modelLib.mount(g, 'ken:building-b', { x: 2.0, y: 0.1, z: -0.4, scale: 3.7, tint: 0xfff8ea, inspect: inspectInfo })
      addStylizedTree(g, -3.4, 0.12, 1.65, 'ginkgo', 0.98)
      addStylizedTree(g, 3.4, 0.12, 1.65, 'ginkgo', 0.95)
      addSign(3.3, 0.56, 2.1, 2.45, '#7a5916', '#ffe878', '银杏里')
    }
    // Sturdy 2-pillar residential archway supporting the estate signboard (zero floating!)
    makeBox(0.22, 2.15, 0.22, toonMat(0x7c5338), -1.65, 1.12, 2.45, { parent: g })
    makeBox(0.22, 2.15, 0.22, toonMat(0x7c5338), 1.65, 1.12, 2.45, { parent: g })
    modelLib.mount(g, 'vox:bench', { x: -0.6, y: 0.12, z: 1.65, scale: 0.65, inspect: inspectInfo })

  // =========================================================================
  // AJ. Campus Landmarks: Library, East Athletic Field, Ginkgo Avenue, Yuji Garden
  // =========================================================================
  } else if (s === 'library') {
    labelY = 7.4
    modelLib.mount(g, 'ken:building-j', { x: 0, y: 0.2, z: -0.4, scale: 3.05, tint: 0xf7f2e6, snowCap: false, inspect: inspectInfo })
    // Monumental stone steps + cyan glass dome skylight!
    makeBox(5.6, 0.24, 1.5, toonMat(0xe2d8c8), 0, 0.12, 1.75, { parent: g })
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      toonMat(0x7cc8d8)
    )
    dome.position.set(0, 5.25, -0.4)
    g.add(dome)
    // 避让中央穹顶的两翼平顶积雪
    addFlatSnow(1.45, 3.2, 5.08, -0.4, -2.05, 0.09)
    addFlatSnow(1.45, 3.2, 5.08, -0.4, 2.05, 0.09)
    modelLib.mount(g, 'vox:fountain', { x: 0, y: 0, z: 2.7, scale: 0.65, inspect: inspectInfo })
    addSign(3.8, 0.6, 3.45, 1.72, '#2d4766', '#ffe48e', 'LIBRARY')
  } else if (s === 'athletic_field') {
    labelY = 4.6
    // Olympic-style Red Running Track + Lush Green Soccer Pitch + Goalposts + Floodlights!
    makeBox(13.6, 0.14, 8.2, toonMat(0xc9624c), 0, 0.07, 0, { parent: g, cast: false })
    makeBox(12.2, 0.16, 6.8, new THREE.MeshBasicMaterial({ color: 0xf4eee2 }), 0, 0.08, 0, { parent: g, cast: false })
    makeBox(11.8, 0.18, 6.4, toonMat(0xc9624c), 0, 0.09, 0, { parent: g, cast: false })
    makeBox(9.8, 0.2, 4.8, toonMat(0x66b858), 0, 0.1, 0, { parent: g, cast: false })
    // Center soccer pitch line & goalposts
    makeBox(0.12, 0.03, 4.6, new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 0.22, 0, { parent: g, cast: false })
    for (const gx of [-4.6, 4.6]) {
      makeBox(0.1, 0.85, 0.1, toonMat(0xffffff), gx, 0.6, -0.8, { parent: g })
      makeBox(0.1, 0.85, 0.1, toonMat(0xffffff), gx, 0.6, 0.8, { parent: g })
      makeBox(0.1, 0.1, 1.7, toonMat(0xffffff), gx, 1.02, 0, { parent: g })
    }
    // Stepped spectator bleachers on north side
    for (let st = 0; st < 3; st++) {
      makeBox(8.0, 0.35, 0.55, toonMat(0xdce2ea), 0, 0.28 + st * 0.34, -4.45 - st * 0.42, { parent: g })
    }
    // 4 Corner Stadium Floodlight Towers
    for (const [fx, fz] of [[-6.4, -3.7], [6.4, -3.7], [-6.4, 3.7], [6.4, 3.7]] as const) {
      makeBox(0.16, 4.2, 0.16, toonMat(0x525d6e), fx, 2.1, fz, { parent: g })
      makeBox(0.7, 0.35, 0.25, new THREE.MeshBasicMaterial({ color: 0xfff5d4 }), fx, 4.25, fz, { parent: g, cast: false })
    }
  } else if (s === 'ginkgo_avenue') {
    labelY = 4.6
    makeBox(8.4, 0.14, 4.4, toonMat(0xdfd0b6), 0, 0.07, 0, { parent: g, cast: false })
    for (let x = -3.4; x <= 3.4; x += 2.2) {
      addStylizedTree(g, x, 0.13, -1.55, 'ginkgo', 0.96, { planter: true })
      addStylizedTree(g, x, 0.13, 1.55, 'ginkgo', 0.92, { planter: true })
    }
    modelLib.mount(g, 'vox:bench', { x: -1.1, y: 0.1, z: 0, scale: 0.72, inspect: inspectInfo })
    modelLib.mount(g, 'vox:lamp', { x: 1.2, y: 0.1, z: 0, scale: 0.68, inspect: inspectInfo })
    addSign(3.1, 0.52, 1.35, 2.15, '#7c5614', '#ffe97a', '金色银杏')
  } else if (s === 'yuji_garden') {
    labelY = 4.4
    makeBox(7.2, 0.16, 4.8, toonMat(0x88bf6c), 0, 0.08, 0, { parent: g, cast: false })
    // Whale Fountain Pool
    makeBox(3.4, 0.24, 2.6, toonMat(0xdce6ee), -1.2, 0.16, -0.2, { parent: g })
    makeBox(2.9, 0.26, 2.1, new THREE.MeshBasicMaterial({ color: 0x5ccae8 }), -1.2, 0.18, -0.2, { parent: g, cast: false })
    modelLib.mount(g, 'vox:fountain', { x: -1.2, y: 0.2, z: -0.2, scale: 0.78, inspect: inspectInfo })
    // Wooden Two-Seat Park Swing Frame!
    makeBox(0.14, 2.1, 0.14, toonMat(0x8a5b38), 1.4, 1.05, 0.2, { parent: g })
    makeBox(0.14, 2.1, 0.14, toonMat(0x8a5b38), 3.0, 1.05, 0.2, { parent: g })
    makeBox(1.85, 0.14, 0.14, toonMat(0x8a5b38), 2.2, 2.08, 0.2, { parent: g })
    makeBox(0.55, 0.08, 0.34, toonMat(0xe8a852), 1.85, 0.68, 0.2, { parent: g })
    makeBox(0.55, 0.08, 0.34, toonMat(0xe8a852), 2.55, 0.68, 0.2, { parent: g })
    addStylizedTree(g, 2.5, 0.12, -1.5, 'plum', 0.85)
    addSign(2.8, 0.5, 1.35, 2.25, '#2b6a68', '#a8f4ff', '鲸鱼喷泉')

  // =========================================================================
  // AK. Parks, Gardens, Coral Garden & North Mountain Scenic Heritage!
  // =========================================================================
  } else if (s === 'coral') {
    labelY = 4.4
    makeBox(5.6, 0.16, 4.2, toonMat(0x92c47e), 0, 0.08, 0, { parent: g, cast: false })
    makeBox(3.4, 0.22, 2.4, new THREE.MeshBasicMaterial({ color: 0x62cde8 }), 0, 0.16, -0.2, { parent: g, cast: false })
    // Iconic White Whale-Bone Rib Arch!
    const arch1 = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.16, 8, 18, Math.PI), toonMat(0xf8f3e8))
    arch1.position.set(0, 0.42, -0.45)
    const arch2 = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.13, 8, 16, Math.PI), toonMat(0xf4ece0))
    arch2.position.set(0, 0.38, 0.25)
    g.add(arch1, arch2)
    // Pink coral clusters inside pool
    makeBox(0.32, 0.55, 0.32, toonMat(0xf2788a), -0.9, 0.45, -0.3, { parent: g })
    makeBox(0.28, 0.45, 0.28, toonMat(0xff9c72), 0.85, 0.4, -0.1, { parent: g })
    modelLib.mount(g, 'vox:bench', { x: 0, y: 0.12, z: 1.6, scale: 0.68, inspect: inspectInfo })
    addSign(2.8, 0.5, 1.25, 2.1, '#26696e', '#a8f4ff', '鲸骨·珊瑚池')
  } else if (s === 'park') {
    labelY = 4.4
    makeBox(5.6, 0.16, 4.4, toonMat(0x82bb68), 0, 0.08, 0, { parent: g, cast: false })
    modelLib.mount(g, 'vox:fountain', { x: 0.9, y: 0.12, z: -0.5, scale: 0.78, inspect: inspectInfo })
    modelLib.mount(g, 'vox:bench', { x: -1.4, y: 0.12, z: 1.2, scale: 0.7, inspect: inspectInfo })
    addStylizedTree(g, -1.7, 0.12, -1.2, 'oak', 0.92)
    // Bobbing diamond kite flying above the park!
    const kite = makeBox(0.65, 0.65, 0.08, new THREE.MeshBasicMaterial({ color: 0xff6e5a }), -0.4, 3.8, 0.2, { parent: g, cast: false })
    kite.rotation.z = Math.PI / 4
    animProps.push({ kind: 'kite', obj: kite, baseY: 3.8, phase: 0.4 })
    addSign(2.8, 0.5, 1.25, 2.1, '#326a40', '#f5ea96', '社区公园')
  } else if (s === 'garden') {
    labelY = 4.0
    makeBox(7.2, 0.18, 4.8, toonMat(0x8a6444), 0, 0.09, 0, { parent: g, cast: false })
    for (let r = -1; r <= 1; r++) {
      makeBox(5.6, 0.18, 0.9, toonMat(0x694830), -0.3, 0.22, r * 1.35, { parent: g })
      for (let c = -2; c <= 2; c++) {
        makeBox(0.46, 0.36, 0.46, toonMat((r + c) % 2 === 0 ? 0x62be5e : 0xe85a48), -0.3 + c * 1.1, 0.46, r * 1.35, { parent: g })
      }
    }
    // Wooden farm tool shed
    makeBox(1.4, 1.65, 1.4, toonMat(0xb88454), 2.8, 0.9, -1.3, { parent: g, outline: 0.014 })
    addSign(2.8, 0.5, 1.25, 2.35, '#466c36', '#f2e894', '租地种菜')
  } else if (s === 'hanfu') {
    labelY = 5.0
    makeBox(5.2, 0.2, 4.0, toonMat(0xd6c8b6), 0, 0.1, 0, { parent: g })
    makeBox(4.2, 2.6, 2.9, toonMat(0xf5ead8), 0, 1.45, -0.25, { parent: g, outline: 0.02 })
    // Traditional upturned slate roof + red columns + pink plum blossom tree!
    makeBox(5.0, 0.34, 3.6, toonMat(0x4c5e6e), 0, 2.92, -0.25, { parent: g, outline: 0.018 })
    makeBox(3.8, 0.38, 2.6, toonMat(0x5b6e80), 0, 3.26, -0.25, { parent: g })
    for (const cx of [-1.85, 1.85]) makeBox(0.22, 2.6, 0.22, toonMat(0xa63a30), cx, 1.45, 1.28, { parent: g })
    addStylizedTree(g, 2.05, 0.18, 1.38, 'plum', 0.82, { planter: true })
    addLantern(g, -1.3, 2.35, 1.45, 0xff8a96, isOpen)
    addLantern(g, 1.3, 2.35, 1.45, 0xff8a96, isOpen)
    addSign(3.4, 0.56, 2.52, 1.4, '#66242c', '#ffd6e2', '汉服·写真')
    addFlatSnow(4.82, 3.42, 3.09, -0.25, 0, 0.075)
    addFlatSnow(3.64, 2.44, 3.45, -0.25, 0, 0.085)
  } else if (s === 'mountain_gate') {
    labelY = 4.6
    makeBox(0.32, 3.1, 0.32, toonMat(0xa83e30), -1.65, 1.55, 0, { parent: g })
    makeBox(0.32, 3.1, 0.32, toonMat(0xa83e30), 1.65, 1.55, 0, { parent: g })
    makeBox(4.6, 0.42, 0.85, toonMat(0x4d5f70), 0, 3.2, 0, { parent: g, outline: 0.018 })
    makeBox(3.2, 0.32, 0.65, toonMat(0x5d7184), 0, 3.55, 0, { parent: g })
    addStylizedTree(g, 2.9, 0, -0.4, 'maple', 1.15)
    addSign(3.0, 0.54, 2.68, 0.34, '#5e201a', '#f6d57e', '登山步道')
    addFlatSnow(4.42, 0.74, 3.41, 0, 0, 0.065)
    addFlatSnow(3.06, 0.56, 3.71, 0, 0, 0.075)
  } else if (s === 'corridor') {
    labelY = 4.2
    // 延伸石砌护坡底座向下扎入山坡，确保半山碑廊绝不浮空
    makeBox(6.8, 1.6, 2.6, toonMat(0x9a9387), 0, -0.78, 0, { parent: g })
    makeBox(6.6, 0.44, 2.4, toonMat(0xd6c8b6), 0, 0.22, 0, { parent: g })
    for (const cx of [-2.8, -0.95, 0.95, 2.8]) {
      makeBox(0.2, 2.15, 0.2, toonMat(0xa24234), cx, 1.48, -0.8, { parent: g })
      makeBox(0.2, 2.15, 0.2, toonMat(0xa24234), cx, 1.48, 0.8, { parent: g })
    }
    makeBox(7.0, 0.36, 2.8, toonMat(0x526476), 0, 2.68, 0, { parent: g, outline: 0.016 })
    addSign(2.8, 0.5, 2.32, 1.2, '#58221a', '#f5d47e', '半山碑廊')
    addFlatSnow(6.80, 2.62, 2.86, 0, 0, 0.09)
  } else if (s === 'valley') {
    // REAL Scenic Mountain Gorge Valley: Layered Waterfall Cliff + Emerald Stone Pool + Winding Creek + Red Footbridge!
    labelY = 6.2
    // Natural mossy valley gravel & grass bank floor inside the carved gorge
    makeBox(11.2, 0.14, 15.8, toonMat(0x6d9c58), 0, 0.07, 1.2, { parent: g, cast: false })

    // 1. Multi-layered Jagged Waterfall Cliff Rock Face at back of gorge (z = -6.8 .. -4.2)
    const cliffRocks: Array<[number, number, number, number, number]> = [
      [-3.4, 3.2, -5.8, 2.8, 0x6f7a84],
      [3.4, 3.4, -5.8, 2.9, 0x67727c],
      [-1.8, 4.4, -6.4, 2.7, 0x77828c],
      [1.8, 4.6, -6.4, 2.7, 0x6d7882],
      [0.0, 2.8, -6.0, 2.4, 0x64707a],
      [0.0, 5.4, -6.8, 2.8, 0x7a8590],
      [-4.6, 1.5, -3.5, 1.7, 0x78828a],
      [4.6, 1.6, -3.2, 1.8, 0x717b84],
    ]
    for (const [rx, ry, rz, rad, col] of cliffRocks) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), toonMat(col))
      rock.position.set(rx, ry, rz)
      rock.scale.set(1.15, 1.05, 0.9)
      rock.castShadow = true
      rock.receiveShadow = true
      g.add(rock)
    }

    // 2. Two-Tier Cascading Mountain Waterfall + White Foam Mist!
    const fallTex = canvasTex(64, 128, (ctx, w, h) => {
      const gr = ctx.createLinearGradient(0, 0, 0, h)
      gr.addColorStop(0, '#a8efff')
      gr.addColorStop(0.5, '#6cd4f0')
      gr.addColorStop(1, '#e8fbff')
      ctx.fillStyle = gr
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(255,255,255,0.65)'
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(6 + i * 10, (i * 19) % 40, 4, h * 0.72)
      }
    })
    // Upper cascade
    const upperFall = makeBox(1.85, 3.1, 0.42, new THREE.MeshBasicMaterial({ map: fallTex }), 0, 4.9, -5.05, {
      parent: g,
      cast: false,
    })
    upperFall.rotation.x = 0.12
    // Mid rock ledge splash + Lower cascade into stone pool
    makeBox(2.4, 0.65, 1.15, toonMat(0x76828d), 0, 3.15, -4.65, { parent: g })
    const lowerFall = makeBox(2.15, 3.0, 0.46, new THREE.MeshBasicMaterial({ map: fallTex }), 0, 1.68, -4.15, {
      parent: g,
      cast: false,
    })
    lowerFall.rotation.x = 0.14
    // Rising waterfall mist & splash puffs!
    addSteamStack(g, animProps, -0.55, 0.52, -3.7, 2)
    addSteamStack(g, animProps, 0.55, 0.52, -3.7, 2)

    // 3. Deep Turquoise-Emerald Rocky Stone Pool (石潭) with White Foam Splash Ring!
    const poolOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.24, 16), new THREE.MeshBasicMaterial({ color: 0x52c8e6 }))
    poolOuter.scale.set(1.18, 1, 0.92)
    poolOuter.position.set(0, 0.16, -1.65)
    const poolDeep = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.3, 0.27, 14), new THREE.MeshBasicMaterial({ color: 0x2c98bc }))
    poolDeep.scale.set(1.15, 1, 0.9)
    poolDeep.position.set(0, 0.17, -1.75)
    const foamRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.16, 6, 12), new THREE.MeshBasicMaterial({ color: 0xebfcff }))
    foamRing.rotation.x = Math.PI / 2
    foamRing.position.set(0, 0.3, -3.6)
    g.add(poolOuter, poolDeep, foamRing)

    // 4. Natural Ring of Smooth Grey-Mossy Boulders framing the Stone Pool
    const poolBoulders: Array<[number, number, number]> = [
      [-3.8, -2.8, 0.85], [-4.2, -1.1, 0.72], [-3.4, 0.6, 0.65],
      [3.8, -2.6, 0.88], [4.1, -0.8, 0.75], [3.3, 0.8, 0.62],
      [-2.2, -3.8, 0.7], [2.3, -3.7, 0.74],
    ]
    for (const [bx, bz, br] of poolBoulders) {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(br, 0), toonMat(0x848f98))
      b.scale.set(1.2, 0.72, 1.05)
      b.position.set(bx, br * 0.45, bz)
      b.castShadow = true
      g.add(b)
    }

    // 5. Winding Mountain Creek (溪水) meandering southward from the stone pool down to the foothill trail!
    const streamSegs: Array<[number, number, number, number]> = [
      [0.0, 1.4, 2.4, 2.5],
      [-0.55, 3.4, 2.0, 2.4],
      [-0.25, 5.5, 1.85, 2.4],
      [0.45, 7.6, 1.75, 2.4],
      [0.85, 9.6, 1.65, 2.2],
    ]
    for (const [sx, sz, sw, sd] of streamSegs) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(sw * 0.55, sw * 0.6, 0.22, 10), new THREE.MeshBasicMaterial({ color: 0x5ccce8 }))
      seg.scale.set(1, 1, sd / (sw * 1.05))
      seg.position.set(sx, 0.14, sz)
      g.add(seg)
    }
    // Flat stepping stones across the creek + riverside rocks
    for (const [stx, stz] of [[-0.9, 6.2], [-0.1, 6.4], [0.75, 6.6]] as const) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.16, 7), toonMat(0xcac2b4))
      stone.position.set(stx, 0.24, stz)
      g.add(stone)
    }

    // 6. Charming Arched Red-Railed Wooden Valley Footbridge spanning the creek!
    makeBox(3.8, 0.18, 1.35, toonMat(0xb67d4a), -0.35, 0.62, 3.2, { parent: g, outline: 0.012 })
    makeBox(1.1, 0.16, 1.35, toonMat(0xa67040), -2.4, 0.36, 3.2, { parent: g }).rotation.z = 0.28
    makeBox(1.1, 0.16, 1.35, toonMat(0xa67040), 1.7, 0.36, 3.2, { parent: g }).rotation.z = -0.28
    for (const rz of [2.6, 3.8]) {
      makeBox(3.9, 0.12, 0.1, toonMat(0xb63f32), -0.35, 1.22, rz, { parent: g })
      for (const px of [-2.1, -0.35, 1.4]) {
        makeBox(0.12, 0.66, 0.12, toonMat(0xb63f32), px, 0.92, rz, { parent: g })
      }
    }

    // 7. Valley Crimson Maples, Emeralds Pines & Scenic Wooden Signpost
    addStylizedTree(g, -4.4, 0.12, 1.6, 'maple', 1.08)
    addStylizedTree(g, 4.2, 0.12, 1.4, 'pine', 1.12)
    addStylizedTree(g, -3.6, 0.12, 5.4, 'pine', 0.95)
    addStylizedTree(g, 3.5, 0.12, 5.8, 'maple', 0.98)
    addStylizedTree(g, -4.2, 0.12, -1.8, 'pine', 1.02)
    addStylizedTree(g, 4.3, 0.12, -1.8, 'oak', 0.98)
    // Wooden scenic noticeboard cleanly planted on the east grassy bank (zero floating over stream!)
    makeBox(0.14, 1.65, 0.14, toonMat(0x6e472b), 2.15, 0.85, 7.2, { parent: g })
    makeBox(0.14, 1.65, 0.14, toonMat(0x6e472b), 3.65, 0.85, 7.2, { parent: g })
    const valTex = makeShopSignTex(place.name, '#245864', '#aef4ff', '#fff9ee', '溪水·瀑布')
    makeBox(2.0, 0.56, 0.14, new THREE.MeshBasicMaterial({ map: valTex }), 2.9, 1.52, 7.2, {
      parent: g,
      cast: false,
      outline: 0.012,
    })
  } else if (s === 'peak') {
    labelY = 4.8
    // 延伸山顶石砌基础向下扎入山体，绝不悬空
    makeBox(4.4, 1.6, 4.4, toonMat(0x9a9387), 0, -0.78, 0, { parent: g })
    makeBox(4.2, 0.48, 4.2, toonMat(0xd8c8b4), 0, 0.24, 0, { parent: g, outline: 0.018 })
    for (const [px, pz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]] as const) {
      makeBox(0.24, 2.0, 0.24, toonMat(0xa84030), px, 1.38, pz, { parent: g })
    }
    const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.25, 8), toonMat(0x526678))
    pavRoof.position.y = 2.98
    pavRoof.castShadow = true
    addOutline(pavRoof, 0.018)
    g.add(pavRoof)
    addSign(2.6, 0.48, 2.22, 1.45, '#58201a', '#f7d87e', '观景台')
    addPitchedSnowCap(2.8, 1.25, 0, 2.98, 0, 1, 1, 8, 0)
  } else if (s === 'temple') {
    labelY = 5.0
    // 延伸石砌山体护基，防止边缘悬空
    makeBox(5.0, 1.6, 4.0, toonMat(0x9a9387), 0, -0.78, 0, { parent: g })
    makeBox(4.8, 0.44, 3.8, toonMat(0xd4c4ae), 0, 0.22, 0, { parent: g })
    makeBox(4.0, 2.5, 2.8, toonMat(0xe8b46e), 0, 1.62, -0.2, { parent: g, outline: 0.02 })
    makeBox(4.8, 0.4, 3.5, toonMat(0x4a5b6c), 0, 3.05, -0.2, { parent: g, outline: 0.018 })
    makeBox(3.6, 0.36, 2.4, toonMat(0x5c6e80), 0, 3.4, -0.2, { parent: g })
    // Smoking bronze incense burner in courtyard
    const censer = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.3, 0.55, 8), toonMat(0x8a6d42))
    censer.position.set(0, 0.72, 1.55)
    g.add(censer)
    addSteamStack(g, animProps, 0, 1.08, 1.55, 2)
    addSign(2.8, 0.52, 2.58, 1.36, '#642016', '#ffd96e', '上香·求签')
    addFlatSnow(4.62, 3.32, 3.25, -0.2, 0, 0.08)
    addFlatSnow(3.44, 2.24, 3.58, -0.2, 0, 0.09)

  // =========================================================================
  // AL. Coastal Landmarks & Newtown Construction Zone!
  // =========================================================================
  } else if (s === 'lighthouse') {
    labelY = 10.2
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 1.4, 9), toonMat(0x7c8692))
    rock.position.y = 0.6
    rock.castShadow = true
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 2.8, 12), toonMat(0xf8f3ea))
    t1.position.y = 2.6
    t1.castShadow = true
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.95, 2.1, 12), toonMat(0xd84638))
    t2.position.y = 5.05
    t2.castShadow = true
    const t3 = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.78, 1.9, 12), toonMat(0xf8f3ea))
    t3.position.y = 7.05
    t3.castShadow = true
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.95, 12), new THREE.MeshBasicMaterial({ color: 0xffe896 }))
    lantern.position.y = 8.45
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.05, 12), toonMat(0xc43c30))
    cap.position.y = 9.42
    g.add(rock, t1, t2, t3, lantern, cap)
    // Rotating Volumetric Lighthouse Light Beam (narrow at lantern, flaring smoothly outward & fading out!)
    const beamAlphaTex = canvasTex(32, 128, (ctx, w, h) => {
      // Cylinder UV v=1 is top (+Y, at lantern), v=0 is bottom (-Y, far end)
      const grad = ctx.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, 'rgba(255,238,168,0.52)')
      grad.addColorStop(0.45, 'rgba(255,232,148,0.22)')
      grad.addColorStop(1, 'rgba(255,228,136,0.0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)
    })
    const beamPivot = new THREE.Group()
    beamPivot.position.set(0, 8.45, 0)
    const beamCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 3.1, 14.5, 16, 1, true),
      new THREE.MeshBasicMaterial({
        map: beamAlphaTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
    // +Y (radiusTop=0.42) rotates to -X (at lantern x=0); -Y (radiusBottom=3.1) flares out to +X (x=14.5)!
    beamCone.rotation.z = Math.PI / 2
    beamCone.position.x = 7.25
    beamPivot.add(beamCone)
    g.add(beamPivot)
    animProps.push({ kind: 'beam', obj: beamPivot, baseY: 8.45, phase: 0 })
    makeGlowSprite(0xffe69c, 5.4, 0, 8.45, 0, 0.6, g)
  } else if (s === 'beach_pier') {
    labelY = 3.8
    // Stone breakwater & wooden fishing jetty extending east into the turquoise bay!
    makeBox(7.8, 0.42, 2.8, toonMat(0x8c96a2), 2.5, 0.2, 0, { parent: g, outline: 0.018 })
    makeBox(6.8, 0.14, 2.0, toonMat(0xb88b5e), 2.5, 0.46, 0, { parent: g })
    for (const bx of [0.2, 2.5, 4.8]) {
      makeBox(0.18, 0.85, 0.18, toonMat(0x6e4d34), bx, 0.65, -1.1, { parent: g })
      makeBox(0.18, 0.85, 0.18, toonMat(0x6e4d34), bx, 0.65, 1.1, { parent: g })
    }
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.7, 8), toonMat(0xd9483b))
    beacon.position.set(6.1, 1.25, 0)
    g.add(beacon)
    makeGlowSprite(0xff7866, 2.0, 6.1, 2.2, 0, 0.45, g)
  } else if (s === 'beach_bay') {
    labelY = 3.8
    // Golden Beach Cedar Boardwalk + Colorful Parasols & Coastal Boulders!
    makeBox(6.2, 0.28, 2.6, toonMat(0xc29262), 1.6, 0.14, 0, { parent: g, outline: 0.015 })
    modelLib.mount(g, 'ken:parasol-a', { x: 1.5, y: 0.12, z: -2.6, scale: 4.2, inspect: inspectInfo })
    modelLib.mount(g, 'ken:parasol-b', { x: 2.8, y: 0.12, z: 2.6, scale: 4.2, inspect: inspectInfo })
    modelLib.mount(g, 'vox:bench', { x: 0.8, y: 0.26, z: 0, rotY: Math.PI / 2, scale: 0.72, inspect: inspectInfo })
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), toonMat(0x88909a))
    boulder.position.set(5.2, 0.35, -1.8)
    g.add(boulder)
  } else if (s === 'construction') {
    labelY = 10.4
    // Vast bustling Newtown Construction Zone with Rotating Crane & Kenney Construction Kit!
    makeBox(13.8, 0.22, 10.6, toonMat(0xc9b38c), 0, 0.11, 0, { parent: g, cast: false })
    // Half-built steel-and-concrete skeleton tower
    makeBox(5.2, 5.4, 4.4, toonMat(0xa8b2be), -2.4, 2.75, -1.2, { parent: g, outline: 0.024 })
    for (let fl = 0; fl < 3; fl++) {
      makeBox(5.4, 0.2, 4.6, toonMat(0x8894a4), -2.4, 1.6 + fl * 1.5, -1.2, { parent: g })
    }
    // Tall Yellow Tower Crane with slowly rotating Jib!
    makeBox(0.55, 9.6, 0.55, toonMat(0xf0b832), 2.5, 4.8, -0.5, { parent: g, outline: 0.018 })
    const craneJib = new THREE.Group()
    craneJib.position.set(2.5, 9.3, -0.5)
    makeBox(9.2, 0.45, 0.45, toonMat(0xf4be38), -2.0, 0, 0, { parent: craneJib, outline: 0.014 })
    makeBox(1.4, 0.75, 0.75, toonMat(0x7c8694), 2.1, -0.1, 0, { parent: craneJib })
    makeBox(0.08, 3.2, 0.08, toonMat(0x3a404c), -5.2, -1.6, 0, { parent: craneJib })
    g.add(craneJib)
    animProps.push({ kind: 'crane', obj: craneJib, baseY: 9.3, phase: 0 })
    // Kenney Construction Fences, Barriers, Work Lights + Voxel Work Trucks!
    for (let fx = -5.6; fx <= 5.6; fx += 2.8) {
      modelLib.mount(g, 'kr:fence', { x: fx, y: 0.2, z: 4.9, rotY: Math.PI / 2, scale: 5.8, inspect: inspectInfo })
    }
    modelLib.mount(g, 'kr:barrier', { x: -4.2, y: 0.2, z: 3.6, scale: 5.5, inspect: inspectInfo })
    modelLib.mount(g, 'kr:work-light', { x: 4.6, y: 0.2, z: 3.2, rotY: -0.7, scale: 5.5, inspect: inspectInfo })
    modelLib.mount(g, 'veh:box-truck', { x: 2.2, y: 0.2, z: 3.1, rotY: -0.6, scale: 0.62, inspect: inspectInfo })
    modelLib.mount(g, 'veh:tow', { x: -1.8, y: 0.2, z: 3.2, rotY: 0.45, scale: 0.62, inspect: inspectInfo })
    addSign(4.6, 0.7, 2.35, 5.1, '#6e4a12', '#ffdf66', '海滨新城 · 装修中')

  // =========================================================================
  // AM. Transit Hubs: Bus Shelters & Metro Line 1 Stations!
  // =========================================================================
  } else if (s === 'transit_bus') {
    labelY = 3.8
    makeBox(4.0, 0.14, 2.2, toonMat(0xb6bec8), 0, 0.07, 0, { parent: g })
    modelLib.mount(g, 'vox:bus-shelter', { x: -0.35, y: 0.12, z: -0.1, scale: 0.78, inspect: inspectInfo })
    modelLib.mount(g, 'vox:sign-bus', { x: 1.55, y: 0.12, z: 0.2, scale: 0.75, inspect: inspectInfo })
    addSign(2.8, 0.48, 2.65, 0.55, '#b85016', '#fff2be', '37路公交')
  } else {
    // transit_metro
    labelY = 4.6
    makeBox(4.6, 0.16, 2.8, toonMat(0xb2bac6), 0, 0.08, 0, { parent: g })
    // Sleek Metro Line 1 Indigo Glass Canopy
    makeBox(3.6, 0.24, 2.0, toonMat(0x5d64d4), -0.3, 2.55, -0.1, { parent: g, outline: 0.016 })
    makeBox(3.2, 2.1, 0.14, new THREE.MeshBasicMaterial({ color: 0xb6e8ff, transparent: true, opacity: 0.48 }), -0.3, 1.4, -0.9, { parent: g, cast: false })
    makeBox(0.16, 2.45, 0.16, toonMat(0x3f469e), -1.9, 1.3, 0.75, { parent: g })
    makeBox(0.16, 2.45, 0.16, toonMat(0x3f469e), 1.3, 1.3, 0.75, { parent: g })
    // Tall Glowing "M" Metro Totem
    makeBox(0.24, 3.6, 0.24, toonMat(0x474eb8), 1.95, 1.85, 0.65, { parent: g })
    makeBox(0.75, 0.75, 0.28, new THREE.MeshBasicMaterial({ color: 0x6f78ff }), 1.95, 3.45, 0.65, { parent: g, cast: false })
    modelLib.mount(g, 'vox:bike-rack', { x: -0.4, y: 0.14, z: 1.25, scale: 0.65, inspect: inspectInfo })
    addSign(3.0, 0.52, 2.95, 0.9, '#2e348a', '#c8d0ff', '地铁1号线')
    addFlatSnow(3.42, 1.84, 2.67, -0.1, -0.3, 0.08)
  }

  g.add(snowRoof)
  tagInspect(g, inspectInfo)

  return {
    mesh: g,
    info: {
      place,
      pos: new THREE.Vector3(lot.x, baseY, lot.z),
      streetX: lot.streetX,
      streetZ: lot.streetZ,
      labelY,
      snowRoof,
      animProps,
      info: inspectInfo,
    },
  }
}
