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

/** Гобо працює лише в оптичній проєкційній насадці або у френелі / споті. */
export function goboCapable(fixtureId: string, modifierId: string) {
  const fx = getFixture(fixtureId)
  const mod = getModifier(modifierId)
  if (mod.kind === 'optical' || mod.kind === 'fresnel') return true
  return mod.kind === 'bare' && (fx.head === 'fresnel' || fx.head === 'hmi')
}
