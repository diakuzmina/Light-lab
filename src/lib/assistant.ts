/**
 * Асистент: опис словами (українською чи англійською) → готова сцена.
 * Працює без інтернету: розбирає ключові слова й збирає схему з пресетів, приладів і локацій.
 */
import { getPreset, frame, light, panel } from '../data/presets'
import { ROOMS } from '../data/rooms'
import { PEOPLE } from '../data/people'
import { useScene, type LightItem, type Studio } from '../store/scene'

export interface AssistantResult {
  ok: boolean
  steps: string[]
}

const has = (t: string, ...words: string[]) => words.some((w) => t.includes(w))

const BASES: { id: string; words: string[] }[] = [
  { id: 'lowkey', words: ['low key', 'low-key', 'лоу', 'низьк', 'темн', 'драмат', 'dramatic', 'moody'] },
  { id: 'highkey', words: ['high key', 'high-key', 'хай', 'висок ключ', 'високий ключ', 'світлий фон', 'білий фон', 'white background', 'каталог', 'catalog', 'ecommerce', 'e-commerce'] },
  { id: 'rembrandt', words: ['рембрандт', 'rembrandt'] },
  { id: 'butterfly', words: ['метелик', 'butterfly', 'paramount', 'парамаунт'] },
  { id: 'loop', words: ['петл', 'loop'] },
  { id: 'split', words: ['split', 'розділ', 'половин'] },
  { id: 'clamshell', words: ['clamshell', 'раковин', 'клешн'] },
  { id: 'beauty-dish', words: ['бʼюті', "б'юті", 'бюті', 'beauty', 'тарілк', 'dish'] },
  { id: 'hurrell', words: ['голлівуд', 'hollywood', 'hurrell', 'гаррел', 'гурел', 'нуар', 'noir'] },
  { id: 'fashion-hard', words: ['fashion', 'фешн', 'мода', 'жорстк', 'hard light'] },
  { id: 'gels', words: ['неон', 'neon', 'кіберпанк', 'cyberpunk', 'гел', 'gel', 'кольоров', 'colour', 'color'] },
  { id: 'gobo-window', words: ['гобо', 'gobo', 'тінь від вікна', 'window shadow', 'рама'] },
  { id: 'rim', words: ['силует', 'silhouette'] },
]

const COLORS: { gel: string; words: string[]; name: string }[] = [
  { gel: 'gel-red', words: ['червон', 'red'], name: 'червоний' },
  { gel: 'gel-blue', words: ['синій', 'синім', 'синя', 'синього', 'blue'], name: 'синій' },
  { gel: 'gel-teal', words: ['бірюз', 'teal'], name: 'бірюзовий' },
  { gel: 'gel-cyan', words: ['блакит', 'ціан', 'cyan'], name: 'блакитний' },
  { gel: 'gel-orange', words: ['помаранч', 'orange'], name: 'помаранчевий' },
  { gel: 'gel-amber', words: ['бурштин', 'amber', 'теплий контр'], name: 'бурштиновий' },
  { gel: 'gel-violet', words: ['фіолет', 'purple', 'violet'], name: 'фіолетовий' },
  { gel: 'gel-magenta', words: ['маджент', 'magenta'], name: 'маджента' },
  { gel: 'gel-pink', words: ['рожев', 'pink'], name: 'рожевий' },
  { gel: 'gel-green', words: ['зелен', 'green'], name: 'зелений' },
  { gel: 'gel-yellow', words: ['жовт', 'yellow'], name: 'жовтий' },
]

