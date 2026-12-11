import { kelvinToLinearRGB } from './color'
import type { Studio } from '../store/scene'

/**
 * Природне світло під відкритим небом: сонце за часом доби, небо, погода.
 * Освітленість у люксах — як у справжнього експонометра.
 */
export type WeatherId = 'clear' | 'haze' | 'partly' | 'after' | 'overcast' | 'heavy' | 'fog' | 'rain' | 'snow'
export type GroundId = 'grass' | 'asphalt' | 'concrete' | 'sand' | 'snow'
export type SceneryId = 'open' | 'park' | 'city'

export interface Weather {
  id: WeatherId
  name: string
  meta: string
  /** частка прямого сонця, що доходить (0 — сонце за хмарами) */
  direct: number
  /** розсіяне світло: множник ясного неба (якщо direct > 0) або частка сумарного світла (хмари) */
  sky: number
  /** колірна температура неба, K */
  skyK: number
  /** туман / серпанок: щільність FogExp2 */
  fog: number
  /** мокрі поверхні */
  wet?: boolean
  precip?: 'rain' | 'snow'
}

export const WEATHER: Weather[] = [
  { id: 'clear', name: 'Ясно', meta: 'Жорстке сонце, синє небо', direct: 1, sky: 1, skyK: 12000, fog: 0 },
  { id: 'haze', name: 'Легкий серпанок', meta: 'Сонце мʼякше, небо світліше', direct: 0.7, sky: 1.5, skyK: 9000, fog: 0.006 },
  { id: 'partly', name: 'Мінлива хмарність', meta: 'Сонце + світлі хмари', direct: 0.85, sky: 1.9, skyK: 8000, fog: 0 },
  { id: 'after', name: 'Після дощу', meta: 'Сонце крізь розриви, мокрий блиск', direct: 0.8, sky: 1.7, skyK: 8500, fog: 0.005, wet: true },
  { id: 'overcast', name: 'Хмарно', meta: 'Небо — величезний софтбокс', direct: 0, sky: 0.32, skyK: 6800, fog: 0.004 },
  { id: 'heavy', name: 'Густі хмари', meta: 'Темно, плоско, холодно', direct: 0, sky: 0.13, skyK: 7200, fog: 0.008 },
  { id: 'fog', name: 'Туман', meta: 'Фон тоне в молоці', direct: 0.08, sky: 0.25, skyK: 7000, fog: 0.09 },
  { id: 'rain', name: 'Дощ', meta: 'Мокрі відблиски, мало світла', direct: 0, sky: 0.1, skyK: 7500, fog: 0.012, wet: true, precip: 'rain' },
  { id: 'snow', name: 'Сніг', meta: 'Сніг відбиває світло знизу', direct: 0, sky: 0.25, skyK: 7000, fog: 0.016, precip: 'snow' },
]
export const getWeather = (id?: string) => WEATHER.find((w) => w.id === id) ?? WEATHER[0]

export const GROUNDS: { id: GroundId; name: string; hex: string; albedo: number }[] = [
  { id: 'grass', name: 'Трава', hex: '#3f5a26', albedo: 0.18 },
  { id: 'asphalt', name: 'Асфальт', hex: '#2e2e2f', albedo: 0.08 },
  { id: 'concrete', name: 'Бетон / плитка', hex: '#8e8a84', albedo: 0.3 },
  { id: 'sand', name: 'Пісок', hex: '#c9b38a', albedo: 0.38 },
  { id: 'snow', name: 'Сніг', hex: '#f1f4f7', albedo: 0.85 },
]
export const getGround = (id?: string) => GROUNDS.find((g) => g.id === id) ?? GROUNDS[0]

export const SCENERY: { id: SceneryId; name: string }[] = [
  { id: 'open', name: 'Відкрите поле' },
  { id: 'park', name: 'Парк, дерева' },
  { id: 'city', name: 'Місто, будинки' },
]

const deg = Math.PI / 180

/** Висота сонця над горизонтом за годиною (літо, середні широти: схід ~5:00, захід ~21:00, полудень ~13:00). */
export function sunElevation(hour: number) {
  return 62 * Math.sin((Math.PI * (hour - 5)) / 16)
}

