/** Реквізит і спецефекти (дзеркала, склянка з водою). Розміри в метрах. */
export type PropType =
  | 'chair'
  | 'stool'
  | 'barstool'
  | 'cube'
  | 'applebox'
  | 'stairs'
  | 'paper'
  | 'table'
  | 'flowers'
  | 'bottle'
  | 'liquid'
  | 'mirror-rect'
  | 'mirror-round'
  | 'glass-water'

export interface PropDef {
  id: PropType
  name: string
  group: 'Реквізит' | 'Предметка' | 'Дзеркала й ефекти'
  meta: string
  /** висота сидіння / верхньої площини, м */
  seat?: number
  color: string
  /** типова висота центру (для дзеркал) */
  y?: number
  mirror?: boolean
}

export const PROPS: PropDef[] = [
  { id: 'chair', name: 'Стілець', group: 'Реквізит', meta: 'Сидіння 45 см', seat: 0.45, color: '#2b2622' },
  { id: 'stool', name: 'Табурет', group: 'Реквізит', meta: 'Ø35 · 45 см', seat: 0.45, color: '#2a2a2c' },
  { id: 'barstool', name: 'Барний табурет', group: 'Реквізит', meta: '75 см', seat: 0.75, color: '#1d1d1f' },
  { id: 'cube', name: 'Куб', group: 'Реквізит', meta: '45×45×45 см', seat: 0.45, color: '#e9e7e2' },
  { id: 'applebox', name: 'Apple box', group: 'Реквізит', meta: '50×30×20 см', seat: 0.2, color: '#a07a52' },
  { id: 'stairs', name: 'Сходи (3 сходинки)', group: 'Реквізит', meta: '90×75×60 см', seat: 0.6, color: '#e9e7e2' },
  { id: 'paper', name: 'Паперовий фон 2.72 м', group: 'Реквізит', meta: 'На стійках, з викотом', color: '#e9e7e2' },
  { id: 'table', name: 'Стіл', group: 'Предметка', meta: '120×70 · 75 см', seat: 0.75, color: '#d9d5cd' },
  { id: 'flowers', name: 'Квіти у вазі', group: 'Предметка', meta: 'Ваза 30 см', color: '#c9c3b8' },
  { id: 'bottle', name: 'Пляшка (скло)', group: 'Предметка', meta: '0.75 л', color: '#2f5a36' },
  { id: 'liquid', name: 'Рідке дзеркало', group: 'Дзеркала й ефекти', meta: 'Гнучкий лист 100×70', color: '#d6d8dc', y: 1.0, mirror: true },
  { id: 'mirror-rect', name: 'Дзеркало пласке', group: 'Дзеркала й ефекти', meta: '60×90 см', color: '#d6d8dc', y: 1.2, mirror: true },
  { id: 'mirror-round', name: 'Дзеркало кругле', group: 'Дзеркала й ефекти', meta: 'Ø60 см', color: '#d6d8dc', y: 1.3, mirror: true },
  { id: 'glass-water', name: 'Склянка з водою', group: 'Дзеркала й ефекти', meta: 'Каустичні бліки', color: '#ffffff' },
]

export function getProp(id: string): PropDef {
  return PROPS.find((p) => p.id === id) ?? PROPS[0]
}

export interface MirrorConf {
  w: number
  h: number
  /** вигин по горизонталі: −1 (увігнуте) … +1 (опукле) */
  bend: number
  /** хвиля: амплітуда 0…1 */
  wave: number
  /** частота хвилі */
  waveFreq: number
  /** «зімʼятість» 0…1 */
  crumple: number
  /** яскравість відбиття 0.3…1 */
  reflect: number
  /** рух плівки (анімація) */
  animate: boolean
}

export function defaultMirror(type: PropType): MirrorConf {
  if (type === 'liquid') return { w: 1, h: 0.7, bend: 0.35, wave: 0.35, waveFreq: 3, crumple: 0.25, reflect: 0.9, animate: true }
  if (type === 'mirror-round') return { w: 0.6, h: 0.6, bend: 0, wave: 0, waveFreq: 2, crumple: 0, reflect: 0.92, animate: false }
  return { w: 0.6, h: 0.9, bend: 0, wave: 0, waveFreq: 2, crumple: 0, reflect: 0.92, animate: false }
}

/** Наскільки поверхня розсіює відбитий промінь (0 — пласке дзеркало). */
export function mirrorSpread(m: MirrorConf) {
  return Math.min(1, Math.abs(m.bend) * 0.6 + m.wave * 0.7 + m.crumple * 0.9)
}
