import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { temporal } from 'zundo'
import type { AspectId } from '../data/camera'
import { getFixture, getModifier, getStand, isCompatible, type GroupId, type StandType } from '../data/fixtures'
import type { FilterRef } from '../data/filters'
import { defaultGobo, type CustomGobo, type GoboConf } from '../data/gobos'
import { getPanel, type SurfaceId } from '../data/panels'

export type Vec3 = [number, number, number]

export type CycShape = 'L' | 'U'
export type FloorType = 'cyclo' | 'concrete' | 'wood' | 'gloss'

export const CYC_COLORS = [
  { id: 'white', name: 'Білий', hex: '#f2f1ee' },
  { id: 'grey18', name: 'Сірий 18%', hex: '#777777' },
  { id: 'black', name: 'Чорний', hex: '#111111' },
  { id: 'chroma', name: 'Хромакей', hex: '#1f9d3a' },
] as const

export interface Studio {
  cycShape: CycShape
  cycWidth: number
  cycDepth: number
  cycHeight: number
  cycRadius: number
  cycColor: string
  floor: FloorType
  roomWidth: number
  roomDepth: number
  roomHeight: number
  wallColor: string
  ceilingColor: string
  /** Навколишнє світло, лк (0 — темна студія, ~2000 — «вікно вдень»). */
  ambientLux: number
  /** щільність диму/haze 0…1 */
  haze: number
}

export interface ModelItem {
  id: string
  kind: 'mannequin'
  name: string
  variant: 'female' | 'male'
  position: Vec3
  rotationY: number // градуси
  height: number // м
  skinColor: string
  visible: boolean
  locked: boolean
}

export interface PhysCamera {
  bodyId: string
  sensorId: string
  lensId: string
  focal: number
  aperture: number
  shutter: number
  iso: number
  wbK: number
  aspect: AspectId
  position: Vec3
  target: Vec3
  visible: boolean
  locked: boolean
}

export interface ModOptions {
  grid: number | null
  innerDiff: boolean
  outerDiff: boolean
  /** параболічні: 0 — фокус, 1 — дефокус */
  focus: number
  sock: boolean
  deflector: boolean
  skirt: boolean
  /** френель / зум спідлайта: 0 — spot, 1 — flood */
  zoom: number
  /** ірисова діафрагма оптичного спота */
  iris: number
  /** різкість краю проєкції */
  edge: number
  /** шторки: верх, низ, ліво, право; 0° — відкрита, 90° — закрита */
  doors: [number, number, number, number]
  /** ножі оптичного спота: глибина входження 0…0.5 */
  blades: [number, number, number, number]
}

export interface StandConf {
  type: StandType
  armLength: number
  /** кут важеля над горизонтом, ° */
  armElev: number
  /** напрям важеля в плані, °; null — автоматично (стійка позаду приладу) */
  armYaw: number | null
}

export type RgbEffect = 'none' | 'pulse' | 'fire' | 'police' | 'lightning'

export interface LightItem {
  id: string
  name: string
  fixtureId: string
  modifierId: string
  mod: ModOptions
  /** імпульс: ступені від повної (0 … −8); постійне: % (1 … 100) */
  power: number
  cct: number
  tint: number
  colorMode: 'cct' | 'hsi'
  hue: number
  sat: number
  effect: RgbEffect
  modeling: boolean
  group: GroupId
  channel: number
  enabled: boolean
  visible: boolean
  locked: boolean
  castShadow: boolean
  stand: StandConf
  /** поворот навколо осі променя, ° (стрипбокс вертикально/горизонтально) */
  roll: number
  position: Vec3
  target: Vec3
  /** слідкувати за обличчям моделі */
  aimLock: boolean
  /** фільтри й гелі в рамці, по порядку */
  filters: FilterRef[]
  gobo: GoboConf
}

