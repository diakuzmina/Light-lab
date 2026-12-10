import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type AssistMode = 'none' | 'zebra' | 'false'
export type GridMode = 'none' | 'thirds' | 'golden'
export type Lang = 'uk' | 'en'

/** Налаштування інструментів і мови — не входять у сетап і не потрапляють в історію змін. */
interface ToolsState {
  assist: AssistMode
  grid: GridMode
  meter: boolean
  /** перетягування обʼєктів по колу навколо моделі (замість вільного руху по підлозі) */
  orbitDrag: boolean
  setOrbitDrag: (v: boolean) => void
  lang: Lang
  setAssist: (a: AssistMode) => void
  setGrid: (g: GridMode) => void
  setMeter: (v: boolean) => void
  setLang: (l: Lang) => void
}

export const useTools = create<ToolsState>()(
  persist(
    (set) => ({
      assist: 'none',
      grid: 'thirds',
      meter: false,
      orbitDrag: false,
      lang: 'uk',
      setAssist: (assist) => set({ assist }),
      setGrid: (grid) => set({ grid }),
      setMeter: (meter) => set({ meter }),
      setOrbitDrag: (orbitDrag) => set({ orbitDrag }),
      setLang: (lang) => set({ lang }),
    }),
    { name: 'dina-light-studio/tools', partialize: (s) => ({ assist: s.assist, grid: s.grid, lang: s.lang }) },
  ),
)
