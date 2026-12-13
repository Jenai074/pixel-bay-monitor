import * as THREE from 'three'

export type TimePhase = 'dawn' | 'day' | 'dusk' | 'night'
export type WeatherKind = 'clear' | 'cloudy' | 'snow' | 'rain'

export interface AtmosphereTheme {
  bgGradient: string
  hemiSky: number
  hemiGround: number
  hemiIntensity: number
  sunColor: number
  sunIntensity: number
  sunPos: [number, number, number]
  warmLampFactor: number
  fogColor: number
}

const THEMES: Record<TimePhase, AtmosphereTheme> = {
  dawn: {
    bgGradient: 'linear-gradient(180deg, #5e6d9a 0%, #c9958d 48%, #f3d2b3 100%)',
    hemiSky: 0xffe0c8,
    hemiGround: 0x9c7b67,
    hemiIntensity: 1.05,
    sunColor: 0xffc899,
    sunIntensity: 1.25,
    sunPos: [16, 14, 12],
    warmLampFactor: 0.45,
    fogColor: 0xe6c8b5,
  },
  day: {
    bgGradient: 'linear-gradient(180deg, #8ec3e8 0%, #cde4f4 55%, #f5efe2 100%)',
    hemiSky: 0xfff8ec,
    hemiGround: 0xb89b7e,
    hemiIntensity: 1.25,
    sunColor: 0xfff3d8,
    sunIntensity: 1.55,
    sunPos: [14, 24, 14],
    warmLampFactor: 0.15,
    fogColor: 0xdeebf2,
  },
  dusk: {
    bgGradient: 'linear-gradient(180deg, #3c4675 0%, #b86c70 46%, #f0b17f 100%)',
    hemiSky: 0xffbfa0,
    hemiGround: 0x6f4d4a,
    hemiIntensity: 0.92,
    sunColor: 0xff9a5c,
    sunIntensity: 1.35,
    sunPos: [-18, 12, 14],
    warmLampFactor: 0.8,
    fogColor: 0xd99b82,
  },
  night: {
    bgGradient: 'linear-gradient(180deg, #16203b 0%, #243357 52%, #3a4668 100%)',
    hemiSky: 0x7b92c9,
    hemiGround: 0x45352c,
    hemiIntensity: 0.68,
    sunColor: 0xaac4ff,
    sunIntensity: 0.55,
    sunPos: [-12, 20, -10],
    warmLampFactor: 1.0,
    fogColor: 0x222f4d,
  },
}

export function detectWeatherKind(sky?: string): WeatherKind {
  const s = String(sky || '')
  if (/雪/.test(s)) return 'snow'
  if (/雨/.test(s)) return 'rain'
  if (/阴|云|雾/.test(s)) return 'cloudy'
  return 'clear'
}

export function normalizePhase(phase?: string, isoTime?: string): TimePhase {
  if (phase === 'dawn' || phase === 'day' || phase === 'dusk' || phase === 'night') return phase
  const m = String(isoTime || '').match(/T(\d{2}):/)
  const h = m ? Number(m[1]) : new Date().getHours()
  if (h >= 5 && h < 8) return 'dawn'
  if (h >= 8 && h < 17) return 'day'
  if (h >= 17 && h < 19) return 'dusk'
  return 'night'
}

function makeSquareParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 8
  c.height = 8
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(1, 1, 6, 6)
  const tex = new THREE.CanvasTexture(c)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  return tex
}

/**
 * Manages warm diorama lighting, snow/rain 3D pixel particles, and floating voxel clouds.
 */
export class WeatherFx3D {
  readonly group = new THREE.Group()
  readonly hemiLight: THREE.HemisphereLight
  readonly sunLight: THREE.DirectionalLight
  readonly warmFill: THREE.PointLight

  private snowPoints: THREE.Points
  private snowSpeeds: Float32Array
  private rainPoints: THREE.Points
  private rainSpeeds: Float32Array
  private cloudsGroup = new THREE.Group()
  private currentWeather: WeatherKind = 'snow'
  private currentPhase: TimePhase = 'night'
  private span = 56

  constructor(scene: THREE.Scene) {
    this.hemiLight = new THREE.HemisphereLight(0xfff4e0, 0x806552, 0.9)
    scene.add(this.hemiLight)

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 1.1)
    this.sunLight.position.set(18, 30, 18)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.width = 2048
    this.sunLight.shadow.mapSize.height = 2048
    this.sunLight.shadow.camera.near = 2
    this.sunLight.shadow.camera.far = 260
    const d = 38
    this.sunLight.shadow.camera.left = -d
    this.sunLight.shadow.camera.right = d
    this.sunLight.shadow.camera.top = d
    this.sunLight.shadow.camera.bottom = -d
    this.sunLight.shadow.bias = -0.0008
    scene.add(this.sunLight)

    // Subtle cozy golden ambient fill from front-top so home interior always feels inviting
    this.warmFill = new THREE.PointLight(0xffcf8b, 1.4, 34, 1.2)
    this.warmFill.position.set(0, 7.5, 4)
    scene.add(this.warmFill)

    const pTex = makeSquareParticleTexture()

