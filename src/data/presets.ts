/**
 * Пресети схем світла. Кожен будується відносно моделі й камери: кут 0° — з боку камери,
 * додатний кут — праворуч у кадрі (з погляду фотографа), відстань — до обличчя в плані.
 */
import type { GroupId } from './fixtures'
import { getModifier } from './fixtures'
import { defaultGobo } from './gobos'
import type { LightItem, ModelItem, PanelItem, PhysCamera, Studio, Vec3 } from '../store/scene'
import { makeLight, makePanel, modelFacePoint, panelFacing } from '../store/scene'
import { verticalFov } from '../lib/optics'

export interface PresetCtx {
  model: ModelItem | undefined
  camera: PhysCamera
}

export interface PresetResult {
  lights: LightItem[]
  panels: PanelItem[]
  studio?: Partial<Studio>
  camera?: Partial<PhysCamera>
  /** поворот моделі відносно камери, ° (для широкого/вузького світла) */
  modelTurn?: number
  /** панелі, які треба навести «на відбиття» від найсильнішого приладу */
  bounce?: string[]
}

export interface Preset {
  id: string
  name: { uk: string; en: string }
  tag: { uk: string; en: string }
  desc: { uk: string; en: string }
  build: (ctx: PresetCtx) => PresetResult
  /** після застосування підібрати діафрагму за експонометром біля обличчя */
  autoExpose?: boolean
}

const DEG = Math.PI / 180

export function frame(ctx: PresetCtx, turn = 0) {
  const m = ctx.model
  const base: Vec3 = m ? [m.position[0], m.position[1], m.position[2]] : [0, 0, 0]
  const face = modelFacePoint(m)
  const dx = ctx.camera.position[0] - base[0]
  const dz = ctx.camera.position[2] - base[2]
  const camYaw = Math.atan2(dx, dz) // напрям «модель → камера» у плані
  /** точка навколо моделі: кут від осі камери (+ праворуч у кадрі), відстань, висота над обличчям */
  const at = (az: number, dist: number, dh: number): Vec3 => {
    const a = camYaw + az * DEG
    return [base[0] + Math.sin(a) * dist, face[1] + dh, base[2] + Math.cos(a) * dist]
  }
  const atFloor = (az: number, dist: number, y: number): Vec3 => {
    const a = camYaw + az * DEG
    return [base[0] + Math.sin(a) * dist, y, base[2] + Math.cos(a) * dist]
  }
  /** важіль журавля поперек осі камери: колона стоїть збоку, поза кадром */
  const sideArm = { yaw: camYaw / DEG - 90, length: 1.8 }
  return { base, face, at, atFloor, sideArm, camYawDeg: camYaw / DEG + turn }
}

/**
 * Портрет по груди: камера на тій самій осі, на висоті очей, відстань — щоб у кадр
 * влазило ≈ 0,7 м по вертикалі. Для схем із відбивачем під обличчям, який інакше видно в кадрі.
 */
export function headshot(ctx: PresetCtx, f: ReturnType<typeof frame>): Partial<PhysCamera> {
  const c = ctx.camera
  const vfov = (verticalFov(c.sensorId, c.aspect, c.focal) * DEG) / 2
  const dist = Math.min(4, Math.max(0.9, 0.35 / Math.tan(vfov)))
  const target: Vec3 = [f.face[0], f.face[1] - 0.12, f.face[2]]
  const a = (f.camYawDeg * DEG)
  return { position: [f.base[0] + Math.sin(a) * dist, f.face[1] - 0.05, f.base[2] + Math.cos(a) * dist], target }
}

interface LightOpts {
  name: string
  mod?: string
  power?: number
  target?: Vec3
  group?: GroupId
  grid?: number
  stand?: LightItem['stand']['type']
  filters?: string[]
  cct?: number
  aimLock?: boolean
  roll?: number
  /** напрям важеля журавля в плані (°) і його довжина — щоб колона не стояла в кадрі */
  arm?: { yaw: number; length: number }
}

