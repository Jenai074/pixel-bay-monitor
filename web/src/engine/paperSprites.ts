import * as THREE from 'three'
import type { InspectInfo } from '../types/world'

export type SpriteVariant = 'maoxipi' | 'other'
export type ViewPose = 'front' | 'side' | 'back'

export interface SpriteTextureSet {
  front: THREE.Texture
  side: THREE.Texture
  back: THREE.Texture
  aspect: number
}

function loadPixelTexture(url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    const loader = new THREE.TextureLoader()
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace
        tex.magFilter = THREE.NearestFilter
        tex.minFilter = THREE.LinearFilter
        tex.generateMipmaps = false
        tex.wrapS = THREE.RepeatWrapping
        tex.wrapT = THREE.ClampToEdgeWrapping
        tex.needsUpdate = true
        resolve(tex)
      },
      undefined,
      (err) => reject(err)
    )
  })
}

export class SpriteBank {
  private sets = new Map<SpriteVariant, SpriteTextureSet>()
  private loaded = false

  async loadAll(): Promise<void> {
    if (this.loaded) return
    const variants: SpriteVariant[] = ['maoxipi', 'other']
    await Promise.all(
      variants.map(async (v) => {
        const [front, side, back] = await Promise.all([
          loadPixelTexture(`/sprites/${v}-front.png`),
          loadPixelTexture(`/sprites/${v}-side.png`),
          loadPixelTexture(`/sprites/${v}-back.png`),
        ])
        const img = front.image as HTMLImageElement | undefined
        const aspect = img && img.height > 0 ? img.width / img.height : 0.78
        this.sets.set(v, { front, side, back, aspect })
      })
    )
    this.loaded = true
  }

  get(variant: SpriteVariant): SpriteTextureSet | undefined {
    return this.sets.get(variant)
  }
}

function normalizeAngle(rad: number): number {
  let a = rad
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

export interface PaperActorOptions {
  id: string
  label: string
  variant: SpriteVariant
  isSelf?: boolean
  isAmbient?: boolean
  height?: number
  position?: THREE.Vector3
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number }
  role?: string
}

/**
 * 3D Paper-Standee Actor:
 * - Always faces the camera around Y axis (cylindrical billboard)
 * - Automatically picks front / side (with left-right flip) / back based on
 *   the horizontal angle between the character's facing direction and the camera!
 * - Gently breathes, and optionally strolls around its assigned room/street bounds.
 */
export class PaperActor {
  id: string
  label: string
  readonly variant: SpriteVariant
  readonly isSelf: boolean
  readonly isAmbient: boolean
  readonly role?: string
  readonly group: THREE.Group
  readonly mesh: THREE.Mesh
  readonly shadow: THREE.Mesh
  readonly material: THREE.MeshBasicMaterial
  readonly baseHeight: number

