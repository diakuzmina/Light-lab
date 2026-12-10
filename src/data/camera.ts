// Сенсори, обʼєктиви, шкали експозиції. 1 юніт сцени = 1 метр, розміри сенсора в мм.

export interface Sensor {
  id: string
  name: string
  w: number // мм
  h: number // мм
  crop: number
}

export const SENSORS: Sensor[] = [
  { id: 'ff', name: 'Повний кадр 36×24', w: 36, h: 24, crop: 1 },
  { id: 'apsc', name: 'APS-C 23.5×15.6 (×1.5)', w: 23.5, h: 15.6, crop: 1.53 },
  { id: 'apsc16', name: 'APS-C 22.3×14.9 (×1.6)', w: 22.3, h: 14.9, crop: 1.61 },
  { id: 'm43', name: 'Micro 4/3 17.3×13 (×2)', w: 17.3, h: 13, crop: 2 },
  { id: 'mf', name: 'Середній формат 44×33', w: 43.8, h: 32.9, crop: 0.79 },
  { id: 'mf54', name: 'Середній формат 54×40', w: 53.4, h: 40, crop: 0.64 },
]

/** Система, під яку зроблено обʼєктив: ff — повнокадровий (ставиться й на кроп), apsc, m43, mf. */
export type LensMount = 'ff' | 'apsc' | 'm43' | 'mf'

export interface Lens {
  id: string
  name: string
  min: number // фокусна, мм
  max: number
  /** найвідкритіша діафрагма (на ширококутному кінці для зумів) */
  maxAperture: number
  /** для зумів зі змінною світлосилою — на теле-кінці */
  maxApertureTele?: number
  /** найзакритіша діафрагма */
  minAperture: number
  mount: LensMount
}

export const LENS_GROUPS: { mount: LensMount; label: string }[] = [
  { mount: 'apsc', label: 'Для кропу APS-C' },
  { mount: 'm43', label: 'Micro 4/3' },
  { mount: 'mf', label: 'Середній формат' },
  { mount: 'ff', label: 'Повнокадрові' },
]

