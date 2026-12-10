import * as THREE from 'three'

/**
 * Маска для SpotLight.map: шторки (barn doors) або ножі оптичного спота.
 * Карта проєктується в квадрат конуса спота; біле — світло проходить.
 * order: верх, низ, ліво, право.
 */
export function makeMaskTexture(cuts: [number, number, number, number], softness: number) {
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, size, size)
  g.fillStyle = '#000'
  g.filter = `blur(${Math.max(0, softness * 14)}px)`
  const [t, b, l, r] = cuts.map((v) => Math.min(1, Math.max(0, v)) * size)
  // canvas: y вниз; у проєкції спота верх карти = верх променя
  if (t > 0) g.fillRect(-20, -20, size + 40, t + 20)
  if (b > 0) g.fillRect(-20, size - b, size + 40, b + 20)
  if (l > 0) g.fillRect(-20, -20, l + 20, size + 40)
  if (r > 0) g.fillRect(size - r, -20, r + 20, size + 40)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.NoColorSpace
  tex.flipY = true
  return tex
}

/** Кут стулки → частка променя, яку вона перекриває зі свого боку. */
export function doorCut(angleDeg: number) {
  return Math.pow(Math.min(90, Math.max(0, angleDeg)) / 90, 1.4) * 0.55
}

/** Текстура сот (для візуалу). */
let gridTex: THREE.Texture | null = null
export function honeycombTexture() {
  if (gridTex) return gridTex
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.clearRect(0, 0, size, size)
  g.strokeStyle = 'rgba(10,10,10,0.95)'
  g.lineWidth = 3
  const s = 16
  for (let y = 0; y < size + s; y += s * 0.87) {
    for (let x = 0; x < size + s; x += s * 1.5) {
      const ox = (Math.round(y / (s * 0.87)) % 2) * s * 0.75
      g.beginPath()
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI * 2
        const px = x + ox + Math.cos(a) * s * 0.5
        const py = y + Math.sin(a) * s * 0.5
        if (k === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.stroke()
    }
  }
  gridTex = new THREE.CanvasTexture(c)
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping
  return gridTex
}

/** Концентричні кільця лінзи Френеля. */
let fresnelTex: THREE.Texture | null = null
export function fresnelTexture() {
  if (fresnelTex) return fresnelTex
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, size, size)
  for (let r = 8; r < size / 2; r += 9) {
    g.strokeStyle = `rgba(0,0,0,${0.25 + (r / size) * 0.3})`
    g.lineWidth = 2
    g.beginPath()
    g.arc(size / 2, size / 2, r, 0, Math.PI * 2)
    g.stroke()
  }
  fresnelTex = new THREE.CanvasTexture(c)
  return fresnelTex
}
