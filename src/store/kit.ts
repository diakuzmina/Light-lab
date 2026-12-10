/**
 * Профілі обладнання: «що реально є в студії / в кофрі». Кількість кожного приладу,
 * насадки й прапора/відбивача. Бібліотека може показувати лише наявне, а сцена —
 * попереджати, чого бракує.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { FIXTURES, MODIFIERS, getFixture, getModifier } from '../data/fixtures'
import { PANELS, getPanel } from '../data/panels'
import type { LightItem, PanelItem } from './scene'

/** ключі: f:<fixtureId>, m:<modifierId>, p:<panelTypeId> */
export type KitItems = Record<string, number>

export interface Kit {
  id: string
  name: string
  items: KitItems
}

interface KitState {
  kits: Kit[]
  activeId: string | null
  /** бібліотека показує лише наявне в активному профілі */
  onlyMine: boolean
  setActive: (id: string | null) => void
  setOnlyMine: (v: boolean) => void
  addKit: (name: string, items?: KitItems) => string
  renameKit: (id: string, name: string) => void
  removeKit: (id: string) => void
  setQty: (id: string, key: string, qty: number) => void
}

const kid = () => Math.random().toString(36).slice(2, 9)

export const useKit = create<KitState>()(
  persist(
    (set) => ({
      kits: [],
      activeId: null,
      onlyMine: false,
      setActive: (activeId) => set({ activeId }),
      setOnlyMine: (onlyMine) => set({ onlyMine }),
      addKit: (name, items = {}) => {
        const id = kid()
        set((s) => ({ kits: [...s.kits, { id, name, items: { ...items } }], activeId: id }))
        return id
      },
      renameKit: (id, name) => set((s) => ({ kits: s.kits.map((k) => (k.id === id ? { ...k, name } : k)) })),
      removeKit: (id) =>
        set((s) => {
          const kits = s.kits.filter((k) => k.id !== id)
          return { kits, activeId: s.activeId === id ? (kits[0]?.id ?? null) : s.activeId, onlyMine: kits.length ? s.onlyMine : false }
        }),
      setQty: (id, key, qty) =>
        set((s) => ({
          kits: s.kits.map((k) => {
            if (k.id !== id) return k
            const items = { ...k.items }
            if (qty > 0) items[key] = Math.min(99, Math.round(qty))
            else delete items[key]
            return { ...k, items }
          }),
        })),
    }),
    { name: 'dina-light-studio/kits', version: 1 },
  ),
)

export function activeKit(s: Pick<KitState, 'kits' | 'activeId'> = useKit.getState()): Kit | null {
  return s.kits.find((k) => k.id === s.activeId) ?? null
}

/** Насадки, що є частиною самого приладу (лінза френеля, дифузор панелі) — не рахуємо окремо. */
function integralModifier(l: Pick<LightItem, 'fixtureId' | 'modifierId'>) {
  if (l.modifierId === 'bare') return true
  const f = getFixture(l.fixtureId)
  const m = getModifier(l.modifierId)
  if (!m) return true
  if (m.kind === 'fresnel' && f.mount === 'fresnel') return true
  return false
}

/** Скільки чого потрібно для сцени. */
export function sceneUsage(lights: Pick<LightItem, 'fixtureId' | 'modifierId'>[], panels: Pick<PanelItem, 'typeId'>[]): KitItems {
  const u: KitItems = {}
  const add = (k: string) => (u[k] = (u[k] ?? 0) + 1)
  for (const l of lights) {
    add('f:' + l.fixtureId)
    if (!integralModifier(l)) add('m:' + l.modifierId)
  }
  for (const p of panels) add('p:' + p.typeId)
  return u
}

export function itemName(key: string) {
  const [t, id] = [key.slice(0, 1), key.slice(2)]
  if (t === 'f') return FIXTURES.find((f) => f.id === id)?.name ?? id
  if (t === 'm') return MODIFIERS.find((m) => m.id === id)?.name ?? id
  return PANELS.find((p) => p.id === id) ? getPanel(id).name : id
}

export interface Shortage {
  key: string
  name: string
  need: number
  have: number
}

export function shortages(kit: Kit, usage: KitItems): Shortage[] {
  const order = (k: string) => 'fmp'.indexOf(k[0])
  return Object.entries(usage)
    .filter(([k, n]) => (kit.items[k] ?? 0) < n)
    .sort((a, b) => order(a[0]) - order(b[0]))
    .map(([key, need]) => ({ key, name: itemName(key), need, have: kit.items[key] ?? 0 }))
}

/** Перевірка й нормалізація профілю з посилання. */
export function parseKit(raw: unknown): { name: string; items: KitItems } | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!r.items || typeof r.items !== 'object') return null
  const items: KitItems = {}
  for (const [k, v] of Object.entries(r.items as Record<string, unknown>)) {
    if (!/^[fmp]:[\w-]+$/.test(k) || typeof v !== 'number' || !(v > 0)) continue
    items[k] = Math.min(99, Math.round(v))
  }
  return { name: typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 60) : 'Профіль з посилання', items }
}
