/**
 * Процедурні текстури для фонів, меблів і стін залів: розписна мʼята тканина (маслін),
 * штучне хутро, букле, фарбована цегла, шліфований алюміній.
 * Генеруються один раз і кешуються; усі безшовні.
 */
import * as THREE from 'three'
import { rng } from './outdoor/textures'

const cache = new Map<string, THREE.Texture>()

/** Періодичний value-noise: сітка cx × cy клітинок, тайлиться без швів. */
function noise2(size: number, cx: number, cy: number, seed: number) {
  const r = rng(seed)
  const g = new Float32Array(cx * cy).map(() => r())
  const out = new Float32Array(size * size)
  const s = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cy
    const y0 = Math.floor(fy)
    const ty = s(fy - y0)
    const ya = y0 % cy
    const yb = (y0 + 1) % cy
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cx
      const x0 = Math.floor(fx)
      const tx = s(fx - x0)
      const xa = x0 % cx
      const xb = (x0 + 1) % cx
      const a = g[ya * cx + xa] + (g[ya * cx + xb] - g[ya * cx + xa]) * tx
      const b = g[yb * cx + xa] + (g[yb * cx + xb] - g[yb * cx + xa]) * tx
      out[y * size + x] = a + (b - a) * ty
    }
  }
  return out
}

function normalize(f: Float32Array) {
  let lo = Infinity
  let hi = -Infinity
  for (const v of f) {
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  const k = 1 / (hi - lo || 1)
  for (let i = 0; i < f.length; i++) f[i] = (f[i] - lo) * k
  return f
}

/** Карта нормалей із карти висот (центральні різниці, з обгортанням). */
function normalTex(key: string, h: Float32Array, size: number, strength: number) {
  const d = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)]
      const rr = h[y * size + ((x + 1) % size)]
      const u = h[((y - 1 + size) % size) * size + x]
      const dn = h[((y + 1) % size) * size + x]
      let nx = (l - rr) * strength
      let ny = (dn - u) * strength
      let nz = 1
      const m = Math.hypot(nx, ny, nz)
      nx /= m
      ny /= m
      nz /= m
      const o = (y * size + x) * 4
      d[o] = (nx * 0.5 + 0.5) * 255
      d[o + 1] = (ny * 0.5 + 0.5) * 255
      d[o + 2] = (nz * 0.5 + 0.5) * 255
      d[o + 3] = 255
    }
  return dataTex(key, d, size, false)
}

/** Сіра карта для множення на колір матеріалу: значення lo…hi. */
function greyTex(key: string, f: Float32Array, size: number, lo: number, hi: number) {
  const d = new Uint8Array(size * size * 4)
  for (let i = 0; i < f.length; i++) {
    const v = Math.round((lo + (hi - lo) * f[i]) * 255)
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v
    d[i * 4 + 3] = 255
  }
  return dataTex(key, d, size, true)
}

function dataTex(key: string, d: Uint8Array, size: number, srgb: boolean, h = size) {
  const t = new THREE.DataTexture(d, size, h, THREE.RGBAFormat)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  cache.set(key, t)
  return t
}

function canvasGrey(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!
  const px = g.getImageData(0, 0, c.width, c.height).data
  const f = new Float32Array(c.width * c.height)
  for (let i = 0; i < f.length; i++) f[i] = px[i * 4] / 255
  return f
}

