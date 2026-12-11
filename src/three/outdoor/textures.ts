/**
 * Процедурні текстури для зйомки надворі: трава, асфальт, бруківка, пісок, сніг, гравій,
 * кора, листя, хвоя, кущики трави, фасади будинків, хвилі.
 * Малюються один раз на canvas і кешуються; усі безшовні (тайляться).
 */
import * as THREE from 'three'

const cache = new Map<string, THREE.Texture>()

export function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function canvas(w: number, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function finish(key: string, c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  t.needsUpdate = true
  cache.set(key, t)
  return t
}

/** Малює фігуру з усіма копіями на межах — щоб текстура тайлилась без швів. */
function wrapped(size: number, x: number, y: number, r: number, draw: (x: number, y: number) => void) {
  for (const dx of [-size, 0, size])
    for (const dy of [-size, 0, size]) {
      const px = x + dx
      const py = y + dy
      if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue
      draw(px, py)
    }
}

function blobs(g: CanvasRenderingContext2D, size: number, r: () => number, n: number, colors: string[], rMin: number, rMax: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    const x = r() * size
    const y = r() * size
    const rad = rMin + r() * (rMax - rMin)
    const col = colors[Math.floor(r() * colors.length)]
    wrapped(size, x, y, rad, (px, py) => {
      const grd = g.createRadialGradient(px, py, 0, px, py, rad)
      grd.addColorStop(0, col)
      grd.addColorStop(1, 'rgba(0,0,0,0)')
      g.globalAlpha = alpha
      g.fillStyle = grd
      g.fillRect(px - rad, py - rad, rad * 2, rad * 2)
    })
  }
  g.globalAlpha = 1
}

function grain(g: CanvasRenderingContext2D, size: number, r: () => number, amp: number) {
  const img = g.getImageData(0, 0, size, size)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amp
    d[i] += n
    d[i + 1] += n
    d[i + 2] += n
  }
  g.putImageData(img, 0, 0)
}