const LOCATIONS: { room: string; words: string[] }[] = [
  { room: 'out-blue', words: ['синя година', 'blue hour', 'сутінк', 'twilight'] },
  { room: 'out-golden', words: ['золот', 'golden', 'захід', 'sunset', 'парк', 'park'] },
  { room: 'out-beach', words: ['пляж', 'beach', 'море', 'sea'] },
  { room: 'out-rain', words: ['дощ', 'rain'] },
  { room: 'out-snow', words: ['сніг', 'snow', 'зим', 'winter'] },
  { room: 'out-fog', words: ['туман', 'fog', 'mist'] },
  { room: 'out-overcast', words: ['хмарн', 'overcast', 'cloudy'] },
  { room: 'out-noon', words: ['полудень', 'noon', 'місто', 'city', 'вулиц', 'street', 'надвор', 'outdoor', 'outside'] },
  { room: 'loft-white', words: ['лофт', 'loft', 'вікн', 'window light', 'денне світло', 'daylight'] },
  { room: 'apartment', words: ['квартир', 'apartment', 'кімнат', 'home', 'вдома'] },
  { room: 'black', words: ['чорний павільйон', 'black stage'] },
  { room: 'pavilion', words: ['павільйон', 'sound stage'] },
]

/** Сторона в кадрі (з погляду фотографа): + праворуч. */
function side(t: string, around: string[]): number | null {
  for (const w of around) {
    const i = t.indexOf(w)
    if (i < 0) continue
    const near = t.slice(Math.max(0, i - 40), i + w.length + 40)
    if (has(near, 'справа', 'праворуч', 'правий', 'right')) return 1
    if (has(near, 'зліва', 'ліворуч', 'лівий', 'left')) return -1
  }
  return null
}

