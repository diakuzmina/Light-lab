import type { LightItem, PropItem, Studio, StudioWindow, Vec3 } from '../store/scene'
import type { PropType } from './props'

export interface RoomPreset {
  id: string
  name: string
  meta: string
  studio: Partial<Studio>
  /** надворі — окрема група в бібліотеці */
  outdoor?: boolean
  /** практичне й робоче світло локації (ставиться разом із нею) */
  lights?: { fixtureId: string; position: Vec3; target: Vec3; patch?: Partial<LightItem> }[]
  /** реквізит локації */
  props?: { type: PropType; position: Vec3; patch?: Partial<PropItem> }[]
}

const win = (wall: StudioWindow['wall'], pos: number, width: number, height: number, sill: number): StudioWindow => ({ wall, pos, width, height, sill })

/** Готові приміщення. Розміри — ширина × глибина × висота, м. */
export const ROOMS: RoomPreset[] = [
  {
    id: 'cyc',
    name: 'Студія з циклорамою',
    meta: '14 × 12 × 5.5 м · біла цикло',
    studio: { cyc: true, cycShape: 'L', cycWidth: 8, cycDepth: 7, cycHeight: 4.2, cycColor: '#f2f1ee', floor: 'cyclo', roomWidth: 14, roomDepth: 12, roomHeight: 5.5, wallColor: '#3a3a3a', ceilingColor: '#2a2a2a', ambientLux: 12, windows: [] },
  },
  {
    id: 'cyc-small',
    name: 'Мала студія',
    meta: '8 × 8 × 3.5 м · цикло 5 × 4',
    studio: { cyc: true, cycShape: 'L', cycWidth: 5, cycDepth: 4, cycHeight: 3.2, cycColor: '#f2f1ee', floor: 'cyclo', roomWidth: 8, roomDepth: 8, roomHeight: 3.5, wallColor: '#3a3a3a', ceilingColor: '#2a2a2a', ambientLux: 12, windows: [] },
  },
  {
    id: 'pavilion',
    name: 'Великий павільйон',
    meta: '24 × 20 × 9 м · цикло U 14 × 12',
    studio: { cyc: true, cycShape: 'U', cycWidth: 14, cycDepth: 12, cycHeight: 6, cycRadius: 1.8, cycColor: '#f2f1ee', floor: 'cyclo', roomWidth: 24, roomDepth: 20, roomHeight: 9, wallColor: '#2a2a2a', ceilingColor: '#1c1c1c', ambientLux: 8, windows: [] },
  },
  {
    id: 'black',
    name: 'Чорний павільйон',
    meta: '12 × 10 × 5 м · без цикло, чорні стіни',
    studio: { cyc: false, floor: 'concrete', roomWidth: 12, roomDepth: 10, roomHeight: 5, wallColor: '#141414', ceilingColor: '#101010', ambientLux: 0, windows: [] },
  },
  {
    id: 'loft-white',
    name: 'Білий лофт з вікнами',
    meta: '10 × 8 × 3.6 м · три вікна, денне світло',
    studio: { cyc: false, floor: 'wood', roomWidth: 10, roomDepth: 8, roomHeight: 3.6, wallColor: '#e9e6df', ceilingColor: '#efede8', ambientLux: 120, daylight: 3000, daylightK: 6000, windows: [win('left', -2.2, 1.6, 2.4, 0.6), win('left', 0, 1.6, 2.4, 0.6), win('left', 2.2, 1.6, 2.4, 0.6)] },
  },
  {
    id: 'loft-concrete',
    name: 'Бетонний лофт',
    meta: '14 × 10 × 4.5 м · великі вікна, бетон',
    studio: { cyc: false, floor: 'concrete', roomWidth: 14, roomDepth: 10, roomHeight: 4.5, wallColor: '#8d8a85', ceilingColor: '#6f6c68', ambientLux: 60, daylight: 2500, daylightK: 6500, windows: [win('right', -1.5, 2.4, 3, 0.8), win('right', 1.5, 2.4, 3, 0.8), win('back', 3.5, 2.4, 3, 0.8)] },
  },
  {
    id: 'apartment',
    name: 'Кімната в квартирі',
    meta: '5 × 4.5 × 2.7 м · вікно збоку',
    studio: { cyc: false, floor: 'wood', roomWidth: 5, roomDepth: 4.5, roomHeight: 2.7, wallColor: '#e8e0d4', ceilingColor: '#f2efea', ambientLux: 60, daylight: 2500, daylightK: 5800, windows: [win('left', -0.3, 1.4, 1.5, 0.85)] },
  },
  {
    id: 'apartment-dark',
    name: 'Темна кімната, вузьке вікно',
    meta: '4 × 4 × 2.7 м · сіро-сині стіни',
    studio: { cyc: false, floor: 'wood', roomWidth: 4, roomDepth: 4, roomHeight: 2.7, wallColor: '#4a5058', ceilingColor: '#cfcac2', ambientLux: 10, daylight: 3500, daylightK: 6500, windows: [win('right', 0, 0.7, 1.6, 0.9)] },
  },
  {
    id: 'hall',
    name: 'Зала з високими вікнами',
    meta: '16 × 12 × 6 м · вікна в задній стіні',
    studio: { cyc: false, floor: 'gloss', roomWidth: 16, roomDepth: 12, roomHeight: 6, wallColor: '#d9d4ca', ceilingColor: '#e6e2da', ambientLux: 80, daylight: 2500, daylightK: 6000, windows: [win('back', -4, 1.8, 4, 1), win('back', 0, 1.8, 4, 1), win('back', 4, 1.8, 4, 1)] },
  },
  {
    id: 'metal-room',
    name: 'Зала з металевою стіною',
    meta: '8 × 7 × 3.4 м · алюмінієві листи, вікно праворуч',
    studio: { cyc: false, floor: 'concrete', roomWidth: 8, roomDepth: 7, roomHeight: 3.4, wallColor: '#ecebe8', ceilingColor: '#8e8c88', ambientLux: 90, daylight: 3000, daylightK: 6000, backWall: 'metal', windows: [win('right', -1.6, 1.3, 2.3, 0.85), win('right', 0.2, 1.3, 2.3, 0.85)] },
  },
  {
    id: 'grid-room',
    name: 'Сіра зала з сітками',
    meta: '9 × 7 × 3.6 м · металеві сітки на стійках, бетон',
    studio: { cyc: false, floor: 'concrete', roomWidth: 9, roomDepth: 7, roomHeight: 3.6, wallColor: '#d6d6d4', ceilingColor: '#bdbcb9', ambientLux: 70, daylight: 2500, daylightK: 6200, backWall: 'mesh', windows: [win('left', 0, 2, 2.2, 0.9)] },
  },
  {
    id: 'brick-loft',
    name: 'Лофт з білою цеглою',
    meta: '12 × 9 × 4 м · фарбована цегла, дерево, вікна',
    studio: { cyc: false, floor: 'wood', roomWidth: 12, roomDepth: 9, roomHeight: 4, wallColor: '#e9e5de', ceilingColor: '#e4e0d8', ambientLux: 100, daylight: 3000, daylightK: 5800, backWall: 'brick', backWallColor: '#ece8e0', windows: [win('left', -2.5, 1.8, 2.6, 0.8), win('left', 0.5, 1.8, 2.6, 0.8)] },
  },
  {
    id: 'red-brick',
    name: 'Червона цегла',
    meta: '9 × 8 × 3.8 м · стара цегла, бетонна підлога',
    studio: { cyc: false, floor: 'concrete', roomWidth: 9, roomDepth: 8, roomHeight: 3.8, wallColor: '#4a3a33', ceilingColor: '#3a332e', ambientLux: 40, daylight: 2500, daylightK: 5500, backWall: 'brick', backWallColor: '#9b5038', windows: [win('right', 0, 1.6, 2.2, 0.9)] },
  },
  {
    id: 'velvet-room',
    name: 'Оксамитова завіса',
    meta: '10 × 8 × 4.5 м · бордова завіса, темна зала',
    studio: { cyc: false, floor: 'gloss', roomWidth: 10, roomDepth: 8, roomHeight: 4.5, wallColor: '#1a1515', ceilingColor: '#121010', ambientLux: 4, backWall: 'curtain', backWallColor: '#5b1420', windows: [] },
  },
  {
    id: 'terracotta-room',
    name: 'Теракотова кімната',
    meta: '6 × 5 × 3 м · монохромні стіни, вікно збоку',
    studio: { cyc: false, floor: 'concrete', roomWidth: 6, roomDepth: 5, roomHeight: 3, wallColor: '#b5603f', ceilingColor: '#b5603f', ambientLux: 60, daylight: 2800, daylightK: 5600, windows: [win('left', 0, 1.4, 1.8, 0.8)] },
  },
  {
    id: 'pink-room',
    name: 'Рожева кімната',
    meta: '6 × 5 × 3 м · пудрово-рожеві стіни й стеля',
    studio: { cyc: false, floor: 'concrete', roomWidth: 6, roomDepth: 5, roomHeight: 3, wallColor: '#e3a6b1', ceilingColor: '#e3a6b1', ambientLux: 70, daylight: 2800, daylightK: 6000, windows: [win('right', 0.5, 1.4, 1.8, 0.8)] },
  },
  // ── Тематичні локації з декораціями
  {
    id: 'lab',
    name: 'Sci-fi лабораторія з капсулою',
    meta: '10 × 8 × 4.2 м · світна капсула, неонові дроти, бетон',
    studio: { cyc: false, floor: 'concrete', roomWidth: 10, roomDepth: 8, roomHeight: 4.2, wallColor: '#3b4043', ceilingColor: '#2a2d2f', ambientLux: 2, haze: 0.12, set: 'lab', windows: [] },
    lights: [{ fixtureId: 'cob300', position: [2.6, 3.4, 1.2], target: [0, 1.2, -0.6], patch: { modifierId: 'refl-std', power: 25, cct: 6500, stand: { type: 'boom', armLength: 1.2, armElev: 10, armYaw: null } } }],
  },
  {
    id: 'skylight',
    name: 'Бетонна зала з верхніми ліхтарями',
    meta: '10 × 9 × 4.6 м · світло зі стелі, шахова доріжка',
    studio: { cyc: false, floor: 'concrete', roomWidth: 10, roomDepth: 9, roomHeight: 4.6, wallColor: '#4a4946', ceilingColor: '#3a3936', ambientLux: 15, daylight: 6000, daylightK: 6500, set: 'skylight', windows: [] },
    props: [{ type: 'chair', position: [0.9, 0, -0.7], patch: { color: '#b3121b', yaw: -20 } }],
  },
  {
    id: 'hoop',
    name: 'Шифоновий купол на кільці',
    meta: '9 × 8 × 4.2 м · кільце Ø3.4 з драпіруванням, рожево-фіолетове світло',
    studio: { cyc: false, floor: 'concrete', roomWidth: 9, roomDepth: 8, roomHeight: 4.2, wallColor: '#d8c6d6', ceilingColor: '#d8c6d6', ambientLux: 8, haze: 0.05, set: 'hoop', windows: [] },
    lights: [
      { fixtureId: 'cob-rgb', position: [-3.2, 1.4, 2.0], target: [0, 1.4, -0.6], patch: { modifierId: 'refl-std', colorMode: 'hsi', hue: 330, sat: 0.7, power: 80 } },
      { fixtureId: 'cob-rgb', position: [3.4, 1.1, -2.6], target: [0, 1.2, -0.4], patch: { modifierId: 'refl-std', colorMode: 'hsi', hue: 268, sat: 0.8, power: 90 } },
    ],
  },
  {
    id: 'rain',
    name: 'Чорна зала з басейном і дощем',
    meta: '10 × 9 × 5 м · дощ над басейном 4.4 × 3 м, контрове світло',
    studio: { cyc: false, floor: 'gloss', roomWidth: 10, roomDepth: 9, roomHeight: 5, wallColor: '#0d0d0e', ceilingColor: '#0b0b0b', ambientLux: 0, haze: 0.08, set: 'rain', windows: [] },
    lights: [{ fixtureId: 'cob300', position: [-2.4, 2.4, -3.1], target: [0.4, 0.8, -0.6], patch: { modifierId: 'refl-std', power: 100, cct: 5600 } }],
  },
  {
    id: 'parlor',
    name: 'Бордова зала з молдингами',
    meta: '8 × 7 × 3.6 м · паркет ялинкою, люстра з намиста',
    studio: { cyc: false, floor: 'parquet', roomWidth: 8, roomDepth: 7, roomHeight: 3.6, wallColor: '#5a1524', ceilingColor: '#e8e2d6', ambientLux: 10, set: 'parlor', windows: [] },
    lights: [{ fixtureId: 'cob150', position: [-2.8, 2.6, 1.2], target: [-0.6, 1.6, -2.7], patch: { modifierId: 'refl-std', power: 60, cct: 3400 } }],
  },
  {
    id: 'overgrown',
    name: 'Зарослий павільйон',
    meta: '12 × 9 × 5.5 м · арочні вікна, сухоцвіт зі стелі, мохова арка, папороть, вітрина, мухомор',
    studio: { cyc: false, floor: 'concrete', roomWidth: 12, roomDepth: 9, roomHeight: 5.5, wallColor: '#2b2b27', ceilingColor: '#1f1e1c', ambientLux: 12, daylight: 4000, daylightK: 6000, set: 'overgrown', windows: [win('left', -2.6, 1.7, 3.0, 1.0), win('left', 0.4, 1.7, 3.0, 1.0), win('back', -0.4, 1.4, 2.2, 0.8)] },
  },
  {
    id: 'classic',
    name: 'Кімната з арочним вікном',
    meta: '5 × 6 × 4.2 м · французьке вікно, тюль, чорна драпіровка, ліжко',
    studio: { cyc: false, floor: 'parquet', roomWidth: 5, roomDepth: 6, roomHeight: 4.2, wallColor: '#e6e3dd', ceilingColor: '#efede9', ambientLux: 60, daylight: 5000, daylightK: 5600, set: 'classic', windows: [win('right', -0.9, 1.5, 2.7, 0.08)] },
    props: [{ type: 'chair', position: [-1.3, 0, -1.4], patch: { color: '#4a2d1c', yaw: 30 } }],
  },
  {
    id: 'tulle',
    name: 'Тюлева кімната з гойдалкою',
    meta: '6 × 6 × 4 м · драпірування зі стелі, тюль по підлозі, вікно',
    studio: { cyc: false, floor: 'wood', roomWidth: 6, roomDepth: 6, roomHeight: 4, wallColor: '#ebe2d4', ceilingColor: '#ebe2d4', ambientLux: 50, daylight: 3500, daylightK: 5200, set: 'tulle', windows: [win('left', -0.6, 1.2, 2.4, 0.9)] },
  },
  {
    id: 'gothic',
    name: 'Готична сцена з підвісним ліжком',
    meta: '9 × 8 × 4.5 м · коване ліжко на ланцюгах, гілки, свічки, чорна плівка, тюль',
    studio: { cyc: false, floor: 'concrete', roomWidth: 9, roomDepth: 8, roomHeight: 4.5, wallColor: '#0b0b0c', ceilingColor: '#080808', ambientLux: 1, haze: 0.15, set: 'gothic', windows: [] },
    lights: [{ fixtureId: 'cob150', position: [-2.6, 2.6, 1.6], target: [0.5, 1.0, -0.6], patch: { modifierId: 'refl-std', power: 18, cct: 3000 } }],
  },
  {
    id: 'gothic-hall',
    name: 'Готична зала зі стрілчастими вікнами',
    meta: '12 × 10 × 8 м · пучкові колони, стрілчасті арки, канделябри',
    studio: { cyc: false, floor: 'concrete', roomWidth: 12, roomDepth: 10, roomHeight: 8, wallColor: '#5a564e', ceilingColor: '#3a3833', ambientLux: 20, daylight: 4000, daylightK: 7500, haze: 0.08, set: 'gothic-hall', windows: [win('back', 0, 2.4, 3.6, 1.4), win('left', -1.4, 1.4, 3.0, 1.6), win('left', 1.6, 1.4, 3.0, 1.6)] },
  },
  // ── Надворі
  { id: 'out-golden', outdoor: true, name: 'Парк у золоту годину', meta: '19:40 · низьке тепле сонце збоку-ззаду', studio: { outdoor: true, sunTime: 19.7, sunAz: 135, weather: 'clear', ground: 'grass', scenery: 'park', haze: 0.04 } },
  { id: 'out-golden-clouds', outdoor: true, name: 'Золота година, хмари', meta: '20:15 · сонце між хмар, теплі відсвіти', studio: { outdoor: true, sunTime: 20.25, sunAz: 150, weather: 'partly', ground: 'grass', scenery: 'open', haze: 0.03 } },
  { id: 'out-golden-wet', outdoor: true, name: 'Місто після дощу на заході', meta: '20:15 · мокрий асфальт горить золотом', studio: { outdoor: true, sunTime: 20.25, sunAz: 170, weather: 'after', ground: 'asphalt', scenery: 'city', haze: 0.04 } },
  { id: 'out-golden-fog', outdoor: true, name: 'Світанок у тумані', meta: '5:45 · сонце просвічує крізь молоко', studio: { outdoor: true, sunTime: 5.75, sunAz: 140, weather: 'fog', ground: 'grass', scenery: 'park', haze: 0.08 } },
  { id: 'out-golden-overcast', outdoor: true, name: 'Хмарний захід', meta: '20:30 · сонця нема, але тепле небо біля обрію', studio: { outdoor: true, sunTime: 20.5, sunAz: 160, weather: 'overcast', ground: 'concrete', scenery: 'city', haze: 0 } },
  { id: 'out-golden-snow', outdoor: true, name: 'Зимова золота година', meta: '20:00 · низьке сонце по снігу', studio: { outdoor: true, sunTime: 20, sunAz: 120, weather: 'clear', ground: 'snow', scenery: 'park', haze: 0.03 } },
  { id: 'out-noon', outdoor: true, name: 'Місто, полудень', meta: '13:00 · жорстке сонце згори', studio: { outdoor: true, sunTime: 13, sunAz: 60, weather: 'clear', ground: 'concrete', scenery: 'city', haze: 0 } },
  { id: 'out-overcast', outdoor: true, name: 'Хмарний день у парку', meta: 'Мʼяке плоске світло без тіней', studio: { outdoor: true, sunTime: 14, sunAz: 40, weather: 'overcast', ground: 'grass', scenery: 'park', haze: 0 } },
  { id: 'out-blue', outdoor: true, name: 'Синя година', meta: '21:15 · сонце за обрієм, холодне небо', studio: { outdoor: true, sunTime: 21.25, sunAz: 200, weather: 'clear', ground: 'asphalt', scenery: 'city', haze: 0 } },
  { id: 'out-fog', outdoor: true, name: 'Туман у парку', meta: 'Ранок, фон тоне в молоці', studio: { outdoor: true, sunTime: 7, sunAz: 160, weather: 'fog', ground: 'grass', scenery: 'park', haze: 0.1 } },
  { id: 'out-rain', outdoor: true, name: 'Дощ у місті', meta: 'Мокрий асфальт, відблиски', studio: { outdoor: true, sunTime: 17, sunAz: 40, weather: 'rain', ground: 'asphalt', scenery: 'city', haze: 0.05 } },
  { id: 'out-snow', outdoor: true, name: 'Зима, сніг', meta: 'Сніг підсвічує знизу', studio: { outdoor: true, sunTime: 12, sunAz: 40, weather: 'snow', ground: 'snow', scenery: 'park', haze: 0.03 } },
  { id: 'out-cemetery', outdoor: true, name: 'Старе кладовище в парку', meta: 'Хмарно · кам\'яні хрести, надгробки, папороть, склеп', studio: { outdoor: true, sunTime: 15, sunAz: 60, weather: 'overcast', ground: 'grass', scenery: 'park', haze: 0.03, set: 'cemetery' } },
  { id: 'out-beach', outdoor: true, name: 'Пляж, контрове сонце', meta: '18:30 · сонце за моделлю, пісок відбиває', studio: { outdoor: true, sunTime: 18.5, sunAz: 175, weather: 'haze', ground: 'sand', scenery: 'open', haze: 0.03 } },
]
