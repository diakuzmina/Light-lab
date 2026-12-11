import * as THREE from 'three'

/**
 * Гобо-маски: біле — світло проходить, чорне — перекрито.
 * Усі малюються процедурно на canvas (без зовнішніх файлів).
 */
const SIZE = 512
const cache = new Map<string, HTMLCanvasElement>()

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function canvas() {
  const c = document.createElement('canvas')
  c.width = c.height = SIZE
  return [c, c.getContext('2d')!] as const
}

function perPixel(fn: (x: number, y: number) => number) {
  const [c, g] = canvas()
  const img = g.createImageData(SIZE, SIZE)
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const v = Math.max(0, Math.min(1, fn((x / SIZE) * 2 - 1, (y / SIZE) * 2 - 1))) * 255
      const i = (y * SIZE + x) * 4
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v
      img.data[i + 3] = 255
    }
  g.putImageData(img, 0, 0)
  return c
}

function windowPanes(cols: number, rows: number) {
  const [c, g] = canvas()
  g.fillStyle = '#000'
  g.fillRect(0, 0, SIZE, SIZE)
  const m = SIZE * 0.14
  const bar = SIZE * 0.035
  const w = (SIZE - 2 * m - (cols - 1) * bar) / cols
  const h = (SIZE - 2 * m - (rows - 1) * bar) / rows
  g.fillStyle = '#fff'
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) g.fillRect(m + i * (w + bar), m + j * (h + bar), w, h)
  return c
}