function mkCanvas(w: number, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/* ───────── Розписна тканина (маслін) ───────── */

/** Плями розпису: великі світлі й темні хмари фарби. Множиться на колір фону. */
export function muslinPaintTex() {
  const key = 'muslin-paint'
  if (cache.has(key)) return cache.get(key)!
  const S = 512
  const f = new Float32Array(S * S)
  const oct: [number, number][] = [
    [3, 0.5],
    [6, 0.28],
    [12, 0.14],
    [32, 0.08],
  ]
  oct.forEach(([c, a], i) => {
    const n = noise2(S, c, c, 11 + i * 7)
    for (let k = 0; k < f.length; k++) f[k] += n[k] * a
  })
  normalize(f)
  // контраст: розпис «плямами», а не рівний шум
  for (let k = 0; k < f.length; k++) f[k] = Math.pow(f[k], 1.4)
  return greyTex(key, f, S, 0.55, 1)
}

/** Залами й складки мʼятої тканини: «хребтовий» шум кількох масштабів. */
export function crumpleNormalTex() {
  const key = 'crumple-n'
  if (cache.has(key)) return cache.get(key)!
  const S = 512
  const f = new Float32Array(S * S)
  const oct: [number, number][] = [
    [4, 1],
    [9, 0.6],
    [19, 0.35],
    [41, 0.18],
  ]
  oct.forEach(([c, a], i) => {
    const n = noise2(S, c, c, 101 + i * 13)
    for (let k = 0; k < f.length; k++) f[k] += (1 - Math.abs(n[k] * 2 - 1)) ** 2 * a
  })
  return normalTex(key, normalize(f), S, 7)
}

/** Мʼятий поліетилен: тонкі гострі заломи, без великих «горбів». */
export function plasticNormalTex() {
  const key = 'plastic-n'
  if (cache.has(key)) return cache.get(key)!
  const S = 512
  const f = new Float32Array(S * S)
  const oct: [number, number][] = [
    [6, 0.5],
    [13, 1],
    [29, 0.6],
    [61, 0.25],
  ]
  oct.forEach(([c, a], i) => {
    const n = noise2(S, c, c, 211 + i * 17)
    for (let k = 0; k < f.length; k++) f[k] += (1 - Math.abs(n[k] * 2 - 1)) ** 7 * a
  })
  return normalTex(key, normalize(f), S, 5)
}

/* ───────── Штучне хутро ───────── */

function furCanvas() {
  const S = 512
  const c = mkCanvas(S)
  const g = c.getContext('2d')!
  g.fillStyle = '#9a9a9a'
  g.fillRect(0, 0, S, S)
  const r = rng(77)
  // напрям ворсу змінюється плавно — «пасма»
  const dir = noise2(64, 4, 4, 5)
  g.lineCap = 'round'
  for (let i = 0; i < 9000; i++) {
    const x = r() * S
    const y = r() * S
    const a = Math.PI / 2 + (dir[Math.floor((y / S) * 63) * 64 + Math.floor((x / S) * 63)] - 0.5) * 2.4
    const len = 18 + r() * 46
    const bend = (r() - 0.5) * 0.8
    const v = Math.round(120 + r() * 135)
    g.strokeStyle = `rgba(${v},${v},${v},${0.35 + r() * 0.4})`
    g.lineWidth = 1 + r() * 2.2
    for (const dx of [-S, 0, S])
      for (const dy of [-S, 0, S]) {
        const px = x + dx
        const py = y + dy
        if (px < -70 || px > S + 70 || py < -70 || py > S + 70) continue
        g.beginPath()
        g.moveTo(px, py)
        g.quadraticCurveTo(px + Math.cos(a + bend) * len * 0.5, py + Math.sin(a + bend) * len * 0.5, px + Math.cos(a) * len, py + Math.sin(a) * len)
        g.stroke()
      }
  }
  return c
}

export function furTex() {
  if (cache.has('fur')) return { map: cache.get('fur')!, normal: cache.get('fur-n')! }
  const c = furCanvas()
  const f = canvasGrey(c)
  const S = c.width
  greyTex('fur', normalize(f.slice()), S, 0.6, 1)
  normalTex('fur-n', f, S, 5)
  return { map: cache.get('fur')!, normal: cache.get('fur-n')! }
}

/* ───────── Букле ───────── */

export function boucleNormalTex() {
  const key = 'boucle-n'
  if (cache.has(key)) return cache.get(key)!
  const S = 256
  const c = mkCanvas(S)
  const g = c.getContext('2d')!
  g.fillStyle = '#404040'
  g.fillRect(0, 0, S, S)
  const r = rng(9)
  for (let i = 0; i < 1400; i++) {
    const x = r() * S
    const y = r() * S
    const rad = 2.5 + r() * 4
    const v = Math.round(150 + r() * 105)
    g.strokeStyle = `rgb(${v},${v},${v})`
    g.lineWidth = 1.6 + r() * 1.4
    for (const dx of [-S, 0, S])
      for (const dy of [-S, 0, S]) {
        g.beginPath()
        g.arc(x + dx, y + dy, rad, r() * 6, 6.3)
        g.stroke()
      }
  }
  return normalTex(key, canvasGrey(c), S, 4)
}

/* ───────── Цегла (фарбована) ───────── */

/** Тайл 2.08 × 1.05 м: 8 цеглин у ряду, 14 рядів. Повертає сіру карту й карту висот. */
export function brickTex() {
  if (cache.has('brick')) return { map: cache.get('brick')!, bump: cache.get('brick-b')! }
  const W = 1024
  const H = 512
  const c = mkCanvas(W, H)
  const g = c.getContext('2d')!
  const b = mkCanvas(W, H)
  const gb = b.getContext('2d')!
  g.fillStyle = '#9c9a97'
  g.fillRect(0, 0, W, H)
  gb.fillStyle = '#000'
  gb.fillRect(0, 0, W, H)
  const r = rng(31)
  const rows = 14
  const per = 8
  const rh = H / rows
  const bw = W / per
  const mortar = 5
  for (let j = 0; j < rows; j++) {
    const off = j % 2 ? bw / 2 : 0
    for (let i = -1; i <= per; i++) {
      const x = i * bw + off + mortar / 2
      const y = j * rh + mortar / 2
      const v = Math.round(205 + (r() - 0.5) * 50)
      g.fillStyle = `rgb(${v},${v},${v - 4})`
      g.fillRect(x, y, bw - mortar, rh - mortar)
      gb.fillStyle = `rgb(${200 + r() * 55},${200},${200})`
      gb.fillRect(x, y, bw - mortar, rh - mortar)
    }
  }
  // сколи й нерівність фарби
  for (let i = 0; i < 2500; i++) {
    const v = Math.round(140 + r() * 100)
    g.fillStyle = `rgba(${v},${v},${v},0.35)`
    g.fillRect(r() * W, r() * H, 1 + r() * 4, 1 + r() * 3)
  }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const bump = new THREE.CanvasTexture(b)
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
  }
  cache.set('brick', map)
  cache.set('brick-b', bump)
  return { map, bump }
}