export function light(fixture: string, pos: Vec3, face: Vec3, o: LightOpts): LightItem {
  const l = makeLight(fixture, pos, o.target ?? face, o.group ?? 'A')
  l.name = o.name
  if (o.mod) l.modifierId = o.mod
  if (o.power !== undefined) l.power = o.power
  const mod = getModifier(l.modifierId)
  if (o.grid && mod.grids?.includes(o.grid)) l.mod = { ...l.mod, grid: o.grid }
  if (mod.hasDiffusers) l.mod = { ...l.mod, innerDiff: true, outerDiff: true }
  if (o.stand) l.stand = { ...l.stand, type: o.stand }
  if (o.arm) l.stand = { ...l.stand, armYaw: Math.round((o.arm.yaw % 360 + 360) % 360), armLength: o.arm.length }
  if (o.filters) l.filters = o.filters.map((id) => ({ id }))
  if (o.cct) l.cct = o.cct
  if (o.aimLock !== undefined) l.aimLock = o.aimLock
  else l.aimLock = !o.target
  if (o.roll !== undefined) l.roll = o.roll
  l.gobo = defaultGobo()
  return l
}

export function panel(type: string, pos: Vec3, aim: Vec3, model: ModelItem | undefined, surface?: PanelItem['surface']): PanelItem {
  const p = makePanel(type, pos, model)
  p.position = pos
  Object.assign(p, panelFacing(pos, aim))
  if (surface) p.surface = surface
  return p
}

const BLACK = '#111111'
const WHITE = '#f2f1ee'
const GREY = '#777777'

