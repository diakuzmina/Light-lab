/** Реквізит і спецефекти (дзеркала, склянка з водою). Розміри в метрах. */
export type PropType =
  | 'chair'
  | 'stool'
  | 'barstool'
  | 'cube'
  | 'applebox'
  | 'stairs'
  | 'paper'
  | 'muslin'
  | 'fur'
  | 'cantilever'
  | 'sling'
  | 'boucle-chair'
  | 'sofa'
  | 'sofa-modular'
  | 'pouf'
  | 'table'
  | 'flowers'
  | 'bottle'
  | 'liquid'
  | 'mirror-rect'
  | 'mirror-round'
  | 'glass-water'
  | 'fan'
  | 'chiffon'
  | 'plastic'
  | 'latex'
  | 'latex-podium'
  | 'canvas'
  | 'glass-stage'
  | 'reeded-glass'

export interface PropDef {
  id: PropType
  name: string
  group: 'Реквізит' | 'Меблі' | 'Фони' | 'Предметка' | 'Дзеркала й ефекти'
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
  { id: 'paper', name: 'Паперовий фон 2.72 м', group: 'Фони', meta: 'На стійках, з викотом', color: '#e9e7e2' },
  { id: 'muslin', name: 'Тканинний фон 3 × 3 м', group: 'Фони', meta: 'Розписна мʼята тканина, зі шлейфом', color: '#3c4452' },
  { id: 'fur', name: 'Фон зі штучного хутра', group: 'Фони', meta: '2.5 × 3 м, довгий ворс', color: '#f08a8f' },
  { id: 'cantilever', name: 'Консольне крісло', group: 'Меблі', meta: 'Хромована трубка + шкіра · 45 см', seat: 0.45, color: '#e9e6e0' },
  { id: 'sling', name: 'Крісло з ременями', group: 'Меблі', meta: 'Трубчаста рама + шкіряні ремені · 42 см', seat: 0.42, color: '#16171a' },
  { id: 'boucle-chair', name: 'Округле крісло букле', group: 'Меблі', meta: 'Мʼякі обли форми · 42 см', seat: 0.42, color: '#ebe6dc' },
  { id: 'sofa', name: 'Диван букле', group: 'Меблі', meta: 'Округлий, 2 м · 42 см', seat: 0.42, color: '#e6e0d4' },
  { id: 'sofa-modular', name: 'Модульний диван, оксамит', group: 'Меблі', meta: 'Низький, 2.7 м · 40 см', seat: 0.4, color: '#a9583c' },
  { id: 'pouf', name: 'Пуф', group: 'Меблі', meta: 'Ø56 · 40 см', seat: 0.4, color: '#d9cfc0' },
  { id: 'chiffon', name: 'Шифон', group: 'Реквізит', meta: 'Летюче полотно 2.4 × 1.1 м · різні кольори', color: 'multi' },
  { id: 'fan', name: 'Вентилятор', group: 'Реквізит', meta: 'Підлоговий Ø50 · дме на шифон', color: '#18181a' },
  { id: 'canvas', name: 'Полотно з картиною', group: 'Фони', meta: 'Тканина 3 × 3 м з живописом, на кліпсах · своя картина', color: 'dusk' },
  { id: 'latex', name: 'Латексний фон', group: 'Фони', meta: 'Глянцевий 3.2 м на кліпсах, довгий шлейф по підлозі', color: '#c4070f' },
  { id: 'latex-podium', name: 'Латексний фон з подіумом', group: 'Фони', meta: 'Латекс накриває подіум 1.8 × 1.1 × 0.3 м', color: '#c4070f' },
  { id: 'plastic', name: 'Фон із плівки (поліетилен)', group: 'Фони', meta: '3 × 3 м, мʼятий, просвічує', color: '#eef3f7' },
  { id: 'table', name: 'Стіл', group: 'Предметка', meta: '120×70 · 75 см', seat: 0.75, color: '#d9d5cd' },
  { id: 'flowers', name: 'Квіти у вазі', group: 'Предметка', meta: 'Ваза 30 см', color: '#c9c3b8' },
  { id: 'bottle', name: 'Пляшка (скло)', group: 'Предметка', meta: '0.75 л', color: '#2f5a36' },
  { id: 'liquid', name: 'Рідке дзеркало', group: 'Дзеркала й ефекти', meta: 'Гнучкий лист 100×70', color: '#d6d8dc', y: 1.0, mirror: true },
  { id: 'mirror-rect', name: 'Дзеркало пласке', group: 'Дзеркала й ефекти', meta: '60×90 см', color: '#d6d8dc', y: 1.2, mirror: true },
  { id: 'mirror-round', name: 'Дзеркало кругле', group: 'Дзеркала й ефекти', meta: 'Ø60 см', color: '#d6d8dc', y: 1.3, mirror: true },
  { id: 'glass-stage', name: 'Скляний подіум (зйомка знизу)', group: 'Дзеркала й ефекти', meta: 'Скло 12 мм 120×120 на козлах, 80 см · модель стає зверху', color: '#e9f3ef' },
  { id: 'reeded-glass', name: 'Рифлене скло (ширма)', group: 'Дзеркала й ефекти', meta: '100×180 см, вертикальні ребра 15 мм · знімати крізь нього', color: '#ffffff' },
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

type Swatch = { hex: string; name: string; css?: string }

/** Кольори безшовного паперу. */
export const PAPER_COLORS: Swatch[] = [
  { hex: '#f1efea', name: 'Білий' },
  { hex: '#d8d4cc', name: 'Світло-сірий' },
  { hex: '#8f8f8d', name: 'Сірий' },
  { hex: '#45474a', name: 'Графіт' },
  { hex: '#141415', name: 'Чорний' },
  { hex: '#d8c4a3', name: 'Пісочний' },
  { hex: '#f0b48c', name: 'Персиковий' },
  { hex: '#e8a7b5', name: 'Рожевий' },
  { hex: '#b3221d', name: 'Червоний' },
  { hex: '#d9622b', name: 'Помаранчевий' },
  { hex: '#e9c23c', name: 'Жовтий' },
  { hex: '#9fb19a', name: 'Шавлія' },
  { hex: '#1f6b4f', name: 'Смарагд' },
  { hex: '#8fb8de', name: 'Блакитний' },
  { hex: '#1f4f9c', name: 'Кобальт' },
  { hex: '#b8a5cf', name: 'Бузковий' },
  { hex: '#4e3427', name: 'Шоколад' },
]

/** Полотно з картиною: «hex» — назва програмно намальованого живопису або 'custom' (своє зображення). */
export const CANVAS_ART: Swatch[] = [
  { hex: 'dusk', name: 'Пейзаж у золотому світлі', css: 'linear-gradient(180deg,#2a3530 0%,#d9b85e 45%,#4f5a45 70%,#2c2d1f 100%)' },
  { hex: 'storm', name: 'Грозове небо', css: 'linear-gradient(180deg,#1e252d 0%,#4a5664 40%,#d8c79a 75%,#23261f 100%)' },
  { hex: 'sea', name: 'Морський пейзаж', css: 'linear-gradient(180deg,#47607a 0%,#e9dcc0 55%,#5c7286 62%,#8a7a5c 100%)' },
  { hex: 'master', name: 'Тло старих майстрів', css: 'radial-gradient(circle at 48% 40%,#cdb57c 0%,#8b7a52 30%,#3a3426 70%)' },
  { hex: 'garden', name: 'Квітучий сад у сутінках', css: 'linear-gradient(180deg,#1d2a2c 0%,#c7c2a3 55%,#232b20 100%)' },
]

/** Розписна тканина: старі майстерні фони. */
export const MUSLIN_COLORS: Swatch[] = [
  { hex: '#3c4452', name: 'Грозовий синьо-сірий' },
  { hex: '#4f7fc8', name: 'Небесний' },
  { hex: '#3f7f62', name: 'Смарагдовий' },
  { hex: '#7d756b', name: 'Теплий сірий' },
  { hex: '#5a4232', name: 'Коричневий' },
  { hex: '#5e2430', name: 'Бордо' },
  { hex: '#cfc7b8', name: 'Старий білий' },
  { hex: '#22252b', name: 'Майже чорний' },
]

export const FUR_COLORS: Swatch[] = [
  { hex: '#f08a8f', name: 'Рожеве' },
  { hex: '#ece6dc', name: 'Біле' },
  { hex: '#1e1c1c', name: 'Чорне' },
  { hex: '#c9a27a', name: 'Карамель' },
  { hex: '#9ec4e8', name: 'Блакитне' },
]

const LEATHER: Swatch[] = [
  { hex: '#e9e6e0', name: 'Біла шкіра' },
  { hex: '#16171a', name: 'Чорна шкіра' },
  { hex: '#7a4a2a', name: 'Коньячна' },
  { hex: '#8e1712', name: 'Червона' },
]
const BOUCLE: Swatch[] = [
  { hex: '#ebe6dc', name: 'Молочне букле' },
  { hex: '#cdbfae', name: 'Бежеве' },
  { hex: '#8d8a84', name: 'Сіре' },
  { hex: '#e8b9b0', name: 'Пудрове' },
  { hex: '#2b2a29', name: 'Графіт' },
]
const VELVET: Swatch[] = [
  { hex: '#a9583c', name: 'Теракота' },
  { hex: '#1f4a3a', name: 'Смарагд' },
  { hex: '#2c3550', name: 'Нічний синій' },
  { hex: '#c79a3a', name: 'Гірчиця' },
  { hex: '#6b4a5e', name: 'Сливовий' },
  { hex: '#e3c8c0', name: 'Пудровий' },
]

/** Шифон: 'multi' — веселкове полотно. */
export const CHIFFON_COLORS: Swatch[] = [
  { hex: 'multi', name: 'Різнокольоровий', css: 'linear-gradient(90deg, #ff5fa2, #ff8a3d, #ffd23f, #3fd6c4, #5b7cff, #b05bff)' },
  { hex: '#ff5fa2', name: 'Фуксія' },
  { hex: '#f7b2c4', name: 'Пудровий' },
  { hex: '#e4312b', name: 'Червоний' },
  { hex: '#ff8a3d', name: 'Помаранчевий' },
  { hex: '#ffd23f', name: 'Жовтий' },
  { hex: '#3fd6c4', name: 'Бірюзовий' },
  { hex: '#5b7cff', name: 'Синій' },
  { hex: '#b05bff', name: 'Фіолетовий' },
  { hex: '#f4f1ea', name: 'Білий' },
  { hex: '#141416', name: 'Чорний' },
]

/** Латекс / лакова плівка. */
export const LATEX_COLORS: Swatch[] = [
  { hex: '#c4070f', name: 'Червоний' },
  { hex: '#0c0c0d', name: 'Чорний' },
  { hex: '#f1f0ec', name: 'Білий' },
  { hex: '#5e0a16', name: 'Бордо' },
  { hex: '#e2468f', name: 'Рожевий' },
  { hex: '#1b3cc0', name: 'Синій' },
  { hex: '#a8adb3', name: 'Срібний' },
]

export const PLASTIC_COLORS: Swatch[] = [
  { hex: '#eef3f7', name: 'Прозора' },
  { hex: '#f5f4f0', name: 'Молочна' },
  { hex: '#bfe0ff', name: 'Блакитна' },
  { hex: '#ffc6dc', name: 'Рожева' },
]

/** Палітри матеріалів за типом предмета. */
export const PROP_SWATCHES: Partial<Record<PropType, Swatch[]>> = {
  paper: PAPER_COLORS,
  muslin: MUSLIN_COLORS,
  canvas: CANVAS_ART,
  fur: FUR_COLORS,
  cantilever: LEATHER,
  sling: LEATHER,
  'boucle-chair': BOUCLE,
  sofa: BOUCLE,
  pouf: BOUCLE,
  'sofa-modular': VELVET,
  chiffon: CHIFFON_COLORS,
  plastic: PLASTIC_COLORS,
  latex: LATEX_COLORS,
  'latex-podium': LATEX_COLORS,
}

/** Верх скляного подіуму (80 см + скло 12 мм): на цю висоту стає модель. */
export const STAGE_TOP = 0.812

/** Радіус «плями» реквізиту на підлозі, м. */
export function propFootprint(t: string) {
  return { chair: 0.36, paper: 1.5, muslin: 1.7, fur: 1.4, cantilever: 0.4, sling: 0.5, 'boucle-chair': 0.55, sofa: 1.05, 'sofa-modular': 1.45, pouf: 0.32, stool: 0.25, barstool: 0.28, cube: 0.34, applebox: 0.32, stairs: 0.62, table: 0.72, flowers: 0.16, bottle: 0.08, 'glass-water': 0.07, fan: 0.34, chiffon: 0.6, plastic: 1.6, canvas: 1.7, latex: 1.9, 'latex-podium': 1.9, 'glass-stage': 0.85, 'reeded-glass': 0.55 }[t] ?? 0.3
}
