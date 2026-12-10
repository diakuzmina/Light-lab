import { SENSORS, ASPECTS, type AspectId } from '../data/camera'

export function getSensor(id: string) {
  return SENSORS.find((s) => s.id === id) ?? SENSORS[0]
}

export function aspectValue(id: AspectId) {
  const a = ASPECTS.find((x) => x.id === id) ?? ASPECTS[0]
  return a.w / a.h
}

/** Розмір кадру на сенсорі (мм) з урахуванням кропу під співвідношення сторін. */
export function frameSize(sensorId: string, aspect: AspectId) {
  const s = getSensor(sensorId)
  const a = aspectValue(aspect)
  const sa = s.w / s.h
  if (a >= sa) return { w: s.w, h: s.w / a }
  return { w: s.h * a, h: s.h }
}

/** Вертикальний кут огляду в градусах. */
export function verticalFov(sensorId: string, aspect: AspectId, focalMm: number) {
  const f = frameSize(sensorId, aspect)
  return (2 * Math.atan(f.h / (2 * focalMm)) * 180) / Math.PI
}

export function horizontalFov(sensorId: string, aspect: AspectId, focalMm: number) {
  const f = frameSize(sensorId, aspect)
  return (2 * Math.atan(f.w / (2 * focalMm)) * 180) / Math.PI
}

/** Еквівалентна фокусна для повного кадру. */
export function equivFocal(sensorId: string, focalMm: number) {
  const s = getSensor(sensorId)
  const diag = Math.hypot(s.w, s.h)
  return focalMm * (Math.hypot(36, 24) / diag)
}

/**
 * Глибина різкості (м). Коло нерізкості = діагональ сенсора / 1500.
 */
export function depthOfField(sensorId: string, focalMm: number, N: number, distanceM: number) {
  const s = getSensor(sensorId)
  const c = Math.hypot(s.w, s.h) / 1500
  const f = focalMm
  const d = distanceM * 1000
  const H = (f * f) / (N * c) + f
  const near = (d * (H - f)) / (H + d - 2 * f)
  const far = d < H ? (d * (H - f)) / (H - d) : Infinity
  return { near: near / 1000, far: far / 1000, total: (far - near) / 1000, hyperfocal: H / 1000 }
}

/**
 * Фізична експозиція.
 * Рендер працює в лінійних одиницях яскравості (кд/м², ніти). Для калібрування інцидентного
 * експонометра (C = 250) правильна експозиція кладе сіру карту 18% у лінійне 0.18:
 *   k = π · t · ISO / (C · N²)
 */
export const INCIDENT_C = 250

export function exposureScale(N: number, t: number, iso: number) {
  return (Math.PI * t * iso) / (INCIDENT_C * N * N)
}

/** EV100 для поточних налаштувань (довідково). */
export function ev100(N: number, t: number, iso: number) {
  return Math.log2((N * N) / t) - Math.log2(iso / 100)
}

/** Освітленість (лк), за якої налаштування дають «правильну» експозицію. */
export function luxForExposure(N: number, t: number, iso: number) {
  return (INCIDENT_C * N * N) / (t * iso)
}