export interface SkyState {
  /** висота й азимут сонця, ° */
  elev: number
  az: number
  /** напрям НА сонце (одиничний) */
  dir: [number, number, number]
  /** освітленість площадки, перпендикулярної до сонця, лк */
  sunLux: number
  /** розсіяне світло неба на горизонтальну площадку, лк */
  skyLux: number
  sunK: number
  skyK: number
  /** кольори неба (лінійні, нормовані до 1) */
  sunColor: [number, number, number]
  zenith: [number, number, number]
  horizon: [number, number, number]
  /** яскравість неба в зеніті, кд/м² */
  skyL: number
  /** 0…1: наскільки зараз «золота година» (сонце низько) — і для хмарної погоди */
  dusk: number
  ground: [number, number, number]
  groundAlbedo: number
  weather: Weather
}

const norm = (c: [number, number, number]): [number, number, number] => {
  const m = Math.max(c[0], c[1], c[2]) || 1
  return [c[0] / m, c[1] / m, c[2] / m]
}
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const hexLin = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  const f = (v: number) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)]
}

export function skyState(st: Pick<Studio, 'sunTime' | 'sunAz' | 'weather' | 'ground'>): SkyState {
  const w = getWeather(st.weather)
  const g = getGround(st.weather === 'snow' ? 'snow' : st.ground)
  const elev = sunElevation(st.sunTime ?? 17)
  const az = st.sunAz ?? 40
  const e = Math.max(elev, -10) * deg
  const dir: [number, number, number] = [Math.sin(az * deg) * Math.cos(e), Math.sin(e), Math.cos(az * deg) * Math.cos(e)]

  // ясне небо: пряме сонце через атмосферу (повітряна маса за Кастеном)
  let sunN = 0
  if (elev > 0) {
    const am = 1 / (Math.sin(elev * deg) + 0.50572 * Math.pow(elev + 6.07995, -1.6364))
    sunN = 127500 * Math.exp(-0.21 * am)
  }
  // розсіяне світло ясного неба на горизонталь; сутінки до −6°
  const skyClear = elev > 0 ? 900 + 15500 * Math.pow(Math.sin(elev * deg), 0.55) : Math.max(0.3, 900 * Math.pow(Math.max(0, 1 + elev / 6), 2.2))
  const totalClear = sunN * Math.max(0, Math.sin(elev * deg)) + skyClear

  const sunLux = sunN * w.direct
  const skyLux = w.direct > 0 ? skyClear * w.sky : Math.max(0.3, totalClear * w.sky)

  const sunK = elev <= 0 ? 2000 : Math.min(5600, 2000 + 3700 * (1 - Math.exp(-elev / 18)))
  const lowSun = elev < 12 && w.direct > 0
  // золота година під хмарами: сонця не видно, але низ хмар біля обрію теплішає
  const dusk = elev < 15 && elev > -5 ? 1 - Math.max(0, elev) / 15 : 0
  const skyK = lowSun ? w.skyK * (0.7 + 0.3 * Math.max(0, elev) / 12) : w.skyK * (1 - 0.22 * dusk)
  const sunColor = norm(kelvinToLinearRGB(sunK) as [number, number, number])
  const zenith = norm(kelvinToLinearRGB(Math.min(20000, skyK)) as [number, number, number])
  // на низькому сонці горизонт теплий
  const horizon = mix(mix(zenith, [1, 1, 1], 0.55), sunColor, lowSun ? 0.6 : 0.15 + 0.3 * dusk)
  const skyL = (skyLux / Math.PI) * 0.85
  return { elev, az, dir, sunLux, skyLux, sunK, skyK, sunColor, zenith, horizon, skyL, dusk, ground: hexLin(g.hex), groundAlbedo: g.albedo, weather: w }
}

/** Освітленість (лк) на площадку з нормаллю n від неба й відбитого від землі світла. */
export function skyIlluminance(s: SkyState, ny: number) {
  const up = (1 + ny) / 2
  const groundE = (s.sunLux * Math.max(0, Math.sin(s.elev * deg)) + s.skyLux) * s.groundAlbedo
  return s.skyLux * up + groundE * (1 - up)
}
