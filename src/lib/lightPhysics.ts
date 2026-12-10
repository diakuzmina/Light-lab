import type { LightItem } from '../store/scene'

/** Світлова віддача LED COB, лм/Вт (без насадки). */
const LED_EFFICACY = 110
/** Пропускання софтбокса з внутрішнім і зовнішнім дифузором (~1.3 ступеня втрат). */
const SOFTBOX_TRANSMISSION = 0.4

export function softboxFlux(l: LightItem) {
  return l.watts * LED_EFFICACY * (l.power / 100) * SOFTBOX_TRANSMISSION
}

/** Яскравість фронтального дифузора, кд/м² (ламбертівський випромінювач: L = Φ / (π·A)). */
export function softboxLuminance(l: LightItem) {
  const area = l.boxW * l.boxH
  return softboxFlux(l) / (Math.PI * area)
}

/** Освітленість на осі на відстані d від центру прямокутного ламбертівського джерела (наближено, лк). */
export function softboxIlluminance(l: LightItem, d: number) {
  const L = softboxLuminance(l)
  const A = l.boxW * l.boxH
  return (L * A) / (d * d + A / Math.PI)
}

export function softboxLossStops() {
  return Math.log2(1 / SOFTBOX_TRANSMISSION)
}