export function runAssistant(input: string): AssistantResult {
  const t = ' ' + input.toLowerCase().replace(/[’`]/g, 'ʼ') + ' '
  const steps: string[] = []
  const store = useScene.getState()
  if (!t.trim()) return { ok: false, steps: ['Опиши кадр: світло, настрій, фон, місце. Наприклад: «low-key портрет з контровим справа ззаду».'] }

  // 1. Локація
  const loc = LOCATIONS.find((l) => has(t, ...l.words))
  const outdoorAsked = !!loc && loc.room.startsWith('out-')
  // 2. Базова схема
  let base = BASES.find((b) => has(t, ...b.words))?.id
  if (!base) base = outdoorAsked ? 'outdoor-reflector' : 'loop'

  const continuous = has(t, 'постійн', 'led', 'continuous', 'відео', 'video', 'інтервʼю', 'interview')
  const soft = has(t, 'мʼяк', "м'як", 'soft', 'ніжн')
  const hard = has(t, 'жорстк', 'hard', 'контрастн', 'різк')

  if (base === 'outdoor-reflector') {
    // надворі: природне світло + відбивач
    const p = getPreset('loop')!
    store.applyPreset(p.id)
    useScene.setState((s) => ({ lights: [], panels: s.panels, setupName: 'Природне світло' }))
    steps.push('Схема: природне світло без спалахів')
  } else {
    store.applyPreset(base)
    steps.push(`Схема: ${getPreset(base)!.name.uk}`)
  }

  if (!loc && useScene.getState().studio.outdoor) useScene.getState().updateStudio({ outdoor: false, roomId: undefined })
  if (loc) {
    useScene.getState().applyRoom(loc.room)
    const r = ROOMS.find((x) => x.id === loc.room)!
    steps.push(`Локація: ${r.name} (${r.meta})`)
  }

  let s = useScene.getState()
  const model = s.models.find((m) => m.visible) ?? s.models[0]
  const f = frame({ model, camera: s.camera })
  let lights: LightItem[] = [...s.lights]
  let panels = [...s.panels]
  const studio: Partial<Studio> = {}

  // 3. Мʼякість ключа
  const key = lights[0]
  if (key && (soft || hard)) {
    const mod = soft ? 'octa-150' : 'refl-std'
    lights[0] = { ...key, modifierId: mod, mod: { ...key.mod, grid: hard ? 20 : null, innerDiff: true, outerDiff: true } }
    steps.push(soft ? 'Ключ мʼякший: октабокс 150 см' : 'Ключ жорсткіший: стандартний рефлектор із сотами 20°')
  }

  // 4. Контрове / ободок
  const colors = COLORS.filter((c) => has(t, ...c.words))
  const tr = t.replace(/контраст\S*/g, '')
  const rimAsked = has(tr, 'контр', 'rim', 'ободок', 'backlight', 'back light', 'kicker', 'кікер')
  const rimSide = side(tr, ['контр', 'rim', 'ободок', 'backlight', 'kicker', 'кікер'])
  const existingRims = lights.filter((l) => /контр|ободок|rim/i.test(l.name ?? ''))
  if (rimAsked && !existingRims.length && base !== 'gels') {
    const sides = rimSide !== null ? [rimSide] : has(t, 'два контр', 'два ободк', 'two rim', 'обидва бок', 'both sides') || colors.length >= 2 ? [1, -1] : [1]
    for (const sd of sides) {
      const az = sd * 145
      const fx = continuous ? 'cob300' : 'mono400'
      lights.push(light(fx, f.at(az, 1.7, 0.35), f.face, { name: sd > 0 ? 'Контрове справа' : 'Контрове зліва', mod: 'strip-30x120', power: -2, group: 'B', grid: 40 }))
    }
    steps.push(sides.length === 2 ? 'Два контрові стрипи з сотами ззаду з обох боків' : `Контровий стрип із сотами ззаду ${sides[0] > 0 ? 'справа' : 'зліва'}`)
  }

  // 5. Волосся й фон
  if (has(t, 'волосс', 'hair') && !lights.some((l) => /волосс/i.test(l.name ?? ''))) {
    lights.push(light(continuous ? 'cob150' : 'mono200', f.at(180, 0.9, 1.0), f.face, { name: 'На волосся', mod: 'snoot', power: -3, group: 'C', stand: 'boom', arm: f.sideArm }))
    steps.push('Світло на волосся: тубус на журавлі згори ззаду')
  }
  if (has(t, 'на фон', 'фон підсвіт', 'підсвітити фон', 'background light', 'light the background', 'пляма на фоні', 'spot on background')) {
    lights.push(light(continuous ? 'cob150' : 'mono200', f.atFloor(180, 0.8, 0.3), [f.base[0], 1.4, f.base[2] - 3], { name: 'На фон', mod: 'refl-std', power: -2, group: 'C', grid: 20, stand: 'floor' }))
    steps.push('Світло на фон: рефлектор із сотами на підлозі за моделлю')
  }

  // 6. Кольорові гелі: на контрові/фонові прилади, а якщо їх нема — на ключ
  if (colors.length) {
    const accent = lights.map((l, i) => ({ l, i })).filter(({ l }) => /контр|фон|ободок|волосс|колір|акцент/i.test(l.name ?? '') || (base === 'gels' && l.filters.length > 0))
    const targets = accent.length ? accent : lights.map((l, i) => ({ l, i })).slice(0, 1)
    targets.forEach(({ l, i }, k) => {
      const c = colors[k % colors.length]
      lights[i] = { ...l, filters: [{ id: c.gel }], name: base === 'gels' ? c.name[0].toUpperCase() + c.name.slice(1) : l.name }
    })
    steps.push(`Гелі: ${colors.map((c) => c.name).join(' + ')} на ${accent.length ? 'контрові / фонові прилади' : 'ключ'}`)
  }

  // 7. Заповнення
  if (has(t, 'без заповн', 'no fill', 'без заливк')) {
    const before = lights.length
    lights = lights.filter((l) => !/заповн|fill/i.test(l.name ?? ''))
    panels = panels.filter((p) => !/відбив|fill/i.test(p.name ?? ''))
    if (lights.length !== before) steps.push('Заповнення прибрано')
  }
  if (has(t, 'відбивач', 'reflector', 'знизу', 'clamshell') && !panels.length) {
    const p = panel('r5-80', f.at(0, 0.8, -1.1), f.face, model, has(t, 'золот', 'gold') ? 'gold' : has(t, 'срібл', 'silver') ? 'silver' : 'white')
    panels.push(p)
    steps.push('Відбивач Ø80 знизу перед моделлю')
  }

  // 8. Постійне світло замість імпульсного
  if (continuous) {
    const map: Record<string, string> = { mono200: 'cob150', mono400: 'cob300', mono600: 'cob600', mono1200: 'cob1200', pack2400: 'cob1200', battery500: 'cob300', speed: 'cob60' }
    let n = 0
    lights = lights.map((l) => (map[l.fixtureId] ? (n++, { ...l, fixtureId: map[l.fixtureId], power: 0 }) : l))
    if (n) steps.push(`Імпульсні прилади замінено на LED COB (${n} шт.), як для відео`)
  }

  // 9. Фон, дим
  if (!outdoorAsked) {
    if (has(t, 'чорн фон', 'чорний фон', 'black background', 'black backdrop')) (studio.cycColor = '#111111'), steps.push('Фон чорний')
    else if (has(t, 'білий фон', 'white background')) (studio.cycColor = '#f2f1ee'), steps.push('Фон білий')
    else if (has(t, 'сірий фон', 'grey background', 'gray background')) (studio.cycColor = '#777777'), steps.push('Фон сірий')
  }
  if (has(t, 'дим', 'haze', 'smoke', 'атмосфер', 'промен', 'beams')) {
    studio.haze = 0.18
    steps.push('Дим / haze 18% — видно промені')
  }

  useScene.setState((st) => ({ lights, panels, studio: { ...st.studio, ...studio } }))

  // 10. Камера: кадрування й обʼєктив
  s = useScene.getState()
  const mm = t.match(/(\d{2,3})\s*(мм|mm)/)
  const fstop = t.match(/f\s*\/?\s*(\d+(?:[.,]\d)?)/)
  const cam: Partial<typeof s.camera> = {}
  if (mm) {
    cam.focal = Math.max(14, Math.min(200, Number(mm[1])))
    steps.push(`Обʼєктив ${cam.focal} мм`)
  }
  if (fstop) {
    cam.aperture = Number(fstop[1].replace(',', '.'))
    steps.push(`Діафрагма f/${cam.aperture}`)
  }
  if (Object.keys(cam).length) s.updateCamera(cam)

  // 11. Модель
  const wantF = has(t, 'жінк', 'дівчин', 'woman', 'female', 'girl')
  const wantM = has(t, 'чоловік', 'хлопц', 'man ', ' male', 'guy')
  if ((wantF || wantM) && model) {
    const pick = PEOPLE.filter((p) => (wantF ? p.id.startsWith('female') : p.id.startsWith('male')))
    const p = pick[Math.floor(Math.random() * pick.length)]
    if (p) {
      useScene.setState((st) => ({ models: st.models.map((m) => (m.id === model.id ? { ...m, kind: 'glb', assetId: 'builtin:' + p.id, name: p.name, height: p.height, glbMaterial: 'original', morphs: {} } : m)) }))
      steps.push(`Модель: ${p.name}`)
    }
  }

  useScene.setState({ setupName: input.trim().slice(0, 60) })
  return { ok: true, steps }
}

export const ASSISTANT_EXAMPLES = [
  'Low-key портрет з контровим справа ззаду',
  'Бʼюті, мʼяке світло, білий фон, жінка, 85 мм',
  'Золота година в парку, золотий відбивач знизу',
  'Неон: червоний і синій контр, дим, чорний фон',
  'Відео-інтервʼю на постійному світлі, чоловік',
  'Голлівудський портрет, світло на волосся, f/8',
  'Хмарний день, відбивач, 50 мм',
  'Жорстке fashion-світло, сірий фон, світло на фон',
]