/** Трава згори: плями, тисячі травинок, трохи сухого й землі. Тайл ≈ 3 м. */
export function grassGroundTex() {
  if (cache.has('grass')) return cache.get('grass')!
  const S = 1024
  const c = canvas(S)
  const g = c.getContext('2d')!
  const r = rng(11)
  g.fillStyle = '#3f5c27'
  g.fillRect(0, 0, S, S)
  blobs(g, S, r, 260, ['#507532', '#33501f', '#5d7a34', '#6f7d3c', '#2c461c'], 40, 190, 0.35)
  g.lineCap = 'round'
  for (let i = 0; i < 38000; i++) {
    const x = r() * S
    const y = r() * S
    const len = 3 + r() * 8
    const a = r() * Math.PI * 2
    const dry = r() < 0.07
    const h = dry ? 50 + r() * 15 : 78 + r() * 30
    const l = dry ? 38 + r() * 14 : 16 + r() * 24
    g.strokeStyle = `hsl(${h},${dry ? 35 : 38 + r() * 22}%,${l}%)`
    g.lineWidth = 0.8 + r() * 1.1
    wrapped(S, x, y, len, (px, py) => {
      g.beginPath()
      g.moveTo(px, py)
      g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len)
      g.stroke()
    })
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(${70 + r() * 30},${55 + r() * 20},${35 + r() * 15},0.5)`
    g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2)
  }
  return finish('grass', c)
}

/** Асфальт: зерно, щебінь, латки, тріщини. Тайл ≈ 4 м. */
export function asphaltTex() {
  if (cache.has('asphalt')) return cache.get('asphalt')!
  const S = 1024
  const c = canvas(S)
  const g = c.getContext('2d')!
  const r = rng(23)
  g.fillStyle = '#3a3a3b'
  g.fillRect(0, 0, S, S)
  blobs(g, S, r, 70, ['#2b2b2c', '#454545', '#323233'], 60, 260, 0.35)
  for (let i = 0; i < 14000; i++) {
    const v = 70 + r() * 60
    g.fillStyle = `rgba(${v},${v},${v - 2},${0.35 + r() * 0.4})`
    const s = 0.6 + r() * 1.8
    g.fillRect(r() * S, r() * S, s, s)
  }
  g.strokeStyle = 'rgba(18,18,18,0.55)'
  g.lineWidth = 1.3
  for (let i = 0; i < 5; i++) {
    let x = r() * S
    let y = r() * S
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < 14; k++) {
      x += (r() - 0.5) * 50
      y += (r() - 0.3) * 40
      g.lineTo(x, y)
    }
    g.stroke()
  }
  grain(g, S, r, 22)
  return finish('asphalt', c)
}

/** Бруківка / плитка 30×30 см. Тайл = 2.4 м (8×8 плит). */
export function paversTex() {
  if (cache.has('pavers')) return cache.get('pavers')!
  const S = 1024
  const N = 8
  const T = S / N
  const c = canvas(S)
  const g = c.getContext('2d')!
  const r = rng(31)
  g.fillStyle = '#5c5953'
  g.fillRect(0, 0, S, S)
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const v = 128 + (r() - 0.5) * 26
      const warm = (r() - 0.5) * 8
      g.fillStyle = `rgb(${v + warm},${v - 2},${v - 6 - warm})`
      g.fillRect(i * T + 3, j * T + 3, T - 6, T - 6)
      // легкий скіс: світліший верх-ліво, темніший низ-право
      g.fillStyle = 'rgba(255,255,255,0.07)'
      g.fillRect(i * T + 3, j * T + 3, T - 6, 3)
      g.fillStyle = 'rgba(0,0,0,0.12)'
      g.fillRect(i * T + 3, j * T + T - 6, T - 6, 3)
    }
  blobs(g, S, r, 90, ['#6d6a64', '#4a4844', '#7a7570'], 30, 140, 0.25)
  grain(g, S, r, 20)
  return finish('pavers', c)
}

/** Пісок: зерно, брижі від вітру, дрібні камінці. Тайл ≈ 3 м. */
export function sandTex() {
  if (cache.has('sand')) return cache.get('sand')!
  const S = 1024
  const c = canvas(S)
  const g = c.getContext('2d')!
  const r = rng(41)
  g.fillStyle = '#cbb48b'
  g.fillRect(0, 0, S, S)
  blobs(g, S, r, 120, ['#d8c39b', '#b9a078', '#c6ad83'], 50, 220, 0.35)
  // брижі: хвилясті лінії з цілою кількістю періодів — безшовно
  for (let k = 0; k < 46; k++) {
    const y0 = (k / 46) * S
    const ph = r() * Math.PI * 2
    g.beginPath()
    for (let x = 0; x <= S; x += 8) {
      const y = y0 + Math.sin((x / S) * Math.PI * 2 * 3 + ph) * 9 + Math.sin((x / S) * Math.PI * 2 * 7 + ph * 2) * 3
      if (x === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.strokeStyle = k % 2 ? 'rgba(255,245,220,0.10)' : 'rgba(90,70,40,0.10)'
    g.lineWidth = 5
    g.stroke()
  }
  for (let i = 0; i < 1500; i++) {
    const v = 90 + r() * 90
    g.fillStyle = `rgba(${v},${v - 10},${v - 25},0.6)`
    g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2)
  }
  grain(g, S, r, 18)
  return finish('sand', c)
}

/** Сніг: мʼякі синюваті перепади, легкі сліди. Тайл ≈ 4 м. */
export function snowTex() {
  if (cache.has('snow')) return cache.get('snow')!
  const S = 512
  const c = canvas(S)
  const g = c.getContext('2d')!
  const r = rng(53)
  g.fillStyle = '#eef1f5'
  g.fillRect(0, 0, S, S)
  blobs(g, S, r, 80, ['#e6ebf1', '#f8fafc', '#e1e6ec'], 30, 140, 0.14)
  grain(g, S, r, 8)
  return finish('snow', c)
}

/** Гравій доріжки парку. Тайл ≈ 1.5 м. */
export function gravelTex() {
  if (cache.has('gravel')) return cache.get('gravel')!
  const S = 512
  const c = canvas(S)
  const g = c.getContext('2d')!
  const r = rng(61)
  g.fillStyle = '#8b8377'
  g.fillRect(0, 0, S, S)
  for (let i = 0; i < 5200; i++) {
    const x = r() * S
    const y = r() * S
    const rx = 1.5 + r() * 3.5
    const ry = rx * (0.6 + r() * 0.4)
    const v = 110 + r() * 80
    const col = `rgb(${v},${v - 6 - r() * 10},${v - 16 - r() * 14})`
    wrapped(S, x, y, rx, (px, py) => {
      g.beginPath()
      g.ellipse(px, py, rx, ry, r() * Math.PI, 0, Math.PI * 2)
      g.fillStyle = col
      g.fill()
      g.strokeStyle = 'rgba(40,35,30,0.35)'
      g.lineWidth = 0.8
      g.stroke()
    })
  }
  return finish('gravel', c)
}

/** Кора: вертикальні борозни. */
export function barkTex() {
  if (cache.has('bark')) return cache.get('bark')!
  const W = 256
  const H = 512
  const c = canvas(W, H)
  const g = c.getContext('2d')!
  const r = rng(71)
  g.fillStyle = '#4b3c2e'
  g.fillRect(0, 0, W, H)
  for (let i = 0; i < 220; i++) {
    const x = r() * W
    const w = 2 + r() * 7
    const dark = r() < 0.6
    g.strokeStyle = dark ? `rgba(25,18,12,${0.3 + r() * 0.4})` : `rgba(120,105,85,${0.2 + r() * 0.3})`
    g.lineWidth = w
    g.beginPath()
    let xx = x
    g.moveTo(xx, -10)
    for (let y = 0; y <= H + 20; y += 20) {
      xx += (r() - 0.5) * 6
      g.lineTo(xx, y)
    }
    g.stroke()
  }
  return finish('bark', c)
}

/** Гілка з листям (альфа): сотні листочків у круглій «шапці». */
export function leavesTex(tone: 'summer' | 'autumn' = 'summer') {
  const key = 'leaves-' + tone
  if (cache.has(key)) return cache.get(key)!
  const S = 512
  const c = canvas(S)
  const g = c.getContext('2d')!
  const r = rng(tone === 'summer' ? 81 : 82)
  const R = S * 0.46
  // гілочки
  g.strokeStyle = 'rgba(60,45,30,1)'
  g.lineWidth = 3
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2
    g.beginPath()
    g.moveTo(S / 2, S / 2)
    g.lineTo(S / 2 + Math.cos(a) * R * 0.8, S / 2 + Math.sin(a) * R * 0.8)
    g.stroke()
  }
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * R
    const x = S / 2 + Math.cos(a) * d
    const y = S / 2 + Math.sin(a) * d
    const rx = 9 + r() * 9
    const ry = rx * (0.45 + r() * 0.2)
    const shade = 1 - (y / S) * 0.35
    let h = 88 + r() * 32
    let s = 38 + r() * 22
    let l = (17 + r() * 20) * shade + 4
    if (tone === 'autumn') {
      h = 20 + r() * 35
      s = 55 + r() * 25
      l = (28 + r() * 18) * shade + 4
    }
    g.save()
    g.translate(x, y)
    g.rotate(r() * Math.PI * 2)
    g.beginPath()
    g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    g.fillStyle = `hsl(${h},${s}%,${l}%)`
    g.fill()
    // прожилка
    g.strokeStyle = `hsla(${h},${s}%,${l + 10}%,0.6)`
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(-rx * 0.8, 0)
    g.lineTo(rx * 0.8, 0)
    g.stroke()
    g.restore()
  }
  return finish(key, c, true, false)
}

/** Хвойна лапа (альфа): гілка з голками; snow — зі снігом зверху. */
export function needlesTex(snow: boolean) {
  const key = 'needles-' + (snow ? 's' : 'g')
  if (cache.has(key)) return cache.get(key)!
  const W = 512
  const H = 256
  const c = canvas(W, H)
  const g = c.getContext('2d')!
  const r = rng(snow ? 91 : 92)
  // лапа: від кореня (зліва) до кінця (справа), звужується
  const twig = (x0: number, y0: number, len: number, a: number, w: number) => {
    g.strokeStyle = '#3b2f24'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len)
    g.stroke()
    for (let t = 0; t < len; t += 2.2) {
      const px = x0 + Math.cos(a) * t
      const py = y0 + Math.sin(a) * t
      const nl = w * (1 - (t / len) * 0.6) * (0.7 + r() * 0.5)
      for (const sgn of [-1, 1]) {
        const na = a + sgn * (0.9 + r() * 0.35)
        g.strokeStyle = `hsl(${120 + r() * 30},${30 + r() * 20}%,${12 + r() * 14}%)`
        g.lineWidth = 1.2
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl)
        g.stroke()
      }
    }
  }
  twig(8, H / 2, W - 30, 0, 40)
  for (let i = 0; i < 9; i++) {
    const x = 40 + (i / 9) * (W - 120)
    const len = (W - x) * 0.45
    twig(x, H / 2, len, -0.55 - r() * 0.2, 24)
    twig(x, H / 2, len, 0.55 + r() * 0.2, 24)
  }
  if (snow) {
    for (let i = 0; i < 140; i++) {
      const x = 20 + r() * (W - 40)
      const y = H / 2 - 30 + r() * 40
      const rad = 4 + r() * 10
      g.beginPath()
      g.ellipse(x, y, rad * 1.6, rad * 0.8, 0, 0, Math.PI * 2)
      g.fillStyle = `rgba(${240 + r() * 15},${244 + r() * 11},255,0.95)`
      g.fill()
    }
  }
  return finish(key, c, true, false)
}

/** Кущик трави (альфа): травинки від низу. */
export function grassClumpTex(tone: 'green' | 'dry' | 'dune' = 'green') {
  const key = 'clump-' + tone
  if (cache.has(key)) return cache.get(key)!
  const W = 256
  const H = 256
  const c = canvas(W, H)
  const g = c.getContext('2d')!
  const r = rng(tone === 'green' ? 101 : tone === 'dry' ? 102 : 103)
  for (let i = 0; i < 70; i++) {
    const bx = 30 + r() * (W - 60)
    const bw = 3 + r() * 4
    const hgt = H * (0.45 + r() * 0.52)
    const tipX = bx + (r() - 0.5) * 70
    const midX = bx + (tipX - bx) * 0.3 + (r() - 0.5) * 10
    let h = 80 + r() * 28
    let s = 38 + r() * 20
    let l = 20 + r() * 22
    if (tone === 'dry' || (tone === 'green' && r() < 0.08)) {
      h = 42 + r() * 15
      s = 30 + r() * 15
      l = 45 + r() * 15
    }
    if (tone === 'dune') {
      h = 50 + r() * 20
      s = 22 + r() * 15
      l = 48 + r() * 15
    }
    const grd = g.createLinearGradient(0, H, 0, H - hgt)
    grd.addColorStop(0, `hsl(${h},${s}%,${l * 0.55}%)`)
    grd.addColorStop(1, `hsl(${h},${s}%,${l * 1.15}%)`)
    g.fillStyle = grd
    g.beginPath()
    g.moveTo(bx - bw / 2, H)
    g.quadraticCurveTo(midX - bw / 3, H - hgt * 0.55, tipX, H - hgt)
    g.quadraticCurveTo(midX + bw / 3, H - hgt * 0.55, bx + bw / 2, H)
    g.closePath()
    g.fill()
  }
  return finish(key, c, true, false)
}

export interface FacadeTex {
  map: THREE.Texture
  emissive: THREE.Texture
  rough: THREE.Texture
}

const FACADES = [
  { wall: '#d7cbb2', frame: '#f2ede4', win: [0.42, 0.62], sill: true, brick: false },
  { wall: '#8c4b37', frame: '#e6dfd2', win: [0.5, 0.58], sill: true, brick: true },
  { wall: '#9b9b98', frame: '#3a3c3f', win: [0.78, 0.5], sill: false, brick: false },
  { wall: '#3c4047', frame: '#202226', win: [0.92, 0.8], sill: false, brick: false },
  { wall: '#c4b39d', frame: '#ece6dc', win: [0.46, 0.6], sill: true, brick: false },
  { wall: '#b7bec3', frame: '#5b6066', win: [0.6, 0.55], sill: false, brick: false },
]
export const FACADE_COUNT = FACADES.length
/** Фасад: 4 прольоти × 8 поверхів (12 × 25.6 м) — карта кольору, світні вікна, шорсткість (скло гладке). */
export function facadeTex(style: number): FacadeTex {
  const key = 'facade-' + style
  if (cache.has(key + '-map'))
    return { map: cache.get(key + '-map')!, emissive: cache.get(key + '-em')!, rough: cache.get(key + '-r')! }
  const f = FACADES[style % FACADES.length]
  const W = 512
  const H = 1024
  const BX = 4
  const FL = 8
  const bw = W / BX
  const fh = H / FL
  const r = rng(200 + style)
  const c = canvas(W, H)
  const g = c.getContext('2d')!
  const ce = canvas(W, H)
  const ge = ce.getContext('2d')!
  const cr = canvas(W, H)
  const gr = cr.getContext('2d')!
  g.fillStyle = f.wall
  g.fillRect(0, 0, W, H)
  if (f.brick) {
    for (let y = 0; y < H; y += 8) {
      for (let x = (y / 8) % 2 ? -8 : 0; x < W; x += 18) {
        const v = (r() - 0.5) * 30
        g.fillStyle = `rgba(${140 + v},${75 + v / 2},${55 + v / 3},0.55)`
        g.fillRect(x + 1, y + 1, 16, 6)
      }
    }
  }
  blobs(g, W, r, 40, ['rgba(0,0,0,0.6)', 'rgba(255,255,255,0.5)'], 40, 160, 0.08)
  // потьоки бруду
  for (let i = 0; i < 30; i++) {
    const x = r() * W
    const grd = g.createLinearGradient(0, 0, 0, H)
    grd.addColorStop(0, 'rgba(0,0,0,0)')
    grd.addColorStop(1, 'rgba(0,0,0,0.08)')
    g.fillStyle = grd
    g.fillRect(x, r() * H * 0.5, 2 + r() * 6, H)
  }
  ge.fillStyle = '#000'
  ge.fillRect(0, 0, W, H)
  gr.fillStyle = '#e6e6e6'
  gr.fillRect(0, 0, W, H)
  // міжповерхові карнизи
  for (let j = 0; j < FL; j++) {
    g.fillStyle = 'rgba(0,0,0,0.12)'
    g.fillRect(0, j * fh, W, 3)
    g.fillStyle = 'rgba(255,255,255,0.08)'
    g.fillRect(0, j * fh + 3, W, 2)
  }
  const warm = ['#ffd08a', '#ffe1ad', '#ffc77a', '#f6f0e0', '#d9e6ff']
  for (let i = 0; i < BX; i++)
    for (let j = 0; j < FL; j++) {
      const ww = bw * f.win[0]
      const wh = fh * f.win[1]
      const x = i * bw + (bw - ww) / 2
      const y = j * fh + fh * 0.22
      // рама
      g.fillStyle = f.frame
      g.fillRect(x - 4, y - 4, ww + 8, wh + 8)
      // скло: відбиває небо, темніше донизу; іноді штори
      const grd = g.createLinearGradient(0, y, 0, y + wh)
      grd.addColorStop(0, '#4b5b6b')
      grd.addColorStop(1, '#1b232b')
      g.fillStyle = grd
      g.fillRect(x, y, ww, wh)
      if (r() < 0.35) {
        g.fillStyle = `rgba(${200 + r() * 40},${190 + r() * 40},${170 + r() * 40},0.55)`
        const cw = ww * (0.2 + r() * 0.3)
        g.fillRect(r() < 0.5 ? x : x + ww - cw, y, cw, wh)
      }
      // імпости
      g.fillStyle = f.frame
      g.fillRect(x + ww / 2 - 2, y, 4, wh)
      if (wh > 60) g.fillRect(x, y + wh * 0.3, ww, 3)
      if (f.sill) {
        g.fillStyle = 'rgba(255,255,255,0.35)'
        g.fillRect(x - 8, y + wh + 4, ww + 16, 5)
        g.fillStyle = 'rgba(0,0,0,0.25)'
        g.fillRect(x - 8, y + wh + 9, ww + 16, 3)
      }
      gr.fillStyle = '#181818'
      gr.fillRect(x, y, ww, wh)
      if (r() < 0.32) {
        const col = warm[Math.floor(r() * warm.length)]
        const eg = ge.createLinearGradient(0, y, 0, y + wh)
        eg.addColorStop(0, col)
        eg.addColorStop(1, 'rgba(0,0,0,0.6)')
        ge.globalAlpha = 0.5 + r() * 0.5
        ge.fillStyle = eg
        ge.fillRect(x, y, ww, wh)
        ge.globalAlpha = 1
        ge.fillStyle = '#000'
        ge.fillRect(x + ww / 2 - 2, y, 4, wh)
      }
    }
  grain(g, W, r, 10)
  const map = finish(key + '-map', c)
  const emissive = finish(key + '-em', ce)
  const rough = finish(key + '-r', cr, false)
  return { map, emissive, rough }
}

/** Вітрини першого поверху: велике скло, вивіска. Тайл = 12 × 4 м. */
export function shopfrontTex(): FacadeTex {
  const key = 'shop'
  if (cache.has(key + '-map'))
    return { map: cache.get(key + '-map')!, emissive: cache.get(key + '-em')!, rough: cache.get(key + '-r')! }
  const W = 1024
  const H = 342
  const r = rng(300)
  const c = canvas(W, H)
  const g = c.getContext('2d')!
  const ce = canvas(W, H)
  const ge = ce.getContext('2d')!
  const cr = canvas(W, H)
  const gr = cr.getContext('2d')!
  g.fillStyle = '#2a2b2d'
  g.fillRect(0, 0, W, H)
  ge.fillStyle = '#000'
  ge.fillRect(0, 0, W, H)
  gr.fillStyle = '#d0d0d0'
  gr.fillRect(0, 0, W, H)
  const signs = ['#b23a2c', '#1f4e6b', '#2f5d3a', '#6b4a1f', '#3b3b3b', '#7a2f55']
  for (let i = 0; i < 2; i++) {
    const x0 = i * (W / 2) + 16
    const w = W / 2 - 32
    // вивіска
    g.fillStyle = signs[Math.floor(r() * signs.length)]
    g.fillRect(x0, 18, w, 52)
    ge.fillStyle = 'rgba(255,240,210,0.35)'
    ge.fillRect(x0, 18, w, 52)
    g.fillStyle = 'rgba(255,255,255,0.85)'
    for (let k = 0; k < 6; k++) g.fillRect(x0 + 40 + k * 34, 34, 22, 20)
    // скло
    const grd = g.createLinearGradient(0, 84, 0, H)
    grd.addColorStop(0, '#41505c')
    grd.addColorStop(1, '#15191d')
    g.fillStyle = grd
    g.fillRect(x0, 84, w, H - 96)
    gr.fillStyle = '#141414'
    gr.fillRect(x0, 84, w, H - 96)
    // інтерʼєр світиться
    const eg = ge.createLinearGradient(0, 84, 0, H)
    eg.addColorStop(0, '#fff1d6')
    eg.addColorStop(1, '#a07a50')
    ge.globalAlpha = 0.8
    ge.fillStyle = eg
    ge.fillRect(x0, 84, w, H - 96)
    ge.globalAlpha = 1
    // рами
    g.fillStyle = '#1a1a1b'
    for (let k = 0; k <= 3; k++) g.fillRect(x0 + (k * w) / 3 - 3, 84, 6, H - 96)
    ge.fillStyle = '#000'
    for (let k = 0; k <= 3; k++) ge.fillRect(x0 + (k * w) / 3 - 3, 84, 6, H - 96)
  }
  const map = finish(key + '-map', c)
  const emissive = finish(key + '-em', ce)
  const rough = finish(key + '-r', cr, false)
  return { map, emissive, rough }
}

/** Карта нормалей хвиль (безшовна): сума синусоїд з цілими частотами. */
export function waveNormalTex() {
  if (cache.has('waves')) return cache.get('waves')!
  const S = 256
  const c = canvas(S)
  const g = c.getContext('2d')!
  const img = g.createImageData(S, S)
  const r = rng(400)
  const waves = Array.from({ length: 14 }, () => {
    const kx = Math.round((r() - 0.5) * 16)
    const ky = Math.round(2 + r() * 10)
    return { kx, ky, a: 0.6 / Math.hypot(kx, ky), ph: r() * Math.PI * 2 }
  })
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let dx = 0
      let dy = 0
      for (const w of waves) {
        const p = ((w.kx * x + w.ky * y) / S) * Math.PI * 2 + w.ph
        const d = Math.cos(p) * w.a
        dx += d * w.kx
        dy += d * w.ky
      }
      const n = new THREE.Vector3(-dx * 0.08, -dy * 0.08, 1).normalize()
      const i = (y * S + x) * 4
      img.data[i] = (n.x * 0.5 + 0.5) * 255
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  g.putImageData(img, 0, 0)
  return finish('waves', c, false)
}

/** Піна прибою (альфа): рвана біла смуга. */
export function foamTex() {
  if (cache.has('foam')) return cache.get('foam')!
  const W = 512
  const H = 64
  const c = canvas(W, H)
  const g = c.getContext('2d')!
  const r = rng(410)
  for (let i = 0; i < 900; i++) {
    const x = r() * W
    const y = H * 0.5 + (r() - 0.5) * H * 0.7 * r()
    const rad = 1 + r() * 4
    g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`
    g.beginPath()
    g.ellipse(x, y, rad * 2, rad, 0, 0, Math.PI * 2)
    g.fill()
  }
  const t = finish('foam', c)
  t.wrapT = THREE.ClampToEdgeWrapping
  return t
}
