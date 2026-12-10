import { kelvinToLinearRGB, hexToLinear } from '../lib/color'

/**
 * Фільтри на приладі: корекційні (CTO/CTB/зелений), ND, кольорові гелі, дифузія.
 * Назви узагальнені (без каталожних номерів виробників).
 */
export type FilterKind = 'cto' | 'ctb' | 'green' | 'nd' | 'gel' | 'diff'

export interface FilterDef {
  id: string
  name: string
  kind: FilterKind
  /** колір свотча (sRGB) */
  hex: string
  /** зсув колірної температури, майреди (+ теплішає) */
  mired?: number
  /** + зелений / − пурпурний (мінус-грін) */
  green?: number
  /** втрати, ступені (для корекційних і дифузії) */
  loss?: number
  /** дифузія: наскільки розширює промінь і збільшує джерело (0…1) */
  spread?: number
}

export interface FilterRef {
  id: string
  /** для власного гелю */
  hex?: string
}

const CORRECTION: FilterDef[] = [
  { id: 'cto-14', name: 'CTO 1/4', kind: 'cto', hex: '#f7dcc0', mired: 42, loss: 0.2 },
  { id: 'cto-12', name: 'CTO 1/2', kind: 'cto', hex: '#f5c79a', mired: 81, loss: 0.4 },
  { id: 'cto-1', name: 'CTO full', kind: 'cto', hex: '#f0a868', mired: 159, loss: 0.7 },
  { id: 'ctb-14', name: 'CTB 1/4', kind: 'ctb', hex: '#d6e2f5', mired: -30, loss: 0.4 },
  { id: 'ctb-12', name: 'CTB 1/2', kind: 'ctb', hex: '#b8cdef', mired: -68, loss: 0.8 },
  { id: 'ctb-1', name: 'CTB full', kind: 'ctb', hex: '#8fb0e6', mired: -131, loss: 1.4 },
  { id: 'plusgreen', name: 'Plus green', kind: 'green', hex: '#cfe8b5', green: 1, loss: 0.4 },
  { id: 'minusgreen', name: 'Minus green', kind: 'green', hex: '#ecc4e2', green: -1, loss: 0.5 },
]

const ND: FilterDef[] = [
  { id: 'nd3', name: 'ND 0.3', kind: 'nd', hex: '#9a9a9a', loss: 1 },
  { id: 'nd6', name: 'ND 0.6', kind: 'nd', hex: '#6e6e6e', loss: 2 },
  { id: 'nd9', name: 'ND 0.9', kind: 'nd', hex: '#474747', loss: 3 },
]

const DIFFUSION: FilterDef[] = [
  { id: 'diff-14', name: 'Дифузія 1/4', kind: 'diff', hex: '#ecebe6', loss: 0.3, spread: 0.18 },
  { id: 'diff-12', name: 'Дифузія 1/2', kind: 'diff', hex: '#e3e2dc', loss: 0.5, spread: 0.32 },
  { id: 'diff-1', name: 'Дифузія full', kind: 'diff', hex: '#d8d7d0', loss: 1, spread: 0.6 },
  { id: 'opal', name: 'Опал', kind: 'diff', hex: '#f0eee5', loss: 0.6, spread: 0.4 },
]

