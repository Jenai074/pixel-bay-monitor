import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { InspectInfo, ProjectedActor, ProjectedLandmark, TravelMode, WorldSnapshot } from '../types/world'
import { HomeDiorama } from './homeDiorama'
import { SpriteBank } from './paperSprites'
import { TownDiorama } from './townDiorama'
import { detectWeatherKind, normalizePhase, TimePhase, WeatherFx3D, WeatherKind } from './weatherFx3d'

export type ViewMode = 'auto' | 'home' | 'town'

export interface EngineCallbacks {
  onProjectActors: (actors: ProjectedActor[]) => void
  onProjectLandmarks: (landmarks: ProjectedLandmark[]) => void
  onActiveViewChange: (view: 'home' | 'town') => void
  onInspect: (info: InspectInfo | null) => void
  onThemeGradient: (gradient: string) => void
}

const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

function makeBlurMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uDir: { value: new THREE.Vector2() },
    },
    vertexShader: QUAD_VERT,
    fragmentShader: [
      'uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;',
      'void main(){',
      '  vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227027;',
      '  vec2 o1 = uDir * 1.3846;',
      '  vec2 o2 = uDir * 3.2308;',
      '  c += (texture2D(tDiffuse, vUv + o1).rgb + texture2D(tDiffuse, vUv - o1).rgb) * 0.3162;',
      '  c += (texture2D(tDiffuse, vUv + o2).rgb + texture2D(tDiffuse, vUv - o2).rgb) * 0.0703;',
      '  gl_FragColor = vec4(c, 1.0);',
      '}',
    ].join('\n'),
    depthTest: false,
    depthWrite: false,
  })
}

/**
 * Dual-mode 3D Engine:
 * - Home mode: Cozy tabletop cutaway diorama (Left-drag Orbit, Right-drag Pan, Wheel Zoom)
 * - Town mode: Cities: Skylines style open coastal map (Left-drag Pan, Right-drag Rotate/Tilt, WASD/Arrows roam, Wheel Zoom)
 * With HD-2D pixelated render target + soft warm bloom + ACES/sRGB grading.
 */
export class DioramaEngine {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private bank = new SpriteBank()
  private weatherFx: WeatherFx3D
  private homeDiorama: HomeDiorama
  private townDiorama: TownDiorama
  private callbacks: EngineCallbacks

  private rtScene: THREE.WebGLRenderTarget
  private depthTex: THREE.DepthTexture
  private rtHalfA: THREE.WebGLRenderTarget
  private rtHalfB: THREE.WebGLRenderTarget
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private quadScene = new THREE.Scene()
  private matBlurH = makeBlurMaterial()
  private matBlurV = makeBlurMaterial()
  private matFinal: THREE.ShaderMaterial
  private quadMesh: THREE.Mesh

  private raycaster = new THREE.Raycaster()
  private pointerDownPos = { x: 0, y: 0 }
  private keysPressed = new Set<string>()
  private rafId = 0
  private clock = new THREE.Clock()
  private elapsed = 0
  private resizeObserver: ResizeObserver | null = null
  private contextLost = false
  private disposed = false

