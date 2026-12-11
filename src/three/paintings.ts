import * as THREE from 'three'

/**
 * Розписні полотна-фони: «картина» малюється програмно мазками на канві (детерміновано, з насінням),
 * тож фон виглядає як справжній живопис на тканині, але не копіює жодної відомої картини.
 * Верхня частина канви — стіна полотна, нижня — шлейф на підлозі (продовження переднього плану).
 */

/** Частка довжини полотна, що висить вертикально (решта лежить на підлозі). */
const WALL = 0.57
const W = 1024
const H = 1700

const cache = new Map<string, THREE.Texture>()

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Ctx = CanvasRenderingContext2D
type RGB = [number, number, number]
const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`

/** Мʼякий мазок: розмита пляма. */
function dab(g: Ctx, x: number, y: number, r: number, c: RGB, a: number) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r)
  gr.addColorStop(0, css(c, a))
  gr.addColorStop(0.6, css(c, a * 0.55))
  gr.addColorStop(1, css(c, 0))
  g.fillStyle = gr
  g.fillRect(x - r, y - r, r * 2, r * 2)
}

/** Мазок пензля: витягнутий еліпс під кутом. */
function stroke(g: Ctx, x: number, y: number, len: number, wid: number, ang: number, c: RGB, a: number) {
  g.save()
  g.translate(x, y)
  g.rotate(ang)
  g.fillStyle = css(c, a)
  g.beginPath()
  g.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

/** Вертикальний градієнт неба / тла. */
function sky(g: Ctx, stops: [number, string][]) {
  const gr = g.createLinearGradient(0, 0, 0, H * WALL)
  for (const [t, c] of stops) gr.addColorStop(t, c)
  g.fillStyle = gr
  g.fillRect(0, 0, W, H * WALL + 4)
}

/** Сяйво — тепла пляма світла в небі. */
function glow(g: Ctx, x: number, y: number, r: number, c: string, a: number) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r)
  gr.addColorStop(0, css(hex(c), a))
  gr.addColorStop(0.45, css(hex(c), a * 0.45))
  gr.addColorStop(1, css(hex(c), 0))
  g.fillStyle = gr
  g.fillRect(0, 0, W, H)
}

/** Нерівна пляма (грона листя): коло з шумом по краю, щільна заливка. */
function blob(g: Ctx, r: () => number, x: number, y: number, rad: number, c: RGB, a: number) {
  g.fillStyle = css(c, a)
  g.beginPath()
  const n = 14
  const ph = r() * 6
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2
    const k = 1 + Math.sin(t * 3 + ph) * 0.18 + Math.sin(t * 7 + ph * 2) * 0.1 + (r() - 0.5) * 0.18
    const px = x + Math.cos(t) * rad * k
    const py = y + Math.sin(t) * rad * k * 0.85
    if (i) g.lineTo(px, py)
    else g.moveTo(px, py)
  }
  g.closePath()
  g.fill()
}

/** Дерево: вигнутий стовбур із гілками і крона з грон — темне ядро, освітлений край з боку світла. */
function tree(g: Ctx, r: () => number, cx: number, top: number, bottom: number, wid: number, dark: RGB, lit: RGB, lightX: number) {
  const hgt = bottom - top
  const toLight = Math.sign(lightX - cx) || 1
  // стовбур і гілки
  const bark = mix(dark, [28, 22, 16], 0.4)
  g.strokeStyle = css(bark, 0.95)
  g.lineCap = 'round'
  const tx = cx + toLight * wid * 0.08
  g.lineWidth = wid * 0.05
  g.beginPath()
  g.moveTo(cx - toLight * wid * 0.04, bottom)
  g.bezierCurveTo(cx, bottom - hgt * 0.3, tx - toLight * wid * 0.06, top + hgt * 0.55, tx, top + hgt * 0.35)
  g.stroke()
  for (let i = 0; i < 5; i++) {
    const y0 = top + hgt * (0.38 + r() * 0.25)
    const dir = (r() < 0.6 ? toLight : -toLight) * (0.6 + r() * 0.6)
    g.lineWidth = wid * (0.012 + r() * 0.015)
    g.beginPath()
    g.moveTo(tx - toLight * wid * 0.03, y0)
    g.quadraticCurveTo(tx + dir * wid * 0.15, y0 - hgt * 0.08, tx + dir * wid * (0.25 + r() * 0.15), y0 - hgt * (0.12 + r() * 0.1))
    g.stroke()
  }
  // крона: грона від дальніх (темних) до ближніх, світліших з боку світла
  const clusters = 34
  const ccx = cx + toLight * wid * 0.05
  const ccy = top + hgt * 0.32
  for (let i = 0; i < clusters; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r())
    const x = ccx + Math.cos(a) * d * wid * 0.48
    const y = ccy + Math.sin(a) * d * hgt * 0.3
    const rad = wid * (0.07 + r() * 0.08)
    const side = (toLight * (x - ccx)) / (wid * 0.5)
    const up = (ccy - y) / (hgt * 0.3)
    const light = Math.max(0, side * 0.6 + up * 0.4)
    blob(g, r, x, y, rad, mix(dark, mix(dark, lit, 0.35), r() * 0.5), 0.92)
    // освітлена верхня частина грона
    blob(g, r, x + toLight * rad * 0.18, y - rad * 0.22, rad * 0.62, mix(dark, lit, 0.25 + light * 0.6), 0.55 + light * 0.3)
    // дрібне листя по краю
    for (let k = 0; k < 7; k++) {
      const t = r() * Math.PI * 2
      stroke(g, x + Math.cos(t) * rad, y + Math.sin(t) * rad * 0.85, rad * 0.16, rad * 0.07, t, mix(dark, lit, light * r()), 0.6)
    }
  }
  // просвіти неба крізь крону
  for (let i = 0; i < 10; i++) {
    const a = r() * Math.PI * 2
    const d = 0.55 + r() * 0.4
    dab(g, ccx + Math.cos(a) * d * wid * 0.45, ccy + Math.sin(a) * d * hgt * 0.28, wid * 0.025, lit, 0.35)
  }
}

/** Пасмо пагорбів чи дальнього лісу. */
function ridge(g: Ctx, r: () => number, y: number, amp: number, c: RGB, a: number) {
  g.fillStyle = css(c, a)
  g.beginPath()
  g.moveTo(0, H)
  let yy = y
  for (let x = 0; x <= W; x += 16) {
    yy = y + Math.sin(x * 0.006 + r() * 0.2) * amp + Math.sin(x * 0.021) * amp * 0.35 + (r() - 0.5) * amp * 0.15
    g.lineTo(x, yy)
  }
  g.lineTo(W, H)
  g.closePath()
  g.fill()
}

/** Хмари: кластери світлих і темних мазків. */
function clouds(g: Ctx, r: () => number, n: number, y0: number, y1: number, lit: RGB, shade: RGB) {
  for (let i = 0; i < n; i++) {
    const x = r() * W
    const y = y0 + r() * (y1 - y0)
    const s = 40 + r() * 120
    for (let k = 0; k < 14; k++) dab(g, x + (r() - 0.5) * s * 2, y + (r() - 0.5) * s * 0.6, s * (0.3 + r() * 0.5), mix(shade, lit, r() * 0.8), 0.18)
    dab(g, x, y - s * 0.2, s * 0.4, lit, 0.15)
  }
}

/** Передній план, що переходить на шлейф: темна земля з мазками трави. */
function ground(g: Ctx, r: () => number, top: number, base: RGB, lit: RGB) {
  const gr = g.createLinearGradient(0, top, 0, H)
  gr.addColorStop(0, css(base))
  gr.addColorStop(1, css(mix(base, [10, 9, 8], 0.55)))
  g.fillStyle = gr
  g.fillRect(0, top, W, H - top)
  for (let i = 0; i < 900; i++) {
    const y = top + r() ** 1.4 * (H - top)
    stroke(g, r() * W, y, 10 + r() * 30, 2 + r() * 5, (r() - 0.5) * 0.6, mix(base, lit, r() * 0.5), 0.12 + r() * 0.12)
  }
}

/** Фактура полотна, мазки поверх усього, віньєтка. */
function finish(g: Ctx, r: () => number, tint: RGB) {
  // м'яке розмиття жорстких країв — як підмальовок ширшим пензлем
  const c = g.canvas as HTMLCanvasElement
  if ('filter' in g) {
    g.save()
    g.filter = 'blur(3px)'
    g.globalAlpha = 0.85
    g.drawImage(c, 0, 0)
    g.restore()
  }
  for (let i = 0; i < 2400; i++) {
    const x = r() * W
    const y = r() * H
    const d = g.getImageData(x | 0, y | 0, 1, 1).data
    stroke(g, x, y, 6 + r() * 16, 1.5 + r() * 3, r() * Math.PI, [d[0] * (0.9 + r() * 0.2), d[1] * (0.9 + r() * 0.2), d[2] * (0.9 + r() * 0.2)], 0.35)
  }
  // переплетення тканини
  g.globalAlpha = 0.05
  g.fillStyle = '#000'
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1)
  for (let x = 0; x < W; x += 3) g.fillRect(x, 0, 1, H)
  g.globalAlpha = 1
  // віньєтка: краї полотна темніші, як у старих фонах
  const v = g.createRadialGradient(W / 2, H * 0.32, W * 0.25, W / 2, H * 0.4, W * 0.95)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, css(mix(tint, [0, 0, 0], 0.8), 0.6))
  g.fillStyle = v
  g.fillRect(0, 0, W, H)
}

const PAINTERS: Record<string, (g: Ctx, r: () => number) => void> = {
  /** Класичний пейзаж: золоте світло в просвіті між темними деревами. */
  dusk: (g, r) => {
    sky(g, [
      [0, '#2a3530'],
      [0.35, '#6c6a45'],
      [0.62, '#d9b85e'],
      [0.8, '#b9a26a'],
      [1, '#6f7058'],
    ])
    glow(g, W * 0.52, H * WALL * 0.6, W * 0.5, '#f6dc8c', 0.75)
    clouds(g, r, 10, H * 0.04, H * 0.25, hex('#c9b679'), hex('#3d4636'))
    ridge(g, r, H * WALL * 0.74, 16, hex('#7d8166'), 0.8)
    ridge(g, r, H * WALL * 0.82, 22, hex('#4f5a45'), 0.9)
    ground(g, r, H * WALL * 0.9, hex('#2c2d1f'), hex('#6d6436'))
    tree(g, r, W * 0.12, -H * 0.03, H * WALL * 0.98, W * 0.55, hex('#141b12'), hex('#566239'), W * 0.52)
    tree(g, r, W * 0.88, H * 0.0, H * WALL * 0.96, W * 0.5, hex('#121810'), hex('#5f6a3d'), W * 0.52)
    tree(g, r, W * 0.7, H * WALL * 0.35, H * WALL * 0.86, W * 0.22, hex('#1f2a1a'), hex('#7a7a45'), W * 0.52)
    finish(g, r, hex('#2a2a1c'))
  },
  /** Грозове небо: важкі хмари, світло прорізається біля обрію. */
  storm: (g, r) => {
    sky(g, [
      [0, '#1e252d'],
      [0.4, '#4a5664'],
      [0.75, '#8b97a0'],
      [0.9, '#d8c79a'],
      [1, '#5a5f60'],
    ])
    glow(g, W * 0.35, H * WALL * 0.82, W * 0.45, '#f1d9a0', 0.55)
    clouds(g, r, 26, H * 0.0, H * WALL * 0.7, hex('#aab4bb'), hex('#1f262e'))
    ridge(g, r, H * WALL * 0.9, 10, hex('#2f3531'), 0.95)
    ground(g, r, H * WALL * 0.94, hex('#23261f'), hex('#55583f'))
    finish(g, r, hex('#1c2126'))
  },
  /** Морський пейзаж: небо в хмарах, спокійне море, піщаний берег. */
  sea: (g, r) => {
    sky(g, [
      [0, '#47607a'],
      [0.5, '#a7b6bf'],
      [0.72, '#e9dcc0'],
      [0.74, '#5c7286'],
      [1, '#3b4c5a'],
    ])
    glow(g, W * 0.6, H * WALL * 0.66, W * 0.4, '#fff1cf', 0.5)
    clouds(g, r, 16, H * 0.02, H * WALL * 0.55, hex('#eee6d6'), hex('#5f7385'))
    // відблиски на воді
    for (let i = 0; i < 260; i++) stroke(g, W * 0.6 + (r() - 0.5) * W * 0.5, H * WALL * (0.76 + r() * 0.2), 8 + r() * 26, 1.2, 0, hex('#f3e6c8'), 0.25 * r())
    ground(g, r, H * WALL * 0.97, hex('#8a7a5c'), hex('#cdb98e'))
    finish(g, r, hex('#2b3640'))
  },
  /** Портретне тло старих майстрів: оливково-коричневе, тепле світло за головою. */
  master: (g, r) => {
    g.fillStyle = '#3a3426'
    g.fillRect(0, 0, W, H)
    glow(g, W * 0.48, H * WALL * 0.45, W * 0.55, '#a8915e', 0.85)
    glow(g, W * 0.42, H * WALL * 0.4, W * 0.25, '#cdb57c', 0.45)
    for (let i = 0; i < 900; i++) dab(g, r() * W, r() * H, 20 + r() * 90, mix(hex('#2a261c'), hex('#8b7a52'), r()), 0.08)
    ground(g, r, H * WALL * 1.0, hex('#2a251b'), hex('#5a4d33'))
    finish(g, r, hex('#211d15'))
  },
  /** Квітучий сад у сутінках: темна зелень, світлі суцвіття, туман. */
  garden: (g, r) => {
    sky(g, [
      [0, '#1d2a2c'],
      [0.5, '#5d6f68'],
      [0.85, '#c7c2a3'],
      [1, '#6a7464'],
    ])
    glow(g, W * 0.5, H * WALL * 0.7, W * 0.45, '#efe2c0', 0.5)
    ridge(g, r, H * WALL * 0.8, 14, hex('#56665a'), 0.85)
    ground(g, r, H * WALL * 0.92, hex('#232b20'), hex('#5c6a44'))
    tree(g, r, W * 0.15, H * 0.02, H * WALL * 0.95, W * 0.5, hex('#14201a'), hex('#4f6650'), W * 0.5)
    tree(g, r, W * 0.85, H * 0.04, H * WALL * 0.95, W * 0.48, hex('#15211a'), hex('#4b6350'), W * 0.5)
    // суцвіття
    for (let i = 0; i < 160; i++) {
      const left = r() < 0.5
      const x = (left ? W * 0.15 : W * 0.85) + (r() - 0.5) * W * 0.45
      const y = H * WALL * (0.1 + r() * 0.75)
      dab(g, x, y, 5 + r() * 10, r() < 0.5 ? hex('#e8c9cf') : hex('#f2ead8'), 0.35)
    }
    finish(g, r, hex('#1b2422'))
  },
}

export const PAINTING_IDS = Object.keys(PAINTERS)

function toTexture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Текстура розписного полотна за назвою картини. */
export function paintingTex(id: string): THREE.Texture {
  const key = 'p:' + id
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d', { willReadFrequently: true })!
  ;(PAINTERS[id] ?? PAINTERS.dusk)(g, rng(id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)))
  const t = toTexture(c)
  cache.set(key, t)
  return t
}

/**
 * Своя картина: зображення лягає на стіну полотна (заповнюючи, з обрізанням зайвого),
 * а на шлейф — її низ, віддзеркалений і затемнений, як продовження переднього плану.
 */
export function customPaintingTex(url: string, onReady: () => void): THREE.Texture {
  const key = 'u:' + url.length + ':' + url.slice(-64)
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  g.fillStyle = '#2a2a24'
  g.fillRect(0, 0, W, H)
  const t = toTexture(c)
  cache.set(key, t)
  const img = new Image()
  img.onload = () => {
    const wallH = H * WALL
    const s = Math.max(W / img.width, wallH / img.height)
    const dw = img.width * s
    const dh = img.height * s
    const dx = (W - dw) / 2
    const dy = wallH - dh
    // шлейф: низ картини, віддзеркалений вниз
    g.save()
    g.translate(0, wallH * 2)
    g.scale(1, -1)
    g.drawImage(img, dx, dy, dw, dh)
    g.restore()
    const dark = g.createLinearGradient(0, wallH, 0, H)
    dark.addColorStop(0, 'rgba(10,9,8,0.35)')
    dark.addColorStop(1, 'rgba(10,9,8,0.75)')
    g.fillStyle = dark
    g.fillRect(0, wallH, W, H - wallH)
    g.drawImage(img, dx, dy, dw, dh)
    // легке переплетення тканини
    g.globalAlpha = 0.05
    g.fillStyle = '#000'
    for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1)
    g.globalAlpha = 1
    t.needsUpdate = true
    onReady()
  }
  img.src = url
  return t
}

/** Зменшити завантажене зображення до розумного розміру (JPEG), щоб сетап не важив мегабайти. */
export function shrinkImage(file: File, max = 1400): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * s)
      c.height = Math.round(img.height * s)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      res(c.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      rej(e)
    }
    img.src = url
  })
}
