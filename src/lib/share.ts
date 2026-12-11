/**
 * Поширення посиланням: сетап або профіль обладнання стискається (deflate) і кладеться
 * в хеш адреси — #s=… чи #kit=…. Сервер не потрібен, хеш не йде на сервер узагалі.
 */
import { defaultCamera, defaultModel, defaultStudio, makeLight, makePanel, makeProp, type SetupDoc } from '../store/scene'
import { currentDoc, parseDoc } from './setups'
import { useUI } from '../store/ui'

/** округлення чисел до 3 знаків (мм, тисячні стопа) — коротше посилання */
const round = (_k: string, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e3) / 1e3 : v)

/* ───────── Лише відмінності від стандартних значень ───────── */

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const same = (a: unknown, b: unknown) => JSON.stringify(a, round) === JSON.stringify(b, round)

/** Прибрати поля, що збігаються зі зразком (рекурсивно для вкладених обʼєктів). */
function strip(v: unknown, t: unknown): unknown {
  if (!isObj(v) || !isObj(t)) return v
  const out: Obj = {}
  for (const [k, x] of Object.entries(v)) {
    if (x === undefined || same(x, t[k])) continue
    out[k] = isObj(x) && isObj(t[k]) ? strip(x, t[k]) : x
  }
  return out
}
/** Зворотне: доповнити відсутні поля зі зразка. */
function fill(v: unknown, t: unknown): unknown {
  if (!isObj(v) || !isObj(t)) return v ?? t
  const out: Obj = { ...t }
  for (const [k, x] of Object.entries(v)) out[k] = isObj(x) && isObj(t[k]) ? fill(x, t[k]) : x
  return out
}

const O: [number, number, number] = [0, 0, 0]
type Tpl = (x: Obj) => unknown
const LISTS: [keyof SetupDoc, Tpl][] = [
  ['lights', (x) => makeLight(String(x.fixtureId), O, O, (x.group as never) ?? 'A')],
  ['models', () => defaultModel()],
  ['panels', (x) => makePanel(String(x.typeId), O, undefined)],
  ['props', (x) => makeProp(x.type as never, O, undefined)],
]

export function compact(doc: SetupDoc): Obj {
  const d = doc as unknown as Obj
  const out: Obj = { ...d, z: 1, app: undefined, studio: strip(d.studio, defaultStudio()), camera: strip(d.camera, defaultCamera()) }
  for (const [k, tpl] of LISTS) {
    const list = d[k]
    if (Array.isArray(list)) out[k] = list.map((x: Obj) => {
      try {
        // своя картина важить сотні КБ — у посилання не кладемо, там буде стандартний живопис
        if (k === 'props' && x.image) x = { ...x, image: undefined, color: 'dusk' }
        const t = tpl(x) as Obj
        // ці поля потрібні, щоб на іншому боці зібрати зразок
        return { ...(strip(x, t) as Obj), fixtureId: x.fixtureId, typeId: x.typeId, type: x.type, group: x.group }
      } catch {
        return x
      }
    })
  }
  return out
}

export function expand(raw: Obj): Obj {
  if (raw.z !== 1) return raw
  const out: Obj = { ...raw, studio: fill(raw.studio, defaultStudio()), camera: fill(raw.camera, defaultCamera()) }
  delete out.z
  for (const [k, tpl] of LISTS) {
    const list = raw[k]
    if (Array.isArray(list)) out[k] = list.map((x: Obj) => {
      try {
        return fill(x, tpl(x))
      } catch {
        return x
      }
    })
  }
  return out
}

function b64url(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function unb64url(s: string) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const res = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream))
  return new Uint8Array(await res.arrayBuffer())
}

export async function packJson(value: unknown): Promise<string> {
  const json = JSON.stringify(value, round)
  return b64url(await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw')))
}

export async function unpackJson(code: string): Promise<unknown> {
  const bytes = await pipe(unb64url(code), new DecompressionStream('deflate-raw'))
  return JSON.parse(new TextDecoder().decode(bytes))
}

const base = () => window.location.origin + window.location.pathname

/** межа, після якої свої PNG-гобо не кладемо в посилання */
const MAX_CODE = 12000

export async function setupLink(doc: SetupDoc = currentDoc()): Promise<{ url: string; droppedGobos: boolean; glb: boolean }> {
  const lean = compact(doc)
  let code = await packJson(lean)
  let droppedGobos = false
  if (code.length > MAX_CODE && doc.customGobos?.length) {
    code = await packJson({ ...lean, customGobos: [] })
    droppedGobos = true
  }
  return { url: `${base()}#s=${code}`, droppedGobos, glb: (doc.models ?? []).some((m) => m.kind === 'glb') }
}

export async function kitLink(kit: unknown) {
  return `${base()}#kit=${await packJson(kit)}`
}

export type SharedPayload = { kind: 'setup'; doc: SetupDoc } | { kind: 'kit'; data: unknown } | { kind: 'error'; message: string }

/** Прочитати хеш адреси (один раз на старті) і прибрати його з рядка адреси. */
export async function readSharedHash(): Promise<SharedPayload | null> {
  const h = window.location.hash
  const m = /^#(s|kit)=([A-Za-z0-9_-]+)/.exec(h)
  if (!m) return null
  history.replaceState(null, '', base() + window.location.search)
  try {
    const raw = await unpackJson(m[2])
    if (m[1] === 'kit') return { kind: 'kit', data: raw }
    return { kind: 'setup', doc: parseDoc(JSON.stringify(expand(raw as Obj))) }
  } catch {
    return { kind: 'error', message: 'Посилання пошкоджене або обрізане' }
  }
}

/** Скопіювати посилання (на телефоні — системне меню «Поділитися»). */
export async function deliverLink(url: string, title: string, okMsg = 'Посилання скопійовано') {
  const say = useUI.getState().say
  const touch = window.matchMedia('(pointer: coarse)').matches
  if (touch && navigator.share) {
    try {
      await navigator.share({ title, url })
      return true
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return false
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    say(okMsg)
    return true
  } catch {
    window.prompt('Скопіюй посилання:', url)
    return true
  }
}

export async function shareCurrentSetup() {
  const doc = currentDoc()
  const { url, droppedGobos, glb } = await setupLink(doc)
  const ok = await deliverLink(url, doc.setupName || 'Light Studio')
  if (ok && (droppedGobos || glb)) {
    setTimeout(
      () => useUI.getState().say(glb ? 'Скопійовано. Свої моделі .glb у посилання не входять' : 'Скопійовано. Свої PNG-гобо завеликі для посилання'),
      2100,
    )
  }
}
