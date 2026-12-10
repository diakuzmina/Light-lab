import { create } from 'zustand'

/** Стан інтерфейсу поза сценою: діалог експорту, модальні вікна галереї, тости. */
interface UIState {
  exportOpen: boolean
  exportShotId: string | null
  exportTab: ExportTab
  /** відкрите модальне вікно галереї (лайтбокс / порівняння) — гарячі клавіші сцени вимкнені */
  galleryModal: boolean
  toast: string | null
  openExport: (shotId?: string | null, tab?: ExportTab) => void
  closeExport: () => void
  setGalleryModal: (v: boolean) => void
  say: (t: string) => void
}

export type ExportTab = 'frame' | 'diagram' | 'sheet'

let toastTimer = 0

export const useUI = create<UIState>()((set) => ({
  exportOpen: false,
  exportShotId: null,
  exportTab: 'frame',
  galleryModal: false,
  toast: null,
  openExport: (shotId = null, tab = 'frame') => set({ exportOpen: true, exportShotId: shotId, exportTab: tab }),
  closeExport: () => set({ exportOpen: false }),
  setGalleryModal: (v) => set({ galleryModal: v }),
  say: (t) => {
    window.clearTimeout(toastTimer)
    set({ toast: t })
    toastTimer = window.setTimeout(() => set({ toast: null }), 2000)
  },
}))
