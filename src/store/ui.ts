import { create } from 'zustand'
import type { SetupDoc } from './scene'

/** Стан інтерфейсу поза сценою: діалог експорту, модальні вікна галереї, тости. */
interface UIState {
  exportOpen: boolean
  exportShotId: string | null
  exportTab: ExportTab
  /** відкрите модальне вікно галереї (лайтбокс / порівняння) — гарячі клавіші сцени вимкнені */
  galleryModal: boolean
  toast: string | null
  presetsOpen: boolean
  setupsOpen: boolean
  startOpen: boolean
  tourOpen: boolean
  shortcutsOpen: boolean
  kitOpen: boolean
  assistantOpen: boolean
  planOpen: boolean
  setPlanOpen: (v: boolean) => void
  setAssistantOpen: (v: boolean) => void
  setKitOpen: (v: boolean) => void
  /** сетап, що прийшов за посиланням і чекає підтвердження */
  incoming: SetupDoc | null
  setIncoming: (d: SetupDoc | null) => void
  setShortcutsOpen: (v: boolean) => void
  setTourOpen: (v: boolean) => void
  /** вкладка нижньої панелі на телефоні (null — лише вʼюпорт) */
  mobileTab: MobileTab | null
  setMobileTab: (t: MobileTab | null) => void
  openPresets: () => void
  closePresets: () => void
  openSetups: () => void
  closeSetups: () => void
  setStartOpen: (v: boolean) => void
  openExport: (shotId?: string | null, tab?: ExportTab) => void
  closeExport: () => void
  setGalleryModal: (v: boolean) => void
  say: (t: string) => void
}

export type ExportTab = 'frame' | 'diagram' | 'sheet'
export type MobileTab = 'library' | 'viewfinder' | 'inspector' | 'scene' | 'gallery'

let toastTimer = 0

export const useUI = create<UIState>()((set) => ({
  exportOpen: false,
  exportShotId: null,
  exportTab: 'frame',
  galleryModal: false,
  toast: null,
  presetsOpen: false,
  setupsOpen: false,
  // стартовий екран — при кожному відкритті (у DEV можна пропустити ?nostart)
  startOpen: !new URLSearchParams(window.location.search).has('nostart'),
  mobileTab: 'viewfinder',
  tourOpen: false,
  shortcutsOpen: false,
  kitOpen: false,
  assistantOpen: false,
  planOpen: false,
  setPlanOpen: (planOpen) => set({ planOpen }),
  setAssistantOpen: (assistantOpen) => set({ assistantOpen }),
  setKitOpen: (kitOpen) => set({ kitOpen }),
  incoming: null,
  setIncoming: (incoming) => set({ incoming }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  setTourOpen: (tourOpen) => set({ tourOpen }),
  setMobileTab: (mobileTab) => set({ mobileTab }),
  openPresets: () => set({ presetsOpen: true, startOpen: false }),
  closePresets: () => set({ presetsOpen: false }),
  openSetups: () => set({ setupsOpen: true }),
  closeSetups: () => set({ setupsOpen: false }),
  setStartOpen: (startOpen) => set({ startOpen }),
  openExport: (shotId = null, tab = 'frame') => set({ exportOpen: true, exportShotId: shotId, exportTab: tab }),
  closeExport: () => set({ exportOpen: false }),
  setGalleryModal: (v) => set({ galleryModal: v }),
  say: (t) => {
    window.clearTimeout(toastTimer)
    set({ toast: t })
    toastTimer = window.setTimeout(() => set({ toast: null }), Math.max(2000, t.length * 55))
  },
}))