/** Прапор, відбивач, негативна заливка або рама дифузії. */
export interface PanelItem {
  id: string
  name: string
  typeId: string
  surface: SurfaceId
  position: Vec3
  /** поворот, °: рискання (навколо вертикалі), нахил, поворот у площині */
  yaw: number
  pitch: number
  roll: number
  visible: boolean
  locked: boolean
}

export type Selection =
  | { type: 'studio' }
  | { type: 'camera' }
  | { type: 'model'; id: string }
  | { type: 'light'; id: string }
  | { type: 'panel'; id: string }
  | null

export type ViewMode = 'orbit' | 'top' | 'camera'
export type GizmoMode = 'translate' | 'rotate'

export interface Shot {
  id: string
  url: string
  createdAt: number
  meta: string
}

export interface SceneState {
  setupName: string
  studio: Studio
  models: ModelItem[]
  camera: PhysCamera
  lights: LightItem[]
  panels: PanelItem[]
  customGobos: CustomGobo[]
  selection: Selection
  view: ViewMode
  gizmoMode: GizmoMode
  snap: boolean
  soloId: string | null
  groupsOff: GroupId[]
  libraryTab: string
  viewfinderExpanded: boolean
  gallery: Shot[]
  setSetupName: (name: string) => void
  updateStudio: (p: Partial<Studio>) => void
  updateCamera: (p: Partial<PhysCamera>) => void
  addModel: (variant: ModelItem['variant'], position?: Vec3) => void
  updateModel: (id: string, p: Partial<ModelItem>) => void
  addLight: (fixtureId?: string, position?: Vec3) => void
  updateLight: (id: string, p: Partial<LightItem>) => void
  updateLightMod: (id: string, p: Partial<ModOptions>) => void
  updateLightStand: (id: string, p: Partial<StandConf>) => void
  setFixture: (id: string, fixtureId: string) => void
  setModifier: (id: string, modifierId: string) => void
  aimLight: (id: string, at: 'face' | 'chest') => void
  addFilter: (id: string, f: FilterRef) => void
  removeFilter: (id: string, index: number) => void
  updateGobo: (id: string, p: Partial<GoboConf>) => void
  addCustomGobo: (g: CustomGobo) => void
  removeCustomGobo: (id: string) => void
  addPanel: (typeId: string, position?: Vec3) => void
  updatePanel: (id: string, p: Partial<PanelItem>) => void
  aimPanel: (id: string, how: 'model' | 'bounce') => void
  duplicateSelected: () => void
  removeSelected: () => void
  select: (s: Selection) => void
  setView: (v: ViewMode) => void
  setGizmoMode: (m: GizmoMode) => void
  setSnap: (v: boolean) => void
  setSolo: (id: string | null) => void
  toggleGroup: (g: GroupId) => void
  setLibraryTab: (t: string) => void
  setViewfinderExpanded: (v: boolean) => void
  addShot: (s: Shot) => void
  removeShot: (id: string) => void
  resetScene: () => void
}

export const uid = () => Math.random().toString(36).slice(2, 9)

/** Точка, куди «дивляться» прилади за замовчуванням — обличчя моделі. */
export function modelFacePoint(m: ModelItem | undefined): Vec3 {
  if (!m) return [0, 1.58, 0]
  return [m.position[0], m.position[1] + m.height * 0.93, m.position[2]]
}

export function modelChestPoint(m: ModelItem | undefined): Vec3 {
  if (!m) return [0, 1.3, 0]
  return [m.position[0], m.position[1] + m.height * 0.78, m.position[2]]
}

/** Діапазон висоти точки кріплення приладу для стійки. */
export function headHeightRange(stand: StandConf, roomHeight: number): [number, number] {
  const s = getStand(stand.type)
  if (stand.type === 'cstand' || stand.type === 'boom') {
    const ay = stand.armLength * Math.sin((stand.armElev * Math.PI) / 180)
    return [s.min + ay, s.max + ay]
  }
  if (stand.type === 'rail') return [Math.max(0.5, roomHeight - s.max), roomHeight - s.min]
  if (stand.type === 'clamp' || stand.type === 'cable') return [s.min, roomHeight - 0.2]
  return [s.min + 0.05, s.max + 0.05]
}