    // Snow particle system
    const snowCount = 560
    const snowGeo = new THREE.BufferGeometry()
    const snowPos = new Float32Array(snowCount * 3)
    this.snowSpeeds = new Float32Array(snowCount)
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * this.span * 1.25
      snowPos[i * 3 + 1] = Math.random() * 22 + 0.5
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * this.span * 1.15
      this.snowSpeeds[i] = 0.75 + Math.random() * 0.95
    }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3))
    const snowMat = new THREE.PointsMaterial({
      map: pTex,
      color: 0xf7fbff,
      size: 0.24,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    })
    this.snowPoints = new THREE.Points(snowGeo, snowMat)
    this.group.add(this.snowPoints)

    // Rain particle system
    const rainCount = 360
    const rainGeo = new THREE.BufferGeometry()
    const rainPos = new Float32Array(rainCount * 3)
    this.rainSpeeds = new Float32Array(rainCount)
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * this.span * 1.3
      rainPos[i * 3 + 1] = Math.random() * 16 + 0.5
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * this.span * 1.3
      this.rainSpeeds[i] = 7.5 + Math.random() * 4.0
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3))
    const rainMat = new THREE.PointsMaterial({
      map: pTex,
      color: 0xaad8ff,
      size: 0.17,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
    this.rainPoints = new THREE.Points(rainGeo, rainMat)
    this.rainPoints.visible = false
    this.group.add(this.rainPoints)

    // Cozy voxel clouds floating gently above the diorama
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xfffaf2, transparent: true, opacity: 0.82 })
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Group()
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.7, 1.4), cloudMat)
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.8, 1.1), cloudMat)
      b2.position.set(0.3, 0.45, 0)
      c.add(b1, b2)
      c.position.set((Math.random() - 0.5) * 28, 11.5 + Math.random() * 3.5, (Math.random() - 0.5) * 22)
      c.userData.speed = 0.25 + Math.random() * 0.25
      this.cloudsGroup.add(c)
    }
    this.group.add(this.cloudsGroup)

    scene.add(this.group)
  }

  apply(phase: TimePhase, weather: WeatherKind, isHomeView: boolean): AtmosphereTheme {
    this.currentPhase = phase
    this.currentWeather = weather
    const theme = THEMES[phase]

    this.hemiLight.color.setHex(theme.hemiSky)
    this.hemiLight.groundColor.setHex(theme.hemiGround)
    this.hemiLight.intensity = isHomeView ? Math.max(0.9, theme.hemiIntensity) : theme.hemiIntensity

    this.sunLight.color.setHex(theme.sunColor)
    this.sunLight.intensity = weather === 'cloudy' || weather === 'rain' ? theme.sunIntensity * 0.7 : theme.sunIntensity
    const posMul = isHomeView ? 1.0 : 2.8
    this.sunLight.position.set(theme.sunPos[0] * posMul, theme.sunPos[1] * posMul, theme.sunPos[2] * posMul)
    const sd = isHomeView ? 24 : 98
    this.sunLight.shadow.camera.left = -sd
    this.sunLight.shadow.camera.right = sd
    this.sunLight.shadow.camera.top = sd
    this.sunLight.shadow.camera.bottom = -sd
    this.sunLight.shadow.camera.updateProjectionMatrix()

    this.span = isHomeView ? 42 : 135
    this.warmFill.intensity = isHomeView ? 1.8 + theme.warmLampFactor * 1.4 : 0.4 + theme.warmLampFactor * 0.5
    // Keep voxel clouds high above the grand town skyline so they never float over rooftops!
    this.cloudsGroup.position.y = isHomeView ? 0 : 28
    this.cloudsGroup.scale.setScalar(isHomeView ? 1 : 2.1)

    this.snowPoints.visible = weather === 'snow'
    this.rainPoints.visible = weather === 'rain'
    this.cloudsGroup.visible = weather === 'clear' || weather === 'cloudy'

    return theme
  }

  getWarmFactor(): number {
    return THEMES[this.currentPhase].warmLampFactor
  }

  update(dt: number, elapsed: number): void {
    if (this.snowPoints.visible) {
      const pos = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute
      const arr = pos.array as Float32Array
      for (let i = 0; i < this.snowSpeeds.length; i++) {
        arr[i * 3] += Math.sin(elapsed * 0.8 + i) * 0.22 * dt
        arr[i * 3 + 1] -= this.snowSpeeds[i] * dt
        if (arr[i * 3 + 1] < -0.5) {
          arr[i * 3 + 1] = 16 + Math.random() * 2
          arr[i * 3] = (Math.random() - 0.5) * this.span * 1.4
          arr[i * 3 + 2] = (Math.random() - 0.5) * this.span * 1.4
        }
      }
      pos.needsUpdate = true
    }

    if (this.rainPoints.visible) {
      const pos = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute
      const arr = pos.array as Float32Array
      for (let i = 0; i < this.rainSpeeds.length; i++) {
        arr[i * 3] -= 1.2 * dt
        arr[i * 3 + 1] -= this.rainSpeeds[i] * dt
        if (arr[i * 3 + 1] < -0.5) {
          arr[i * 3 + 1] = 16 + Math.random() * 2
          arr[i * 3] = (Math.random() - 0.5) * this.span * 1.3
          arr[i * 3 + 2] = (Math.random() - 0.5) * this.span * 1.3
        }
      }
      pos.needsUpdate = true
    }

    if (this.cloudsGroup.visible) {
      for (const child of this.cloudsGroup.children) {
        child.position.x += (child.userData.speed || 0.3) * dt
        if (child.position.x > 18) child.position.x = -18
      }
    }
  }
}
