/**
 * Прапори, негативна заливка, відбивачі й рами дифузії (скрім).
 * Розміри в метрах, як у реальних виробів.
 */
export type PanelKind = 'flag' | 'neg' | 'reflector' | 'scrim'
export type PanelMount = 'cstand' | 'stand' | 'floor' | 'table' | 'low' | 'rolling'

export type SurfaceId = 'black' | 'white' | 'silver' | 'gold' | 'sunfire' | 'poly' | 'grid14' | 'grid12' | 'gridfull' | 'silk'

export interface Surface {
  id: SurfaceId
  name: string
  hex: string
  /** коефіцієнт відбиття лицьового боку */
  reflect: number
  /** частка дзеркального (спрямованого) відбиття */
  spec: number
  /** колір відбитого світла (множник, лінійний) */
  tint: [number, number, number]
  /** пропускання тканини (скрім) */
  transmit?: number
  /** кут розсіювання дзеркальної частини, ° */
  specBeam?: number
}

export const SURFACES: Record<SurfaceId, Surface> = {
  black: { id: 'black', name: 'Чорний', hex: '#0c0c0d', reflect: 0.04, spec: 0, tint: [1, 1, 1] },
  white: { id: 'white', name: 'Білий', hex: '#ecebe6', reflect: 0.8, spec: 0, tint: [1, 1, 1] },
  silver: { id: 'silver', name: 'Срібний', hex: '#c9cbd0', reflect: 0.85, spec: 0.75, tint: [1, 1, 1], specBeam: 55 },
  gold: { id: 'gold', name: 'Золотий', hex: '#d9a94d', reflect: 0.72, spec: 0.75, tint: [1.12, 0.86, 0.5], specBeam: 55 },
  sunfire: { id: 'sunfire', name: 'Sunfire', hex: '#dcc08f', reflect: 0.78, spec: 0.6, tint: [1.06, 0.95, 0.78], specBeam: 60 },
  poly: { id: 'poly', name: 'Пінопласт', hex: '#f3f2ee', reflect: 0.85, spec: 0, tint: [1, 1, 1] },
  grid14: { id: 'grid14', name: 'Grid cloth 1/4', hex: '#efeee9', reflect: 0.2, spec: 0, tint: [1, 1, 1], transmit: 0.7 },
  grid12: { id: 'grid12', name: 'Grid cloth 1/2', hex: '#efeee9', reflect: 0.3, spec: 0, tint: [1, 1, 1], transmit: 0.5 },
  gridfull: { id: 'gridfull', name: 'Full grid cloth', hex: '#f4f3ef', reflect: 0.45, spec: 0, tint: [1, 1, 1], transmit: 0.25 },
  silk: { id: 'silk', name: 'Шовк (silk)', hex: '#f6f1e6', reflect: 0.35, spec: 0, tint: [1.0, 0.99, 0.96], transmit: 0.45 },
}

export interface PanelDef {
  id: string
  name: string
  kind: PanelKind
  shape: 'rect' | 'disc'
  w: number
  h: number
  surfaces: SurfaceId[]
  mount: PanelMount
  /** типова висота центру над підлогою, м */
  y: number
  /** зворотний бік (для 5-в-1) */
  back?: SurfaceId
  /** двобічний: зворот — протилежна поверхня (чорне ↔ біле), можна перевернути */
  flip?: boolean
}

const FIVE: SurfaceId[] = ['white', 'silver', 'gold', 'sunfire', 'black']
const FABRICS: SurfaceId[] = ['grid14', 'grid12', 'gridfull', 'silk']

