/**
 * Каталог обладнання. Назви узагальнені, без торгових марок.
 * Розміри — метри, кути — повний кут променя в градусах.
 */

export type FixtureCategory = 'impulse' | 'continuous'
export type HeadType = 'mono' | 'pack' | 'battery' | 'speedlight' | 'ringflash' | 'cob' | 'panel' | 'tube' | 'fresnel' | 'hmi' | 'ringlamp' | 'bulb' | 'neon' | 'wand'
export type Mount = 'bowens' | 'speed' | 'ring' | 'panel' | 'tube' | 'fresnel' | 'practical' | 'wand'

export interface Fixture {
  id: string
  name: string
  short: string
  category: FixtureCategory
  head: HeadType
  mount: Mount
  /** Імпульс: енергія, Дж (Вт·с) на повній потужності */
  energy?: number
  /** Постійне: споживана потужність, Вт */
  watts?: number
  /** лм/Вт (постійне) або лм·с/Дж (імпульс) — світловий вихід «голої» лампи */
  efficacy: number
  /** Колірна температура: фіксована або діапазон бі-колор */
  cct: number | [number, number]
  rgb?: boolean
  /** t0.5 на повній потужності, с */
  flashDuration?: number
  /** Довжина (трубки, неон), м */
  length?: number
  /** Кут «голого» приладу без насадки */
  bareBeam: number
  /** Розмір власного випромінювача (для мʼякості без насадки), м */
  bareSize: number
  defaultModifier: string
  defaultStand: StandType
  /** Розмір світної площини панелі (ширина × висота), м. Без нього — 30×30 см */
  panelSize?: [number, number]
  /** Масштаб корпусу (френелі й HMI різної потужності) */
  headScale?: number
}

