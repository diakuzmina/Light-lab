/**
 * Небо як HDR-текстура (half-float): градієнт зеніт → горизонт, сяйво навколо сонця і хмари.
 * Яскравість — справжня, кд/м², як і в решти сцени. Розгортка — під UV звичайної сфери three.js.
 */
import * as THREE from 'three'
import type { SkyState } from '../../lib/sky'

function hash(x: number, y: number) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return h - Math.floor(h)
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = hash(xi, yi)
  const b = hash(xi + 1, yi)
  const c = hash(xi, yi + 1)
  const d = hash(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function fbm(x: number, y: number) {
  let s = 0
  let a = 0.5
  for (let i = 0; i < 5; i++) {
    s += a * vnoise(x, y)
    x = x * 2.03 + 17.1
    y = y * 2.03 + 9.2
    a *= 0.5
  }
  return s / 0.97
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Хмарність за погодою: частка неба під хмарами. */
export function cloudCover(weatherId: string) {
  switch (weatherId) {
    case 'clear':
      return 0.18
    case 'haze':
      return 0.12
    case 'partly':
      return 0.5
    case 'after':
      return 0.6
    default:
      return 1
  }
}

export function makeSkyTexture(s: SkyState, W = 512, H = 256): THREE.DataTexture {
  const data = new Uint16Array(W * H * 4)
  const sun = s.dir
  const clear = s.weather.direct > 0.3
  const cover = cloudCover(s.weather.id)
  const lowSun = s.elev < 15
  // колір хмар: на низькому сонці — теплі, вдень — білі
  const warm = clear ? Math.min(1, s.dusk * 2.2) : 0
  const cloudTint = lowSun && clear ? [1 + (s.sunColor[0] * 1.35 - 1) * 0.8 * warm, 1 + (s.sunColor[1] * 1.15 - 1) * 0.8 * warm, 1 + (s.sunColor[2] * 0.9 - 1) * 0.8 * warm] : [1, 1, 1]
  const grey = [s.zenith[0] * 0.3 + 0.7, s.zenith[1] * 0.3 + 0.7, s.zenith[2] * 0.3 + 0.7]
  const toH = THREE.DataUtils.toHalfFloat
  for (let j = 0; j < H; j++) {
    const v = 1 - (j + 0.5) / H
    const theta = v * Math.PI
    const st = Math.sin(theta)
    const y = Math.cos(theta)
    for (let i = 0; i < W; i++) {
      const phi = ((i + 0.5) / W) * Math.PI * 2
      const x = -Math.cos(phi) * st
      const z = Math.sin(phi) * st
      const t = Math.max(0, y)
      const k = Math.pow(t, 0.45)
      let c0 = s.horizon[0] + (s.zenith[0] - s.horizon[0]) * k
      let c1 = s.horizon[1] + (s.zenith[1] - s.horizon[1]) * k
      let c2 = s.horizon[2] + (s.zenith[2] - s.horizon[2]) * k
      let L: number
      const cosA = Math.max(0, x * sun[0] + y * sun[1] + z * sun[2])
      if (clear) {
        L = s.skyL * (1.6 - 0.9 * k)
        // низьке сонце: широке золоте сяйво над обрієм у бік сонця
        const glow = Math.pow(cosA, 24) * 6 + Math.pow(cosA, 4) * 0.6 + warm * Math.pow(cosA, 2) * Math.pow(1 - t, 2) * 1.4
        c0 += s.sunColor[0] * glow
        c1 += s.sunColor[1] * glow
        c2 += s.sunColor[2] * glow
      } else {
        L = (s.skyL * (1 + 2 * t)) / 2.2
        c0 = grey[0]
        c1 = grey[1]
        c2 = grey[2]
        if (s.dusk > 0) {
          // сонце сідає за хмарами: теплий відсвіт знизу хмар у бік сонця
          const az = Math.pow(Math.max(0, (x * sun[0] + z * sun[2]) / (Math.hypot(sun[0], sun[2]) || 1)), 2)
          const g = s.dusk * az * Math.pow(1 - t, 3) * (s.weather.direct > 0 ? 0.8 : 0.55)
          c0 += (s.sunColor[0] * 1.25 - c0) * g
          c1 += (s.sunColor[1] * 1.1 - c1) * g
          c2 += (s.sunColor[2] - c2) * g
          L *= 1 + g * 1.2
        }
      }
      // хмари: шар на «стелі», проєкція з точки огляду
      if (y > 0.005) {
        const px = (x / (y + 0.09)) * 0.9
        const pz = (z / (y + 0.09)) * 0.9
        const n = fbm(px + 3.7, pz + 1.3)
        const fade = smooth(0.0, 0.18, y)
        if (cover >= 1) {
          // суцільна хмарність: фактура ±25 %
          const f = 0.78 + 0.45 * (n - 0.5) * fade
          L *= f
        } else {
          const d = smooth(1 - cover - 0.12, 1 - cover + 0.18, n) * fade
          if (d > 0) {
            const lit = 1.15 + 0.6 * (n - 0.5) + Math.pow(cosA, 6) * 2.5
            const Lc = s.skyL * 1.35 * lit
            const a = d * 0.92
            c0 = (c0 * L * (1 - a) + cloudTint[0] * Lc * a) / L
            c1 = (c1 * L * (1 - a) + cloudTint[1] * Lc * a) / L
            c2 = (c2 * L * (1 - a) + cloudTint[2] * Lc * a) / L
          }
        }
      }
      if (y < 0) L *= 0.45
      const o = (j * W + i) * 4
      data[o] = toH(Math.min(60000, c0 * L))
      data[o + 1] = toH(Math.min(60000, c1 * L))
      data[o + 2] = toH(Math.min(60000, c2 * L))
      data[o + 3] = toH(1)
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType)
  tex.colorSpace = THREE.LinearSRGBColorSpace
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearFilter
  tex.wrapS = THREE.RepeatWrapping
  tex.needsUpdate = true
  return tex
}