export const PANELS: PanelDef[] = [
  // Прапори
  { id: 'roll-flag', name: 'Прапор на колесах 1.2×1.8 (чорний / білий)', kind: 'flag', shape: 'rect', w: 1.2, h: 1.8, surfaces: ['black', 'white'], mount: 'rolling', y: 1.2, flip: true },
  { id: 'roll-flag-1x2', name: 'Прапор на колесах 1×2 (чорний / білий)', kind: 'flag', shape: 'rect', w: 1, h: 2, surfaces: ['black', 'white'], mount: 'rolling', y: 1.25, flip: true },
  { id: 'flag-30x45', name: 'Прапор 30×45', kind: 'flag', shape: 'rect', w: 0.3, h: 0.45, surfaces: ['black'], mount: 'cstand', y: 1.7 },
  { id: 'flag-45x60', name: 'Прапор 45×60', kind: 'flag', shape: 'rect', w: 0.45, h: 0.6, surfaces: ['black'], mount: 'cstand', y: 1.7 },
  { id: 'flag-60x90', name: 'Прапор 60×90', kind: 'flag', shape: 'rect', w: 0.6, h: 0.9, surfaces: ['black'], mount: 'cstand', y: 1.7 },
  { id: 'flag-120', name: 'Прапор 120×120', kind: 'flag', shape: 'rect', w: 1.2, h: 1.2, surfaces: ['black'], mount: 'cstand', y: 1.8 },
  { id: 'floppy', name: 'Флопі 1.2×1.2 (складений)', kind: 'flag', shape: 'rect', w: 1.2, h: 1.2, surfaces: ['black'], mount: 'cstand', y: 1.8 },
  { id: 'floppy-open', name: 'Флопі розкритий 1.2×2.4', kind: 'flag', shape: 'rect', w: 1.2, h: 2.4, surfaces: ['black'], mount: 'cstand', y: 1.8 },
  { id: 'cutter', name: 'Катер 25×120', kind: 'flag', shape: 'rect', w: 0.25, h: 1.2, surfaces: ['black'], mount: 'cstand', y: 1.8 },
  { id: 'finger', name: 'Палець 10×45', kind: 'flag', shape: 'rect', w: 0.1, h: 0.45, surfaces: ['black'], mount: 'cstand', y: 1.7 },
  { id: 'dot-15', name: 'Дот Ø15', kind: 'flag', shape: 'disc', w: 0.15, h: 0.15, surfaces: ['black'], mount: 'cstand', y: 1.7 },
  { id: 'dot-25', name: 'Дот Ø25', kind: 'flag', shape: 'disc', w: 0.25, h: 0.25, surfaces: ['black'], mount: 'cstand', y: 1.7 },
  // Негативна заливка
  { id: 'vflat-black', name: 'V-flat чорний 1.2×2.4', kind: 'neg', shape: 'rect', w: 1.2, h: 2.4, surfaces: ['black'], mount: 'floor', y: 1.2, back: 'white' },
  { id: 'neg-solid', name: 'Чорне полотно 2.4×2.4', kind: 'neg', shape: 'rect', w: 2.4, h: 2.4, surfaces: ['black'], mount: 'stand', y: 1.6 },
  // Відбивачі
  { id: 'r5-80', name: 'Відбивач 5-в-1 Ø80', kind: 'reflector', shape: 'disc', w: 0.8, h: 0.8, surfaces: FIVE, mount: 'stand', y: 1.2, back: 'white' },
  { id: 'r5-110', name: 'Відбивач 5-в-1 Ø110', kind: 'reflector', shape: 'disc', w: 1.1, h: 1.1, surfaces: FIVE, mount: 'stand', y: 1.2, back: 'white' },
  { id: 'panel-1x15', name: 'Панель-відбивач 1×1.5', kind: 'reflector', shape: 'rect', w: 1, h: 1.5, surfaces: ['white', 'silver', 'gold', 'black'], mount: 'stand', y: 1.3, back: 'black' },
  { id: 'vflat-white', name: 'V-flat білий 1.2×2.4', kind: 'reflector', shape: 'rect', w: 1.2, h: 2.4, surfaces: ['white'], mount: 'floor', y: 1.2, back: 'black' },
  { id: 'poly-1x2', name: 'Пінопласт (polyboard) 1×2', kind: 'reflector', shape: 'rect', w: 1, h: 2, surfaces: ['poly'], mount: 'stand', y: 1.1 },
  { id: 'clamshell', name: '«Клешня» під обличчям', kind: 'reflector', shape: 'disc', w: 0.8, h: 0.8, surfaces: ['white', 'silver', 'gold', 'sunfire'], mount: 'low', y: 1.05, back: 'white' },
  { id: 'table', name: 'Настільний відбивач 60×40', kind: 'reflector', shape: 'rect', w: 0.6, h: 0.4, surfaces: ['white', 'silver', 'gold'], mount: 'table', y: 0.25, back: 'white' },
  // Дифузія
  { id: 'scrim-1x1', name: 'Рама дифузії 1×1', kind: 'scrim', shape: 'rect', w: 1, h: 1, surfaces: FABRICS, mount: 'stand', y: 1.6 },
  { id: 'scrim-12x18', name: 'Рама дифузії 1.2×1.8', kind: 'scrim', shape: 'rect', w: 1.2, h: 1.8, surfaces: FABRICS, mount: 'stand', y: 1.6 },
  { id: 'over-18', name: 'Рама над головою 1.8×1.8', kind: 'scrim', shape: 'rect', w: 1.8, h: 1.8, surfaces: FABRICS, mount: 'stand', y: 2.6 },
  { id: 'over-36', name: 'Рама над головою 3.6×3.6 (батерфляй)', kind: 'scrim', shape: 'rect', w: 3.6, h: 3.6, surfaces: FABRICS, mount: 'stand', y: 3 },
  { id: 'over-6', name: 'Рама 6×6 м (сонце надворі)', kind: 'scrim', shape: 'rect', w: 6, h: 6, surfaces: FABRICS, mount: 'stand', y: 3.4 },
  { id: 'scrim-24x24', name: 'Рама дифузії 2.4×2.4', kind: 'scrim', shape: 'rect', w: 2.4, h: 2.4, surfaces: FABRICS, mount: 'stand', y: 1.7 },
]

export const PANEL_GROUPS: { label: string; kind: PanelKind }[] = [
  { label: 'Прапори', kind: 'flag' },
  { label: 'Негативна заливка', kind: 'neg' },
  { label: 'Відбивачі', kind: 'reflector' },
  { label: 'Дифузія (скрім)', kind: 'scrim' },
]

export function getPanel(id: string): PanelDef {
  return PANELS.find((p) => p.id === id) ?? PANELS[0]
}

export const panelArea = (d: PanelDef) => (d.shape === 'disc' ? (Math.PI / 4) * d.w * d.h : d.w * d.h)