export const FIXTURES: Fixture[] = [
  // ── Імпульсні
  { id: 'mono200', name: 'Моноблок 200 Дж', short: 'Моно 200', category: 'impulse', head: 'mono', mount: 'bowens', energy: 200, efficacy: 12, cct: 5600, flashDuration: 1 / 1500, bareBeam: 170, bareSize: 0.03, defaultModifier: 'refl-std', defaultStand: 'air28' },
  { id: 'mono400', name: 'Моноблок 400 Дж', short: 'Моно 400', category: 'impulse', head: 'mono', mount: 'bowens', energy: 400, efficacy: 12, cct: 5600, flashDuration: 1 / 1100, bareBeam: 170, bareSize: 0.03, defaultModifier: 'sb-90', defaultStand: 'air28' },
  { id: 'mono600', name: 'Моноблок 600 Дж', short: 'Моно 600', category: 'impulse', head: 'mono', mount: 'bowens', energy: 600, efficacy: 12, cct: 5600, flashDuration: 1 / 900, bareBeam: 170, bareSize: 0.03, defaultModifier: 'octa-120', defaultStand: 'air28' },
  { id: 'mono1200', name: 'Моноблок 1200 Дж', short: 'Моно 1200', category: 'impulse', head: 'mono', mount: 'bowens', energy: 1200, efficacy: 12, cct: 5600, flashDuration: 1 / 700, bareBeam: 170, bareSize: 0.035, defaultModifier: 'para-150', defaultStand: 'cstand' },
  { id: 'pack2400', name: 'Генератор 2400 Дж + голова', short: 'Генератор', category: 'impulse', head: 'pack', mount: 'bowens', energy: 2400, efficacy: 13, cct: 5500, flashDuration: 1 / 2500, bareBeam: 170, bareSize: 0.035, defaultModifier: 'refl-magnum', defaultStand: 'air38' },
  { id: 'battery500', name: 'Портативний моноблок 500 Дж (АКБ)', short: 'АКБ 500', category: 'impulse', head: 'battery', mount: 'bowens', energy: 500, efficacy: 12, cct: 5600, flashDuration: 1 / 1600, bareBeam: 170, bareSize: 0.03, defaultModifier: 'beauty-56w', defaultStand: 'air28' },
  { id: 'speed', name: 'Спалах-спідлайт', short: 'Спідлайт', category: 'impulse', head: 'speedlight', mount: 'speed', energy: 76, efficacy: 14, cct: 5600, flashDuration: 1 / 1000, bareBeam: 60, bareSize: 0.06, defaultModifier: 'bare', defaultStand: 'air20' },
  { id: 'ringflash', name: 'Кільцевий спалах', short: 'Кільц. спалах', category: 'impulse', head: 'ringflash', mount: 'ring', energy: 400, efficacy: 11, cct: 5600, flashDuration: 1 / 1200, bareBeam: 90, bareSize: 0.3, defaultModifier: 'bare', defaultStand: 'air20', headScale: 0.65 },
  // ── Постійні
  { id: 'cob60', name: 'LED COB 60 Вт', short: 'COB 60', category: 'continuous', head: 'cob', mount: 'bowens', watts: 60, efficacy: 100, cct: [2700, 6500], bareBeam: 120, bareSize: 0.02, defaultModifier: 'refl-std', defaultStand: 'air20' },
  { id: 'cob150', name: 'LED COB 150 Вт бі-колор', short: 'COB 150', category: 'continuous', head: 'cob', mount: 'bowens', watts: 150, efficacy: 95, cct: [2700, 6500], bareBeam: 120, bareSize: 0.025, defaultModifier: 'refl-std', defaultStand: 'air20' },
  { id: 'cob300', name: 'LED COB 300 Вт', short: 'COB 300', category: 'continuous', head: 'cob', mount: 'bowens', watts: 300, efficacy: 100, cct: 5600, bareBeam: 120, bareSize: 0.03, defaultModifier: 'sb-90', defaultStand: 'air28' },
  { id: 'cob600', name: 'LED COB 600 Вт', short: 'COB 600', category: 'continuous', head: 'cob', mount: 'bowens', watts: 600, efficacy: 100, cct: [2700, 6500], bareBeam: 120, bareSize: 0.04, defaultModifier: 'octa-150', defaultStand: 'cstand' },
  { id: 'cob1200', name: 'LED COB 1200 Вт', short: 'COB 1200', category: 'continuous', head: 'cob', mount: 'bowens', watts: 1200, efficacy: 105, cct: 5600, bareBeam: 120, bareSize: 0.05, defaultModifier: 'para-150', defaultStand: 'cstand', headScale: 1.25 },
  { id: 'cob-rgb', name: 'LED COB RGB 300 Вт', short: 'COB RGB', category: 'continuous', head: 'cob', mount: 'bowens', watts: 300, efficacy: 70, cct: [2000, 10000], rgb: true, bareBeam: 120, bareSize: 0.03, defaultModifier: 'sb-90', defaultStand: 'air28' },
  { id: 'par-led', name: 'LED PAR RGB 200 Вт, вузький промінь', short: 'PAR', category: 'continuous', head: 'cob', mount: 'practical', watts: 200, efficacy: 60, cct: [2700, 10000], rgb: true, bareBeam: 25, bareSize: 0.18, defaultModifier: 'bare', defaultStand: 'floor' },
  { id: 'wand25', name: 'Портативний LED-ліхтар-проєктор 25 Вт (АКБ, гобо)', short: 'Ліхтар-проєктор', category: 'continuous', head: 'wand', mount: 'wand', watts: 25, efficacy: 90, cct: [2700, 6500], bareBeam: 45, bareSize: 0.035, defaultModifier: 'wand-lens', defaultStand: 'air20' },
  { id: 'panel-pocket', name: 'Кишенькова LED-панель 10×15', short: 'Міні-панель', category: 'continuous', head: 'panel', mount: 'panel', watts: 12, efficacy: 80, cct: [2500, 8500], rgb: true, bareBeam: 110, bareSize: 0.12, defaultModifier: 'bare', defaultStand: 'clamp', panelSize: [0.1, 0.15] },
  { id: 'panel', name: 'LED-панель бі-колор 30×30', short: 'Панель', category: 'continuous', head: 'panel', mount: 'panel', watts: 100, efficacy: 85, cct: [3200, 5600], bareBeam: 110, bareSize: 0.3, defaultModifier: 'panel-diff', defaultStand: 'air20' },
  { id: 'panel-60', name: 'LED-панель бі-колор 60×60', short: 'Панель 60', category: 'continuous', head: 'panel', mount: 'panel', watts: 200, efficacy: 85, cct: [3200, 5600], bareBeam: 110, bareSize: 0.6, defaultModifier: 'panel-diff', defaultStand: 'air28', panelSize: [0.6, 0.6] },
  { id: 'panel-30x120', name: 'LED-панель 30×120 (кіно-лайт)', short: 'Панель 30×120', category: 'continuous', head: 'panel', mount: 'panel', watts: 150, efficacy: 85, cct: [2700, 6500], bareBeam: 110, bareSize: 0.3, defaultModifier: 'panel-diff', defaultStand: 'air28', panelSize: [0.3, 1.2] },
  { id: 'mat-60x120', name: 'Гнучка LED-матриця 60×120', short: 'Матриця', category: 'continuous', head: 'panel', mount: 'panel', watts: 300, efficacy: 80, cct: [2700, 6500], rgb: true, bareBeam: 120, bareSize: 0.6, defaultModifier: 'panel-diff', defaultStand: 'cstand', panelSize: [0.6, 1.2] },
  { id: 'panel-120', name: 'LED-матриця 120×120', short: 'Матриця 1.2', category: 'continuous', head: 'panel', mount: 'panel', watts: 600, efficacy: 85, cct: [2700, 6500], bareBeam: 120, bareSize: 1.2, defaultModifier: 'panel-diff', defaultStand: 'cstand', panelSize: [1.2, 1.2] },
  { id: 'tube30', name: 'RGB-трубка 30 см', short: 'Трубка 30', category: 'continuous', head: 'tube', mount: 'tube', watts: 9, efficacy: 75, cct: [2700, 10000], rgb: true, length: 0.3, bareBeam: 170, bareSize: 0.025, defaultModifier: 'bare', defaultStand: 'clamp' },
  { id: 'tube60', name: 'RGB-трубка 60 см', short: 'Трубка 60', category: 'continuous', head: 'tube', mount: 'tube', watts: 18, efficacy: 75, cct: [2700, 10000], rgb: true, length: 0.6, bareBeam: 170, bareSize: 0.03, defaultModifier: 'bare', defaultStand: 'air20' },
  { id: 'tube120', name: 'RGB-трубка 120 см', short: 'Трубка 120', category: 'continuous', head: 'tube', mount: 'tube', watts: 36, efficacy: 75, cct: [2700, 10000], rgb: true, length: 1.2, bareBeam: 170, bareSize: 0.03, defaultModifier: 'bare', defaultStand: 'air20' },
  { id: 'tube240', name: 'RGB-трубка 240 см', short: 'Трубка 240', category: 'continuous', head: 'tube', mount: 'tube', watts: 72, efficacy: 75, cct: [2700, 10000], rgb: true, length: 2.4, bareBeam: 170, bareSize: 0.035, defaultModifier: 'bare', defaultStand: 'floor' },
  { id: 'fresnel-w150', name: 'Міні-френель вольфрам 150 Вт', short: 'Френель 150', category: 'continuous', head: 'fresnel', mount: 'fresnel', watts: 150, efficacy: 19, cct: 3200, bareBeam: 40, bareSize: 0.06, defaultModifier: 'fresnel-lens', defaultStand: 'air20', headScale: 0.55 },
  { id: 'fresnel-w', name: 'Френель вольфрам 650 Вт', short: 'Френель 3200K', category: 'continuous', head: 'fresnel', mount: 'fresnel', watts: 650, efficacy: 19, cct: 3200, bareBeam: 40, bareSize: 0.15, defaultModifier: 'fresnel-lens', defaultStand: 'air28' },
  { id: 'fresnel-w1000', name: 'Френель вольфрам 1 кВт', short: 'Френель 1K', category: 'continuous', head: 'fresnel', mount: 'fresnel', watts: 1000, efficacy: 19, cct: 3200, bareBeam: 40, bareSize: 0.18, defaultModifier: 'fresnel-lens', defaultStand: 'air28', headScale: 1.15 },
  { id: 'fresnel-w2000', name: 'Френель вольфрам 2 кВт', short: 'Френель 2K', category: 'continuous', head: 'fresnel', mount: 'fresnel', watts: 2000, efficacy: 20, cct: 3200, bareBeam: 40, bareSize: 0.22, defaultModifier: 'fresnel-lens', defaultStand: 'cstand', headScale: 1.4 },
  { id: 'fresnel-led60', name: 'Міні-френель LED 60 Вт', short: 'Френель LED 60', category: 'continuous', head: 'fresnel', mount: 'fresnel', watts: 60, efficacy: 85, cct: [2700, 6500], bareBeam: 40, bareSize: 0.06, defaultModifier: 'fresnel-lens', defaultStand: 'air20', headScale: 0.55 },
  { id: 'fresnel-led', name: 'Френель LED 200 Вт', short: 'Френель LED', category: 'continuous', head: 'fresnel', mount: 'fresnel', watts: 200, efficacy: 85, cct: [2700, 6500], bareBeam: 40, bareSize: 0.15, defaultModifier: 'fresnel-lens', defaultStand: 'air28' },
  { id: 'fresnel-led600', name: 'Френель LED 600 Вт', short: 'Френель LED 600', category: 'continuous', head: 'fresnel', mount: 'fresnel', watts: 600, efficacy: 90, cct: [2700, 6500], bareBeam: 40, bareSize: 0.2, defaultModifier: 'fresnel-lens', defaultStand: 'air38', headScale: 1.25 },
  { id: 'hmi575', name: 'HMI 575 Вт', short: 'HMI 575', category: 'continuous', head: 'hmi', mount: 'fresnel', watts: 575, efficacy: 85, cct: 5600, bareBeam: 40, bareSize: 0.15, defaultModifier: 'fresnel-lens', defaultStand: 'air28', headScale: 0.8 },
  { id: 'hmi', name: 'HMI 1200 Вт', short: 'HMI 1.2', category: 'continuous', head: 'hmi', mount: 'fresnel', watts: 1200, efficacy: 90, cct: 5600, bareBeam: 40, bareSize: 0.2, defaultModifier: 'fresnel-lens', defaultStand: 'air38' },
  { id: 'hmi4000', name: 'HMI 4 кВт', short: 'HMI 4K', category: 'continuous', head: 'hmi', mount: 'fresnel', watts: 4000, efficacy: 95, cct: 5600, bareBeam: 40, bareSize: 0.3, defaultModifier: 'fresnel-lens', defaultStand: 'cstand', headScale: 1.35 },
  { id: 'ringlamp', name: 'Кільцева лампа 46 см', short: 'Кільц. лампа', category: 'continuous', head: 'ringlamp', mount: 'ring', watts: 55, efficacy: 85, cct: [3200, 5600], bareBeam: 110, bareSize: 0.46, defaultModifier: 'bare', defaultStand: 'air20' },
  { id: 'bulb', name: 'Практичне світло: лампочка', short: 'Лампочка', category: 'continuous', head: 'bulb', mount: 'practical', watts: 60, efficacy: 13.5, cct: 2700, bareBeam: 360, bareSize: 0.06, defaultModifier: 'bare', defaultStand: 'cable' },
  { id: 'neon', name: 'Практичне світло: неонова смуга 1 м', short: 'Неон', category: 'continuous', head: 'neon', mount: 'practical', watts: 12, efficacy: 40, cct: [2700, 10000], rgb: true, length: 1, bareBeam: 170, bareSize: 0.02, defaultModifier: 'bare', defaultStand: 'floor' },
  { id: 'neon2', name: 'Практичне світло: неонова смуга 2 м', short: 'Неон 2 м', category: 'continuous', head: 'neon', mount: 'practical', watts: 24, efficacy: 40, cct: [2700, 10000], rgb: true, length: 2, bareBeam: 170, bareSize: 0.02, defaultModifier: 'bare', defaultStand: 'floor' },
  { id: 'bulb100', name: 'Практичне світло: лампа 100 Вт', short: 'Лампа 100', category: 'continuous', head: 'bulb', mount: 'practical', watts: 100, efficacy: 14, cct: 2850, bareBeam: 360, bareSize: 0.07, defaultModifier: 'bare', defaultStand: 'cable' },
  { id: 'edison', name: 'Практичне світло: лампа Едісона', short: 'Едісон', category: 'continuous', head: 'bulb', mount: 'practical', watts: 40, efficacy: 8, cct: 2200, bareBeam: 360, bareSize: 0.06, defaultModifier: 'bare', defaultStand: 'cable' },
  { id: 'candle', name: 'Практичне світло: свічка', short: 'Свічка', category: 'continuous', head: 'bulb', mount: 'practical', watts: 1, efficacy: 12, cct: 1900, bareBeam: 360, bareSize: 0.02, defaultModifier: 'bare', defaultStand: 'floor', headScale: 0.4 },
  { id: 'ringlamp30', name: 'Кільцева лампа 30 см', short: 'Кільце 30', category: 'continuous', head: 'ringlamp', mount: 'ring', watts: 25, efficacy: 85, cct: [3200, 5600], bareBeam: 110, bareSize: 0.3, defaultModifier: 'bare', defaultStand: 'air20', headScale: 0.65 },
]