export function clampToStand(l: LightItem, roomHeight: number): LightItem {
  const [lo, hi] = headHeightRange(l.stand, roomHeight)
  const y = Math.min(hi, Math.max(lo, l.position[1]))
  if (y === l.position[1]) return l
  return { ...l, position: [l.position[0], y, l.position[2]] }
}

const defaultStudio = (): Studio => ({
  cycShape: 'L',
  cycWidth: 8,
  cycDepth: 7,
  cycHeight: 4.2,
  cycRadius: 1.2,
  cycColor: '#f2f1ee',
  floor: 'cyclo',
  roomWidth: 14,
  roomDepth: 12,
  roomHeight: 5.5,
  wallColor: '#3a3a3a',
  ceilingColor: '#2a2a2a',
  ambientLux: 12,
  haze: 0,
})

const defaultModel = (): ModelItem => ({
  id: 'model-1',
  kind: 'mannequin',
  name: 'Манекен',
  variant: 'female',
  position: [0, 0, 0],
  rotationY: 0,
  height: 1.7,
  skinColor: '#9a958f',
  visible: true,
  locked: false,
})

const defaultCamera = (): PhysCamera => ({
  bodyId: 'a6400',
  sensorId: 'apsc',
  lensId: 'l56',
  focal: 56,
  aperture: 5.6,
  shutter: 1 / 125,
  iso: 100,
  wbK: 5500,
  aspect: '4:5',
  position: [0, 1.5, 4.2],
  target: [0, 1.25, 0],
  visible: true,
  locked: false,
})

export const defaultModOptions = (): ModOptions => ({
  grid: null,
  innerDiff: true,
  outerDiff: true,
  focus: 0.6,
  sock: false,
  deflector: true,
  skirt: false,
  zoom: 0.5,
  iris: 1,
  edge: 0.8,
  doors: [0, 0, 0, 0],
  blades: [0, 0, 0, 0],
})

export function makeLight(fixtureId: string, position: Vec3, target: Vec3, group: GroupId = 'A'): LightItem {
  const fx = getFixture(fixtureId)
  const cct = typeof fx.cct === 'number' ? fx.cct : 5600
  const l: LightItem = {
    id: 'light-' + uid(),
    name: '',
    fixtureId,
    modifierId: fx.defaultModifier,
    mod: defaultModOptions(),
    power: fx.category === 'impulse' ? -1 : 70,
    cct: Math.min(Array.isArray(fx.cct) ? fx.cct[1] : cct, Math.max(Array.isArray(fx.cct) ? fx.cct[0] : cct, cct)),
    tint: 0,
    colorMode: 'cct',
    hue: 340,
    sat: 1,
    effect: 'none',
    modeling: true,
    group,
    channel: 1,
    enabled: true,
    visible: true,
    locked: false,
    castShadow: true,
    stand: { type: fx.defaultStand, armLength: 0.8, armElev: 15, armYaw: null },
    roll: 0,
    position,
    target,
    aimLock: true,
    filters: [],
    gobo: defaultGobo(),
  }
  if (fx.head === 'tube') l.roll = 0
  if (fx.head === 'bulb') l.aimLock = false
  return l
}

export function lightLabel(l: LightItem) {
  if (l.name) return l.name
  const fx = getFixture(l.fixtureId)
  const mod = getModifier(l.modifierId)
  if (mod.kind === 'bare' || (mod.kind === 'fresnel' && fx.mount === 'fresnel')) return fx.short
  const short = mod.name
    .replace('Софтбокс ', 'СБ ')
    .replace('Портретна тарілка', 'Тарілка')
    .replace('Рефлектор стандартний 18 см', 'рефл. 18')
    .replace('Парасоля на відбиття', 'Парасоля')
    .replace('Глибока параболічна парасоля', 'Парабола')
    .replace('Параболічний рефлектор', 'Парабола')
    .replace('Лінза Френеля spot ↔ flood', 'лінза Френеля')
    .replace('Оптичний спот, лінза', 'Опт. спот')
    .replace(' (4 стулки) на рефлекторі', '')
  return `${fx.short} · ${short}`
}

