/**
 * Збережені сетапи: список у localStorage + експорт/імпорт JSON-файлу сцени.
 */
import { useScene, uid, type SetupDoc } from '../store/scene'
import { frameBus, type FrameData } from '../three/frameBus'
import { downloadBlob, fileStem } from './export'

const KEY = 'dina-light-studio/setups'
export const DOC_APP = 'dina-visuelle-light-studio'
export const DOC_VERSION = 1

export interface SavedSetup {
  id: string
  name: string
  savedAt: number
  thumb?: string
  doc: SetupDoc
}

export function currentDoc(): SetupDoc {
  const s = useScene.getState()
  return structuredClone({
    app: DOC_APP,
    version: DOC_VERSION,
    setupName: s.setupName,
    studio: s.studio,
    models: s.models,
    camera: s.camera,
    lights: s.lights,
    panels: s.panels,
    props: s.props,
    customGobos: s.customGobos.filter((g) => s.lights.some((l) => l.gobo?.id === 'custom:' + g.id)),
  })
}

export function listSetups(): SavedSetup[] {
  try {
    const raw = localStorage.getItem(KEY)
    const arr = raw ? (JSON.parse(raw) as SavedSetup[]) : []
    return Array.isArray(arr) ? arr.sort((a, b) => b.savedAt - a.savedAt) : []
  } catch {
    return []
  }
}

function writeSetups(list: SavedSetup[]) {
  localStorage.setItem(KEY, JSON.stringify(list))
}

/** Мініатюра з останнього кадру видошукача. */
function grabThumb(): Promise<string | undefined> {
  return new Promise((resolve) => {
    if (!frameBus.hasListeners) return resolve(undefined)
    const t = setTimeout(() => {
      off()
      resolve(undefined)
    }, 600)
    const off = frameBus.subscribe((f: FrameData) => {
      clearTimeout(t)
      off()
      const src = document.createElement('canvas')
      src.width = f.width
      src.height = f.height
      src.getContext('2d')!.putImageData(new ImageData((f.clean ?? f.pixels) as unknown as Uint8ClampedArray<ArrayBuffer>, f.width, f.height), 0, 0)
      const k = 220 / Math.max(f.width, f.height)
      const c = document.createElement('canvas')
      c.width = Math.round(f.width * k)
      c.height = Math.round(f.height * k)
      c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
      resolve(c.toDataURL('image/jpeg', 0.8))
    })
  })
}

/** Зберегти поточну сцену в список (з тією ж назвою — перезаписати). */
export async function saveCurrent(): Promise<SavedSetup> {
  const doc = currentDoc()
  const name = doc.setupName || 'Без назви'
  const list = listSetups()
  const existing = list.find((x) => x.name === name)
  const entry: SavedSetup = { id: existing?.id ?? uid(), name, savedAt: Date.now(), thumb: (await grabThumb()) ?? existing?.thumb, doc }
  const next = [entry, ...list.filter((x) => x.id !== entry.id)]
  try {
    writeSetups(next)
  } catch {
    // переповнення сховища — без мініатюр
    writeSetups(next.map((x) => ({ ...x, thumb: undefined })))
  }
  return entry
}

export function deleteSetup(id: string) {
  writeSetups(listSetups().filter((x) => x.id !== id))
}

export function renameSetup(id: string, name: string) {
  writeSetups(listSetups().map((x) => (x.id === id ? { ...x, name, doc: { ...x.doc, setupName: name } } : x)))
}

export function exportJson(doc: SetupDoc = currentDoc()) {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' })
  downloadBlob(blob, `${fileStem(doc.setupName ?? 'setup')}.light.json`)
}

/** Перевірка й нормалізація файлу. Кидає помилку з людським повідомленням. */
export function parseDoc(text: string): SetupDoc {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('Файл не є JSON')
  }
  if (!raw || typeof raw !== 'object') throw new Error('Порожній або пошкоджений файл')
  const d = raw as Record<string, unknown>
  // підтримка «сирого» стану (з localStorage persist) — { state: {...} }
  const src = (d.state && typeof d.state === 'object' ? d.state : d) as Record<string, unknown>
  const isArr = (v: unknown) => v === undefined || Array.isArray(v)
  if (!isArr(src.lights) || !isArr(src.models) || !isArr(src.panels) || !isArr(src.props)) throw new Error('Невідомий формат сетапу')
  if (!src.lights && !src.models && !src.studio && !src.camera) throw new Error('У файлі немає сцени')
  const okVec = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x))
  const lights = ((src.lights as Record<string, unknown>[]) ?? []).filter((l) => l && typeof l.fixtureId === 'string' && okVec(l.position) && okVec(l.target))
  const models = ((src.models as Record<string, unknown>[]) ?? []).filter((m) => m && okVec(m.position))
  const panels = ((src.panels as Record<string, unknown>[]) ?? []).filter((p) => p && typeof p.typeId === 'string' && okVec(p.position))
  const props = ((src.props as Record<string, unknown>[]) ?? []).filter((p) => p && typeof p.type === 'string' && okVec(p.position))
  return {
    app: DOC_APP,
    version: DOC_VERSION,
    setupName: typeof src.setupName === 'string' ? src.setupName : 'Імпортований сетап',
    studio: (src.studio as SetupDoc['studio']) ?? {},
    camera: (src.camera as SetupDoc['camera']) ?? {},
    models: models as unknown as SetupDoc['models'],
    lights: lights as unknown as SetupDoc['lights'],
    panels: panels as unknown as SetupDoc['panels'],
    props: props as unknown as SetupDoc['props'],
    customGobos: (Array.isArray(src.customGobos) ? src.customGobos : []) as SetupDoc['customGobos'],
  }
}

export function pickJsonFile(): Promise<SetupDoc | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = async () => {
      const f = input.files?.[0]
      if (!f) return resolve(null)
      try {
        resolve(parseDoc(await f.text()))
      } catch (e) {
        reject(e)
      }
    }
    input.click()
  })
}