export const LENSES: Lens[] = [
  // ── Повнокадрові фікси
  { id: 'l14', name: '14 мм F2.8', min: 14, max: 14, maxAperture: 2.8, minAperture: 22, mount: 'ff' },
  { id: 'l20', name: '20 мм F1.8', min: 20, max: 20, maxAperture: 1.8, minAperture: 16, mount: 'ff' },
  { id: 'l24', name: '24 мм F1.4', min: 24, max: 24, maxAperture: 1.4, minAperture: 16, mount: 'ff' },
  { id: 'ts24', name: '24 мм F3.5 Tilt-shift', min: 24, max: 24, maxAperture: 3.5, minAperture: 22, mount: 'ff' },
  { id: 'l28', name: '28 мм F1.8', min: 28, max: 28, maxAperture: 1.8, minAperture: 22, mount: 'ff' },
  { id: 'l35', name: '35 мм F1.4', min: 35, max: 35, maxAperture: 1.4, minAperture: 16, mount: 'ff' },
  { id: 'l40', name: '40 мм F2', min: 40, max: 40, maxAperture: 2, minAperture: 22, mount: 'ff' },
  { id: 'l50', name: '50 мм F1.2', min: 50, max: 50, maxAperture: 1.2, minAperture: 16, mount: 'ff' },
  { id: 'l50b', name: '50 мм F1.8', min: 50, max: 50, maxAperture: 1.8, minAperture: 22, mount: 'ff' },
  { id: 'l85', name: '85 мм F1.4', min: 85, max: 85, maxAperture: 1.4, minAperture: 16, mount: 'ff' },
  { id: 'l85b', name: '85 мм F1.8', min: 85, max: 85, maxAperture: 1.8, minAperture: 22, mount: 'ff' },
  { id: 'l100', name: '100 мм F2.8 Macro', min: 100, max: 100, maxAperture: 2.8, minAperture: 32, mount: 'ff' },
  { id: 'l105', name: '105 мм F1.4', min: 105, max: 105, maxAperture: 1.4, minAperture: 16, mount: 'ff' },
  { id: 'l135', name: '135 мм F1.8', min: 135, max: 135, maxAperture: 1.8, minAperture: 22, mount: 'ff' },
  { id: 'l200', name: '200 мм F2', min: 200, max: 200, maxAperture: 2, minAperture: 22, mount: 'ff' },
  // ── Повнокадрові зуми
  { id: 'z1635', name: '16–35 мм F2.8', min: 16, max: 35, maxAperture: 2.8, minAperture: 22, mount: 'ff' },
  { id: 'z2470', name: '24–70 мм F2.8', min: 24, max: 70, maxAperture: 2.8, minAperture: 22, mount: 'ff' },
  { id: 'z28702', name: '28–70 мм F2', min: 28, max: 70, maxAperture: 2, minAperture: 22, mount: 'ff' },
  { id: 'z24105', name: '24–105 мм F4', min: 24, max: 105, maxAperture: 4, minAperture: 22, mount: 'ff' },
  { id: 'z70200', name: '70–200 мм F2.8', min: 70, max: 200, maxAperture: 2.8, minAperture: 22, mount: 'ff' },
  { id: 'z70200f4', name: '70–200 мм F4', min: 70, max: 200, maxAperture: 4, minAperture: 32, mount: 'ff' },
  { id: 'z100400', name: '100–400 мм F4.5–5.6', min: 100, max: 400, maxAperture: 4.5, maxApertureTele: 5.6, minAperture: 32, mount: 'ff' },
  // ── Кроп APS-C
  { id: 'l9', name: '9 мм F2.8', min: 9, max: 9, maxAperture: 2.8, minAperture: 22, mount: 'apsc' },
  { id: 'l16', name: '16 мм F1.4', min: 16, max: 16, maxAperture: 1.4, minAperture: 16, mount: 'apsc' },
  { id: 'l23', name: '23 мм F1.4', min: 23, max: 23, maxAperture: 1.4, minAperture: 16, mount: 'apsc' },
  { id: 'l25', name: '25 мм F1.7', min: 25, max: 25, maxAperture: 1.7, minAperture: 16, mount: 'apsc' },
  { id: 'l33', name: '33 мм F1.4', min: 33, max: 33, maxAperture: 1.4, minAperture: 16, mount: 'apsc' },
  { id: 'l56', name: '56 мм F1.4', min: 56, max: 56, maxAperture: 1.4, minAperture: 16, mount: 'apsc' },
  { id: 'z1018', name: '10–18 мм F4', min: 10, max: 18, maxAperture: 4, minAperture: 22, mount: 'apsc' },
  { id: 'z1855', name: '18–55 мм F3.5–5.6', min: 18, max: 55, maxAperture: 3.5, maxApertureTele: 5.6, minAperture: 22, mount: 'apsc' },
  { id: 'z1655', name: '16–55 мм F2.8', min: 16, max: 55, maxAperture: 2.8, minAperture: 22, mount: 'apsc' },
  { id: 'z50140', name: '50–140 мм F2.8', min: 50, max: 140, maxAperture: 2.8, minAperture: 22, mount: 'apsc' },
  // ── Micro 4/3
  { id: 'm12', name: '12 мм F1.4', min: 12, max: 12, maxAperture: 1.4, minAperture: 16, mount: 'm43' },
  { id: 'm17', name: '17 мм F1.2', min: 17, max: 17, maxAperture: 1.2, minAperture: 16, mount: 'm43' },
  { id: 'm25', name: '25 мм F1.2', min: 25, max: 25, maxAperture: 1.2, minAperture: 16, mount: 'm43' },
  { id: 'm42', name: '42.5 мм F1.2', min: 42.5, max: 42.5, maxAperture: 1.2, minAperture: 16, mount: 'm43' },
  { id: 'm45', name: '45 мм F1.8', min: 45, max: 45, maxAperture: 1.8, minAperture: 22, mount: 'm43' },
  { id: 'm75', name: '75 мм F1.8', min: 75, max: 75, maxAperture: 1.8, minAperture: 22, mount: 'm43' },
  { id: 'mz1240', name: '12–40 мм F2.8', min: 12, max: 40, maxAperture: 2.8, minAperture: 22, mount: 'm43' },
  { id: 'mz40150', name: '40–150 мм F2.8', min: 40, max: 150, maxAperture: 2.8, minAperture: 22, mount: 'm43' },
  // ── Середній формат
  { id: 'f32', name: '32 мм F4', min: 32, max: 32, maxAperture: 4, minAperture: 32, mount: 'mf' },
  { id: 'f45', name: '45 мм F2.8', min: 45, max: 45, maxAperture: 2.8, minAperture: 32, mount: 'mf' },
  { id: 'f63', name: '63 мм F2.8', min: 63, max: 63, maxAperture: 2.8, minAperture: 32, mount: 'mf' },
  { id: 'f80', name: '80 мм F1.9', min: 80, max: 80, maxAperture: 1.9, minAperture: 22, mount: 'mf' },
  { id: 'f110', name: '110 мм F2', min: 110, max: 110, maxAperture: 2, minAperture: 22, mount: 'mf' },
  { id: 'f120', name: '120 мм F4 Macro', min: 120, max: 120, maxAperture: 4, minAperture: 45, mount: 'mf' },
  { id: 'fz3264', name: '32–64 мм F4', min: 32, max: 64, maxAperture: 4, minAperture: 32, mount: 'mf' },
]

export interface BodyPreset {
  id: string
  name: string
  sensorId: string
  /** обʼєктив за замовчуванням при виборі камери */
  lensId: string
  /** Витримка синхронізації спалаху, с */
  sync: number
}