const initial = () => {
  const key = makeLight('mono400', [-1.55, 2.25, 1.05], [0, 1.58, 0])
  key.id = 'light-key'
  key.name = 'Ключ'
  key.modifierId = 'sb-90'
  return {
    setupName: 'Новий сетап',
    studio: defaultStudio(),
    models: [defaultModel()],
    camera: defaultCamera(),
    lights: [key],
    panels: [] as PanelItem[],
    selection: null as Selection,
    view: 'orbit' as ViewMode,
    soloId: null as string | null,
    groupsOff: [] as GroupId[],
  }
}

type Tracked = Pick<SceneState, 'studio' | 'models' | 'camera' | 'lights' | 'panels'>

/** Кути панелі, щоб її лицьовий бік (+Z) дивився з точки from на точку to. */
export function panelFacing(from: Vec3, to: Vec3): { yaw: number; pitch: number } {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const dz = to[2] - from[2]
  const yaw = (Math.atan2(dx, dz) * 180) / Math.PI
  const pitch = (-Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI
  return { yaw: Math.round(yaw * 10) / 10, pitch: Math.round(pitch * 10) / 10 }
}

/** Нормаль лицьового боку панелі (Euler YXZ: yaw, pitch, roll). */
export function panelNormal(p: Pick<PanelItem, 'yaw' | 'pitch'>): Vec3 {
  const y = (p.yaw * Math.PI) / 180
  const x = (p.pitch * Math.PI) / 180
  return [Math.sin(y) * Math.cos(x), -Math.sin(x), Math.cos(y) * Math.cos(x)]
}

export function makePanel(typeId: string, position: Vec3, model: ModelItem | undefined): PanelItem {
  const d = getPanel(typeId)
  const chest = modelChestPoint(model)
  let pos: Vec3 = [position[0], d.y, position[2]]
  if (d.id === 'clamshell') {
    // під обличчям, перед моделлю, нахил угору
    const m = model?.position ?? [0, 0, 0]
    pos = [m[0], (model ? model.height : 1.7) * 0.6, m[2] + 0.55]
  }
  const face = panelFacing(pos, d.mount === 'floor' ? [chest[0], pos[1], chest[2]] : chest)
  return {
    id: 'panel-' + uid(),
    name: '',
    typeId,
    surface: d.surfaces[0],
    position: pos,
    yaw: face.yaw,
    pitch: d.mount === 'floor' ? 0 : face.pitch,
    roll: 0,
    visible: true,
    locked: false,
  }
}

export function panelLabel(p: PanelItem) {
  return p.name || getPanel(p.typeId).name
}

/** Throttle з переднім фронтом: у історію потрапляє стан ПЕРЕД початком перетягування. */
function leadingThrottle<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let last = 0
  return (...a: A) => {
    const now = performance.now()
    if (now - last > ms) fn(...a)
    last = now
  }
}

