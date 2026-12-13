import * as THREE from 'three'
import { modelLib } from './modelLibrary'
import { makeBox, makeGlowSprite, toonMat } from './toonKit'
import { addFlowerPatch, addGrassTuftCluster, addStylizedTree } from './townBuildings'

export interface OutskirtsRig {
  windmillBlades: THREE.Object3D | null
  ferryBoat: THREE.Group | null
  seagulls: Array<{ group: THREE.Group; cx: number; cz: number; radius: number; height: number; speed: number; phase: number }>
}

type AddRidgeFn = (points: Array<[number, number]>, height: number, layers?: number, snowable?: boolean) => void
type PlaceMountainTreeFn = (
  x: number,
  z: number,
  variant: 'oak' | 'pine' | 'maple' | 'ginkgo' | 'plum',
  scale?: number
) => void

/**
 * Enriches all 4 outer perimeters of Harbor City so the peninsula feels lush, lived-in, and framed
 * by natural scenery from every angle:
 * - North: Rolling distant pine backdrop mountains + NE coastal rocky headland
 * - West: Winding country lane, spinning windmill tower, red farm barn, irrigation pond & orchard grove + extended West Ridge
 * - South: Qingyu University Lakeside Park (arched bridge + sakura/ginkgo grove) & Newtown coastal stone seawall/cargo quay
 * - East Coast: Scenic wooden beach promenade, rocky coastal coves, SE reef islet, cruising bay ferry & circling seagulls
 */