export const BODY_PRESETS: BodyPreset[] = [
  { id: 'generic-ff', name: 'Повний кадр (універсальна)', sensorId: 'ff', lensId: 'l85', sync: 1 / 250 },
  { id: 'generic-apsc', name: 'Кроп-камера APS-C ×1.5', sensorId: 'apsc', lensId: 'l56', sync: 1 / 200 },
  { id: 'generic-apsc16', name: 'Кроп-камера APS-C ×1.6', sensorId: 'apsc16', lensId: 'l56', sync: 1 / 200 },
  { id: 'generic-m43', name: 'Micro 4/3', sensorId: 'm43', lensId: 'm42', sync: 1 / 250 },
  { id: 'generic-mf', name: 'Середній формат 44×33', sensorId: 'mf', lensId: 'f80', sync: 1 / 125 },
  { id: 'generic-mf54', name: 'Середній формат 54×40 (центральний затвор)', sensorId: 'mf54', lensId: 'f80', sync: 1 / 800 },
]

/** старі id камер у збережених сетапах */
const BODY_ALIAS: Record<string, string> = { a6400: 'generic-apsc' }

export function getBody(id: string): BodyPreset {
  const k = BODY_ALIAS[id] ?? id
  return BODY_PRESETS.find((b) => b.id === k) ?? BODY_PRESETS[0]
}

/** Які обʼєктиви ставляться на сенсор: рідні + повнокадрові на кроп. */
export function lensMountsFor(sensorId: string): LensMount[] {
  if (sensorId === 'apsc' || sensorId === 'apsc16') return ['apsc', 'ff']
  if (sensorId === 'm43') return ['m43']
  if (sensorId === 'mf' || sensorId === 'mf54') return ['mf']
  return ['ff']
}

/** Найвідкритіша діафрагма на цій фокусній (зуми зі змінною світлосилою). */
export function lensMaxAperture(l: Lens, focal: number): number {
  if (!l.maxApertureTele || l.max <= l.min) return l.maxAperture
  const t = Math.min(1, Math.max(0, (focal - l.min) / (l.max - l.min)))
  const n = Math.exp(Math.log(l.maxAperture) + (Math.log(l.maxApertureTele) - Math.log(l.maxAperture)) * t)
  return APERTURES.find((a) => a >= n - 0.05) ?? l.maxApertureTele
}

/** Доступні значення діафрагми для обʼєктива на цій фокусній. */
export function lensApertures(l: Lens | undefined, focal: number): number[] {
  if (!l) return APERTURES.filter((a) => a <= 22)
  const lo = lensMaxAperture(l, focal)
  return APERTURES.filter((a) => a >= lo - 1e-6 && a <= l.minAperture + 1e-6)
}

export const ASPECTS = [
  { id: '3:2', w: 3, h: 2 },
  { id: '4:5', w: 4, h: 5 },
  { id: '1:1', w: 1, h: 1 },
  { id: '9:16', w: 9, h: 16 },
  { id: '16:9', w: 16, h: 9 },
  { id: '4:3', w: 4, h: 3 },
] as const

export type AspectId = (typeof ASPECTS)[number]['id']

// Шкали в 1/3 ступеня
export const APERTURES = [0.95, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 1.9, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22, 25, 29, 32, 36, 40, 45]

// секунди
export const SHUTTERS = [
  30, 25, 20, 15, 13, 10, 8, 6, 5, 4, 3.2, 2.5, 2, 1.6, 1.3, 1, 0.8, 0.6, 0.5, 0.4, 0.3,
  1 / 4, 1 / 5, 1 / 6, 1 / 8, 1 / 10, 1 / 13, 1 / 15, 1 / 20, 1 / 25, 1 / 30, 1 / 40, 1 / 50, 1 / 60,
  1 / 80, 1 / 100, 1 / 125, 1 / 160, 1 / 200, 1 / 250, 1 / 320, 1 / 400, 1 / 500, 1 / 640, 1 / 800,
  1 / 1000, 1 / 1250, 1 / 1600, 1 / 2000, 1 / 2500, 1 / 3200, 1 / 4000, 1 / 5000, 1 / 6400, 1 / 8000,
]

export const ISOS = [50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 25600]

export const WB_PRESETS = [
  { id: 'tungsten', name: 'Лампа розжарювання', k: 3200 },
  { id: 'fluo', name: 'Флуоресцент', k: 4000 },
  { id: 'flash', name: 'Спалах', k: 5500 },
  { id: 'daylight', name: 'Денне світло', k: 5600 },
  { id: 'cloudy', name: 'Хмарно', k: 6500 },
  { id: 'shade', name: 'Тінь', k: 7500 },
]

export function formatShutter(t: number): string {
  if (t >= 0.3) return `${+t.toFixed(1)}″`
  return `1/${Math.round(1 / t)}`
}

export function formatAperture(n: number): string {
  return `f/${n % 1 === 0 ? n.toFixed(0) : n < 1 ? String(n) : n.toFixed(1)}`
}

export function syncSpeedFor(bodyId: string) {
  return getBody(bodyId).sync
}
