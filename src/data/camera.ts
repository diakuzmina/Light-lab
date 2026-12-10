// Сенсори, обʼєктиви, шкали експозиції. 1 юніт сцени = 1 метр, розміри сенсора в мм.

export interface Sensor {
  id: string
  name: string
  w: number // мм
  h: number // мм
  crop: number
}

export const SENSORS: Sensor[] = [
  { id: 'ff', name: 'Full Frame 36×24', w: 36, h: 24, crop: 1 },
  { id: 'apsc', name: 'APS-C 23.5×15.6 (×1.5)', w: 23.5, h: 15.6, crop: 1.53 },
  { id: 'm43', name: 'Micro 4/3 17.3×13', w: 17.3, h: 13, crop: 2 },
  { id: 'mf', name: 'Середній формат 44×33', w: 43.8, h: 32.9, crop: 0.79 },
]

export interface Lens {
  id: string
  name: string
  min: number // фокусна, мм
  max: number
  maxAperture: number
  mount: 'any' | 'apsc'
}

export const LENSES: Lens[] = [
  { id: 'l9', name: '9 мм F2.8 (APS-C)', min: 9, max: 9, maxAperture: 2.8, mount: 'apsc' },
  { id: 'l25', name: '25 мм F1.7 (APS-C)', min: 25, max: 25, maxAperture: 1.7, mount: 'apsc' },
  { id: 'l56', name: '56 мм F1.4 (APS-C)', min: 56, max: 56, maxAperture: 1.4, mount: 'apsc' },
  { id: 'l24', name: '24 мм F1.4', min: 24, max: 24, maxAperture: 1.4, mount: 'any' },
  { id: 'l35', name: '35 мм F1.4', min: 35, max: 35, maxAperture: 1.4, mount: 'any' },
  { id: 'l50', name: '50 мм F1.2', min: 50, max: 50, maxAperture: 1.2, mount: 'any' },
  { id: 'l85', name: '85 мм F1.4', min: 85, max: 85, maxAperture: 1.4, mount: 'any' },
  { id: 'l105', name: '105 мм F2.8 Macro', min: 105, max: 105, maxAperture: 2.8, mount: 'any' },
  { id: 'l135', name: '135 мм F1.8', min: 135, max: 135, maxAperture: 1.8, mount: 'any' },
  { id: 'z2470', name: '24–70 мм F2.8', min: 24, max: 70, maxAperture: 2.8, mount: 'any' },
  { id: 'z70200', name: '70–200 мм F2.8', min: 70, max: 200, maxAperture: 2.8, mount: 'any' },
]

export interface BodyPreset {
  id: string
  name: string
  sensorId: string
  lensIds: string[]
  /** Витримка синхронізації спалаху, с */
  sync: number
}

export const BODY_PRESETS: BodyPreset[] = [
  { id: 'generic-ff', name: 'Повний кадр (універсальна)', sensorId: 'ff', lensIds: ['l24', 'l35', 'l50', 'l85', 'l105', 'l135', 'z2470', 'z70200'], sync: 1 / 250 },
  { id: 'a6400', name: 'Sony a6400 (APS-C)', sensorId: 'apsc', lensIds: ['l9', 'l25', 'l56', 'l24', 'l35', 'l50', 'l85', 'z70200'], sync: 1 / 160 },
  { id: 'generic-m43', name: 'Micro 4/3', sensorId: 'm43', lensIds: ['l24', 'l35', 'l50', 'l85', 'z2470'], sync: 1 / 250 },
  { id: 'generic-mf', name: 'Середній формат', sensorId: 'mf', lensIds: ['l50', 'l85', 'l105', 'l135', 'z70200'], sync: 1 / 125 },
]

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
export const APERTURES = [1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22]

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
  return `f/${n % 1 === 0 ? n.toFixed(0) : n.toFixed(1)}`
}

export function syncSpeedFor(bodyId: string) {
  return BODY_PRESETS.find((b) => b.id === bodyId)?.sync ?? 1 / 250
}
