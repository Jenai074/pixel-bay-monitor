import * as THREE from 'three'

/**
 * Shared HD-2D / Toon pixel diorama primitives inspired by pixel-store-diorama.html:
 * - 4-step bright cel-shading gradientMap (never crushes shadows to black)
 * - Clean dark BackSide outline meshes
 * - Procedural CanvasTexture generators (tiles, wood planks, shop signs, bookshelves, etc.)
 * - Soft radial glow sprites for lamps, signs, and windows
 */

export const TOON_GRADIENT_MAP: THREE.DataTexture = (() => {
  const data = new Uint8Array([
    132, 136, 156, 255,
    176, 180, 196, 255,
    220, 224, 232, 255,
    255, 255, 255, 255,
  ])
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat)
  tex.minFilter = THREE.NearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.needsUpdate = true
  return tex
})()

export function toonMat(
  color: number,
  opt: THREE.MeshToonMaterialParameters = {}
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: TOON_GRADIENT_MAP,
    ...opt,
  })
}

const outlineCache = new Map<number, THREE.ShaderMaterial>()
export function getOutlineMaterial(thickness = 0.02): THREE.ShaderMaterial {
  const key = Math.round(thickness * 1000)
  const hit = outlineCache.get(key)
  if (hit) return hit
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: thickness } },
    vertexShader:
      'uniform float uT; void main(){ vec3 p = position + normalize(normal)*uT; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.11, 0.09, 0.13, 1.0); }',
    side: THREE.BackSide,
  })
  outlineCache.set(key, mat)
  return mat
}

export function addOutline<T extends THREE.Mesh>(mesh: T, thickness = 0.02): T {
  const out = new THREE.Mesh(mesh.geometry, getOutlineMaterial(thickness))
  out.castShadow = false
  out.receiveShadow = false
  mesh.add(out)
  return mesh
}

export function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  opt?: {
    parent?: THREE.Object3D
    cast?: boolean
    recv?: boolean
    outline?: number
  }
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  m.castShadow = opt?.cast !== false
  m.receiveShadow = opt?.recv !== false
  if (opt?.outline) addOutline(m, opt.outline)
  if (opt?.parent) opt.parent.add(m)
  return m
}

export function canvasTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  opt?: { repeat?: [number, number]; nearest?: boolean }
): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  draw(g, w, h)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  if (opt?.nearest) {
    tex.magFilter = THREE.NearestFilter
    tex.minFilter = THREE.NearestFilter
  }
  if (opt?.repeat) {
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(opt.repeat[0], opt.repeat[1])
  }
  tex.needsUpdate = true
  return tex
}

let cachedGlowTex: THREE.CanvasTexture | null = null
export function getGlowTexture(): THREE.CanvasTexture {
  if (cachedGlowTex) return cachedGlowTex
  cachedGlowTex = canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62)
    gr.addColorStop(0, 'rgba(255,255,255,0.95)')
    gr.addColorStop(0.35, 'rgba(255,255,255,0.36)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 128, 128)
  })
  return cachedGlowTex
}

export function makeGlowSprite(
  color: number,
  scale: number,
  x: number,
  y: number,
  z: number,
  opacity = 0.45,
  parent?: THREE.Object3D
): THREE.Sprite {
  const spr = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowTexture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  )
  spr.scale.setScalar(scale)
  spr.position.set(x, y, z)
  if (parent) parent.add(spr)
  return spr
}

export function makeWoodPlankTex(baseHex: string, lineHex: string, repeat: [number, number] = [3, 3]): THREE.CanvasTexture {
  return canvasTex(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = baseHex
      g.fillRect(0, 0, w, h)
      const rows = 4
      const rowH = h / rows
      for (let r = 0; r < rows; r++) {
        g.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)'
        g.fillRect(0, r * rowH, w, rowH)
        g.fillStyle = lineHex
        g.fillRect(0, r * rowH, w, 2)
        const seam = ((r * 47 + 22) % (w - 16)) + 8
        g.fillRect(seam, r * rowH, 2, rowH)
      }
    },
    { repeat, nearest: true }
  )
}

export function makeTileTex(baseHex: string, lineHex: string, grid = 4, repeat: [number, number] = [4, 4]): THREE.CanvasTexture {
  return canvasTex(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = baseHex
      g.fillRect(0, 0, w, h)
      const step = w / grid
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          if ((r + c) % 2 === 0) {
            g.fillStyle = 'rgba(255,255,255,0.07)'
            g.fillRect(c * step, r * step, step, step)
          }
        }
      }
      g.strokeStyle = lineHex
      g.lineWidth = 2
      for (let i = 0; i <= grid; i++) {
        g.beginPath()
        g.moveTo(i * step, 0)
        g.lineTo(i * step, h)
        g.stroke()
        g.beginPath()
        g.moveTo(0, i * step)
        g.lineTo(w, i * step)
        g.stroke()
      }
    },
    { repeat, nearest: true }
  )
}

export function makeShopSignTex(
  title: string,
  bgHex: string,
  borderHex: string,
  textHex = '#fff8ea',
  subTag = ''
): THREE.CanvasTexture {
  return canvasTex(512, 144, (g, w, h) => {
    g.fillStyle = bgHex
    g.fillRect(0, 0, w, h)
    g.strokeStyle = borderHex
    g.lineWidth = 10
    g.strokeRect(6, 6, w - 12, h - 12)
    g.fillStyle = borderHex
    g.fillRect(0, 0, w, 10)
    g.fillRect(0, h - 10, w, 10)

    g.fillStyle = textHex
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const clean = title.length > 8 ? title.slice(0, 8) : title
    const fontSize = clean.length <= 4 ? 64 : clean.length <= 6 ? 52 : 42
    g.font = `bold ${fontSize}px "Microsoft YaHei", "PingFang SC", sans-serif`
    g.fillText(clean, w / 2, subTag ? h * 0.44 : h * 0.52)

    if (subTag) {
      g.fillStyle = borderHex
      g.font = 'bold 24px "Microsoft YaHei", sans-serif'
      g.fillText(subTag, w / 2, h * 0.78)
    }
  })
}

export function makeShelfTex(hueBase: number): THREE.CanvasTexture {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = '#4a3a2e'
    g.fillRect(0, 0, 128, 128)
    for (let r = 0; r < 4; r++) {
      g.fillStyle = '#735943'
      g.fillRect(0, 28 + r * 32, 128, 4)
      for (let c = 0; c < 6; c++) {
        const h = (hueBase + r * 38 + c * 23) % 360
        g.fillStyle = `hsl(${h}, 60%, 62%)`
        g.fillRect(5 + c * 20, 8 + r * 32, 15, 20)
      }
    }
  })
}