  private snapshot: WorldSnapshot | null = null
  private viewMode: ViewMode = 'auto'
  private activeView: 'home' | 'town' = 'home'
  private pixelScale = 2
  private showAmbient = true
  private showLandmarks = true
  private previewPhase: TimePhase | 'real' = 'real'
  private previewWeather: WeatherKind | 'real' = 'real'
  private hasFocusedTownOnce = false
  private followTravelCam = false
  private lastTravelFocus = new THREE.Vector3()
  private hasLastTravelFocus = false

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container
    this.callbacks = callbacks

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x1b2948)

    const w = Math.max(320, container.clientWidth)
    const h = Math.max(240, container.clientHeight)
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.5, 560)

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(1)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.imageRendering = 'pixelated'
    container.appendChild(this.renderer.domElement)

    this.depthTex = new THREE.DepthTexture(2, 2)
    this.depthTex.format = THREE.DepthFormat
    this.depthTex.type = THREE.UnsignedIntType
    this.rtScene = new THREE.WebGLRenderTarget(2, 2, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: true,
    })
    this.rtScene.depthTexture = this.depthTex

    this.rtHalfA = new THREE.WebGLRenderTarget(2, 2, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
    })
    this.rtHalfB = new THREE.WebGLRenderTarget(2, 2, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
    })

    this.matFinal = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        tBlur: { value: null },
        tDepth: { value: null },
        uFocus: { value: 22 },
        uNear: { value: 0.5 },
        uFar: { value: 560 },
        uBloom: { value: 0.38 },
        uThreshold: { value: 0.84 },
        uExposure: { value: 1.24 },
      },
      vertexShader: QUAD_VERT,
      fragmentShader: [
        'uniform sampler2D tScene, tBlur, tDepth;',
        'uniform float uFocus, uNear, uFar, uBloom, uThreshold, uExposure;',
        'varying vec2 vUv;',
        'vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }',
        'void main(){',
        '  vec3 sceneC = texture2D(tScene, vUv).rgb;',
        '  float d = texture2D(tDepth, vUv).x;',
        '  float viewZ = (2.0 * uNear * uFar) / (uFar + uNear - (d * 2.0 - 1.0) * (uFar - uNear));',
        '  float coc = smoothstep(0.0, 1.0, clamp(abs(viewZ - uFocus) / 42.0, 0.0, 1.0));',
        '  vec3 blurred = texture2D(tBlur, vUv).rgb;',
        '  vec3 base = mix(sceneC, blurred, coc * 0.16);',
        '  vec3 bloom = max(vec3(0.0), blurred - uThreshold);',
        '  vec3 lin = (base + bloom * uBloom) * uExposure;',
        '  vec3 color = aces(lin);',
        '  color = pow(color, vec3(1.0 / 2.2));',
        '  float luma = dot(color, vec3(0.299, 0.587, 0.114));',
        '  color = mix(vec3(luma), color, 1.12);',
        '  color *= vec3(1.03, 1.0, 0.97);',
        '  vec2 q = vUv - 0.5;',
        '  color *= 1.0 - dot(q, q) * 0.13;',
        '  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);',
        '}',
      ].join('\n'),
      depthTest: false,
      depthWrite: false,
    })

    this.quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.matFinal)
    this.quadScene.add(this.quadMesh)

    const rim = new THREE.DirectionalLight(0x88a4d8, 0.45)
    rim.position.set(-22, 18, -24)
    this.scene.add(rim)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.screenSpacePanning = false // Pan cleanly parallel to ground plane like Cities: Skylines!
    this.controls.enablePan = true
    this.controls.enableZoom = true
    this.controls.minDistance = 7
    this.controls.maxDistance = 125
    this.controls.minPolarAngle = 0.18
    this.controls.maxPolarAngle = Math.PI * 0.465

    this.weatherFx = new WeatherFx3D(this.scene)
    this.homeDiorama = new HomeDiorama()
    this.townDiorama = new TownDiorama()
    this.scene.add(this.homeDiorama.group)
    this.scene.add(this.townDiorama.group)

    this.applyActiveView('home', true)
    this.resize()

    window.addEventListener('resize', this.handleResize)
    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('keyup', this.handleKeyUp)
    window.addEventListener('blur', this.handleWindowBlur)
    document.addEventListener('visibilitychange', this.handleVisibilityChange)
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown)
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp)
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost)
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored)
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize())
      this.resizeObserver.observe(container)
    }

    void this.bank.loadAll().then(() => {
      if (this.snapshot) this.syncSceneData()
    })

    this.loop()
  }

  private handleResize = () => this.resize()
  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    this.keysPressed.add(e.key.toLowerCase())
  }
  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.key.toLowerCase())
  }
  private handleWindowBlur = () => {
    this.keysPressed.clear()
  }
  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.keysPressed.clear()
    } else {
      // 切回浏览器标签页时重置帧间隔，避免画面瞬跳
      this.clock.getDelta()
    }
  }
  private handleContextLost = (e: Event) => {
    e.preventDefault()
    this.contextLost = true
  }
  private handleContextRestored = () => {
    this.contextLost = false
    this.resize()
    this.clock.getDelta()
  }

  resize(): void {
    const w = Math.max(320, this.container.clientWidth)
    const h = Math.max(240, this.container.clientHeight)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h, false)

    const targetPixelH = this.pixelScale === 1 ? 820 : this.pixelScale === 2 ? 460 : 300
    const scale = Math.max(1, h / targetPixelH)
    const rw = Math.max(160, Math.round(w / scale))
    const rh = Math.max(120, Math.round(h / scale))

    this.rtScene.setSize(rw, rh)
    this.depthTex.image.width = rw
    this.depthTex.image.height = rh
    this.rtHalfA.setSize(Math.max(2, rw >> 1), Math.max(2, rh >> 1))
    this.rtHalfB.setSize(Math.max(2, rw >> 1), Math.max(2, rh >> 1))
  }

  setPixelScale(scale: number): void {
    this.pixelScale = Math.max(1, Math.min(3, scale))
    this.resize()
  }

  setViewMode(mode: ViewMode): void {
    this.viewMode = mode
    this.resolveAndSwitchView()
  }

  setShowAmbient(show: boolean): void {
    this.showAmbient = show
    this.townDiorama.setShowAmbient(show)
  }

  setShowLandmarks(show: boolean): void {
    this.showLandmarks = show
  }

  setPreviewAtmosphere(phase: TimePhase | 'real', weather: WeatherKind | 'real'): void {
    this.previewPhase = phase
    this.previewWeather = weather
    this.applyAtmosphere()
  }

  resetCamera(): void {
    this.applyActiveView(this.activeView, true)
  }

  focusOverview(): void {
    if (this.activeView !== 'town') this.applyActiveView('town', false)
    // 完整优雅俯瞰整块 222×202 长方形海湾城微缩沙盘模型与胡桃木底座！
    this.controls.target.set(-5, -2, 0)
    this.camera.position.set(22, 148, 198)
    this.controls.update()
  }

  updateSnapshot(snapshot: WorldSnapshot): void {
    this.snapshot = snapshot
    this.syncSceneData()
    this.resolveAndSwitchView()
    if (this.activeView === 'town' && !this.hasFocusedTownOnce) {
      this.hasFocusedTownOnce = true
      this.applyActiveView('town', true)
    }
  }

  startTravelDemo(mode: TravelMode, destId: string, onFinish?: () => void): void {
    this.viewMode = 'town'
    this.townDiorama.startDemoTravel(mode, destId, () => {
      this.followTravelCam = false
      this.hasLastTravelFocus = false
      onFinish?.()
    })
    this.applyActiveView('town', false)
    const startPos = this.townDiorama.getSelfWorldPosition()
    this.controls.target.set(startPos.x, startPos.y + 1.0, startPos.z)
    this.camera.position.set(startPos.x + 12, startPos.y + 18, startPos.z + 22)
    this.controls.update()
    this.lastTravelFocus.copy(startPos)
    this.hasLastTravelFocus = true
    this.followTravelCam = true
  }

  stopTravelDemo(): void {
    this.followTravelCam = false
    this.hasLastTravelFocus = false
    this.townDiorama.stopDemoTravel()
  }

  private resolveAndSwitchView(): void {
    const isRealTraveling = Boolean(this.snapshot?.trip?.active)
    const target: 'home' | 'town' =
      this.viewMode === 'auto'
        ? this.snapshot?.isHome === false || isRealTraveling
          ? 'town'
          : 'home'
        : this.viewMode
    if (target !== this.activeView) {
      this.applyActiveView(target, true)
    }
    if (isRealTraveling && this.viewMode === 'auto') {
      this.followTravelCam = true
    }
  }

  private applyActiveView(view: 'home' | 'town', resetCam: boolean): void {
    this.activeView = view
    this.homeDiorama.group.visible = view === 'home'
    this.townDiorama.group.visible = view === 'town'
    this.callbacks.onActiveViewChange(view)

    // Cities: Skylines style controls for Town (Left-drag Pan, Right-drag Rotate);
    // Tabletop miniature controls for Home (Left-drag Rotate, Right-drag Pan).
    if (view === 'town') {
      this.controls.mouseButtons = {
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      }
      this.controls.panSpeed = 1.35
      this.controls.maxDistance = 290
    } else {
      this.controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      }
      this.controls.panSpeed = 0.85
      this.controls.maxDistance = 42
    }

    if (resetCam) {
      if (view === 'home') {
        this.camera.position.set(14.5, 14.5, 17.5)
        this.controls.target.set(0, 0.9, 0.2)
      } else {
        // Cities: Skylines warm bird's-eye angle framing 猫熙痞's district & surroundings
        const focus = this.townDiorama.getSelfWorldPosition()
        this.controls.target.set(focus.x, focus.y + 1.0, focus.z + 2.0)
        this.camera.position.set(focus.x + 14, focus.y + 28, focus.z + 36)
      }
      this.controls.update()
    }
    this.applyAtmosphere()
  }

  private applyAtmosphere(): void {
    const state = this.snapshot?.state
    const phase =
      this.previewPhase !== 'real'
        ? this.previewPhase
        : normalizePhase(state?.phase, state?.time)
    const weather =
      this.previewWeather !== 'real'
        ? this.previewWeather
        : detectWeatherKind(state?.weather?.sky)

    const theme = this.weatherFx.apply(phase, weather, this.activeView === 'home')
    this.scene.background = new THREE.Color(theme.fogColor)
    // 微缩沙盘通透清朗氛围，轻微远雾不糊底座轮廓
    this.scene.fog = this.activeView === 'town' ? new THREE.FogExp2(theme.fogColor, 0.00042) : null
    // Calibrate exposure for crisp daytime colors vs cozy warm night glow
    this.matFinal.uniforms.uExposure.value = phase === 'day' ? 1.0 : phase === 'dawn' ? 1.08 : 1.24
    this.matFinal.uniforms.uBloom.value = phase === 'day' ? 0.16 : 0.38
    // Sync snow roofs & mountain snow caps with active/preview weather
    const isSnow = weather === 'snow'
    this.homeDiorama.setSnowVisible(isSnow)
    this.townDiorama.setSnowVisible(isSnow)
    this.callbacks.onThemeGradient(theme.bgGradient)
  }

  private syncSceneData(): void {
    if (!this.snapshot) return
    this.homeDiorama.sync(this.snapshot, this.bank)
    this.townDiorama.sync(this.snapshot, this.bank)
    this.applyAtmosphere()
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY }
    if (e.button === 0 || e.button === 2) {
      this.followTravelCam = false
    }
  }

  private handlePointerUp = (e: PointerEvent) => {
    if (e.button !== 0) return
    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y)
    if (moved > 6) return

    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    )
    this.raycaster.setFromCamera(ndc, this.camera)
    const root = this.activeView === 'home' ? this.homeDiorama.group : this.townDiorama.group
    const hits = this.raycaster.intersectObjects(root.children, true)
    for (const hit of hits) {
      const info = hit.object.userData?.inspect as InspectInfo | undefined
      if (info) {
        this.callbacks.onInspect(info)
        return
      }
    }
    this.callbacks.onInspect(null)
  }

  private updateKeyboardPan(dt: number): void {
    if (this.activeView !== 'town' || this.keysPressed.size === 0) return
    const speed = Math.max(12, this.camera.position.distanceTo(this.controls.target) * 0.65) * dt
    const forward = new THREE.Vector3()
    this.camera.getWorldDirection(forward)
    forward.y = 0
    if (forward.lengthSq() < 1e-4) return
    forward.normalize()
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()

    const move = new THREE.Vector3()
    if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) move.add(forward)
    if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) move.sub(forward)
    if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) move.add(right)
    if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) move.sub(right)

    if (move.lengthSq() > 0) {
      this.followTravelCam = false
      move.normalize().multiplyScalar(speed)
      this.camera.position.add(move)
      this.controls.target.add(move)
    }
  }

  private projectOverlays(): void {
    const rect = this.renderer.domElement.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const actors = this.activeView === 'home' ? this.homeDiorama.getActors() : this.townDiorama.getActors()
    const state = this.snapshot?.state
    const bubbles = this.snapshot?.bubbles || []
    const now = Date.now()
    const tmp = new THREE.Vector3()

    const projected: ProjectedActor[] = actors.map((actor) => {
      actor.getHeadWorldPosition(tmp)
      tmp.project(this.camera)
      const visible = tmp.z >= -1 && tmp.z <= 1
      const screenX = (tmp.x * 0.5 + 0.5) * rect.width
      const screenY = (-tmp.y * 0.5 + 0.5) * rect.height

      const myBubbles = bubbles.filter((b) => b.speaker === actor.id || (actor.isSelf && b.isSelf))
      const latest = myBubbles[myBubbles.length - 1]
      const bubbleAgeSec = latest ? (now - latest.at) / 1000 : Infinity
      const bubbleText = latest && bubbleAgeSec < 300 ? latest.text : undefined

      let statusTag: string | undefined
      if (actor.travelStatusTag) {
        statusTag = actor.travelStatusTag
      } else if (actor.isSelf && !actor.vehicleBadgeText) {
        if (state?.figure?.asleep) statusTag = 'Zzz 睡觉中'
        else if (state?.figure?.bubble) statusTag = state.figure.bubble
        else if (state?.doing?.label || state?.doing?.name) statusTag = state.doing.label || state.doing.name
      } else if (actor.role === 'guest') {
        statusTag = '来串门'
      }

      return {
        id: actor.id,
        label: actor.label,
        isSelf: actor.isSelf,
        screenX,
        screenY,
        visible,
        bubbleText: actor.travelStatusTag || actor.vehicleBadgeText ? undefined : bubbleText,
        statusTag,
        role: actor.role,
        isIndoors: actor.isIndoors,
        indoorPlaceName: actor.indoorPlaceName,
        vehicleBadgeText: actor.vehicleBadgeText,
        avatarUrl: actor.isSelf ? '/sprites/maoxipi-front.png' : '/sprites/other-front.png',
      }
    })
    this.callbacks.onProjectActors(projected)

    // Project Cities: Skylines style landmark pills in Town mode
    if (this.activeView !== 'town' || !this.showLandmarks) {
      this.callbacks.onProjectLandmarks([])
      return
    }

    const camDist = this.camera.position.distanceTo(this.controls.target)
    const rawMarks = this.townDiorama.getLandmarks()
    const occupiedPlaceNames = new Set(projected.filter((a) => a.isIndoors && a.indoorPlaceName).map((a) => a.indoorPlaceName!))
    const out: ProjectedLandmark[] = []

    for (const lm of rawMarks) {
      // At far overview (camDist > 78), show clean district pills; closer in, show building pins!
      if (lm.kind === 'place' && camDist > 78) continue
      if (lm.kind === 'district' && camDist < 34) continue
      // Don't draw a duplicate plain white pill behind an active Indoor Avatar Badge!
      if (lm.kind === 'place' && occupiedPlaceNames.has(lm.name)) continue

      tmp.copy(lm.pos).project(this.camera)
      if (tmp.z < -1 || tmp.z > 1) continue
      const sx = (tmp.x * 0.5 + 0.5) * rect.width
      const sy = (-tmp.y * 0.5 + 0.5) * rect.height
      if (sx < 30 || sx > rect.width - 30 || sy < 56 || sy > rect.height - 62) continue

      // Prevent overlapping labels
      const tooClose = out.some((o) => Math.abs(o.screenX - sx) < 88 && Math.abs(o.screenY - sy) < 26)
      if (tooClose) continue

      out.push({
        id: lm.id,
        name: lm.name,
        kind: lm.kind,
        screenX: sx,
        screenY: sy,
        isOpen: lm.isOpen,
        info: lm.info,
      })
    }
    this.callbacks.onProjectLandmarks(out)
  }

  private renderHD2D(): void {
    this.renderer.setRenderTarget(this.rtScene)
    this.renderer.render(this.scene, this.camera)

    this.matBlurH.uniforms.tDiffuse.value = this.rtScene.texture
    this.matBlurH.uniforms.uDir.value.set(1 / this.rtHalfA.width, 0)
    this.quadMesh.material = this.matBlurH
    this.renderer.setRenderTarget(this.rtHalfA)
    this.renderer.render(this.quadScene, this.quadCam)

    this.matBlurV.uniforms.tDiffuse.value = this.rtHalfA.texture
    this.matBlurV.uniforms.uDir.value.set(0, 1 / this.rtHalfB.height)
    this.quadMesh.material = this.matBlurV
    this.renderer.setRenderTarget(this.rtHalfB)
    this.renderer.render(this.quadScene, this.quadCam)

    this.matFinal.uniforms.tScene.value = this.rtScene.texture
    this.matFinal.uniforms.tBlur.value = this.rtHalfB.texture
    this.matFinal.uniforms.tDepth.value = this.depthTex
    this.matFinal.uniforms.uFocus.value = this.camera.position.distanceTo(this.controls.target)
    this.quadMesh.material = this.matFinal
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.quadScene, this.quadCam)
  }

  private loop = () => {
    if (this.disposed) return
    this.rafId = requestAnimationFrame(this.loop)

    // 浏览器标签页切至后台或休眠时完全暂停 WebGL 渲染，零 GPU 占用
    if (document.hidden || this.contextLost) return

    const dt = Math.min(0.05, this.clock.getDelta())
    this.elapsed += dt

    this.updateKeyboardPan(dt)
    this.controls.update()
    this.weatherFx.update(dt, this.elapsed)

    const warmFactor = this.weatherFx.getWarmFactor()
    const doingText = `${this.snapshot?.state?.doing?.label || ''} ${this.snapshot?.state?.doing?.name || ''} ${this.snapshot?.state?.doing?.id || ''}`
    const isCooking = /做饭|炒|煮|cook/.test(doingText)

    if (this.activeView === 'home') {
      this.homeDiorama.update(dt, this.elapsed, this.camera, warmFactor, isCooking)
    } else {
      this.townDiorama.update(dt, this.elapsed, this.camera, warmFactor)
      // 出行途中温柔跟拍猫熙痞与载具（用户一旦拖拽或按 WASD 立即让权！）
      if (this.followTravelCam && this.townDiorama.isTraveling()) {
        const cur = this.townDiorama.getSelfWorldPosition()
        if (!this.hasLastTravelFocus) {
          this.lastTravelFocus.copy(cur)
          this.hasLastTravelFocus = true
        } else {
          const delta = cur.clone().sub(this.lastTravelFocus)
          if (delta.lengthSq() > 1e-6 && delta.length() < 12) {
            this.camera.position.add(delta)
            this.controls.target.add(delta)
          }
          this.lastTravelFocus.copy(cur)
        }
      }
    }

    this.renderHD2D()
    this.projectOverlays()
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.rafId)
    window.removeEventListener('resize', this.handleResize)
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('keyup', this.handleKeyUp)
    window.removeEventListener('blur', this.handleWindowBlur)
    document.removeEventListener('visibilitychange', this.handleVisibilityChange)
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown)
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp)
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost)
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored)
    this.resizeObserver?.disconnect()
    this.resizeObserver = null
    this.rtScene.dispose()
    this.rtHalfA.dispose()
    this.rtHalfB.dispose()
    this.controls.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