const DRAW: Record<string, () => HTMLCanvasElement> = {
  window2: () => windowPanes(2, 1),
  heart: () =>
    perPixel((x, y) => {
      // класична крива серця, вістрям донизу
      const u = x * 1.35
      const v = -y * 1.35 + 0.25
      const q = u * u + v * v - 1
      return q * q * q - u * u * v * v * v < 0 ? 1 : 0
    }),
  circle: () => perPixel((x, y) => (Math.hypot(x, y) < 0.62 ? 1 : 0)),
  burst: () =>
    perPixel((x, y) => {
      const r = Math.hypot(x, y)
      const th = Math.atan2(y, x)
      const ray = Math.cos(th * 18) > 0.35 - r * 0.25 ? 1 : 0
      return r < 0.12 ? 1 : r < 0.95 ? ray : 0
    }),
  bars: () =>
    perPixel((x, y) => {
      if (Math.abs(x) > 0.62 || Math.abs(y) > 0.7) return 0
      return Math.abs(((x + 0.62) / 1.24) * 5 % 1 - 0.5) < 0.26 ? 1 : 0
    }),
  window4: () => windowPanes(2, 2),
  window6: () => windowPanes(2, 3),
  blinds: () => {
    const [c, g] = canvas()
    g.fillStyle = '#000'
    g.fillRect(0, 0, SIZE, SIZE)
    g.fillStyle = '#fff'
    const n = 13
    for (let i = 0; i < n; i++) g.fillRect(SIZE * 0.08, SIZE * 0.06 + (i * SIZE * 0.88) / n, SIZE * 0.84, (SIZE * 0.88) / n * 0.62)
    return c
  },
  leaves: () => {
    const [c, g] = canvas()
    const r = rng(7)
    g.fillStyle = '#fff'
    g.fillRect(0, 0, SIZE, SIZE)
    g.fillStyle = '#000'
    g.strokeStyle = '#000'
    for (let b = 0; b < 6; b++) {
      let x = r() * SIZE
      let y = r() < 0.5 ? -10 : SIZE * r()
      let a = r() * Math.PI * 2
      g.lineWidth = 4 + r() * 5
      for (let k = 0; k < 14; k++) {
        const nx = x + Math.cos(a) * 34
        const ny = y + Math.sin(a) * 34
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(nx, ny)
        g.stroke()
        x = nx
        y = ny
        a += (r() - 0.5) * 0.7
        if (r() < 0.8) {
          for (const side of [-1, 1]) {
            const la = a + side * (0.6 + r() * 0.5)
            const len = 22 + r() * 26
            g.save()
            g.translate(x + Math.cos(la) * len * 0.6, y + Math.sin(la) * len * 0.6)
            g.rotate(la)
            g.beginPath()
            g.ellipse(0, 0, len * 0.65, len * 0.28, 0, 0, Math.PI * 2)
            g.fill()
            g.restore()
          }
        }
      }
    }
    return c
  },
  palm: () => {
    const [c, g] = canvas()
    const r = rng(11)
    g.fillStyle = '#fff'
    g.fillRect(0, 0, SIZE, SIZE)
    g.strokeStyle = '#000'
    g.fillStyle = '#000'
    for (let f = 0; f < 4; f++) {
      const ox = SIZE * (0.1 + r() * 0.8)
      const oy = SIZE * (f % 2 ? 1.05 : -0.05)
      const a0 = (f % 2 ? -Math.PI / 2 : Math.PI / 2) + (r() - 0.5) * 1.2
      const curve = (r() - 0.5) * 0.06
      let x = ox
      let y = oy
      let a = a0
      g.lineWidth = 5
      for (let k = 0; k < 30; k++) {
        const nx = x + Math.cos(a) * 16
        const ny = y + Math.sin(a) * 16
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(nx, ny)
        g.stroke()
        const len = 70 * Math.sin((k / 30) * Math.PI) + 12
        for (const side of [-1, 1]) {
          const la = a + side * 1.1
          g.beginPath()
          g.moveTo(nx, ny)
          g.quadraticCurveTo(nx + Math.cos(la) * len * 0.6, ny + Math.sin(la) * len * 0.6 + 8, nx + Math.cos(la + side * 0.35) * len, ny + Math.sin(la + side * 0.35) * len + 16)
          g.lineWidth = 7
          g.stroke()
        }
        g.lineWidth = 5
        x = nx
        y = ny
        a += curve
      }
    }
    return c
  },
  lattice: () => {
    const [c, g] = canvas()
    g.fillStyle = '#fff'
    g.fillRect(0, 0, SIZE, SIZE)
    g.strokeStyle = '#000'
    g.lineWidth = 16
    for (let i = -SIZE; i < SIZE * 2; i += 74) {
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i + SIZE, SIZE)
      g.stroke()
      g.beginPath()
      g.moveTo(i, SIZE)
      g.lineTo(i + SIZE, 0)
      g.stroke()
    }
    return c
  },
  bokeh: () => {
    const [c, g] = canvas()
    const r = rng(5)
    g.fillStyle = '#000'
    g.fillRect(0, 0, SIZE, SIZE)
    for (let i = 0; i < 46; i++) {
      const x = r() * SIZE
      const y = r() * SIZE
      const rad = 8 + r() * 34
      const gr = g.createRadialGradient(x, y, rad * 0.5, x, y, rad)
      const a = 0.45 + r() * 0.55
      gr.addColorStop(0, `rgba(255,255,255,${a})`)
      gr.addColorStop(0.85, `rgba(255,255,255,${a})`)
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.beginPath()
      g.arc(x, y, rad, 0, Math.PI * 2)
      g.fill()
    }
    return c
  },
  water: () =>
    perPixel((x, y) => {
      const a = Math.sin(x * 9 + Math.sin(y * 7.3) * 1.6) + Math.sin(y * 10.7 + Math.sin(x * 6.1 + 1.2) * 1.8)
      const b = Math.sin((x + y) * 6.4 + Math.sin(x * 11.0) * 0.9) * 0.6
      const v = Math.abs(a + b)
      return 0.08 + Math.pow(Math.max(0, 1 - v / 1.1), 4) * 1.1
    }),
  net: () => {
    const [c, g] = canvas()
    g.fillStyle = '#fff'
    g.fillRect(0, 0, SIZE, SIZE)
    g.strokeStyle = '#000'
    g.lineWidth = 5
    for (let i = 0; i <= SIZE; i += 26) {
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i, SIZE)
      g.moveTo(0, i)
      g.lineTo(SIZE, i)
      g.stroke()
    }
    return c
  },
  stripes: () => {
    const [c, g] = canvas()
    const r = rng(3)
    g.fillStyle = '#000'
    g.fillRect(0, 0, SIZE, SIZE)
    g.save()
    g.translate(SIZE / 2, SIZE / 2)
    g.rotate(-0.5)
    g.fillStyle = '#fff'
    let x = -SIZE
    while (x < SIZE) {
      const w = 10 + r() * 46
      if (r() < 0.6) g.fillRect(x, -SIZE, w, SIZE * 2)
      x += w + 6 + r() * 30
    }
    g.restore()
    return c
  },
  stars: () => {
    const [c, g] = canvas()
    const r = rng(9)
    g.fillStyle = '#000'
    g.fillRect(0, 0, SIZE, SIZE)
    g.fillStyle = '#fff'
    for (let i = 0; i < 34; i++) {
      const x = r() * SIZE
      const y = r() * SIZE
      const R = 6 + r() * 22
      const rot = r() * Math.PI
      g.beginPath()
      for (let k = 0; k < 10; k++) {
        const a = rot + (k * Math.PI) / 5
        const rr = k % 2 ? R * 0.42 : R
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
      }
      g.closePath()
      g.fill()
    }
    return c
  },
  drops: () => {
    const [c, g] = canvas()
    const r = rng(13)
    g.fillStyle = '#d8d8d8'
    g.fillRect(0, 0, SIZE, SIZE)
    for (let i = 0; i < 260; i++) {
      const x = r() * SIZE
      const y = r() * SIZE
      const rad = 2 + Math.pow(r(), 2.2) * 16
      g.fillStyle = 'rgba(0,0,0,0.75)'
      g.beginPath()
      g.ellipse(x, y, rad, rad * 1.15, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#fff'
      g.beginPath()
      g.ellipse(x - rad * 0.15, y + rad * 0.2, rad * 0.55, rad * 0.6, 0, 0, Math.PI * 2)
      g.fill()
    }
    return c
  },
  arabesque: () =>
    perPixel((x, y) => {
      // орнамент із восьмипроменевих зірок у квадратній сітці
      const cell = 4
      const u = ((x + 1) * cell) % 2 - 1
      const v = ((y + 1) * cell) % 2 - 1
      const rr = Math.hypot(u, v)
      const th = Math.atan2(v, u)
      const star = Math.cos(th * 8) * 0.12 + 0.55
      const ring = Math.abs(rr - star) < 0.07 ? 1 : 0
      const petals = Math.abs(Math.sin(th * 4) * rr - 0.3 * Math.cos(rr * 6)) < 0.06 ? 1 : 0
      const frame = Math.min(Math.abs(Math.abs(u) - 1), Math.abs(Math.abs(v) - 1)) < 0.05 ? 1 : 0
      const diag = Math.abs(Math.abs(u) - Math.abs(v)) < 0.04 && rr > star ? 1 : 0
      return Math.max(ring, petals, frame, diag)
    }),
}

