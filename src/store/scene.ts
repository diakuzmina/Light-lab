import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { temporal } from 'zundo'
import type { AspectId } from '../data/camera'
import { getFixture, getModifier, getStand, isCompatible, type GroupId, type StandType } from '../data/fixtures'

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
}

export type Selection =
  | { type: 'studio' }
  | { type: 'camera' }
  | { type: 'model'; id: string }
  | { type: 'light'; id: string }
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
    selection: null as Selection,
    view: 'orbit' as ViewMode,
    soloId: null as string | null,
    groupsOff: [] as GroupId[],
  }
}

type Tracked = Pick<SceneState, 'studio' | 'models' | 'camera' | 'lights'>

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
          },
          removeSelected: () => {
            const sel = get().selection
            if (!sel) return
            if (sel.type === 'light') set((s) => ({ lights: s.lights.filter((l) => l.id !== sel.id), selection: null, soloId: s.soloId === sel.id ? null : s.soloId }))
            if (sel.type === 'model') set((s) => ({ models: s.models.filter((m) => m.id !== sel.id), selection: null }))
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
        partialize: (s): Tracked => ({ studio: s.studio, models: s.models, camera: s.camera, lights: s.lights }),
        equality: (a, b) => a.studio === b.studio && a.models === b.models && a.camera === b.camera && a.lights === b.lights,
        handleSet: (handleSet) => leadingThrottle(handleSet, 600),
      },
    ),
    {
      name: 'dina-light-studio/scene',
      version: 2,
      partialize: (s) => ({
        setupName: s.setupName,
        studio: s.studio,
        models: s.models,
        camera: s.camera,
        lights: s.lights,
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
