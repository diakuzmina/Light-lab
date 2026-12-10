import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AspectId } from '../data/camera'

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
  tripodHeight: number
  visible: boolean
}

export interface LightItem {
  id: string
  kind: 'softbox'
  name: string
  /** LED COB, Вт */
  watts: number
  /** потужність, % */
  power: number
  cct: number
  /** розмір софтбокса, м */
  boxW: number
  boxH: number
  position: Vec3
  target: Vec3
  enabled: boolean
  visible: boolean
  castShadow: boolean
}

export type Selection =
  | { type: 'studio' }
  | { type: 'camera' }
  | { type: 'model'; id: string }
  | { type: 'light'; id: string }
  | null

export type ViewMode = 'orbit' | 'top' | 'camera'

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
  libraryTab: string
  viewfinderExpanded: boolean
  gallery: Shot[]
  setSetupName: (name: string) => void
  updateStudio: (p: Partial<Studio>) => void
  updateCamera: (p: Partial<PhysCamera>) => void
  addModel: (variant: ModelItem['variant'], position?: Vec3) => void
  updateModel: (id: string, p: Partial<ModelItem>) => void
  addLight: (position?: Vec3) => void
  updateLight: (id: string, p: Partial<LightItem>) => void
  removeSelected: () => void
  select: (s: Selection) => void
  setView: (v: ViewMode) => void
  setLibraryTab: (t: string) => void
  setViewfinderExpanded: (v: boolean) => void
  addShot: (s: Shot) => void
  removeShot: (id: string) => void
  resetScene: () => void
}

export const uid = () => Math.random().toString(36).slice(2, 9)

/** Точка, куди «дивляться» прилади за замовчуванням — обличчя моделі. */
export function modelFacePoint(m: ModelItem | undefined): Vec3 {
  if (!m) return [0, 1.55, 0]
  return [m.position[0], m.position[1] + m.height * 0.93, m.position[2]]
}

export function modelChestPoint(m: ModelItem | undefined): Vec3 {
  if (!m) return [0, 1.3, 0]
  return [m.position[0], m.position[1] + m.height * 0.78, m.position[2]]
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
})

const defaultCamera = (): PhysCamera => ({
  bodyId: 'a6400',
  sensorId: 'apsc',
  lensId: 'l56',
  focal: 56,
  aperture: 2.8,
  shutter: 1 / 125,
  iso: 400,
  wbK: 5600,
  aspect: '4:5',
  position: [0, 1.5, 4.2],
  target: [0, 1.25, 0],
  tripodHeight: 1.5,
  visible: true,
})

export const makeSoftbox = (position: Vec3 = [-1.55, 2.25, 1.05], target: Vec3 = [0, 1.58, 0]): LightItem => ({
  id: 'light-' + uid(),
  kind: 'softbox',
  name: 'COB 300 + софтбокс 90×90',
  watts: 300,
  power: 80,
  cct: 5600,
  boxW: 0.9,
  boxH: 0.9,
  position,
  target,
  enabled: true,
  visible: true,
  castShadow: true,
})

const initial = () => ({
  setupName: 'Новий сетап',
  studio: defaultStudio(),
  models: [defaultModel()],
  camera: defaultCamera(),
  lights: [{ ...makeSoftbox(), id: 'light-key', name: 'Ключ · COB 300 + софтбокс 90' }],
  selection: null as Selection,
  view: 'orbit' as ViewMode,
})

export const useScene = create<SceneState>()(
  persist(
    (set, get) => ({
      ...initial(),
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
      updateModel: (id, p) => set((s) => ({ models: s.models.map((m) => (m.id === id ? { ...m, ...p } : m)) })),
      addLight: (position) => {
        const face = modelFacePoint(get().models[0])
        const l = makeSoftbox(position ?? [1.6, 2.1, 1.6], face)
        if (position) l.position = [position[0], 2.0, position[2]]
        set((s) => ({ lights: [...s.lights, l], selection: { type: 'light', id: l.id } }))
      },
      updateLight: (id, p) => set((s) => ({ lights: s.lights.map((l) => (l.id === id ? { ...l, ...p } : l)) })),
      removeSelected: () => {
        const sel = get().selection
        if (!sel) return
        if (sel.type === 'light') set((s) => ({ lights: s.lights.filter((l) => l.id !== sel.id), selection: null }))
        if (sel.type === 'model') set((s) => ({ models: s.models.filter((m) => m.id !== sel.id), selection: null }))
      },
      select: (selection) => set({ selection }),
      setView: (view) => set({ view }),
      setLibraryTab: (libraryTab) => set({ libraryTab }),
      setViewfinderExpanded: (viewfinderExpanded) => set({ viewfinderExpanded }),
      addShot: (shot) => set((s) => ({ gallery: [shot, ...s.gallery].slice(0, 40) })),
      removeShot: (id) => set((s) => ({ gallery: s.gallery.filter((g) => g.id !== id) })),
      resetScene: () => set({ ...initial() }),
    }),
    {
      name: 'dina-light-studio/scene',
      version: 1,
      partialize: (s) => ({
        setupName: s.setupName,
        studio: s.studio,
        models: s.models,
        camera: s.camera,
        lights: s.lights,
        view: s.view,
        libraryTab: s.libraryTab,
      }),
    },
  ),
)

export function getSelectedObject(s: SceneState) {
  const sel = s.selection
  if (!sel) return null
  if (sel.type === 'light') return s.lights.find((l) => l.id === sel.id) ?? null
  if (sel.type === 'model') return s.models.find((m) => m.id === sel.id) ?? null
  if (sel.type === 'camera') return s.camera
  return s.studio
}