export const useScene = create<SceneState>()(
  persist(
    temporal(
      (set, get) => {
        const room = () => get().studio.roomHeight
        const patchLight = (id: string, fn: (l: LightItem) => LightItem) =>
          set((s) => ({ lights: s.lights.map((l) => (l.id === id ? clampToStand(fn(l), s.studio.roomHeight) : l)) }))
        return {
          ...initial(),
          gizmoMode: 'translate' as GizmoMode,
          snap: false,
          libraryTab: 'light',
          customGobos: [],
          viewfinderExpanded: false,
          gallery: [],
          setSetupName: (setupName) => set({ setupName }),
          updateStudio: (p) => set((s) => ({ studio: { ...s.studio, ...p } })),
          updateCamera: (p) => set((s) => ({ camera: { ...s.camera, ...p } })),
          addModel: (variant, position = [0.8, 0, 0]) => {
            const m: ModelItem = {
              ...defaultModel(),
              id: 'model-' + uid(),
              variant,
              name: variant === 'female' ? 'Манекен Ж' : 'Манекен Ч',
              height: variant === 'female' ? 1.7 : 1.82,
              position,
            }
            set((s) => ({ models: [...s.models, m], selection: { type: 'model', id: m.id } }))
          },
          updateModel: (id, p) =>
            set((s) => {
              const models = s.models.map((m) => (m.id === id ? { ...m, ...p } : m))
              // прилади з «наведенням» слідкують за головною моделлю
              const first = models[0]
              const lights =
                first && first.id === id && (p.position || p.height)
                  ? s.lights.map((l) => (l.aimLock ? { ...l, target: modelFacePoint(first) } : l))
                  : s.lights
              return { models, lights }
            }),
          addLight: (fixtureId = 'mono400', position) => {
            const s = get()
            const face = modelFacePoint(s.models[0])
            const p: Vec3 = position ? [position[0], 2.0, position[2]] : [1.6, 2.1, 1.6]
            const group = (['A', 'B', 'C', 'D', 'E', 'F'] as GroupId[])[Math.min(5, s.lights.length)]
            let l = makeLight(fixtureId, p, face, group)
            const fx = getFixture(fixtureId)
            if (fx.head === 'tube' || fx.head === 'neon') l.position[1] = 1.1
            if (fx.head === 'bulb') l = { ...l, position: [p[0], 2.4, p[2]], target: [p[0], 0, p[2]] }
            l = clampToStand(l, room())
            set((st) => ({ lights: [...st.lights, l], selection: { type: 'light', id: l.id } }))
          },
          updateLight: (id, p) => patchLight(id, (l) => ({ ...l, ...p })),
          updateLightMod: (id, p) => patchLight(id, (l) => ({ ...l, mod: { ...l.mod, ...p } })),
          updateLightStand: (id, p) => patchLight(id, (l) => ({ ...l, stand: { ...l.stand, ...p } })),
          setFixture: (id, fixtureId) =>
            patchLight(id, (l) => {
              const fx = getFixture(fixtureId)
              const was = getFixture(l.fixtureId)
              const next: LightItem = { ...l, fixtureId }
              if (!isCompatible(fixtureId, l.modifierId)) next.modifierId = fx.defaultModifier
              if (fx.category !== was.category) next.power = fx.category === 'impulse' ? -1 : 70
              if (Array.isArray(fx.cct)) next.cct = Math.min(fx.cct[1], Math.max(fx.cct[0], l.cct))
              else next.cct = fx.cct
              if (!fx.rgb) next.colorMode = 'cct'
              return next
            }),
          setModifier: (id, modifierId) =>
            patchLight(id, (l) => {
              if (!isCompatible(l.fixtureId, modifierId)) return l
              const mod = getModifier(modifierId)
              const grid = l.mod.grid && mod.grids?.includes(l.mod.grid) ? l.mod.grid : null
              return { ...l, modifierId, mod: { ...l.mod, grid } }
            }),
          aimLight: (id, at) => {
            const m = get().models[0]
            patchLight(id, (l) => ({ ...l, target: at === 'face' ? modelFacePoint(m) : modelChestPoint(m), aimLock: at === 'face' }))
          },
          addFilter: (id, f) => patchLight(id, (l) => ({ ...l, filters: [...(l.filters ?? []), f].slice(0, 6) })),
          removeFilter: (id, index) => patchLight(id, (l) => ({ ...l, filters: l.filters.filter((_, i) => i !== index) })),
          updateGobo: (id, p) => patchLight(id, (l) => ({ ...l, gobo: { ...l.gobo, ...p } })),
          addCustomGobo: (g) => set((s) => ({ customGobos: [...s.customGobos, g].slice(-12) })),
          removeCustomGobo: (gid) =>
            set((s) => ({
              customGobos: s.customGobos.filter((g) => g.id !== gid),
              lights: s.lights.map((l) => (l.gobo.id === 'custom:' + gid ? { ...l, gobo: { ...l.gobo, id: null } } : l)),
            })),
          addPanel: (typeId, position) => {
            const s = get()
            const p = makePanel(typeId, position ?? [-1.2, 0, 1.2], s.models[0])
            set({ panels: [...s.panels, p], selection: { type: 'panel', id: p.id } })
          },
          updatePanel: (id, p) =>
            set((s) => ({
              panels: s.panels.map((x) => {
                if (x.id !== id) return x
                const n = { ...x, ...p }
                const d = getPanel(n.typeId)
                // не нижче підлоги
                const minY = d.mount === 'floor' ? d.h / 2 : Math.max(0.05, d.h / 2 * Math.abs(Math.cos((n.pitch * Math.PI) / 180)) * 0.9)
                if (n.position[1] < minY) n.position = [n.position[0], minY, n.position[2]]
                if (!d.surfaces.includes(n.surface)) n.surface = d.surfaces[0]
                return n
              }),
            })),
          aimPanel: (id, how) => {
            const s = get()
            const p = s.panels.find((x) => x.id === id)
            if (!p) return
            const chest = modelChestPoint(s.models[0])
            const face = modelFacePoint(s.models[0])
            const aim = getPanel(p.typeId).id === 'clamshell' ? face : chest
            if (how === 'model') {
              s.updatePanel(id, panelFacing(p.position, aim))
              return
            }
            // бісектриса між напрямом на найсильніший прилад і на модель → відбиття летить у модель
            const strongest = s.lights
              .filter((l) => isLightActive(l, s))
              .map((l) => ({ l, k: Math.pow(2, getFixture(l.fixtureId).category === 'impulse' ? l.power : Math.log2(l.power / 100)) * (getFixture(l.fixtureId).energy ?? getFixture(l.fixtureId).watts ?? 1) }))
              .sort((a, b) => b.k - a.k)[0]?.l
            if (!strongest) {
              s.updatePanel(id, panelFacing(p.position, aim))
              return
            }
            const norm = (v: Vec3): Vec3 => {
              const L = Math.hypot(...v) || 1
              return [v[0] / L, v[1] / L, v[2] / L]
            }
            const a = norm([strongest.position[0] - p.position[0], strongest.position[1] - p.position[1], strongest.position[2] - p.position[2]])
            const b = norm([aim[0] - p.position[0], aim[1] - p.position[1], aim[2] - p.position[2]])
            const n: Vec3 = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
            s.updatePanel(id, panelFacing(p.position, [p.position[0] + n[0], p.position[1] + n[1], p.position[2] + n[2]]))
          },
          duplicateSelected: () => {
            const s = get()
            const sel = s.selection
            if (sel?.type === 'light') {
              const l = s.lights.find((x) => x.id === sel.id)
              if (!l) return
              const c: LightItem = { ...structuredClone(l), id: 'light-' + uid(), name: l.name ? l.name + ' 2' : '', locked: false }
              c.position = [l.position[0] + 0.5, l.position[1], l.position[2] + 0.3]
              set({ lights: [...s.lights, c], selection: { type: 'light', id: c.id } })
            }
            if (sel?.type === 'model') {
              const m = s.models.find((x) => x.id === sel.id)
              if (!m) return
              const c: ModelItem = { ...structuredClone(m), id: 'model-' + uid(), locked: false, position: [m.position[0] + 0.7, 0, m.position[2]] }
              set({ models: [...s.models, c], selection: { type: 'model', id: c.id } })
            }
            if (sel?.type === 'panel') {
              const p = s.panels.find((x) => x.id === sel.id)
              if (!p) return
              const c: PanelItem = { ...structuredClone(p), id: 'panel-' + uid(), locked: false, position: [p.position[0] + 0.5, p.position[1], p.position[2] + 0.3] }
              set({ panels: [...s.panels, c], selection: { type: 'panel', id: c.id } })
            }
          },
          removeSelected: () => {
            const sel = get().selection
            if (!sel) return
            if (sel.type === 'light') set((s) => ({ lights: s.lights.filter((l) => l.id !== sel.id), selection: null, soloId: s.soloId === sel.id ? null : s.soloId }))
            if (sel.type === 'model') set((s) => ({ models: s.models.filter((m) => m.id !== sel.id), selection: null }))
            if (sel.type === 'panel') set((s) => ({ panels: s.panels.filter((m) => m.id !== sel.id), selection: null }))
          },
          select: (selection) => set({ selection }),
          setView: (view) => set({ view }),
          setGizmoMode: (gizmoMode) => set({ gizmoMode }),
          setSnap: (snap) => set({ snap }),
          setSolo: (soloId) => set({ soloId }),
          toggleGroup: (g) => set((s) => ({ groupsOff: s.groupsOff.includes(g) ? s.groupsOff.filter((x) => x !== g) : [...s.groupsOff, g] })),
          setLibraryTab: (libraryTab) => set({ libraryTab }),
          setViewfinderExpanded: (viewfinderExpanded) => set({ viewfinderExpanded }),
          addShot: (shot) => set((s) => ({ gallery: [shot, ...s.gallery].slice(0, 40) })),
          removeShot: (id) => set((s) => ({ gallery: s.gallery.filter((g) => g.id !== id) })),
          resetScene: () => set({ ...initial() }),
        }
      },
      {
        limit: 100,
        partialize: (s): Tracked => ({ studio: s.studio, models: s.models, camera: s.camera, lights: s.lights, panels: s.panels }),
        equality: (a, b) => a.studio === b.studio && a.models === b.models && a.camera === b.camera && a.lights === b.lights && a.panels === b.panels,
        handleSet: (handleSet) => leadingThrottle(handleSet, 600),
      },
    ),
    {
      name: 'dina-light-studio/scene',
      version: 3,
      partialize: (s) => ({
        setupName: s.setupName,
        studio: s.studio,
        models: s.models,
        camera: s.camera,
        lights: s.lights,
        panels: s.panels,
        customGobos: s.customGobos,
        view: s.view,
        libraryTab: s.libraryTab,
        snap: s.snap,
      }),
      // v1 → v2: нова модель приладів; старий сетап світла замінюємо стартовим
      migrate: (persisted, version) => {
        const p = persisted as Partial<SceneState>
        if (version < 2) {
          const init = initial()
          return {
            ...p,
            lights: init.lights,
            camera: { ...init.camera, ...(p.camera ?? {}), aperture: init.camera.aperture, iso: init.camera.iso, locked: false },
            models: (p.models ?? init.models).map((m) => ({ ...m, locked: false })),
            panels: [],
            customGobos: [],
            studio: { ...defaultStudio(), ...(p.studio ?? {}) },
          } as never
        }
        if (version < 3) {
          // v2 → v3: фільтри, гобо, прапори/відбивачі, haze
          return {
            ...p,
            studio: { ...defaultStudio(), ...(p.studio ?? {}) },
            lights: (p.lights ?? []).map((l) => ({ ...l, filters: [], gobo: defaultGobo() })),
            panels: [],
            customGobos: [],
          } as never
        }
        return p as never
      },
    },
  ),
)

/** Чи світить прилад з урахуванням соло, груп і перемикача. */
export function isLightActive(l: LightItem, s: Pick<SceneState, 'soloId' | 'groupsOff'>) {
  if (!l.enabled) return false
  if (s.soloId) return s.soloId === l.id
  return !s.groupsOff.includes(l.group)
}