// ─────────────────────────────────────────────────────────────────────────────

export type ModKind =
  | 'bare'
  | 'softbox'
  | 'octa'
  | 'strip'
  | 'beauty'
  | 'umbrella'
  | 'para'
  | 'reflector'
  | 'snoot'
  | 'barndoors'
  | 'fresnel'
  | 'optical'
  | 'lantern'
  | 'tubediff'
  | 'paneldiff'

/** Як насадку «бачить» рендер: площинне мʼяке джерело, промінь-спот чи всеспрямоване. */
export type EmitMode = 'area' | 'spot' | 'point'

export interface Modifier {
  id: string
  name: string
  kind: ModKind
  mounts: Mount[]
  /** Розмір фронту (ширина × висота) або діаметр (w = h), м */
  w: number
  h: number
  depth: number
  shape: 'rect' | 'octa' | 'disc' | 'none'
  /** Пропускання (частка світла, що виходить), без опцій */
  transmission: number
  /** Повний кут променя, ° */
  beam: number
  emit: EmitMode
  grids?: number[]
  hasDiffusers?: boolean
  focusable?: boolean
  surface?: 'white' | 'silver' | 'gold'
  options?: ('sock' | 'deflector' | 'skirt' | 'iris' | 'blades' | 'zoom' | 'doors')[]
  /** фокусна лінзи оптичного спота, мм */
  lensMm?: number
  /** зум проєкційної насадки: повний кут від … до, ° */
  zoomRange?: [number, number]
  /** вигляд корпусу проєкційної насадки */
  look?: 'profile' | 'snoot' | 'mini' | 'wand'
}

