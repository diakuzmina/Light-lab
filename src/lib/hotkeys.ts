/**
 * Дії гарячих клавіш, які не вміщаються в один рядок обробника:
 * буфер обміну, точний зсув, потужність по 1/3 стопа, соло, блокування, перебір приладів.
 */
import { useScene, uid, type LightItem, type PanelItem, type PropItem, type Vec3 } from '../store/scene'
import { getFixture } from '../data/fixtures'

type Clip = { type: 'light'; item: LightItem } | { type: 'panel'; item: PanelItem } | { type: 'prop'; item: PropItem }
let clip: Clip | null = null
let pasteCount = 0

function selected() {
  const s = useScene.getState()
  const sel = s.selection
  if (!sel) return null
  if (sel.type === 'light') {
    const item = s.lights.find((x) => x.id === sel.id)
    return item ? ({ type: 'light', item } as const) : null
  }
  if (sel.type === 'panel') {
    const item = s.panels.find((x) => x.id === sel.id)
    return item ? ({ type: 'panel', item } as const) : null
  }
  if (sel.type === 'prop') {
    const item = s.props.find((x) => x.id === sel.id)
    return item ? ({ type: 'prop', item } as const) : null
  }
  return null
}

/** Ctrl+C: запамʼятати вибраний прилад, панель чи предмет з усіма налаштуваннями. */
export function copySelected(): string | null {
  const cur = selected()
  if (!cur) return null
  clip = { type: cur.type, item: structuredClone(cur.item) } as Clip
  pasteCount = 0
  return cur.type
}

/** Ctrl+V: вставити копію поруч (кожна наступна — трохи далі). */
export function paste(): boolean {
  if (!clip) return false
  pasteCount++
  const d = 0.4 * pasteCount
  const s = useScene.getState()
  const shift = (p: Vec3): Vec3 => [p[0] + d, p[1], p[2] + d * 0.6]
  if (clip.type === 'light') {
    const c: LightItem = { ...structuredClone(clip.item), id: 'light-' + uid(), locked: false, position: shift(clip.item.position) }
    useScene.setState({ lights: [...s.lights, c], selection: { type: 'light', id: c.id } })
  } else if (clip.type === 'panel') {
    const c: PanelItem = { ...structuredClone(clip.item), id: 'panel-' + uid(), locked: false, position: shift(clip.item.position) }
    useScene.setState({ panels: [...s.panels, c], selection: { type: 'panel', id: c.id } })
  } else {
    const c: PropItem = { ...structuredClone(clip.item), id: 'prop-' + uid(), locked: false, position: shift(clip.item.position) }
    useScene.setState({ props: [...s.props, c], selection: { type: 'prop', id: c.id } })
  }
  return true
}

/** Стрілки: зсув вибраного обʼєкта по підлозі (x/z) або по висоті (y). */
export function nudge(dx: number, dy: number, dz: number) {
  const s = useScene.getState()
  const sel = s.selection
  if (!sel) return
  const add = (p: Vec3): Vec3 => [round(p[0] + dx), Math.max(0, round(p[1] + dy)), round(p[2] + dz)]
  if (sel.type === 'light') {
    const l = s.lights.find((x) => x.id === sel.id)
    if (l && !l.locked) s.updateLight(l.id, { position: add(l.position) })
  } else if (sel.type === 'panel') {
    const p = s.panels.find((x) => x.id === sel.id)
    if (p && !p.locked) s.updatePanel(p.id, { position: add(p.position) })
  } else if (sel.type === 'prop') {
    const p = s.props.find((x) => x.id === sel.id)
    if (p && !p.locked) s.updateProp(p.id, { position: add(p.position) })
  } else if (sel.type === 'model') {
    const m = s.models.find((x) => x.id === sel.id)
    if (m && !m.locked) s.updateModel(m.id, { position: [round(m.position[0] + dx), 0, round(m.position[2] + dz)] })
  } else if (sel.type === 'camera' && !s.camera.locked) {
    const c = s.camera
    s.updateCamera({
      position: [round(c.position[0] + dx), Math.max(0.2, round(c.position[1] + dy)), round(c.position[2] + dz)],
      target: [round(c.target[0] + dx), round(c.target[1] + dy), round(c.target[2] + dz)],
    })
  }
}
const round = (v: number) => Math.round(v * 1000) / 1000

/** [ і ]: потужність вибраного приладу на ±1/3 стопа. Повертає новий підпис для підказки. */
export function stepPower(dir: 1 | -1): LightItem | null {
  const s = useScene.getState()
  const sel = s.selection
  if (sel?.type !== 'light') return null
  const l = s.lights.find((x) => x.id === sel.id)
  if (!l) return null
  const impulse = getFixture(l.fixtureId).category === 'impulse'
  const power = impulse
    ? Math.min(0, Math.max(-8, Math.round(l.power * 3 + dir) / 3))
    : Math.min(100, Math.max(1, Math.round(l.power * Math.pow(2, dir / 3))))
  s.updateLight(l.id, { power })
  return { ...l, power }
}

/** S: соло вибраного приладу (повторно — вимкнути соло). */
export function toggleSolo(): boolean | null {
  const s = useScene.getState()
  const sel = s.selection
  if (sel?.type !== 'light') return null
  const on = s.soloId !== sel.id
  s.setSolo(on ? sel.id : null)
  return on
}

/** L: заблокувати чи розблокувати вибраний обʼєкт. */
export function toggleLock(): boolean | null {
  const s = useScene.getState()
  const sel = s.selection
  if (!sel) return null
  if (sel.type === 'light') {
    const l = s.lights.find((x) => x.id === sel.id)
    if (l) s.updateLight(l.id, { locked: !l.locked })
    return l ? !l.locked : null
  }
  if (sel.type === 'panel') {
    const p = s.panels.find((x) => x.id === sel.id)
    if (p) s.updatePanel(p.id, { locked: !p.locked })
    return p ? !p.locked : null
  }
  if (sel.type === 'prop') {
    const p = s.props.find((x) => x.id === sel.id)
    if (p) s.updateProp(p.id, { locked: !p.locked })
    return p ? !p.locked : null
  }
  if (sel.type === 'model') {
    const m = s.models.find((x) => x.id === sel.id)
    if (m) s.updateModel(m.id, { locked: !m.locked })
    return m ? !m.locked : null
  }
  if (sel.type === 'camera') {
    s.updateCamera({ locked: !s.camera.locked })
    return !s.camera.locked
  }
  return null
}

/** 1–9: вибрати прилад за номером у списку сцени. */
export function selectLightByIndex(i: number): boolean {
  const s = useScene.getState()
  const l = s.lights[i]
  if (!l) return false
  s.select({ type: 'light', id: l.id })
  return true
}

/** Tab / Shift+Tab: наступний чи попередній прилад. */
export function cycleLight(dir: 1 | -1): boolean {
  const s = useScene.getState()
  if (!s.lights.length) return false
  const cur = s.selection?.type === 'light' ? s.lights.findIndex((x) => x.id === (s.selection as { id: string }).id) : -1
  const n = s.lights.length
  const i = cur < 0 ? (dir > 0 ? 0 : n - 1) : (cur + dir + n) % n
  s.select({ type: 'light', id: s.lights[i].id })
  return true
}
