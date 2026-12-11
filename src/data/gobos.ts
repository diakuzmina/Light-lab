import { getFixture, getModifier } from './fixtures'

export interface GoboDef {
  id: string
  name: string
}

/** Процедурні гобо (малюються на canvas, див. three/gobos.ts). */
export const GOBOS: GoboDef[] = [
  { id: 'window2', name: 'Вікно · 2 шибки' },
  { id: 'window4', name: 'Вікно · 4 шибки' },
  { id: 'window6', name: 'Вікно · 6 шибок' },
  { id: 'blinds', name: 'Жалюзі' },
  { id: 'leaves', name: 'Листя й гілки' },
  { id: 'palm', name: 'Пальмове листя' },
  { id: 'lattice', name: 'Решітка' },
  { id: 'bokeh', name: 'Кола / бокех' },
  { id: 'water', name: 'Хвилі води' },
  { id: 'net', name: 'Сітка' },
  { id: 'stripes', name: 'Абстрактні смуги' },
  { id: 'stars', name: 'Зірки' },
  { id: 'drops', name: 'Скло з краплями' },
  { id: 'arabesque', name: 'Арабеск' },
  { id: 'heart', name: 'Серце' },
  { id: 'circle', name: 'Коло' },
  { id: 'burst', name: 'Промені' },
  { id: 'bars', name: 'Вертикальні смуги' },
]

export interface GoboConf {
  /** id процедурного гобо або 'custom:<id>' */
  id: string | null
  rotation: number
  scale: number
  /** різкість проєкції 0…1 */
  focus: number
  /** кольорове скло (glass gobo) */
  glass: boolean
  /** анімоване обертання, °/с (превʼю) */
  spin: number
}

export const defaultGobo = (): GoboConf => ({ id: null, rotation: 0, scale: 1, focus: 0.85, glass: false, spin: 0 })

export interface CustomGobo {
  id: string
  name: string
  url: string
}

/**
 * Гобо — диск із візерунком у гобо-тримачі проєкційної оптики (оптичний спот / профільний прожектор).
 * Лінза Френеля, рефлектор чи софтбокс сфокусувати візерунок не можуть, тож гобо в них не ставиться.
 * Прилад має бути з байонетом під оптичну насадку: моноблоки, генераторні голови, COB.
 */
export function goboCapable(_fixtureId: string, modifierId: string) {
  return getModifier(modifierId).kind === 'optical'
}

/** Пояснення, чому гобо недоступне на цьому приладі. */
export function goboHint(fixtureId: string) {
  const fx = getFixture(fixtureId)
  if (fx.mount === 'bowens') return 'Гобо вставляють у тримач оптичного спота (проєкційної насадки). Поставити його замість поточної насадки?'
  if (fx.head === 'fresnel' || fx.head === 'hmi') return 'Френель не проєктує гобо: лінза дає розмиту пляму. Для візерунка потрібен оптичний спот — на моноблок або COB.'
  return 'Цей прилад не приймає проєкційну оптику. Візьми моноблок або COB з оптичним спотом.'
}