/** Бібліотека кольорових гелів (≈40). Колір пропускання задано свотчем: чим темніший, тим більші втрати. */
const GEL_LIST: [string, string, string][] = [
  ['gel-red', 'Червоний', '#d4101e'],
  ['gel-deepred', 'Глибокий червоний', '#9a0610'],
  ['gel-scarlet', 'Скарлет', '#e8302a'],
  ['gel-fire', 'Вогняний', '#ff4a1a'],
  ['gel-orange', 'Помаранчевий', '#ff7a14'],
  ['gel-amber', 'Бурштин', '#ffa22a'],
  ['gel-deepamber', 'Глибокий бурштин', '#f07a10'],
  ['gel-straw', 'Солома', '#ffd78a'],
  ['gel-yellow', 'Жовтий', '#ffe11a'],
  ['gel-lemon', 'Лимонний', '#f2f25a'],
  ['gel-lime', 'Лайм', '#b8ec2a'],
  ['gel-green', 'Зелений', '#22b83a'],
  ['gel-deepgreen', 'Глибокий зелений', '#0a7a28'],
  ['gel-moss', 'Мох', '#7a9a3a'],
  ['gel-mint', 'Мʼята', '#8ef0c0'],
  ['gel-teal', 'Бірюза', '#12c4b4'],
  ['gel-cyan', 'Ціан', '#20d0f0'],
  ['gel-steel', 'Сталевий синій', '#7aa8d8'],
  ['gel-moonlight', 'Moonlight синій', '#5f8fe8'],
  ['gel-skyblue', 'Небесний', '#4ab0ff'],
  ['gel-blue', 'Синій', '#1a50f0'],
  ['gel-deepblue', 'Глибокий синій', '#0a1eb0'],
  ['gel-congo', 'Індиго', '#3010a0'],
  ['gel-violet', 'Фіолетовий', '#6a20d8'],
  ['gel-lavender', 'Лаванда', '#b08af0'],
  ['gel-purple', 'Пурпур', '#a010c0'],
  ['gel-magenta', 'Маджента', '#e010b0'],
  ['gel-pink', 'Рожевий', '#ff5ab4'],
  ['gel-hotpink', 'Гарячий рожевий', '#ff1a8a'],
  ['gel-rose', 'Троянда', '#f08aa8'],
  ['gel-salmon', 'Лосось', '#ff8a70'],
  ['gel-peach', 'Персик', '#ffb890'],
  ['gel-bastard', 'Теплий рожевий', '#ffc8b0'],
  ['gel-chocolate', 'Шоколад', '#b07a50'],
  ['gel-sepia', 'Сепія', '#c89a68'],
  ['gel-gold', 'Золотий', '#ffbe3a'],
  ['gel-urban', 'Urban Sodium', '#ff9a40'],
  ['gel-fluo', 'Флуоресцентний', '#d8f0c8'],
  ['gel-uv', 'Ультрафіолет', '#4a10c8'],
  ['gel-cool', 'Холодний білий', '#dbe8ff'],
]

const GELS: FilterDef[] = GEL_LIST.map(([id, name, hex]) => ({ id, name, kind: 'gel', hex }))
export const CUSTOM_GEL_ID = 'gel-custom'

export const FILTERS: FilterDef[] = [...CORRECTION, ...ND, ...GELS, ...DIFFUSION]

export const FILTER_GROUPS: { label: string; kinds: FilterKind[] }[] = [
  { label: 'Корекційні', kinds: ['cto', 'ctb', 'green'] },
  { label: 'Нейтральні ND', kinds: ['nd'] },
  { label: 'Кольорові гелі', kinds: ['gel'] },
  { label: 'Дифузія', kinds: ['diff'] },
]

export function getFilter(id: string): FilterDef {
  if (id === CUSTOM_GEL_ID) return { id, name: 'Свій гель', kind: 'gel', hex: '#ff3366' }
  return FILTERS.find((f) => f.id === id) ?? FILTERS[0]
}

const lum = (c: [number, number, number]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

/** Пропускання одного фільтра по каналах (лінійне RGB) для джерела з температурою cct. */
export function filterTransmission(ref: FilterRef, cct: number): [number, number, number] {
  const f = getFilter(ref.id)
  let t: [number, number, number]
  if (f.kind === 'gel') {
    t = hexToLinear(ref.hex ?? f.hex)
  } else if (f.mired) {
    const k2 = 1e6 / Math.max(60, 1e6 / cct + f.mired)
    const a = kelvinToLinearRGB(cct)
    const b = kelvinToLinearRGB(Math.min(20000, Math.max(1500, k2)))
    t = [b[0] / a[0], b[1] / a[1], b[2] / a[2]]
  } else if (f.green) {
    t = f.green > 0 ? [0.72, 1, 0.72] : [1, 0.7, 1]
  } else {
    t = [1, 1, 1]
  }
  if (f.loss != null && f.kind !== 'gel') {
    // нормуємо так, щоб яскравість (Y) відповідала заявленим втратам
    const y = lum(t) || 1
    const k = Math.pow(2, -f.loss) / y
    t = [t[0] * k, t[1] * k, t[2] * k]
  }
  return [Math.min(1, t[0]), Math.min(1, t[1]), Math.min(1, t[2])]
}

export interface FilterStack {
  /** множник кольору (лінійний) */
  color: [number, number, number]
  /** сумарні втрати за яскравістю, ступені */
  lossStops: number
  /** сумарна дифузія 0…1 */
  spread: number
}

/** Кілька фільтрів поспіль: пропускання перемножуються, дифузія накопичується. */
export function combineFilters(refs: FilterRef[] | undefined, cct: number): FilterStack {
  let color: [number, number, number] = [1, 1, 1]
  let clear = 1
  for (const r of refs ?? []) {
    const t = filterTransmission(r, cct)
    color = [color[0] * t[0], color[1] * t[1], color[2] * t[2]]
    const f = getFilter(r.id)
    if (f.spread) clear *= 1 - f.spread
  }
  const y = Math.max(1e-4, lum(color))
  return { color, lossStops: Math.log2(1 / y), spread: 1 - clear }
}