  facingAngle = 0 // 0 => facing +Z
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number }
  targetPos: THREE.Vector3 | null = null
  waitTimer = 2
  phaseSeed = Math.random() * Math.PI * 2
  asleep = false
  walking = false
  isIndoors = false
  indoorPlaceName?: string
  indoorAnchor = new THREE.Vector3()
  externalControl = false
  rideLiftY = 0
  travelStatusTag?: string
  vehicleBadgeText?: string

  private currentTex: THREE.Texture | null = null
  private currentFlip = false
  private texSet?: SpriteTextureSet

  constructor(bank: SpriteBank, opts: PaperActorOptions) {
    this.id = opts.id
    this.label = opts.label
    this.variant = opts.variant
    this.isSelf = Boolean(opts.isSelf)
    this.isAmbient = Boolean(opts.isAmbient)
    this.role = opts.role
    this.baseHeight = opts.height ?? (opts.isAmbient ? 1.38 : 1.78)
    this.bounds = opts.bounds
    this.texSet = bank.get(opts.variant)

    this.group = new THREE.Group()
    if (opts.position) this.group.position.copy(opts.position)

    // Soft warm ground contact shadow
    const shadowGeo = new THREE.CircleGeometry(this.baseHeight * 0.28, 18)
    shadowGeo.rotateX(-Math.PI / 2)
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x3b281c,
      transparent: true,
      opacity: opts.isAmbient ? 0.18 : 0.28,
      depthWrite: false,
    })
    this.shadow = new THREE.Mesh(shadowGeo, shadowMat)
    this.shadow.position.y = 0.025
    this.group.add(this.shadow)

    const aspect = this.texSet?.aspect ?? 0.78
    const planeGeo = new THREE.PlaneGeometry(this.baseHeight * aspect, this.baseHeight)
    this.material = new THREE.MeshBasicMaterial({
      map: this.texSet?.front ?? null,
      transparent: true,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      color: opts.isAmbient ? 0xddd7cf : 0xffffff,
      opacity: opts.isAmbient ? 0.86 : 1.0,
    })
    this.currentTex = this.texSet?.front ?? null

    this.mesh = new THREE.Mesh(planeGeo, this.material)
    this.mesh.position.y = this.baseHeight * 0.5 + 0.02
    const inspectInfo: InspectInfo | null = opts.isAmbient
      ? null
      : {
          kind: 'actor',
          actorId: this.id,
          title: this.label,
          subtitle: this.isSelf ? `主角 · ${this.label}` : this.role === 'guest' ? '来做客的朋友' : '附近的鱼友',
          lines: ['点击查看最近发言与状态'],
        }
    this.mesh.userData = {
      inspect: inspectInfo,
    }
    this.group.add(this.mesh)

    this.waitTimer = 2 + Math.random() * 6
  }

  setIdentity(id: string, label: string): void {
    this.id = id
    this.label = label
    const inspect = this.mesh.userData?.inspect as InspectInfo | null | undefined
    if (!this.isAmbient && inspect) {
      inspect.actorId = id
      inspect.title = label
      inspect.subtitle = this.isSelf
        ? `主角 · ${label}`
        : this.role === 'guest'
          ? '来做客的朋友'
          : '附近的鱼友'
      if (!Array.isArray(inspect.lines)) {
        inspect.lines = ['点击查看最近发言与状态']
      }
    }
  }

  refreshTextures(bank: SpriteBank): void {
    const set = bank.get(this.variant)
    if (!set) return
    this.texSet = set
    if (!this.currentTex) {
      this.material.map = set.front
      this.material.needsUpdate = true
      this.currentTex = set.front
    }
  }

  setTarget(x: number, z: number): void {
    this.targetPos = new THREE.Vector3(x, this.group.position.y, z)
  }

  update(dt: number, elapsed: number, camera: THREE.Camera, allowStroll: boolean): void {
    const pos = this.group.position

    // 1. Optional gentle strolling inside room/street bounds (paused when traveling along real road network!)
    if (allowStroll && !this.asleep && !this.externalControl && this.bounds) {
      if (this.targetPos) {
        const dx = this.targetPos.x - pos.x
        const dz = this.targetPos.z - pos.z
        const dist = Math.hypot(dx, dz)
        const speed = this.isAmbient ? 0.75 : 0.92
        if (dist > 0.08) {
          this.walking = true
          const step = Math.min(dist, speed * dt)
          pos.x += (dx / dist) * step
          pos.z += (dz / dist) * step
          this.facingAngle = Math.atan2(dx, dz)
        } else {
          this.walking = false
          this.targetPos = null
          this.waitTimer = this.isAmbient ? 1.5 + Math.random() * 4 : 4.5 + Math.random() * 7.5
          // Occasionally turn to admire nearby furniture / back wall / viewer
          const r = Math.random()
          if (r < 0.35) this.facingAngle = 0
          else if (r < 0.65) this.facingAngle = Math.PI
          else this.facingAngle = (Math.random() - 0.5) * Math.PI * 1.4
        }
      } else {
        this.walking = false
        this.waitTimer -= dt
        if (this.waitTimer <= 0) {
          const { minX, maxX, minZ, maxZ } = this.bounds
          const tx = minX + Math.random() * Math.max(0.1, maxX - minX)
          const tz = minZ + Math.random() * Math.max(0.1, maxZ - minZ)
          this.targetPos = new THREE.Vector3(tx, pos.y, tz)
        }
      }
    } else if (!this.externalControl) {
      this.walking = false
    }

    // 2. Cylindrical billboard facing camera + exact 3D vector dot-product view selection
    const worldPos = new THREE.Vector3()
    this.group.getWorldPosition(worldPos)
    const toCamX = camera.position.x - worldPos.x
    const toCamZ = camera.position.z - worldPos.z
    const toCamLen = Math.hypot(toCamX, toCamZ) || 1
    // Unit horizontal vector from actor -> camera
    const tcX = toCamX / toCamLen
    const tcZ = toCamZ / toCamLen

    // Camera horizontal right axis in right-handed Y-up coordinates:
    // Forward(cam->actor) = (-tcX, 0, -tcZ); Right = Forward x Up(0,1,0) = (tcZ, 0, -tcX)
    const rightX = tcZ
    const rightZ = -tcX

    // Actor's facing horizontal unit vector (facingAngle = atan2(dx, dz))
    const faceX = Math.sin(this.facingAngle)
    const faceZ = Math.cos(this.facingAngle)

    const camAngle = Math.atan2(toCamX, toCamZ)
    this.mesh.rotation.y = camAngle

    if (this.texSet) {
      // dotFront > 0 means actor faces toward camera; < 0 means back to camera
      const dotFront = faceX * tcX + faceZ * tcZ
      // dotRight > 0 means actor faces toward screen-RIGHT; < 0 means screen-LEFT
      const dotRight = faceX * rightX + faceZ * rightZ

      let desiredTex = this.texSet.front
      let flipX = false

      if (dotFront > 0.66) {
        desiredTex = this.texSet.front
        flipX = false
      } else if (dotFront < -0.66) {
        desiredTex = this.texSet.back
        flipX = false
      } else {
        // Original side PNG faces screen-LEFT.
        // If actor is walking/facing screen-RIGHT (dotRight > 0), mirror horizontally (flipX = true)!
        desiredTex = this.texSet.side
        flipX = dotRight > 0
      }

      if (desiredTex !== this.currentTex) {
        this.currentTex = desiredTex
        this.material.map = desiredTex
        this.material.needsUpdate = true

        const img = desiredTex.image as HTMLImageElement | undefined
        if (img && img.height > 0) {
          const targetW = this.baseHeight * (img.width / img.height)
          const baseW = this.baseHeight * this.texSet.aspect
          this.mesh.scale.x = (flipX ? -1 : 1) * (targetW / baseW)
        }
      } else if (flipX !== this.currentFlip) {
        this.mesh.scale.x = Math.abs(this.mesh.scale.x) * (flipX ? -1 : 1)
      }
      this.currentFlip = flipX
    }

    // 3. Gentle breathing / walking / riding paper-standee bobble
    this.shadow.visible = this.rideLiftY <= 0.05
    if (this.asleep && !this.externalControl) {
      this.mesh.position.y = this.baseHeight * 0.42
      this.mesh.rotation.z = 0.08
      this.mesh.scale.y = 0.94 + Math.sin(elapsed * 1.4 + this.phaseSeed) * 0.02
    } else if (this.walking) {
      const stride = Math.sin(elapsed * 9.5 + this.phaseSeed)
      const lift = this.rideLiftY
      this.mesh.position.y = this.baseHeight * 0.5 + 0.02 + lift + Math.abs(stride) * (lift > 0 ? 0.045 : 0.1)
      this.mesh.rotation.z = lift > 0 ? stride * 0.025 : stride * 0.065
      this.mesh.scale.y = 1.0
    } else {
      const breath = Math.sin(elapsed * 2.2 + this.phaseSeed)
      this.mesh.position.y = this.baseHeight * 0.5 + 0.02 + this.rideLiftY
      this.mesh.rotation.z = 0
      this.mesh.scale.y = 1 + breath * 0.018
    }
  }

  /** 由海湾城路网出行系统接管移动（支持步行/骑车/电瓶车露出立牌，或打车/公交/地铁车顶圆形头像徽章） */
  setTravelPose(opts: {
    pos: THREE.Vector3
    dir: THREE.Vector3
    walking: boolean
    rideLiftY?: number
    inVehicle?: boolean
    inTunnel?: boolean
    statusTag?: string
    vehicleBadgeText?: string
    badgeAnchorY?: number
  }): void {
    this.externalControl = true
    this.walking = opts.walking
    this.rideLiftY = opts.rideLiftY ?? 0
    this.travelStatusTag = opts.statusTag
    this.vehicleBadgeText = opts.inVehicle ? opts.vehicleBadgeText : undefined
    this.group.position.copy(opts.pos)
    if (opts.dir.lengthSq() > 1e-6) {
      this.facingAngle = Math.atan2(opts.dir.x, opts.dir.z)
    }
    if (opts.inVehicle) {
      this.isIndoors = true
      this.indoorPlaceName = undefined
      this.indoorAnchor.set(opts.pos.x, opts.pos.y + (opts.badgeAnchorY ?? 2.4), opts.pos.z)
      this.group.visible = false
    } else {
      this.isIndoors = false
      this.indoorPlaceName = undefined
      this.group.visible = !opts.inTunnel
    }
  }

  clearTravelPose(): void {
    this.externalControl = false
    this.rideLiftY = 0
    this.travelStatusTag = undefined
    this.vehicleBadgeText = undefined
  }

  setIndoorState(indoors: boolean, anchor?: THREE.Vector3, placeName?: string): void {
    this.isIndoors = indoors
    this.indoorPlaceName = indoors ? placeName : undefined
    this.vehicleBadgeText = undefined
    if (indoors && anchor) {
      this.indoorAnchor.copy(anchor)
    }
    this.group.visible = !indoors
  }

  getHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    if (this.isIndoors) {
      return out.copy(this.indoorAnchor)
    }
    this.group.getWorldPosition(out)
    out.y += this.baseHeight + this.rideLiftY + 0.28
    return out
  }
}