export const PRESETS: Preset[] = [
  {
    id: 'rembrandt',
    name: { uk: 'Рембрандт', en: 'Rembrandt' },
    tag: { uk: 'класика · драматично', en: 'classic · dramatic' },
    desc: {
      uk: 'Ключ високо і на 45° збоку: на тіньовій щоці зʼявляється світлий трикутник під оком. Слабкий білий відбивач з протилежного боку лише трохи відкриває тіні — обʼєм лишається.',
      en: 'Key high and 45° to the side: a small lit triangle appears under the eye on the shadow cheek. A weak white reflector on the other side opens the shadows a little while keeping the volume.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono400', f.at(45, 1.7, 0.75), f.face, { name: 'Ключ', mod: 'octa-90', power: -1 })
      const refl = panel('panel-1x15', f.atFloor(-55, 0.85, 1.3), f.face, ctx.model, 'white')
      return { lights: [key], panels: [refl], bounce: [refl.id] }
    },
  },
  {
    id: 'butterfly',
    name: { uk: 'Батерфляй (Paramount)', en: 'Butterfly (Paramount)' },
    tag: { uk: 'гламур · симетрично', en: 'glamour · symmetrical' },
    desc: {
      uk: 'Ключ прямо над камерою, згори вниз: під носом — маленька тінь-«метелик», підкреслені вилиці й лінія підборіддя. Срібна «клешня» під підборіддям відкриває тіні під очима (≈ 1 : 4). Голлівудська класика 30-х для облич з виразними вилицями.',
      en: 'Key right above the camera, pointing down: a small butterfly-shaped shadow under the nose, sculpted cheekbones and jawline. A silver clamshell reflector under the chin opens the eye sockets (≈ 1:4). 1930s Hollywood classic for faces with strong cheekbones.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono400', f.at(0, 1.35, 0.7), f.face, { name: 'Ключ', mod: 'beauty-56w', power: -1, stand: 'boom', arm: f.sideArm })
      const clam = panel('clamshell', f.at(0, 0.68, -0.62), f.face, ctx.model, 'silver')
      return { lights: [key], panels: [clam], bounce: [clam.id], camera: headshot(ctx, f) }
    },
  },
  {
    id: 'loop',
    name: { uk: 'Петля (loop)', en: 'Loop' },
    tag: { uk: 'універсально · мʼяко', en: 'versatile · soft' },
    desc: {
      uk: 'Ключ на 30–40° від камери трохи вище очей: тінь від носа — невелика «петля» вниз до кута губ, не зʼєднується з тінню щоки. Парасоля біля камери на 2 ступені слабша заповнює тіні.',
      en: 'Key 30–40° off the camera axis, slightly above the eyes: the nose shadow forms a small loop towards the mouth corner without joining the cheek shadow. An umbrella near the camera, 2 stops weaker, fills the shadows.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono400', f.at(42, 1.7, 0.45), f.face, { name: 'Ключ', mod: 'octa-120', power: -1 })
      const fill = light('mono200', f.at(-24, 2.6, 0.2), f.face, { name: 'Заповнення', mod: 'umb-white-100', power: -1, group: 'B' })
      return { lights: [key, fill], panels: [] }
    },
  },
  {
    id: 'split',
    name: { uk: 'Split (половина обличчя)', en: 'Split' },
    tag: { uk: 'контраст · характер', en: 'contrast · character' },
    desc: {
      uk: 'Ключ рівно збоку на рівні обличчя: світла лише половина, друга — у глибокій тіні. Дає характер і таємничість; без заповнення тінь майже чорна.',
      en: 'Key directly to the side at face height: only half of the face is lit, the other half falls into deep shadow. Adds character and mystery; without fill the shadow goes almost black.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono400', f.at(90, 1.4, 0.1), f.face, { name: 'Ключ', mod: 'sb-60x90', power: -2 })
      return { lights: [key], panels: [] }
    },
  },
  {
    id: 'clamshell',
    name: { uk: 'Clamshell («мушля»)', en: 'Clamshell' },
    tag: { uk: 'бʼюті · рівна шкіра', en: 'beauty · even skin' },
    desc: {
      uk: 'Два джерела одне над одним перед моделлю: верхнє — основне, нижнє на 1–2 ступені слабше підсвічує тіні під очима й підборіддям. Рівна шкіра і два відблиски в очах.',
      en: 'Two sources stacked in front of the model: the top one is the key, the bottom one 1–2 stops weaker lifts shadows under the eyes and chin. Even skin and a double catchlight.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const top = light('mono400', f.at(0, 0.9, 0.55), f.face, { name: 'Верхнє', mod: 'beauty-56w', power: -1, stand: 'boom', arm: f.sideArm })
      const bottom = light('mono200', f.at(0, 0.65, -0.75), f.face, { name: 'Нижнє', mod: 'strip-30x120', power: -1, group: 'B', roll: 90, stand: 'air20' })
      return { lights: [top, bottom], panels: [], camera: headshot(ctx, f) }
    },
  },
  {
    id: 'broad',
    name: { uk: 'Широке світло', en: 'Broad lighting' },
    tag: { uk: 'обличчя ширше', en: 'widens the face' },
    desc: {
      uk: 'Модель повернута на 30°, ключ освітлює ширший бік обличчя — той, що ближче до камери. Срібна панель з тіньового боку тримає співвідношення ≈ 1 : 6. Обличчя виглядає ширшим і відкритішим; добре для вузьких облич.',
      en: 'The model is turned 30° and the key lights the broad side of the face — the one closer to the camera. A silver panel on the shadow side holds the ratio near 1:6. The face looks wider and more open; good for narrow faces.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono400', f.at(-40, 1.6, 0.5), f.face, { name: 'Ключ', mod: 'sb-90', power: -1 })
      const refl = panel('panel-1x15', f.atFloor(65, 1.25, 1.3), f.face, ctx.model, 'silver')
      return { lights: [key], panels: [refl], modelTurn: 30, bounce: [refl.id] }
    },
  },
  {
    id: 'short',
    name: { uk: 'Вузьке світло', en: 'Short lighting' },
    tag: { uk: 'стрункіше · обʼємно', en: 'slimming · sculpted' },
    desc: {
      uk: 'Модель повернута на 30°, ключ освітлює дальній від камери бік обличчя, ближчий лишається в тіні. Срібна панель з іншого боку мʼяко відкриває тіні (≈ 1 : 5). Обличчя стрункішає, зʼявляється обʼєм — найпопулярніший портретний варіант.',
      en: 'The model is turned 30° and the key lights the far side of the face while the near side stays in shadow. A silver panel on the other side gently opens the shadows (≈ 1:5). Slims the face and adds depth — the most popular portrait variant.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono400', f.at(60, 1.5, 0.5), f.face, { name: 'Ключ', mod: 'octa-90', power: -1 })
      const refl = panel('panel-1x15', f.atFloor(-60, 1.25, 1.3), f.face, ctx.model, 'silver')
      return { lights: [key], panels: [refl], modelTurn: 30, bounce: [refl.id] }
    },
  },
  {
    id: 'highkey',
    name: { uk: 'Високий ключ на білому', en: 'High key on white' },
    tag: { uk: 'світло · чисто', en: 'bright · clean' },
    desc: {
      uk: 'Великий мʼякий ключ спереду, два прилади на фон на ~1 ступінь яскравіше за модель — циклорама стає чисто білою без сірих плям, а велика парасоля з іншого боку від камери дає рівне заповнення (≈ 1 : 2,5).',
      en: 'A large soft key in front and two lights on the background about one stop brighter than the subject — the cyc turns pure white with no grey patches, while a large umbrella on the other side of the camera gives even fill (≈ 1:2.5).',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono600', f.at(35, 2.3, 0.7), f.face, { name: 'Ключ', mod: 'octa-150', power: -1 })
      const back: Vec3 = [f.base[0], 1.4, -2.6]
      const bgL = light('mono600', [f.base[0] - 2.1, 1.4, f.base[2] - 1.1], f.face, { name: 'Фон зліва', mod: 'umb-white-100', power: -1, target: back, group: 'C' })
      const bgR = light('mono600', [f.base[0] + 2.1, 1.4, f.base[2] - 1.1], f.face, { name: 'Фон справа', mod: 'umb-white-100', power: -1, target: back, group: 'C' })
      const fill = light('mono400', f.at(-32, 2.3, 0.5), f.face, { name: 'Заповнення', mod: 'umb-white-100', power: 0, group: 'B' })
      return { lights: [key, fill, bgL, bgR], panels: [], studio: { cycColor: WHITE, ambientLux: 0 } }
    },
  },
  {
    id: 'lowkey',
    name: { uk: 'Низький ключ на чорному', en: 'Low key on black' },
    tag: { uk: 'темно · скульптурно', en: 'dark · sculptural' },
    desc: {
      uk: 'Вузький стрипбокс із сотами збоку дає смугу світла, а чорний V-flat з протилежного боку «забирає» відбите світло (негативне заповнення). Фон чорний, переважають тіні — форма тіла читається контуром.',
      en: 'A narrow gridded stripbox from the side gives a band of light, while a black V-flat on the other side absorbs bounce (negative fill). Black background, shadows dominate — the body reads by its contour.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono400', f.at(70, 1.4, 0.2), f.face, { name: 'Ключ', mod: 'strip-30x120', power: -3, grid: 40 })
      const neg = panel('vflat-black', f.atFloor(-80, 1.2, 1.2), f.face, ctx.model)
      return { lights: [key], panels: [neg], studio: { cycColor: BLACK, ambientLux: 0 } }
    },
  },
  {
    id: 'rim',
    name: { uk: 'Контурне світло з двох боків', en: 'Double rim light' },
    tag: { uk: 'силует · обведення', en: 'silhouette · edges' },
    desc: {
      uk: 'Два стрипбокси із сотами позаду моделі з обох боків обводять контур світлою лінією, відділяючи її від темного фону. Обличчя майже в тіні — це основа для спортивних і fashion-кадрів, можна додати слабкий ключ.',
      en: 'Two gridded stripboxes behind the model on both sides trace the contour with a bright line, separating it from the dark background. The face stays mostly in shadow — a base for sports and fashion frames; add a weak key if needed.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const a = light('mono400', f.at(135, 1.5, 0.0), f.face, { name: 'Контур лівий', mod: 'strip-30x180', power: -2, grid: 40 })
      const b = light('mono400', f.at(-135, 1.5, 0.0), f.face, { name: 'Контур правий', mod: 'strip-30x180', power: -2, grid: 40, group: 'B' })
      return { lights: [a, b], panels: [], studio: { cycColor: BLACK, ambientLux: 0 } }
    },
    autoExpose: false,
  },
  {
    id: 'hurrell',
    name: { uk: 'Hollywood / Hurrell', en: 'Hollywood / Hurrell' },
    tag: { uk: 'кіно 40-х · жорстко', en: '1940s film · hard' },
    desc: {
      uk: 'Жорсткий вольфрамовий френель високо спереду малює чіткі тіні під вилицями, другий френель позаду зверху дає світло на волосся, третій — пляму на фоні, слабкий френель біля камери лишає деталь у тінях (≈ 1 : 8). Баланс білого 3200 K, як на плівку того часу.',
      en: 'A hard tungsten fresnel high in front draws crisp cheekbone shadows, a second fresnel from behind and above lights the hair, a third paints a pool on the background, and a weak fresnel by the camera keeps detail in the shadows (≈ 1:8). White balance 3200 K, like the film of that era.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('fresnel-w', f.at(20, 2.2, 0.85), f.face, { name: 'Ключ', power: 100 })
      const hair = light('fresnel-w', f.at(165, 1.4, 1.0), f.face, { name: 'Волосся', power: 80, stand: 'boom', group: 'B', arm: f.sideArm })
      const bg = light('fresnel-w', [f.base[0] - 1.2, 0.9, f.base[2] - 0.6], f.face, { name: 'Фон', power: 70, target: [f.base[0] + 0.4, 1.6, -2.7], group: 'C' })
      const fill = light('fresnel-w', f.at(-10, 3.2, 0.1), f.face, { name: 'Заповнення', power: 25, group: 'B' })
      return { lights: [key, fill, hair, bg], panels: [], studio: { cycColor: GREY, ambientLux: 0 }, camera: { wbK: 3200 } }
    },
  },
  {
    id: 'gels',
    name: { uk: 'Кольорові гелі', en: 'Two-colour gels' },
    tag: { uk: 'неон · креатив', en: 'neon · creative' },
    desc: {
      uk: 'Два прилади з рефлекторами й сотами з протилежних боків, на одному маджента, на іншому бірюза. Кольори змішуються на обличчі, а у тінях кожного джерела лишається колір іншого. Фон темний, щоб кольори були насичені.',
      en: 'Two heads with reflectors and grids on opposite sides, one gelled magenta, the other teal. The colours mix on the face and each one fills the shadow of the other. A dark background keeps them saturated.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const a = light('mono400', f.at(70, 1.5, 0.3), f.face, { name: 'Маджента', mod: 'refl-std', power: -2, grid: 30, filters: ['gel-magenta'] })
      const b = light('mono400', f.at(-70, 1.5, 0.3), f.face, { name: 'Бірюза', mod: 'refl-std', power: -2, grid: 30, filters: ['gel-teal'], group: 'B' })
      return { lights: [a, b], panels: [], studio: { cycColor: BLACK, ambientLux: 0 } }
    },
  },
  {
    id: 'gobo-window',
    name: { uk: 'Гобо «вікно»', en: 'Window gobo' },
    tag: { uk: 'сонце · атмосфера', en: 'sunlight · mood' },
    desc: {
      uk: 'Оптичний спот із гобо-вікном імітує сонце крізь раму: тіні від перетинок лягають на модель і фон. Теплий фільтр CTO 1/2 робить світло ранковим, легкий haze показує промені. Парасоля збоку від камери заповнює тіні (≈ 1 : 11).',
      en: 'An optical spot with a window gobo imitates sunlight through a frame: the mullion shadows fall across the model and the background. A CTO 1/2 filter warms it like morning light; light haze reveals the beams. An umbrella beside the camera fills the shadows (≈ 1:11).',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono600', f.at(55, 2.6, 0.7), f.face, { name: 'Сонце', mod: 'optical-85', power: -2, filters: ['cto-12'] })
      key.gobo = { ...defaultGobo(), id: 'window4', focus: 0.8 }
      key.mod = { ...key.mod, zoom: 0.6 }
      const fill = light('mono400', f.at(-20, 2.8, 0.3), f.face, { name: 'Заповнення', mod: 'umb-white-100', power: -1, group: 'B' })
      return { lights: [key, fill], panels: [], studio: { cycColor: GREY, haze: 0.12, ambientLux: 0 } }
    },
  },
  {
    id: 'fashion-hard',
    name: { uk: 'Fashion з жорстким світлом', en: 'Hard-light fashion' },
    tag: { uk: 'журнал · різкі тіні', en: 'editorial · crisp shadows' },
    desc: {
      uk: 'Голий рефлектор magnum далеко й високо: дрібне джерело дає різку тінь моделі на білому фоні і глянцеві відблиски на шкірі. Без заповнення — графічно, як у глянцевих журналах.',
      en: 'A bare magnum reflector far and high: the small source casts a crisp shadow of the model onto the white background and glossy skin highlights. No fill — graphic, like a glossy magazine.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono1200', f.at(25, 3.0, 0.9), f.face, { name: 'Ключ', mod: 'refl-magnum', power: -3 })
      return { lights: [key], panels: [], studio: { cycColor: WHITE, ambientLux: 0 } }
    },
  },
  {
    id: 'beauty-dish',
    name: { uk: 'Beauty з тарілкою', en: 'Beauty dish' },
    tag: { uk: 'бʼюті · обʼєм і блиск', en: 'beauty · shape and glow' },
    desc: {
      uk: 'Біла портретна тарілка трохи над обличчям — «щось між софтбоксом і рефлектором»: мʼяка, але контрастна, з яскравим центром. Відбивач-«клешня» знизу прибирає тіні під очима, два стрипи позаду обводять силует.',
      en: 'A white beauty dish just above the face — something between a softbox and a reflector: soft yet contrasty with a bright centre. A clamshell reflector below lifts under-eye shadows; two strips behind outline the silhouette.',
    },
    build: (ctx) => {
      const f = frame(ctx)
      const key = light('mono400', f.at(0, 1.0, 0.45), f.face, { name: 'Тарілка', mod: 'beauty-56w', power: -2, stand: 'boom', arm: f.sideArm })
      const s1 = light('mono200', f.at(130, 1.6, -0.2), f.face, { name: 'Стрип лівий', mod: 'strip-30x120', power: -3, group: 'B' })
      const s2 = light('mono200', f.at(-130, 1.6, -0.2), f.face, { name: 'Стрип правий', mod: 'strip-30x120', power: -3, group: 'B' })
      const m = ctx.model
      const clam = panel('clamshell', [0, 0, 0], f.face, m, 'silver')
      const cp = f.at(0, 0.5, -0.55)
      clam.position = cp
      Object.assign(clam, panelFacing(cp, f.face))
      return { lights: [key, s1, s2], panels: [clam], bounce: [clam.id], camera: headshot(ctx, f) }
    },
  },
]

export function getPreset(id: string) {
  return PRESETS.find((p) => p.id === id)
}
