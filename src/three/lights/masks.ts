import * as THREE from 'three'

/** Кут стулки → частка променя, яку вона перекриває зі свого боку. */
export function doorCut(angleDeg: number) {
  return Math.pow(Math.min(90, Math.max(0, angleDeg)) / 90, 1.4) * 0.55
}

/** Текстура сот (для візуалу). */
let gridTex: THREE.Texture | null = null
export function honeycombTexture() {
  if (gridTex) return gridTex
  // одна плитка, що повторюється: темні шестикутні комірки з товстими стінками — видно і здалеку
  const w = 192
  const h = Math.round((w / 3) * Math.sqrt(3))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = 'rgba(0,0,0,0.3)'
  g.fillRect(0, 0, w, h)
  g.strokeStyle = 'rgba(8,8,8,1)'
  g.lineWidth = 16
  g.lineJoin = 'round'
  const r = w / 3
  const hex = (cx: number, cy: number) => {
    g.beginPath()
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI * 2
      const px = cx + Math.cos(a) * r
      const py = cy + Math.sin(a) * r
      if (k === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.stroke()
  }
  // пласкі шестикутники: крок 1.5r по x, √3·r по y
  for (const [cx, cy] of [
    [0, 0], [w, 0], [0, h], [w, h],
    [w / 2, h / 2], [w / 2, -h / 2], [w / 2, h * 1.5],
  ]) hex(cx, cy)
  gridTex = new THREE.CanvasTexture(c)
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping
  gridTex.anisotropy = 8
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