const allBowens: Mount[] = ['bowens', 'speed']
export const MODIFIERS: Modifier[] = [
  { id: 'bare', name: 'Без насадки', kind: 'bare', mounts: ['bowens', 'speed', 'ring', 'panel', 'tube', 'practical', 'fresnel', 'wand'], w: 0, h: 0, depth: 0, shape: 'none', transmission: 1, beam: 0, emit: 'spot' },
  // Софтбокси
  { id: 'sb-60', name: 'Софтбокс 60×60', kind: 'softbox', mounts: allBowens, w: 0.6, h: 0.6, depth: 0.4, shape: 'rect', transmission: 0.85, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true, options: ['skirt'] },
  { id: 'sb-90', name: 'Софтбокс 90×90', kind: 'softbox', mounts: allBowens, w: 0.9, h: 0.9, depth: 0.45, shape: 'rect', transmission: 0.85, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true, options: ['skirt'] },
  { id: 'sb-120', name: 'Софтбокс 120×120', kind: 'softbox', mounts: ['bowens'], w: 1.2, h: 1.2, depth: 0.55, shape: 'rect', transmission: 0.85, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true, options: ['skirt'] },
  { id: 'sb-60x90', name: 'Софтбокс 60×90', kind: 'softbox', mounts: allBowens, w: 0.6, h: 0.9, depth: 0.4, shape: 'rect', transmission: 0.85, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  { id: 'sb-90x120', name: 'Софтбокс 90×120', kind: 'softbox', mounts: ['bowens'], w: 0.9, h: 1.2, depth: 0.5, shape: 'rect', transmission: 0.85, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  { id: 'sb-100x150', name: 'Софтбокс 100×150', kind: 'softbox', mounts: ['bowens'], w: 1.0, h: 1.5, depth: 0.55, shape: 'rect', transmission: 0.85, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  // Октобокси
  { id: 'octa-90', name: 'Октобокс 90', kind: 'octa', mounts: allBowens, w: 0.9, h: 0.9, depth: 0.45, shape: 'octa', transmission: 0.85, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  { id: 'octa-120', name: 'Октобокс 120', kind: 'octa', mounts: ['bowens'], w: 1.2, h: 1.2, depth: 0.55, shape: 'octa', transmission: 0.85, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  { id: 'octa-150', name: 'Октобокс 150', kind: 'octa', mounts: ['bowens'], w: 1.5, h: 1.5, depth: 0.65, shape: 'octa', transmission: 0.85, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  { id: 'octa-190', name: 'Октобокс 190', kind: 'octa', mounts: ['bowens'], w: 1.9, h: 1.9, depth: 0.75, shape: 'octa', transmission: 0.82, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  { id: 'octa-deep-120', name: 'Глибокий октобокс 120', kind: 'octa', mounts: ['bowens'], w: 1.2, h: 1.2, depth: 0.9, shape: 'octa', transmission: 0.82, beam: 95, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  // Стрипбокси
  { id: 'strip-30x120', name: 'Стрипбокс 30×120', kind: 'strip', mounts: allBowens, w: 0.3, h: 1.2, depth: 0.35, shape: 'rect', transmission: 0.8, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  { id: 'strip-30x180', name: 'Стрипбокс 30×180', kind: 'strip', mounts: ['bowens'], w: 0.3, h: 1.8, depth: 0.4, shape: 'rect', transmission: 0.78, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  { id: 'strip-40x200', name: 'Стрипбокс 40×200', kind: 'strip', mounts: ['bowens'], w: 0.4, h: 2.0, depth: 0.45, shape: 'rect', transmission: 0.78, beam: 120, emit: 'area', grids: [30, 40, 50], hasDiffusers: true },
  // Тарілки
  { id: 'beauty-42w', name: 'Портретна тарілка 42 біла', kind: 'beauty', mounts: allBowens, w: 0.42, h: 0.42, depth: 0.14, shape: 'disc', transmission: 0.8, beam: 70, emit: 'area', grids: [25, 40], surface: 'white', options: ['sock', 'deflector'] },
  { id: 'beauty-56w', name: 'Портретна тарілка 56 біла', kind: 'beauty', mounts: allBowens, w: 0.56, h: 0.56, depth: 0.17, shape: 'disc', transmission: 0.8, beam: 70, emit: 'area', grids: [25, 40], surface: 'white', options: ['sock', 'deflector'] },
  { id: 'beauty-56s', name: 'Портретна тарілка 56 срібна', kind: 'beauty', mounts: allBowens, w: 0.56, h: 0.56, depth: 0.17, shape: 'disc', transmission: 0.9, beam: 55, emit: 'area', grids: [25, 40], surface: 'silver', options: ['sock', 'deflector'] },
  { id: 'beauty-70w', name: 'Портретна тарілка 70 біла', kind: 'beauty', mounts: ['bowens'], w: 0.7, h: 0.7, depth: 0.2, shape: 'disc', transmission: 0.8, beam: 75, emit: 'area', grids: [25, 40], surface: 'white', options: ['sock', 'deflector'] },
  // Парасолі
  { id: 'umb-through-100', name: 'Парасоля на просвіт 100', kind: 'umbrella', mounts: allBowens, w: 1.0, h: 1.0, depth: 0.35, shape: 'disc', transmission: 0.45, beam: 160, emit: 'area', surface: 'white' },
  { id: 'umb-white-100', name: 'Парасоля на відбиття біла 100', kind: 'umbrella', mounts: allBowens, w: 1.0, h: 1.0, depth: 0.35, shape: 'disc', transmission: 0.55, beam: 130, emit: 'area', surface: 'white' },
  { id: 'umb-silver-100', name: 'Парасоля на відбиття срібна 100', kind: 'umbrella', mounts: allBowens, w: 1.0, h: 1.0, depth: 0.35, shape: 'disc', transmission: 0.75, beam: 95, emit: 'area', surface: 'silver' },
  { id: 'umb-gold-100', name: 'Парасоля на відбиття золота 100', kind: 'umbrella', mounts: allBowens, w: 1.0, h: 1.0, depth: 0.35, shape: 'disc', transmission: 0.65, beam: 95, emit: 'area', surface: 'gold' },
  { id: 'umb-para-90', name: 'Глибока параболічна парасоля 90', kind: 'umbrella', mounts: allBowens, w: 0.9, h: 0.9, depth: 0.5, shape: 'disc', transmission: 0.7, beam: 90, emit: 'area', surface: 'silver', focusable: true, grids: [30, 40, 50] },
  { id: 'umb-para-130', name: 'Глибока параболічна парасоля 130', kind: 'umbrella', mounts: allBowens, w: 1.3, h: 1.3, depth: 0.65, shape: 'disc', transmission: 0.7, beam: 90, emit: 'area', surface: 'silver', focusable: true, grids: [30, 40, 50] },
  { id: 'umb-para-165', name: 'Глибока параболічна парасоля 165', kind: 'umbrella', mounts: ['bowens'], w: 1.65, h: 1.65, depth: 0.8, shape: 'disc', transmission: 0.7, beam: 90, emit: 'area', surface: 'silver', focusable: true, grids: [30, 40, 50] },
  // Параболічні рефлектори
  { id: 'para-90', name: 'Параболічний рефлектор 90', kind: 'para', mounts: ['bowens'], w: 0.9, h: 0.9, depth: 0.45, shape: 'disc', transmission: 0.8, beam: 70, emit: 'area', surface: 'silver', focusable: true, grids: [30, 40, 50] },
  { id: 'para-150', name: 'Параболічний рефлектор 150', kind: 'para', mounts: ['bowens'], w: 1.5, h: 1.5, depth: 0.7, shape: 'disc', transmission: 0.8, beam: 70, emit: 'area', surface: 'silver', focusable: true, grids: [30, 40, 50] },
  { id: 'para-210', name: 'Параболічний рефлектор 210', kind: 'para', mounts: ['bowens'], w: 2.1, h: 2.1, depth: 0.95, shape: 'disc', transmission: 0.8, beam: 70, emit: 'area', surface: 'silver', focusable: true, grids: [30, 40, 50] },
  // Рефлектори
  { id: 'refl-std', name: 'Рефлектор стандартний 18 см', kind: 'reflector', mounts: ['bowens'], w: 0.18, h: 0.18, depth: 0.13, shape: 'disc', transmission: 0.9, beam: 55, emit: 'spot', grids: [10, 20, 30, 40], options: ['doors'] },
  { id: 'refl-tele', name: 'Рефлектор вузький (tele/zoom)', kind: 'reflector', mounts: ['bowens'], w: 0.2, h: 0.2, depth: 0.25, shape: 'disc', transmission: 0.92, beam: 30, emit: 'spot', grids: [10, 20] },
  { id: 'refl-magnum', name: 'Рефлектор magnum', kind: 'reflector', mounts: ['bowens'], w: 0.3, h: 0.3, depth: 0.2, shape: 'disc', transmission: 0.95, beam: 45, emit: 'spot', grids: [10, 20, 30] },
  { id: 'refl-wide', name: 'Рефлектор широкий', kind: 'reflector', mounts: ['bowens'], w: 0.28, h: 0.28, depth: 0.1, shape: 'disc', transmission: 0.88, beam: 100, emit: 'spot', grids: [20, 30, 40] },
  { id: 'snoot', name: 'Тубус з сотами', kind: 'snoot', mounts: ['bowens', 'speed'], w: 0.07, h: 0.07, depth: 0.25, shape: 'disc', transmission: 0.55, beam: 14, emit: 'spot', grids: [8] },
  { id: 'snoot-cone', name: 'Тубус конічний', kind: 'snoot', mounts: ['bowens'], w: 0.1, h: 0.1, depth: 0.3, shape: 'disc', transmission: 0.6, beam: 20, emit: 'spot' },
  { id: 'barndoors', name: 'Шторки (4 стулки) на рефлекторі', kind: 'barndoors', mounts: ['bowens', 'fresnel', 'panel'], w: 0.2, h: 0.2, depth: 0.15, shape: 'disc', transmission: 0.88, beam: 60, emit: 'spot', options: ['doors'], grids: [20, 30, 40] },
  { id: 'fresnel-lens', name: 'Лінза Френеля spot ↔ flood', kind: 'fresnel', mounts: ['bowens', 'fresnel'], w: 0.18, h: 0.18, depth: 0.2, shape: 'disc', transmission: 0.8, beam: 40, emit: 'spot', options: ['zoom', 'doors'] },
  { id: 'proj-19', name: 'Проєкційна насадка 19° (гобо, ножі, ірис)', kind: 'optical', mounts: ['bowens'], w: 0.15, h: 0.15, depth: 0.55, shape: 'disc', transmission: 0.36, beam: 19, emit: 'spot', options: ['iris', 'blades'], look: 'profile' },
  { id: 'proj-26', name: 'Проєкційна насадка 26° (гобо, ножі, ірис)', kind: 'optical', mounts: ['bowens'], w: 0.15, h: 0.15, depth: 0.5, shape: 'disc', transmission: 0.38, beam: 26, emit: 'spot', options: ['iris', 'blades'], look: 'profile' },
  { id: 'proj-36', name: 'Проєкційна насадка 36° (гобо, ножі, ірис)', kind: 'optical', mounts: ['bowens'], w: 0.15, h: 0.15, depth: 0.45, shape: 'disc', transmission: 0.4, beam: 36, emit: 'spot', options: ['iris', 'blades'], look: 'profile' },
  { id: 'proj-zoom', name: 'Проєкційна насадка з зумом 15–30°', kind: 'optical', mounts: ['bowens'], w: 0.15, h: 0.15, depth: 0.6, shape: 'disc', transmission: 0.34, beam: 22, emit: 'spot', options: ['iris', 'blades', 'zoom'], zoomRange: [15, 30], look: 'profile' },
  { id: 'proj-snoot', name: 'Оптичний снут з гобо-пластинами', kind: 'optical', mounts: ['bowens'], w: 0.12, h: 0.12, depth: 0.42, shape: 'disc', transmission: 0.4, beam: 30, emit: 'spot', options: ['iris'], look: 'snoot' },
  { id: 'proj-mini', name: 'Міні-проєктор з фокусом 10–25°', kind: 'optical', mounts: ['bowens'], w: 0.08, h: 0.08, depth: 0.4, shape: 'disc', transmission: 0.3, beam: 18, emit: 'spot', options: ['iris', 'zoom'], zoomRange: [10, 25], look: 'mini' },
  { id: 'wand-lens', name: 'Проєкційна лінза ліхтаря з фокусом 10–30° (гобо)', kind: 'optical', mounts: ['wand'], w: 0.08, h: 0.08, depth: 0.09, shape: 'disc', transmission: 0.32, beam: 20, emit: 'spot', options: ['zoom'], zoomRange: [10, 30], look: 'wand' },
  { id: 'optical-50', name: 'Оптичний спот, лінза 50 мм', kind: 'optical', mounts: ['bowens'], w: 0.1, h: 0.1, depth: 0.45, shape: 'disc', transmission: 0.35, beam: 36, emit: 'spot', options: ['iris', 'blades'], lensMm: 50 },
  { id: 'optical-85', name: 'Оптичний спот, лінза 85 мм', kind: 'optical', mounts: ['bowens'], w: 0.1, h: 0.1, depth: 0.5, shape: 'disc', transmission: 0.35, beam: 21, emit: 'spot', options: ['iris', 'blades'], lensMm: 85 },
  { id: 'optical-150', name: 'Оптичний спот, лінза 150 мм', kind: 'optical', mounts: ['bowens'], w: 0.11, h: 0.11, depth: 0.6, shape: 'disc', transmission: 0.33, beam: 12, emit: 'spot', options: ['iris', 'blades'], lensMm: 150 },
  // Ліхтарі
  { id: 'lantern-50', name: 'Китайський ліхтар 50', kind: 'lantern', mounts: ['bowens'], w: 0.5, h: 0.5, depth: 0.5, shape: 'disc', transmission: 0.6, beam: 360, emit: 'point', options: ['skirt'] },
  { id: 'lantern-65', name: 'Китайський ліхтар 65', kind: 'lantern', mounts: ['bowens'], w: 0.65, h: 0.65, depth: 0.65, shape: 'disc', transmission: 0.6, beam: 360, emit: 'point', options: ['skirt'] },
  { id: 'lantern-80', name: 'Китайський ліхтар 80', kind: 'lantern', mounts: ['bowens'], w: 0.8, h: 0.8, depth: 0.8, shape: 'disc', transmission: 0.58, beam: 360, emit: 'point', options: ['skirt'] },
  // Для трубок і панелей
  { id: 'tube-diff', name: 'Tube-дифузор', kind: 'tubediff', mounts: ['tube'], w: 0.08, h: 0, depth: 0.04, shape: 'rect', transmission: 0.7, beam: 160, emit: 'area' },
  { id: 'tube-grid', name: 'Соти для трубки', kind: 'tubediff', mounts: ['tube'], w: 0.08, h: 0, depth: 0.05, shape: 'rect', transmission: 0.55, beam: 60, emit: 'area' },
  { id: 'panel-diff', name: 'Дифузор панелі', kind: 'paneldiff', mounts: ['panel'], w: 0.32, h: 0.32, depth: 0.03, shape: 'rect', transmission: 0.75, beam: 110, emit: 'area', grids: [40] },
]

export const MOD_GROUPS: { label: string; kinds: ModKind[] }[] = [
  { label: 'Софтбокси й октобокси', kinds: ['softbox', 'octa', 'strip'] },
  { label: 'Тарілки', kinds: ['beauty'] },
  { label: 'Парасолі й параболи', kinds: ['umbrella', 'para'] },
  { label: 'Жорстке світло', kinds: ['reflector', 'snoot', 'barndoors', 'fresnel'] },
  { label: 'Проєкція · гобо', kinds: ['optical'] },
  { label: 'Інше', kinds: ['lantern', 'tubediff', 'paneldiff', 'bare'] },
]

// ─────────────────────────────────────────────────────────────────────────────

export type StandType = 'air20' | 'air28' | 'air38' | 'cstand' | 'boom' | 'floor' | 'rail' | 'clamp' | 'cable'

export interface Stand {
  id: StandType
  name: string
  /** межі висоти колони (або точки підвісу), м */
  min: number
  max: number
  arm?: { min: number; max: number }
}

export const STANDS: Stand[] = [
  { id: 'air20', name: 'Світлова стійка 2.0 м', min: 0.75, max: 2.0 },
  { id: 'air28', name: 'Світлова стійка 2.8 м', min: 0.95, max: 2.8 },
  { id: 'air38', name: 'Світлова стійка 3.8 м', min: 1.2, max: 3.8 },
  { id: 'cstand', name: 'С-стенд з важелем', min: 1.05, max: 3.2, arm: { min: 0.3, max: 1.0 } },
  { id: 'boom', name: 'Журавель з противагою', min: 1.4, max: 3.6, arm: { min: 0.6, max: 2.4 } },
  { id: 'floor', name: 'Низька стійка «жаба»', min: 0.05, max: 0.45 },
  { id: 'rail', name: 'Стельова система з пантографом', min: 0.6, max: 3.0 },
  { id: 'clamp', name: 'Клемп (super clamp)', min: 0.05, max: 4.5 },
  { id: 'cable', name: 'Підвіс на кабелі', min: 0.3, max: 4.5 },
]

export const GROUPS = ['A', 'B', 'C', 'D', 'E', 'F'] as const
export type GroupId = (typeof GROUPS)[number]

export function getFixture(id: string) {
  return FIXTURES.find((f) => f.id === id) ?? FIXTURES[0]
}
export function getModifier(id: string) {
  return MODIFIERS.find((m) => m.id === id) ?? MODIFIERS[0]
}
export function getStand(id: string) {
  return STANDS.find((s) => s.id === id) ?? STANDS[1]
}
export function compatibleModifiers(fixtureId: string) {
  const f = getFixture(fixtureId)
  return MODIFIERS.filter((m) => m.mounts.includes(f.mount))
}
export function isCompatible(fixtureId: string, modId: string) {
  return getModifier(modId).mounts.includes(getFixture(fixtureId).mount)
}