export function buildTownOutskirts(
  group: THREE.Group,
  addSculptedRidge: AddRidgeFn,
  placeMountainTree: PlaceMountainTreeFn,
  lampItems: Array<{ light?: THREE.PointLight; sprite: THREE.Sprite; base: number }>,
  snowOverlay?: THREE.Group
): OutskirtsRig {
  const rig: OutskirtsRig = {
    windmillBlades: null,
    ferryBoat: null,
    seagulls: [],
  }

  // =========================================================================
  // 1. NORTH & NORTHEAST OUTSKIRTS: Distant Misty Backdrop Peaks & NE Cove Cliff
  // =========================================================================
  // Grand distant northern mountain range behind North Ridge — 延展覆盖整个西北角直抵底座边 (X ∈ [-114, +56], Z ∈ [-100, -72])
  addSculptedRidge(
    [[-113, -72], [-88, -71], [-52, -72], [-10, -72], [32, -73], [56, -76], [52, -100], [-113, -100]],
    10.4,
    4,
    true
  )
  // 西北角翠绿丘陵自然衔接北侧远山与西部风车农田（消除西北角大块空草地！）
  addSculptedRidge(
    [[-113, -72], [-88, -72], [-86, -42], [-113, -40]],
    5.4,
    3,
    true
  )
  // Northeast Coastal Headland dipping toward the northern turquoise bay (fills bare NE green triangle!)
  addSculptedRidge(
    [[44, -46], [58, -42], [63, -49], [60, -68], [46, -68]],
    4.6,
    3,
    true
  )
  // 北侧远山、西北角丘陵与东北岬角森林：全部改用射线贴地种树，杜绝任何高空浮空树！
  const northBackdropTrees: Array<[number, number, 'pine' | 'oak' | 'maple']> = [
    [-104, -85, 'pine'], [-94, -82, 'maple'], [-105, -56, 'pine'], [-96, -54, 'oak'], [-100, -64, 'maple'],
    [-76, -84, 'pine'], [-62, -82, 'pine'], [-48, -86, 'maple'], [-34, -83, 'pine'],
    [-20, -86, 'oak'], [-6, -82, 'pine'], [10, -85, 'maple'], [24, -83, 'pine'],
    [38, -86, 'pine'], [46, -82, 'oak'],
    // NE Headland pines & coastal rocks
    [50, -50, 'pine'], [56, -54, 'oak'], [52, -60, 'pine'], [57, -47, 'maple'],
  ]
  for (const [tx, tz, v] of northBackdropTrees) {
    placeMountainTree(tx, tz, v, 1.22)
  }
  // 东北山脚草坪树（平坦草地 y=0.06）
  addStylizedTree(group, 48, 0.06, -39, 'oak', 1.1)
  addStylizedTree(group, 54, 0.06, -38, 'pine', 1.15)
  // Coastal boulders at the NE cove shore
  for (const [rx, rz, rr] of [[65, -45, 1.4], [67, -52, 1.7], [63, -36, 1.1]] as const) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 0), toonMat(0x7c8690))
    r.position.set(rx, rr * 0.35, rz)
    r.scale.set(1.25, 0.72, 1.1)
    group.add(r)
  }

  // =========================================================================
  // 2. WEST OUTSKIRTS: Extended West Ridge + Windmill Farmstead, Barn, Pond & Orchards
  // =========================================================================
  // Extend West Ridge smoothly north & south so the west skyline wraps the whole city naturally!
  addSculptedRidge(
    [[-85, -72], [-72, -62], [-72, -38], [-85, -36], [-92, -54]],
    5.6,
    3,
    true
  )
  addSculptedRidge(
    [[-84, 46], [-70, 50], [-70, 76], [-84, 82], [-90, 64]],
    5.2,
    3,
    true
  )
  for (const [tx, tz, v] of [
    [-79, -58, 'pine'], [-77, -48, 'maple'], [-82, -64, 'pine'],
    [-77, 56, 'pine'], [-76, 65, 'oak'], [-80, 73, 'maple'],
  ] as const) {
    placeMountainTree(tx, tz, v, 1.15)
  }

  // Winding golden dirt country lane running north-south through the western farmland (X = -98, extending south to Z=+92)
  makeBox(2.2, 0.12, 128, toonMat(0xd6be94), -98, 0.06, 28, { parent: group, cast: false })
  makeBox(24, 0.12, 2.0, toonMat(0xd6be94), -86, 0.06, -4, { parent: group, cast: false })

  // Spinning Coastal Windmill Tower at (-93, -12)
  const wm = new THREE.Group()
  wm.position.set(-93, 0.1, -12)
  const wmTower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.95, 6.2, 10), toonMat(0xf5ecd8))
  wmTower.position.y = 3.1
  wmTower.castShadow = true
  const wmCap = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.5, 10), toonMat(0xb84c38))
  wmCap.position.y = 6.9
  wmCap.castShadow = true
  wm.add(wmTower, wmCap)
  if (snowOverlay) {
    const wmSnow = new THREE.Mesh(new THREE.ConeGeometry(1.36, 1.38, 10), toonMat(0xf4f9ff))
    wmSnow.position.set(-93, 7.1, -12)
    snowOverlay.add(wmSnow)
  }
  makeBox(0.95, 1.55, 0.16, toonMat(0x6e452a), 0, 0.78, 1.78, { parent: wm })
  // Rotating 4-vane wooden sail hub!
  const bladeHub = new THREE.Group()
  bladeHub.position.set(0, 5.4, 1.42)
  const hubCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.45, 8), toonMat(0x6e472c))
  hubCyl.rotation.x = Math.PI / 2
  bladeHub.add(hubCyl)
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group()
    arm.rotation.z = (i * Math.PI) / 2
    makeBox(0.16, 3.2, 0.12, toonMat(0x7c5234), 0, 1.65, 0.12, { parent: arm })
    makeBox(0.88, 2.35, 0.06, toonMat(0xfcf6e8), 0.42, 2.0, 0.16, { parent: arm })
    bladeHub.add(arm)
  }
  wm.add(bladeHub)
  group.add(wm)
  rig.windmillBlades = bladeHub

  // Cozy Red Farm Barn + Golden Hay Bales at (-104, 2)
  makeBox(5.2, 3.1, 4.0, toonMat(0xb84638), -104.5, 1.58, 2, { parent: group, outline: 0.02 })
  const barnRoof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.85, 4), toonMat(0x525e6d))
  barnRoof.position.set(-104.5, 4.02, 2)
  barnRoof.rotation.y = Math.PI / 4
  barnRoof.scale.set(1.06, 1, 0.85)
  barnRoof.castShadow = true
  group.add(barnRoof)
  if (snowOverlay) {
    const barnSnow = new THREE.Mesh(new THREE.ConeGeometry(3.68, 1.72, 4), toonMat(0xf4f9ff))
    barnSnow.position.set(-104.5, 4.14, 2)
    barnSnow.rotation.y = Math.PI / 4
    barnSnow.scale.set(1.06, 1, 0.85)
    snowOverlay.add(barnSnow)
  }
  makeBox(1.7, 1.9, 0.12, toonMat(0xf5ecd8), -104.5, 1.0, 4.04, { parent: group })
  for (const [hx, hz] of [[-100.5, 5.2], [-102.0, 6.2], [-100.2, 6.6]] as const) {
    const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.85, 10), toonMat(0xe8c45e))
    hay.rotation.z = Math.PI / 2
    hay.position.set(hx, 0.56, hz)
    group.add(hay)
  }

  // Sparkling Rural Irrigation Pond + Wooden Dock at (-91, 28)
  const pond = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.9, 0.22, 16), new THREE.MeshBasicMaterial({ color: 0x56bee0 }))
  pond.scale.set(1.2, 1, 0.85)
  pond.position.set(-91, 0.12, 28)
  group.add(pond)
  makeBox(2.6, 0.2, 1.25, toonMat(0x9c6e44), -86.5, 0.26, 28, { parent: group })
  // Orchard tree groves & farm hedges framing the western fields
  for (const [tx, tz, v] of [
    [-87, -20, 'oak'], [-93, -24, 'maple'], [-105, -20, 'oak'], [-108, -10, 'pine'],
    [-88, 6, 'plum'], [-104, 16, 'oak'], [-88, 36, 'ginkgo'], [-94.8, 42, 'oak'], [-106, 46, 'pine'],
  ] as const) {
    addStylizedTree(group, tx, 0.08, tz, v, 1.0)
  }

  // =========================================================================
  // 3. SOUTH CAMPUS LAKESIDE PARK & NEWTOWN COASTAL SEAWALL HARBOR
  // =========================================================================
  // Qingyu University South Lakeside Park (Z in [78, 95], X in [-42, +26])
  // Stone-rimmed curved campus lake + red wooden bridge + ginkgo & plum blossom grove!
  const lakeRim = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.2, 0.22, 20), toonMat(0xd4cbb8))
  lakeRim.scale.set(1.6, 1, 0.65)
  lakeRim.position.set(-18, 0.11, 90.5)
  const lakeWater = new THREE.Mesh(new THREE.CylinderGeometry(8.0, 8.2, 0.26, 20), new THREE.MeshBasicMaterial({ color: 0x52bee2 }))
  lakeWater.scale.set(1.58, 1, 0.62)
  lakeWater.position.set(-18, 0.13, 90.5)
  group.add(lakeRim, lakeWater)
  // Campus Lakeside Arched Footbridge
  makeBox(2.0, 0.22, 10.6, toonMat(0xb8814c), -18, 0.52, 90.5, { parent: group, outline: 0.012 })
  for (const rx of [-18.9, -17.1]) {
    makeBox(0.12, 0.62, 10.4, toonMat(0xa63e32), rx, 0.88, 90.5, { parent: group })
  }
  // Campus lakeside promenade trees & benches
  const southCampusTrees: Array<[number, number, 'ginkgo' | 'plum' | 'oak' | 'pine']> = [
    [-60, 80, 'ginkgo'], [-58, 88, 'oak'], [-44, 88, 'plum'], [-36, 93, 'ginkgo'],
    [-28, 96, 'plum'], [-8, 95, 'ginkgo'], [2, 91, 'plum'], [10, 94, 'ginkgo'],
    [22, 86, 'oak'], [26, 78, 'ginkgo'], [30, 88, 'pine'], [-62, 68, 'pine'],
  ]
  for (const [tx, tz, v] of southCampusTrees) {
    addStylizedTree(group, tx, 0.08, tz, v, 1.05)
  }
  // 校园南湖岸边点缀樱粉/春黄野花草丛，打破大草坪单调感
  for (const [fx, fz, pal, sd] of [
    [-34, 86, 'sakura', 1], [-26, 83.2, 'spring', 2], [-10, 83.2, 'sakura', 3],
    [-2, 87, 'spring', 4], [-35, 91, 'sakura', 5], [-1, 93, 'spring', 6],
    [-46, 84, 'spring', 7], [14, 85, 'sakura', 8],
  ] as const) {
    addFlowerPatch(group, fx, 0.06, fz, pal, sd, 0.95)
    addGrassTuftCluster(group, fx + 1.15, 0.06, fz + 0.45, sd + 10)
  }
  modelLib.mount(group, 'vox:bench', { x: -24, y: 0.08, z: 84.0, rotY: 0, scale: 0.72 })
  modelLib.mount(group, 'vox:bench', { x: -12, y: 0.08, z: 84.0, rotY: 0, scale: 0.72 })

  // Newtown Coastal Seawall Embankment & Reclamation Harbor Quay (X in [36..62], Z in [56..78])
  // Massive stone seawall hugging the eastern and southern edges of 海滨新城工地!
  makeBox(2.2, 1.15, 24.5, toonMat(0x8e98a4), 57.5, 0.25, 66.5, { parent: group, outline: 0.016 })
  makeBox(22.5, 1.15, 2.2, toonMat(0x8e98a4), 47.2, 0.25, 78.2, { parent: group, outline: 0.016 })
  // Stone breakwater jetty jutting into the southeastern bay
  makeBox(9.5, 0.75, 2.6, toonMat(0x7e8894), 63.0, 0.05, 56.5, { parent: group, outline: 0.014 })
  // Colorful shipping containers stacked on Newtown reclamation quay
  makeBox(3.4, 1.35, 1.45, toonMat(0xd45642), 40.8, 0.76, 74.2, { parent: group, outline: 0.012 })
  makeBox(3.4, 1.35, 1.45, toonMat(0x3a7bb2), 45.0, 0.76, 74.2, { parent: group, outline: 0.012 })
  makeBox(3.4, 1.35, 1.45, toonMat(0xe8a83e), 42.8, 2.12, 74.2, { parent: group, outline: 0.012 })
  modelLib.mount(group, 'kr:barrier', { x: 52.5, y: 0.1, z: 74.8, scale: 5.5 })
  modelLib.mount(group, 'kr:cone', { x: 54.8, y: 0.1, z: 74.8, scale: 5.5 })

  // =========================================================================
  // 4. EAST COAST PROMENADE, SE REEF ISLET, BAY FERRY & CIRCLING SEAGULLS
  // =========================================================================
  // Scenic Cedar Coastal Boardwalk linking North Beach -> Lighthouse -> South Bay -> Newtown!
  makeBox(2.2, 0.18, 68, toonMat(0xc49566), 59.8, 0.12, 8, { parent: group, cast: false })
  for (let lz = -22; lz <= 38; lz += 12) {
    modelLib.mount(group, 'vox:lamp', { x: 58.9, y: 0.16, z: lz, rotY: Math.PI / 2, scale: 0.58, castShadow: false })
    const spr = makeGlowSprite(0xffd88a, 1.75, 58.9, 2.95, lz, 0.34, group)
    lampItems.push({ sprite: spr, base: 0 })
  }
  modelLib.mount(group, 'vox:bench', { x: 59.6, y: 0.2, z: -8, rotY: Math.PI / 2, scale: 0.68 })
  modelLib.mount(group, 'vox:bench', { x: 59.6, y: 0.2, z: 16, rotY: Math.PI / 2, scale: 0.68 })
  modelLib.mount(group, 'vox:bench', { x: 59.6, y: 0.2, z: 36, rotY: Math.PI / 2, scale: 0.68 })

  // Scenic Coastal Rock Outcrops along beach coves
  for (const [rx, rz, rr] of [
    [66, -24, 1.2], [68, -6, 1.0], [67, 15, 1.3], [65, 36, 1.5], [63, 46, 1.1],
  ] as const) {
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 0), toonMat(0x828c96))
    boulder.position.set(rx, rr * 0.28, rz)
    boulder.scale.set(1.3, 0.65, 1.1)
    group.add(boulder)
  }

  // Second Offshore Scenic Reef Islet in SE Bay (X = 86, Z = 60, sandy base extending cleanly underwater!)
  const seSand = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 7.6, 1.7, 14), toonMat(0xf2dcb0))
  seSand.position.set(86, -0.82, 60)
  const seGrass = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.0, 1.1, 12), toonMat(0x6da456))
  seGrass.position.set(86, 0.42, 60)
  group.add(seSand, seGrass)
  addStylizedTree(group, 85, 0.95, 59, 'pine', 1.0)
  addStylizedTree(group, 87.8, 0.95, 61.2, 'oak', 0.92)

  // Cruising Bay Sightseeing Ferry Boat gliding gently north-south offshore (X = 80)!
  const ferry = new THREE.Group()
  ferry.position.set(80, -0.22, 0)
  makeBox(2.2, 0.72, 5.4, toonMat(0xf7f3ea), 0, 0.36, 0, { parent: ferry, outline: 0.018 })
  makeBox(2.3, 0.24, 5.5, toonMat(0x2d6d9e), 0, 0.22, 0, { parent: ferry })
  makeBox(1.75, 1.05, 3.2, toonMat(0xffffff), 0, 1.18, -0.25, { parent: ferry, outline: 0.014 })
  makeBox(1.82, 0.38, 2.8, new THREE.MeshBasicMaterial({ color: 0xffe8a6 }), 0, 1.24, -0.25, { parent: ferry, cast: false })
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.85, 8), toonMat(0xd9483b))
  funnel.position.set(0, 2.05, -0.9)
  ferry.add(funnel)
  group.add(ferry)
  rig.ferryBoat = ferry

  // 6 Pixelated White Coastal Seagulls gliding gracefully in lazy circles above the harbor & lighthouse!
  const gullCenters: Array<[number, number, number, number, number]> = [
    [68, 4, 10, 14.5, 0.42],
    [72, 12, 12, 16.0, -0.36],
    [64, -14, 9, 13.5, 0.48],
    [76, 26, 11, 15.2, 0.34],
    [88, -28, 12, 13.0, -0.4],
    [54, 58, 11, 16.5, 0.38],
  ]
  gullCenters.forEach(([cx, cz, rad, h, spd], idx) => {
    const bird = new THREE.Group()
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xfffcf5 })
    const wL = makeBox(0.85, 0.08, 0.28, wingMat, -0.4, 0, 0, { parent: bird, cast: false })
    wL.rotation.z = 0.25
    const wR = makeBox(0.85, 0.08, 0.28, wingMat, 0.4, 0, 0, { parent: bird, cast: false })
    wR.rotation.z = -0.25
    group.add(bird)
    rig.seagulls.push({ group: bird, cx, cz, radius: rad, height: h, speed: spd, phase: idx * 1.3 })
  })

  return rig
}

export function updateTownOutskirts(rig: OutskirtsRig, elapsed: number): void {
  if (rig.windmillBlades) {
    rig.windmillBlades.rotation.z = -elapsed * 0.65
  }

  if (rig.ferryBoat) {
    const cycle = (elapsed * 0.022) % 2
    const dir = cycle < 1 ? 1 : -1
    const t = cycle < 1 ? cycle : 2 - cycle
    rig.ferryBoat.position.z = -36 + t * 84
    rig.ferryBoat.position.x = 79 + Math.sin(t * Math.PI * 2) * 2.5
    rig.ferryBoat.position.y = -0.24 + Math.sin(elapsed * 1.4) * 0.08
    rig.ferryBoat.rotation.y = dir > 0 ? 0 : Math.PI
  }

  for (const g of rig.seagulls) {
    const a = elapsed * g.speed + g.phase
    const nx = g.cx + Math.cos(a) * g.radius
    const nz = g.cz + Math.sin(a) * g.radius
    g.group.position.set(nx, g.height + Math.sin(elapsed * 1.8 + g.phase) * 0.45, nz)
    g.group.rotation.y = -a + (g.speed > 0 ? 0 : Math.PI)
  }
}