/* ───────── Алюміній ───────── */

/** Шліфування вздовж листа (сіра карта) і хвилястість листів (для викривлення відбиття). */
export function metalTex() {
  if (cache.has('metal')) return { map: cache.get('metal')!, wave: cache.get('metal-w')!, normal: cache.get('metal-n')! }
  const S = 512
  const streak = noise2(S, 2, 180, 3)
  const spots = noise2(S, 7, 7, 4)
  const f = new Float32Array(S * S)
  for (let k = 0; k < f.length; k++) f[k] = streak[k] * 0.55 + spots[k] * 0.45
  greyTex('metal', normalize(f), S, 0.9, 1)
  const w = normalize(noise2(S, 3, 4, 8))
  const d = new Uint8Array(S * S * 4)
  for (let i = 0; i < w.length; i++) {
    const v = w[i] * 255
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v
    d[i * 4 + 3] = 255
  }
  dataTex('metal-w', d, S, false)
  // хвилястий лист: плавні горби + легкі вмʼятини
  const dents = noise2(S, 14, 14, 21)
  const hw = new Float32Array(S * S)
  for (let i = 0; i < hw.length; i++) hw[i] = w[i] + dents[i] * 0.15
  normalTex('metal-n', hw, S, 6)
  return { map: cache.get('metal')!, wave: cache.get('metal-w')!, normal: cache.get('metal-n')! }
}
