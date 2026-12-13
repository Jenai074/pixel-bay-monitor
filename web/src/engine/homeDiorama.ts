import * as THREE from 'three'
import type { FurnitureItem, HomeRoomData, InspectInfo, ProfileData, WorldSnapshot } from '../types/world'
import { PaperActor, SpriteBank } from './paperSprites'
import {
  addOutline,
  canvasTex,
  makeBox,
  makeGlowSprite,
  makeShelfTex,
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

// Clean, enclosed, realistic 2-bedroom apartment layout (18 x 12)
const ROOM_ZONES: Record<string, RoomZone> = {
  卧室: {
    name: '卧室',
    minX: -9.0,
    maxX: -3.0,
    minZ: -6.0,
    maxZ: 0.0,
    walkBounds: { minX: -6.2, maxX: -4.2, minZ: -2.4, maxZ: -1.0 },
  },
  书房: {
    name: '书房',
    minX: -3.0,
    maxX: 3.0,
    minZ: -6.0,
    maxZ: 0.0,
    walkBounds: { minX: -2.0, maxX: 0.8, minZ: -3.1, maxZ: -1.1 },
  },
  卫生间: {
    name: '卫生间',
    minX: 3.0,
    maxX: 9.0,
    minZ: -6.0,
    maxZ: 0.0,
    walkBounds: { minX: 4.1, maxX: 7.4, minZ: -3.4, maxZ: -1.2 },
  },
  厨房: {
    name: '厨房',
    minX: -9.0,
    maxX: -4.6,
    minZ: 0.0,
    maxZ: 6.0,
    walkBounds: { minX: -7.2, maxX: -5.4, minZ: 2.3, maxZ: 4.8 },
  },
  客厅: {
    name: '客厅',
    minX: -4.6,
    maxX: 4.6,
    minZ: 0.0,
    maxZ: 6.0,
    walkBounds: { minX: -2.0, maxX: 2.6, minZ: 4.1, maxZ: 5.1 },
  },
  阳台: {
    name: '阳台',
    minX: 4.6,
    maxX: 9.0,
    minZ: 0.0,
    maxZ: 6.0,
    walkBounds: { minX: 5.5, maxX: 7.9, minZ: 2.2, maxZ: 4.8 },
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
    // 1. Double-layered miniature diorama walnut pedestal
    makeBox(19.2, 0.72, 13.2, toonMat(0x5d3e2a), 0, -0.42, 0, {
      parent: this.group,
      cast: false,
      outline: 0.03,
    })
    makeBox(20.0, 0.34, 14.0, toonMat(0x3a2519), 0, -0.95, 0, {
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

    // Cozy woven rugs
    makeBox(4.8, 0.03, 3.1, toonMat(0xf3d4b2), 0.7, 0.015, 2.85, { parent: this.group, cast: false })
    makeBox(4.3, 0.034, 2.6, toonMat(0xe59d72), 0.7, 0.017, 2.85, { parent: this.group, cast: false })
    makeBox(2.6, 0.03, 2.0, toonMat(0xf4dcd0), -5.6, 0.015, -1.9, { parent: this.group, cast: false })
    makeBox(1.6, 0.03, 1.0, toonMat(0xbbe0d8), 5.2, 0.015, -4.1, { parent: this.group, cast: false })
    // Welcome mat inside front entry door
    makeBox(1.3, 0.03, 0.62, toonMat(0xba7c52), -1.4, 0.015, 5.42, { parent: this.group, cast: false })

    // 3. Complete Outer Walls (full-height North & West, clean uniform cutaway perimeter on South & East)
    const wallMat = toonMat(0xf7ecd8)
    const wallTrim = toonMat(0x8e603b)
    const baseboardMat = toonMat(0xb6875c)

    // West outer wall (x = -9.12, full height 3.4, with a kitchen window at z in [2.1, 3.9])
    const westSegs: Array<[number, number, number, number]> = [
      [-6.24, 2.1, 0, 3.4],
      [2.1, 3.9, 0, 1.2],
      [2.1, 3.9, 2.5, 3.4],
      [3.9, 6.24, 0, 3.4],
    ]
    for (const [z0, z1, y0, y1] of westSegs) {
      makeBox(0.24, y1 - y0, z1 - z0, wallMat, -9.12, (y0 + y1) / 2, (z0 + z1) / 2, {
        parent: this.group,
        outline: 0.018,
      })
    }
    makeBox(0.3, 0.1, 12.48, wallTrim, -9.12, 3.45, 0, { parent: this.group, cast: false })
    makeBox(0.05, 0.16, 12.0, baseboardMat, -8.98, 0.08, 0, { parent: this.group, cast: false })
    // Kitchen window frame & pane
    const kPane = new THREE.MeshBasicMaterial({ color: 0x3b5888, transparent: true, opacity: 0.55 })
    this.windowGlassMats.push(kPane)
    makeBox(0.04, 1.24, 1.72, kPane, -9.14, 1.85, 3.0, { parent: this.group, cast: false, recv: false })
    makeBox(0.3, 0.08, 1.88, wallTrim, -9.12, 1.2, 3.0, { parent: this.group })
    makeBox(0.3, 0.08, 1.88, wallTrim, -9.12, 2.5, 3.0, { parent: this.group })

    // North outer wall (z = -6.12, full height 3.4, with 3 clean window cutouts: bedroom, study, bath)
    const northSegs: Array<[number, number, number, number]> = [
      [-9.0, -6.9, 0, 3.4],
      [-6.9, -4.7, 0, 1.1],
      [-6.9, -4.7, 2.55, 3.4],
      [-4.7, -1.1, 0, 3.4],
      [-1.1, 1.1, 0, 1.1],
      [-1.1, 1.1, 2.55, 3.4],
      [1.1, 5.2, 0, 3.4],
      [5.2, 6.6, 0, 1.75],
      [5.2, 6.6, 2.65, 3.4],
      [6.6, 9.24, 0, 3.4],
    ]
    for (const [x0, x1, y0, y1] of northSegs) {
      makeBox(x1 - x0, y1 - y0, 0.24, wallMat, (x0 + x1) / 2, (y0 + y1) / 2, -6.12, {
        parent: this.group,
        outline: 0.018,
      })
    }
    makeBox(18.48, 0.1, 0.3, wallTrim, 0, 3.45, -6.12, { parent: this.group, cast: false })
    makeBox(18.0, 0.16, 0.05, baseboardMat, 0, 0.08, -5.98, { parent: this.group, cast: false })

    // Bedroom & study large curtained windows
    for (const wx of [-5.8, 0.0]) {
      makeBox(2.36, 0.1, 0.34, wallTrim, wx, 1.1, -6.1, { parent: this.group })
      makeBox(2.26, 0.08, 0.28, wallTrim, wx, 2.53, -6.12, { parent: this.group, cast: false })
      makeBox(0.08, 1.45, 0.28, wallTrim, wx - 1.09, 1.82, -6.12, { parent: this.group, cast: false })
      makeBox(0.08, 1.45, 0.28, wallTrim, wx + 1.09, 1.82, -6.12, { parent: this.group, cast: false })
      makeBox(0.06, 1.4, 0.12, toonMat(0xfaf0df), wx, 1.82, -6.12, { parent: this.group, cast: false })
      makeBox(2.12, 0.06, 0.12, toonMat(0xfaf0df), wx, 1.82, -6.12, { parent: this.group, cast: false })

      const paneMat = new THREE.MeshBasicMaterial({ color: 0x3b5888, transparent: true, opacity: 0.55 })
      this.windowGlassMats.push(paneMat)
      makeBox(2.1, 1.38, 0.04, paneMat, wx, 1.82, -6.14, { parent: this.group, cast: false, recv: false })

      const curMat = toonMat(0xf4c9a8)
      makeBox(0.32, 1.65, 0.1, curMat, wx - 1.0, 1.82, -5.94, { parent: this.group, cast: false })
      makeBox(0.32, 1.65, 0.1, curMat, wx + 1.0, 1.82, -5.94, { parent: this.group, cast: false })
    }
    // Bathroom high transom window
    const bPane = new THREE.MeshBasicMaterial({ color: 0x3b5888, transparent: true, opacity: 0.55 })
    this.windowGlassMats.push(bPane)
    makeBox(1.32, 0.84, 0.04, bPane, 5.9, 2.2, -6.14, { parent: this.group, cast: false, recv: false })
    makeBox(1.46, 0.08, 0.28, wallTrim, 5.9, 1.75, -6.12, { parent: this.group })
    makeBox(1.46, 0.08, 0.28, wallTrim, 5.9, 2.65, -6.12, { parent: this.group })

    // Clean low cutaway East bathroom wall (z: -6.0..0.0) & South front perimeter wall (x: -9.0..4.6)
    // so the apartment reads as a complete, sealed box without blocking camera view!
    const lowH = 0.72
    makeBox(0.24, 1.5, 6.12, wallMat, 9.12, 0.75, -3.06, { parent: this.group, outline: 0.015 })
    makeBox(0.28, 0.08, 6.2, wallTrim, 9.12, 1.54, -3.06, { parent: this.group, cast: false })

    // South perimeter low wall with real main entrance door threshold at x in [-2.05, -0.75]
    makeBox(6.95, lowH, 0.24, wallMat, -5.525, lowH / 2, 6.12, { parent: this.group, outline: 0.015 })
    makeBox(7.0, 0.08, 0.28, wallTrim, -5.525, lowH + 0.04, 6.12, { parent: this.group, cast: false })
    makeBox(5.35, lowH, 0.24, wallMat, 1.925, lowH / 2, 6.12, { parent: this.group, outline: 0.015 })
    makeBox(5.4, 0.08, 0.28, wallTrim, 1.925, lowH + 0.04, 6.12, { parent: this.group, cast: false })
    // Entrance security door (cutaway height with dark walnut frame + steel threshold)
    makeBox(1.3, 0.06, 0.26, toonMat(0x5a4638), -1.4, 0.03, 6.12, { parent: this.group })
    makeBox(0.1, lowH + 0.14, 0.28, toonMat(0x5c3c28), -2.02, (lowH + 0.14) / 2, 6.12, { parent: this.group })
    makeBox(0.1, lowH + 0.14, 0.28, toonMat(0x5c3c28), -0.78, (lowH + 0.14) / 2, 6.12, { parent: this.group })
    makeBox(1.16, lowH + 0.06, 0.1, toonMat(0x784a32), -1.4, (lowH + 0.06) / 2, 6.12, { parent: this.group, outline: 0.012 })

    // 4. COMPLETE, SEALED Interior Partition Walls (uniform height 2.35, ZERO random missing chunks!)
    const partMat = toonMat(0xf4e7d2)
    const wallH = 2.35
    const addSolidWall = (x: number, z: number, w: number, d: number) => {
      makeBox(w, wallH, d, partMat, x, wallH / 2, z, { parent: this.group, outline: 0.015 })
      makeBox(w + 0.04, 0.07, d + 0.04, wallTrim, x, wallH + 0.035, z, { parent: this.group, cast: false })
    }

    // Back-row vertical solid walls (Bedroom|Study at x=-3.0, Study|Bath at x=+3.0)
    addSolidWall(-3.0, -3.0, 0.18, 6.0)
    addSolidWall(3.0, -3.0, 0.18, 6.0)

    // Mid horizontal spine wall (z = 0.0, full span x = -9.0 .. +9.0) with 3 REAL FRAMED DOORS!
    // Segments:
    // [-9.0, -4.65] Kitchen/Bedroom solid wall
    // [-4.65, -3.4] Bedroom Door (center -4.025, width 1.25)
    // [-3.4, -2.55] Solid pillar connecting x=-3.0 partition
    // [-2.55, -1.3] Study Door (center -1.925, width 1.25)  <-- Study is NO LONGER SEALED!
    // [-1.3, +3.35] Complete Living Room sofa backdrop wall (length 4.65!)
    // [+3.35, +4.55] Bathroom Door with frosted glass (center +3.95, width 1.20)
    // [+4.55, +9.0] Bathroom/Balcony solid wall
    addSolidWall(-6.825, 0.0, 4.35, 0.18)
    this.addHorizontalDoorway(-4.025, 0.0, wallH, 1.25, 2.02, { swingDir: 1, openAngle: 0.72 })
    addSolidWall(-2.975, 0.0, 0.85, 0.18)
    this.addHorizontalDoorway(-1.925, 0.0, wallH, 1.25, 2.02, { swingDir: 1, openAngle: 0.68 })
    addSolidWall(1.025, 0.0, 4.65, 0.18)
    this.addHorizontalDoorway(3.95, 0.0, wallH, 1.2, 2.02, {
      frosted: true,
      swingDir: 1,
      openAngle: 0.58,
      leafColor: 0xdccbb4,
    })
    addSolidWall(6.775, 0.0, 4.45, 0.18)

    // Kitchen | Living Room full partition at x = -4.6 (z: 0.0 .. 6.0) with black-framed sliding glass door!
    // Solid north segment z in [0.0, 2.1] (holds fridge cleanly inside kitchen & sideboard in living room!)
    addSolidWall(-4.6, 1.05, 0.18, 2.1)
    this.addVerticalSlidingDoor(-4.6, 3.25, wallH, 2.3, 0x454a54)
    addSolidWall(-4.6, 5.2, 0.18, 1.6)

    // Living Room | Balcony full partition at x = +4.6 (z: 0.0 .. 6.0) with wide wooden sliding glass doors!
    addSolidWall(4.6, 0.65, 0.18, 1.3)
    this.addVerticalSlidingDoor(4.6, 3.15, wallH, 3.7, 0x8e603b)
    addSolidWall(4.6, 5.5, 0.18, 1.0)

    // Balcony wood + glass railing (east x=9.05 & south z=6.05)
    const railWood = toonMat(0x8a6042)
    const railGlass = new THREE.MeshBasicMaterial({ color: 0xbfe4f7, transparent: true, opacity: 0.28, depthWrite: false })
    makeBox(0.12, 0.1, 6.05, railWood, 9.05, 1.02, 3.02, { parent: this.group })
    makeBox(0.05, 0.92, 5.85, railGlass, 9.05, 0.5, 3.02, { parent: this.group, cast: false, recv: false })
    makeBox(4.5, 0.1, 0.12, railWood, 6.8, 1.02, 6.05, { parent: this.group })
    makeBox(4.35, 0.92, 0.05, railGlass, 6.8, 0.5, 6.05, { parent: this.group, cast: false, recv: false })
    for (const [px, pz] of [[9.05, 0.08], [9.05, 3.0], [9.05, 6.05], [6.8, 6.05], [4.6, 6.05]]) {
      makeBox(0.14, 1.06, 0.14, railWood, px, 0.53, pz, { parent: this.group })
    }

    // Living room framed sunset painting centered on sofa backdrop wall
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
    makeBox(1.45, 0.96, 0.07, wallTrim, 0.7, 1.56, 0.12, { parent: this.group, cast: false })
    makeBox(1.26, 0.78, 0.09, new THREE.MeshBasicMaterial({ map: artTex }), 0.7, 1.56, 0.13, {
      parent: this.group,
      cast: false,
    })

    // Proper floor-standing wooden bookcase in Study (flush against west partition x = -2.9)
    makeBox(0.55, 1.8, 1.75, toonMat(0x9c6d45), -2.58, 0.9, -2.6, { parent: this.group, outline: 0.015 })
    const booksMat = new THREE.MeshToonMaterial({
      map: makeShelfTex(24),
      gradientMap: toonMat(0xffffff).gradientMap,
    })
    makeBox(0.06, 1.58, 1.54, booksMat, -2.28, 0.92, -2.6, { parent: this.group, cast: false })

    // Balcony potted plants
    for (const [px, pz] of [[8.3, 5.3], [8.3, 4.35]]) {
      makeBox(0.45, 0.42, 0.45, toonMat(0xc4734b), px, 0.21, pz, { parent: this.group, outline: 0.012 })
      makeBox(0.62, 0.58, 0.62, toonMat(0x6da665), px, 0.68, pz, { parent: this.group, outline: 0.012 })
    }

    // Snow ledges
    const snowMat = toonMat(0xf4faff)
    makeBox(18.5, 0.16, 0.34, snowMat, 0, 3.56, -6.12, { parent: this.snowCapGroup, cast: false })
    makeBox(0.34, 0.16, 12.5, snowMat, -9.12, 3.56, 0, { parent: this.snowCapGroup, cast: false })
    makeBox(0.22, 0.1, 6.05, snowMat, 9.05, 1.1, 3.02, { parent: this.snowCapGroup, cast: false })
    makeBox(4.5, 0.1, 0.22, snowMat, 6.8, 1.1, 6.05, { parent: this.snowCapGroup, cast: false })

    // Warm interior ceiling lighting
    const livingPt = new THREE.PointLight(0xffcb82, 3.4, 17, 1.4)
    livingPt.position.set(0.6, 3.6, 2.8)
    this.group.add(livingPt)
    this.warmLights.push({ light: livingPt, base: 3.4 })

    const studyPt = new THREE.PointLight(0xffd496, 1.9, 12, 1.5)
    studyPt.position.set(-0.2, 3.2, -3.3)
    this.group.add(studyPt)
    this.warmLights.push({ light: studyPt, base: 1.9 })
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
              ],
            },
            { name: '阳台', items: [{ desc: '晾衣架', kind: 'drying_rack' }] },
          ]

    const hash = JSON.stringify(rooms)
    if (hash === this.lastFurnitureHash) return
    this.lastFurnitureHash = hash
    this.clearFurniture()

    const extraSlotCounters: Record<string, number> = {}
    for (const room of rooms) {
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
      makeBox(2.4, 0.36, 2.9, toonMat(0x9b6b43), 0, 0.18, 0, { parent: g, outline: 0.018 })
      makeBox(2.44, 1.15, 0.18, toonMat(0x825533), 0, 0.58, -1.42, { parent: g, outline: 0.018 })
      makeBox(2.24, 0.28, 2.74, toonMat(0xfff9f0), 0, 0.48, 0.02, { parent: g })
      const quiltTex = canvasTex(128, 128, (ctx) => {
        ctx.fillStyle = '#e8956e'
        ctx.fillRect(0, 0, 128, 128)
        ctx.fillStyle = 'rgba(255,244,226,0.28)'
        for (let i = 0; i < 128; i += 24) {
          ctx.fillRect(i, 0, 6, 128)
          ctx.fillRect(0, i, 128, 6)
        }
      })
      makeBox(2.28, 0.31, 1.85, new THREE.MeshToonMaterial({ map: quiltTex, gradientMap: toonMat(0xffffff).gradientMap }), 0, 0.52, 0.45, {
        parent: g,
        outline: 0.014,
      })
      makeBox(0.9, 0.22, 0.58, toonMat(0xffffff), -0.52, 0.72, -0.96, { parent: g, outline: 0.012 })
      makeBox(0.9, 0.22, 0.58, toonMat(0xfff1dc), 0.52, 0.72, -0.96, { parent: g, outline: 0.012 })
      g.position.set(-7.55, 0, -4.42)
    } else if (k === 'wardrobe') {
      // Flush against east bedroom partition (x = -3.1), clear of bedroom door!
      makeBox(0.96, 2.25, 2.1, toonMat(0xa57249), 0, 1.125, 0, { parent: g, outline: 0.018 })
      makeBox(0.06, 2.04, 0.96, toonMat(0xba875a), -0.49, 1.125, -0.51, { parent: g })
      makeBox(0.06, 2.04, 0.96, toonMat(0xba875a), -0.49, 1.125, 0.51, { parent: g })
      makeBox(0.08, 0.26, 0.06, toonMat(0xebd07f), -0.54, 1.12, -0.1, { parent: g, cast: false })
      makeBox(0.08, 0.26, 0.06, toonMat(0xebd07f), -0.54, 1.12, 0.1, { parent: g, cast: false })
      g.position.set(-3.62, 0, -3.5)
      if (profile?.wardrobe?.length) {
        inspect.lines = ['衣柜里的衣服：', ...profile.wardrobe.map((w) => `• ${w.name}${w.wearing ? '（正穿着）' : ''}`)]
      }
    } else if (k === 'lamp') {
      makeBox(0.95, 0.68, 0.78, toonMat(0x9c6d45), 0, 0.34, 0, { parent: g, outline: 0.015 })
      makeBox(0.78, 0.22, 0.05, toonMat(0xb58459), 0, 0.45, 0.4, { parent: g, cast: false })
      makeBox(0.14, 0.06, 0.06, toonMat(0xebd07f), 0, 0.45, 0.43, { parent: g, cast: false })
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 10), toonMat(0xd6a777))
      base.position.set(-0.18, 0.74, -0.1)
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), toonMat(0x8e623f))
      stem.position.set(-0.18, 0.92, -0.1)
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.32, 12), new THREE.MeshBasicMaterial({ color: 0xffe4a0 }))
      shade.position.set(-0.18, 1.16, -0.1)
      addOutline(shade, 0.012)
      const pt = new THREE.PointLight(0xffc975, 2.4, 8, 1.5)
      pt.position.set(-0.18, 1.28, -0.05)
      const spr = makeGlowSprite(0xffd584, 1.5, -0.18, 1.18, -0.05, 0.42, g)
      this.warmLights.push({ light: pt, base: 2.4 })
      this.glowSprites.push({ sprite: spr, base: 0.42 })
      g.add(base, stem, shade, pt)
      g.position.set(-5.65, 0, -5.52)
    } else if (k === 'box') {
      makeBox(0.38, 0.26, 0.34, toonMat(0xe59073), 0.22, 0.81, 0.08, { parent: g, outline: 0.012 })
      makeBox(0.4, 0.28, 0.08, toonMat(0xf8db8e), 0.22, 0.82, 0.08, { parent: g, cast: false })
      makeBox(0.08, 0.28, 0.36, toonMat(0xf8db8e), 0.22, 0.82, 0.08, { parent: g, cast: false })
      g.position.set(-5.65, 0, -5.52)
      inspect.lines.push('床头珍藏的小礼盒')
    } else if (k === 'desk') {
      makeBox(2.65, 0.12, 1.05, toonMat(0xb88354), 0, 0.86, 0, { parent: g, outline: 0.016 })
      for (const [lx, lz] of [[-1.18, -0.42], [1.18, -0.42], [-1.18, 0.42], [1.18, 0.42]]) {
        makeBox(0.12, 0.82, 0.12, toonMat(0x8e5f3a), lx, 0.41, lz, { parent: g })
      }
      makeBox(0.56, 0.05, 0.42, toonMat(0xfff9ee), -0.35, 0.945, 0.08, { parent: g, cast: false })
      makeBox(0.02, 0.06, 0.42, toonMat(0xb89c7c), -0.35, 0.95, 0.08, { parent: g, cast: false })
      makeBox(0.18, 0.34, 0.18, toonMat(0x6d9379), -0.95, 1.09, -0.22, { parent: g })
      makeBox(0.72, 0.1, 0.72, toonMat(0xc99667), -0.2, 0.52, 0.92, { parent: g, outline: 0.012 })
      makeBox(0.72, 0.65, 0.1, toonMat(0xc99667), -0.2, 0.88, 1.24, { parent: g, outline: 0.012 })
      for (const [cx, cz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) {
        makeBox(0.08, 0.5, 0.08, toonMat(0x8e5f3a), -0.2 + cx, 0.25, 0.92 + cz, { parent: g })
      }
      g.position.set(-0.35, 0, -5.36)
      inspect.lines.push('每晚写日记、看书的原木书桌')
    } else if (k === 'piggy_bank') {
      makeBox(0.36, 0.28, 0.26, toonMat(0xf7a8be), 0.75, 1.06, -0.15, { parent: g, outline: 0.012 })
      makeBox(0.1, 0.12, 0.12, toonMat(0xec86a4), 0.96, 1.04, -0.15, { parent: g })
      makeBox(0.07, 0.09, 0.07, toonMat(0xf7a8be), 0.82, 1.22, -0.22, { parent: g })
      makeBox(0.07, 0.09, 0.07, toonMat(0xf7a8be), 0.82, 1.22, -0.08, { parent: g })
      g.position.set(-0.35, 0, -5.36)
    } else if (k === 'sofabed') {
      makeBox(1.3, 0.48, 2.45, toonMat(0x96b694), 0, 0.24, 0, { parent: g, outline: 0.016 })
      makeBox(0.28, 0.92, 2.45, toonMat(0x7d9e7b), 0.52, 0.52, 0, { parent: g, outline: 0.015 })
      makeBox(0.45, 0.34, 0.62, toonMat(0xfff2d8), 0.12, 0.62, -0.65, { parent: g, outline: 0.01 })
      makeBox(0.45, 0.34, 0.62, toonMat(0xf6c9a9), 0.12, 0.62, 0.65, { parent: g, outline: 0.01 })
      g.position.set(2.18, 0, -2.65)
    } else if (k === 'sofa') {
      // Flush against solid living room backdrop wall (x in [-1.3, +3.35])
      makeBox(3.5, 0.48, 1.18, toonMat(0xe8b489), 0, 0.24, 0, { parent: g, outline: 0.018 })
      makeBox(3.5, 0.98, 0.28, toonMat(0xd69b6c), 0, 0.58, -0.46, { parent: g, outline: 0.018 })
      makeBox(0.28, 0.72, 1.18, toonMat(0xd69b6c), -1.62, 0.42, 0, { parent: g, outline: 0.016 })
      makeBox(0.28, 0.72, 1.18, toonMat(0xd69b6c), 1.62, 0.42, 0, { parent: g, outline: 0.016 })
      makeBox(0.56, 0.42, 0.22, toonMat(0xfff3de), -0.95, 0.68, -0.18, { parent: g, outline: 0.01 })
      makeBox(0.56, 0.42, 0.22, toonMat(0xf2a58c), 0.95, 0.68, -0.18, { parent: g, outline: 0.01 })
      makeBox(0.52, 0.38, 0.22, toonMat(0xf6d89e), 0, 0.66, -0.18, { parent: g, outline: 0.01 })
      g.position.set(0.7, 0, 0.76)
    } else if (k === 'coffee_table') {
      makeBox(2.55, 0.12, 1.25, toonMat(0xb67e4d), 0, 0.48, 0, { parent: g, outline: 0.016 })
      makeBox(2.25, 0.06, 0.95, toonMat(0x9a693f), 0, 0.18, 0, { parent: g })
      for (const [lx, lz] of [[-1.08, -0.48], [1.08, -0.48], [-1.08, 0.48], [1.08, 0.48]]) {
        makeBox(0.11, 0.46, 0.11, toonMat(0x885a35), lx, 0.23, lz, { parent: g })
      }
      g.position.set(0.7, 0, 2.75)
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
      makeBox(0.92, 0.05, 0.92, new THREE.MeshToonMaterial({ map: boardTex, gradientMap: toonMat(0xffffff).gradientMap }), 0.22, 0.565, 0, {
        parent: g,
        outline: 0.01,
      })
      const bowlB = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.12, 10), toonMat(0x373c4a))
      bowlB.position.set(0.86, 0.6, -0.22)
      const bowlW = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.12, 10), toonMat(0xf4f4f6))
      bowlW.position.set(0.86, 0.6, 0.22)
      g.add(bowlB, bowlW)
      g.position.set(0.7, 0, 2.75)
      inspect.lines.push('从福来棋牌室买回来的竹制折叠棋盘与两盒玻璃棋子')
    } else if (k === 'tea_set') {
      makeBox(0.64, 0.05, 0.46, toonMat(0x7b4f30), -0.82, 0.565, 0, { parent: g, outline: 0.01 })
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 10), toonMat(0xe5d7c4))
      pot.position.set(-0.92, 0.68, -0.02)
      const cup1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 8), toonMat(0xfff9f0))
      cup1.position.set(-0.65, 0.64, -0.09)
      const cup2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 8), toonMat(0xfff9f0))
      cup2.position.set(-0.65, 0.64, 0.09)
      g.add(pot, cup1, cup2)
      g.position.set(0.7, 0, 2.75)
    } else if (k === 'cabinet') {
      // Sideboard flush against solid kitchen/living partition north segment, shifted clear of bedroom doorway
      makeBox(0.76, 0.92, 1.55, toonMat(0xa57146), 0, 0.46, 0, { parent: g, outline: 0.016 })
      makeBox(0.82, 0.08, 1.62, toonMat(0xc49062), 0, 0.94, 0, { parent: g, cast: false })
      g.position.set(-4.08, 0, 1.28)
    } else if (k === 'radio') {
      const dialTex = canvasTex(128, 64, (ctx) => {
        ctx.fillStyle = '#5c3b24'
        ctx.fillRect(0, 0, 128, 64)
        ctx.fillStyle = '#ffdfa0'
        ctx.fillRect(10, 12, 72, 22)
        ctx.fillStyle = '#d4583b'
        ctx.fillRect(42, 12, 4, 22)
        ctx.fillStyle = '#d9b991'
        ctx.beginPath()
        ctx.arc(104, 32, 14, 0, Math.PI * 2)
        ctx.fill()
      })
      makeBox(0.32, 0.36, 0.58, toonMat(0x784c30), 0, 1.16, -0.36, { parent: g, outline: 0.012 })
      makeBox(0.03, 0.28, 0.5, new THREE.MeshBasicMaterial({ map: dialTex }), 0.17, 1.16, -0.36, { parent: g, cast: false })
      g.position.set(-4.08, 0, 1.28)
    } else if (k === 'plushie') {
      makeBox(0.28, 0.34, 0.26, toonMat(0xfff5ec), 0, 1.15, 0.38, { parent: g, outline: 0.01 })
      makeBox(0.08, 0.24, 0.08, toonMat(0xffd7e0), 0, 1.42, 0.3, { parent: g })
      makeBox(0.08, 0.24, 0.08, toonMat(0xffd7e0), 0, 1.42, 0.46, { parent: g })
      g.position.set(-4.08, 0, 1.28)
    } else if (k === 'fishtank') {
      // Positioned cleanly in living room south-east corner clear of balcony slider!
      makeBox(0.86, 0.92, 1.75, toonMat(0x8e5d39), 0, 0.46, 0, { parent: g, outline: 0.016 })
      makeBox(0.92, 0.08, 1.82, toonMat(0x6b4428), 0, 0.94, 0, { parent: g })
      const waterMat = new THREE.MeshBasicMaterial({ color: 0x7ae2f2, transparent: true, opacity: 0.45, depthWrite: false })
      makeBox(0.76, 0.92, 1.62, waterMat, 0, 1.44, 0, { parent: g, cast: false, recv: false })
      makeBox(0.84, 0.09, 1.72, toonMat(0x5a3a23), 0, 1.94, 0, { parent: g, outline: 0.012 })
      makeBox(0.14, 0.52, 0.14, toonMat(0x4cb06d), 0.08, 1.24, -0.48, { parent: g, cast: false })
      makeBox(0.14, 0.44, 0.14, toonMat(0x64ca82), -0.1, 1.2, 0.46, { parent: g, cast: false })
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
          radius: 0.42 + i * 0.12,
          speed: 1.35 + i * 0.45,
          phase: i * Math.PI,
        })
      }
      for (let i = 0; i < 4; i++) {
        const bub = makeBox(0.06, 0.06, 0.06, new THREE.MeshBasicMaterial({ color: 0xeaffff }), 0, 1.05 + i * 0.18, -0.45 + i * 0.28, {
          parent: g,
          cast: false,
        })
        this.tankBubbles.push({ mesh: bub, baseY: 1.02, topY: 1.84, speed: 0.28 + i * 0.05 })
      }
      g.position.set(3.85, 0, 1.7)
      inspect.lines.push('松间木作双层鱼缸，两条小金鱼在水草间吐泡泡')
    } else if (k === 'stove') {
      makeBox(1.05, 0.9, 2.35, toonMat(0xf0e3cf), 0, 0.45, 0, { parent: g, outline: 0.015 })
      makeBox(1.1, 0.08, 2.4, toonMat(0x888078), 0, 0.94, 0, { parent: g })
      makeBox(0.72, 0.04, 1.05, toonMat(0x363a42), 0.04, 0.99, -0.25, { parent: g, cast: false })
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.26, 12), toonMat(0xdf764e))
      pot.position.set(0.04, 1.14, -0.45)
      addOutline(pot, 0.012)
      g.add(pot)
      makeBox(0.62, 0.72, 2.0, toonMat(0xe5d3b7), -0.2, 2.45, -0.2, { parent: g, outline: 0.014 })
      for (let i = 0; i < 3; i++) {
        const puff = makeBox(
          0.16,
          0.16,
          0.16,
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }),
          0.04,
          1.4 + i * 0.22,
          -0.45,
          { parent: g, cast: false }
        )
        this.steamPuffs.push({ mesh: puff, baseY: 1.38, phase: i * 1.1 })
      }
      g.position.set(-8.42, 0, 1.5)
    } else if (k === 'sink') {
      if (roomName === '厨房') {
        makeBox(1.05, 0.9, 2.35, toonMat(0xf0e3cf), 0, 0.45, 0, { parent: g, outline: 0.015 })
        makeBox(1.1, 0.08, 2.4, toonMat(0x888078), 0, 0.94, 0, { parent: g })
        makeBox(0.62, 0.05, 0.92, toonMat(0xc5dce3), 0.04, 0.985, 0, { parent: g, cast: false })
        makeBox(0.08, 0.34, 0.08, toonMat(0xbec7cf), -0.34, 1.14, 0, { parent: g })
        makeBox(0.24, 0.06, 0.06, toonMat(0xbec7cf), -0.22, 1.28, 0, { parent: g })
        g.position.set(-8.42, 0, 3.85)
      } else {
        makeBox(1.45, 0.88, 0.82, toonMat(0xf4f8f7), 0, 0.44, 0, { parent: g, outline: 0.015 })
        makeBox(0.95, 0.06, 0.56, toonMat(0xcce6ec), 0, 0.9, 0.04, { parent: g, cast: false })
        makeBox(1.2, 0.96, 0.08, toonMat(0x9a7554), 0, 1.72, -0.34, { parent: g })
        makeBox(1.04, 0.82, 0.1, new THREE.MeshBasicMaterial({ color: 0xcbe8f5 }), 0, 1.72, -0.32, { parent: g, cast: false })
        g.position.set(4.5, 0, -5.52)
      }
    } else if (k === 'fridge') {
      // Flush cleanly in kitchen NE solid corner (against z=0 & x=-4.6 solid wall, ZERO gap clipping!)
      const fridgeTex = canvasTex(128, 256, (ctx) => {
        ctx.fillStyle = '#f8f5ec'
        ctx.fillRect(0, 0, 128, 256)
        ctx.fillStyle = '#dcd4c4'
        ctx.fillRect(0, 104, 128, 4)
        ctx.fillStyle = '#f09472'
        ctx.fillRect(20, 32, 26, 26)
        ctx.fillStyle = '#ffe082'
        ctx.fillRect(54, 48, 24, 20)
        ctx.fillStyle = '#8ec5db'
        ctx.fillRect(28, 66, 20, 20)
      })
      makeBox(1.06, 2.08, 0.94, toonMat(0xf4f1e6), 0, 1.04, 0, { parent: g, outline: 0.016 })
      makeBox(1.0, 2.02, 0.03, new THREE.MeshToonMaterial({ map: fridgeTex, gradientMap: toonMat(0xffffff).gradientMap }), 0, 1.04, 0.48, {
        parent: g,
        cast: false,
      })
      makeBox(0.08, 0.42, 0.08, toonMat(0xc7b195), 0.36, 1.48, 0.51, { parent: g })
      makeBox(0.08, 0.42, 0.08, toonMat(0xc7b195), 0.36, 0.72, 0.51, { parent: g })
      g.position.set(-5.32, 0, 0.62)
      const homeItems = (profile?.items || []).filter((it) => it.atHome || it.isDish)
      if (homeItems.length > 0) {
        inspect.lines = ['冰箱与家里食材/菜品：', ...homeItems.slice(0, 10).map((it) => `• ${it.name}`)]
      }
    } else if (k === 'heater') {
      makeBox(0.95, 0.54, 0.44, toonMat(0xf7fafc), 0, 2.38, 0, { parent: g, outline: 0.012 })
      makeBox(0.24, 0.12, 0.04, new THREE.MeshBasicMaterial({ color: 0xff8955 }), 0.2, 2.32, 0.23, { parent: g, cast: false })
      g.position.set(7.65, 0, -5.74)
    } else if (k === 'washer') {
      makeBox(1.05, 1.15, 0.96, toonMat(0xf4f8fa), 0, 0.575, 0, { parent: g, outline: 0.015 })
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16), toonMat(0x7ab8cc))
      drum.rotation.x = Math.PI / 2
      drum.position.set(0, 0.52, 0.49)
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 8, 16), toonMat(0xd5dee4))
      rim.position.set(0, 0.52, 0.51)
      g.add(drum, rim)
      g.position.set(7.65, 0, -5.35)
    } else if (k === 'drying_rack') {
      makeBox(0.08, 1.65, 0.08, toonMat(0xc6d0d8), -0.95, 0.825, 0, { parent: g })
      makeBox(0.08, 1.65, 0.08, toonMat(0xc6d0d8), 0.95, 0.825, 0, { parent: g })
      makeBox(2.05, 0.07, 0.07, toonMat(0xd6dfe6), 0, 1.6, 0, { parent: g })
      makeBox(0.46, 0.62, 0.12, toonMat(0x9fc2e6), -0.52, 1.24, 0, { parent: g, outline: 0.01 })
      makeBox(0.42, 0.56, 0.12, toonMat(0xf5c4b8), 0.02, 1.27, 0, { parent: g, outline: 0.01 })
      makeBox(0.4, 0.5, 0.12, toonMat(0xf8e1a6), 0.54, 1.3, 0, { parent: g, outline: 0.01 })
      g.position.set(6.8, 0, 0.95)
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
      selfActor.group.position.set(-7.55, 0.62, -4.3)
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