export function goboCanvas(id: string): HTMLCanvasElement | null {
  const hit = cache.get(id)
  if (hit) return hit
  const fn = DRAW[id]
  if (!fn) return null
  const c = fn()
  cache.set(id, c)
  return c
}

/** Власний PNG: прозоре і світле — пропускає, непрозоре темне — перекриває. */
export function loadCustomGobo(id: string, url: string): Promise<HTMLCanvasElement> {
  const key = 'custom:' + id
  const hit = cache.get(key)
  if (hit) return Promise.resolve(hit)
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const [c, g] = canvas()
      g.fillStyle = '#fff'
      g.fillRect(0, 0, SIZE, SIZE)
      const k = Math.min(SIZE / img.width, SIZE / img.height)
      const w = img.width * k
      const h = img.height * k
      const [t, tg] = canvas()
      tg.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h)
      const src = tg.getImageData(0, 0, SIZE, SIZE)
      const out = g.getImageData(0, 0, SIZE, SIZE)
      for (let i = 0; i < src.data.length; i += 4) {
        const a = src.data[i + 3] / 255
        const lum = (0.2126 * src.data[i] + 0.7152 * src.data[i + 1] + 0.0722 * src.data[i + 2]) / 255
        const v = (1 - a + a * lum) * 255
        out.data[i] = out.data[i + 1] = out.data[i + 2] = v
      }
      g.putImageData(out, 0, 0)
      void t
      cache.set(key, c)
      resolve(c)
    }
    img.onerror = reject
    img.src = url
  })
}

export function cachedGobo(id: string): HTMLCanvasElement | null {
  return id.startsWith('custom:') ? (cache.get(id) ?? null) : goboCanvas(id)
}

/** Зменшує завантажений PNG до 512 px і повертає data URL для збереження в сетапі. */
export function downscaleImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, SIZE / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/png'))
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      reject(e)
    }
    img.src = url
  })
}

export interface SpotMapSpec {
  gobo: HTMLCanvasElement | null
  rotation: number // °
  scale: number
  blur: number // 0…1
  glass: boolean
  cuts: [number, number, number, number] | null
  cutSoftness: number
}

/**
 * Карта для SpotLight.map: гобо (обертання/масштаб/розфокус/кольорове скло) × шторки або ножі.
 * Проєктується в квадрат конуса спота.
 */
export function composeSpotMap(spec: SpotMapSpec, into?: HTMLCanvasElement) {
  const S = 256
  const c = into ?? document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.save()
  g.filter = 'none'
  if (spec.gobo) {
    g.fillStyle = '#000'
    g.fillRect(0, 0, S, S)
    g.filter = spec.blur > 0.01 ? `blur(${(spec.blur * 9).toFixed(2)}px)` : 'none'
    g.translate(S / 2, S / 2)
    g.rotate((spec.rotation * Math.PI) / 180)
    const k = S * 1.02 * spec.scale
    g.drawImage(spec.gobo, -k / 2, -k / 2, k, k)
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (spec.glass) {
      // «скляне» гобо: вітражні кольорові ділянки
      g.filter = 'blur(6px)'
      g.globalCompositeOperation = 'multiply'
      const r = rng(21)
      for (let i = 0; i < 18; i++) {
        g.fillStyle = `hsl(${Math.floor(r() * 360)},85%,62%)`
        g.beginPath()
        g.arc(r() * S, r() * S, 30 + r() * 60, 0, Math.PI * 2)
        g.fill()
      }
      g.globalCompositeOperation = 'source-over'
    }
  } else {
    g.fillStyle = '#fff'
    g.fillRect(0, 0, S, S)
  }
  if (spec.cuts) {
    g.filter = `blur(${Math.max(0, spec.cutSoftness * 7)}px)`
    g.fillStyle = '#000'
    const [t, b, l, r] = spec.cuts.map((v) => Math.min(1, Math.max(0, v)) * S)
    if (t > 0) g.fillRect(-20, -20, S + 40, t + 20)
    if (b > 0) g.fillRect(-20, S - b, S + 40, b + 20)
    if (l > 0) g.fillRect(-20, -20, l + 20, S + 40)
    if (r > 0) g.fillRect(S - r, -20, r + 20, S + 40)
  }
  g.restore()
  return c
}

export function spotMapTexture(c: HTMLCanvasElement) {
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = true
  return tex
}
