import type { Studio, StudioWindow } from '../store/scene'

export interface RoomPreset {
  id: string
  name: string
  meta: string
  studio: Partial<Studio>
}

const win = (wall: StudioWindow['wall'], pos: number, width: number, height: number, sill: number): StudioWindow => ({ wall, pos, width, height, sill })

/** Готові приміщення. Розміри — ширина × глибина × висота, м. */
export const ROOMS: RoomPreset[] = [
  {
    id: 'cyc',
    name: 'Студія з циклорамою',
    meta: '14 × 12 × 5.5 м · біла цикло',
    studio: { cyc: true, cycShape: 'L', cycWidth: 8, cycDepth: 7, cycHeight: 4.2, cycColor: '#f2f1ee', floor: 'cyclo', roomWidth: 14, roomDepth: 12, roomHeight: 5.5, wallColor: '#3a3a3a', ceilingColor: '#2a2a2a', ambientLux: 12, windows: [] },
  },
  {
    id: 'cyc-small',
    name: 'Мала студія',
    meta: '8 × 8 × 3.5 м · цикло 5 × 4',
    studio: { cyc: true, cycShape: 'L', cycWidth: 5, cycDepth: 4, cycHeight: 3.2, cycColor: '#f2f1ee', floor: 'cyclo', roomWidth: 8, roomDepth: 8, roomHeight: 3.5, wallColor: '#3a3a3a', ceilingColor: '#2a2a2a', ambientLux: 12, windows: [] },
  },
  {
    id: 'pavilion',
    name: 'Великий павільйон',
    meta: '24 × 20 × 9 м · цикло U 14 × 12',
    studio: { cyc: true, cycShape: 'U', cycWidth: 14, cycDepth: 12, cycHeight: 6, cycRadius: 1.8, cycColor: '#f2f1ee', floor: 'cyclo', roomWidth: 24, roomDepth: 20, roomHeight: 9, wallColor: '#2a2a2a', ceilingColor: '#1c1c1c', ambientLux: 8, windows: [] },
  },
  {
    id: 'black',
    name: 'Чорний павільйон',
    meta: '12 × 10 × 5 м · без цикло, чорні стіни',
    studio: { cyc: false, floor: 'concrete', roomWidth: 12, roomDepth: 10, roomHeight: 5, wallColor: '#141414', ceilingColor: '#101010', ambientLux: 0, windows: [] },
  },
  {
    id: 'loft-white',
    name: 'Білий лофт з вікнами',
    meta: '10 × 8 × 3.6 м · три вікна, денне світло',
    studio: { cyc: false, floor: 'wood', roomWidth: 10, roomDepth: 8, roomHeight: 3.6, wallColor: '#e9e6df', ceilingColor: '#efede8', ambientLux: 120, daylight: 3000, daylightK: 6000, windows: [win('left', -2.2, 1.6, 2.4, 0.6), win('left', 0, 1.6, 2.4, 0.6), win('left', 2.2, 1.6, 2.4, 0.6)] },
  },
  {
    id: 'loft-concrete',
    name: 'Бетонний лофт',
    meta: '14 × 10 × 4.5 м · великі вікна, бетон',
    studio: { cyc: false, floor: 'concrete', roomWidth: 14, roomDepth: 10, roomHeight: 4.5, wallColor: '#8d8a85', ceilingColor: '#6f6c68', ambientLux: 60, daylight: 2500, daylightK: 6500, windows: [win('right', -1.5, 2.4, 3, 0.8), win('right', 1.5, 2.4, 3, 0.8), win('back', 3.5, 2.4, 3, 0.8)] },
  },
  {
    id: 'apartment',
    name: 'Кімната в квартирі',
    meta: '5 × 4.5 × 2.7 м · вікно збоку',
    studio: { cyc: false, floor: 'wood', roomWidth: 5, roomDepth: 4.5, roomHeight: 2.7, wallColor: '#e8e0d4', ceilingColor: '#f2efea', ambientLux: 60, daylight: 2500, daylightK: 5800, windows: [win('left', -0.3, 1.4, 1.5, 0.85)] },
  },
  {
    id: 'apartment-dark',
    name: 'Темна кімната, вузьке вікно',
    meta: '4 × 4 × 2.7 м · сіро-сині стіни',
    studio: { cyc: false, floor: 'wood', roomWidth: 4, roomDepth: 4, roomHeight: 2.7, wallColor: '#4a5058', ceilingColor: '#cfcac2', ambientLux: 10, daylight: 3500, daylightK: 6500, windows: [win('right', 0, 0.7, 1.6, 0.9)] },
  },
  {
    id: 'hall',
    name: 'Зала з високими вікнами',
    meta: '16 × 12 × 6 м · вікна в задній стіні',
    studio: { cyc: false, floor: 'gloss', roomWidth: 16, roomDepth: 12, roomHeight: 6, wallColor: '#d9d4ca', ceilingColor: '#e6e2da', ambientLux: 80, daylight: 2500, daylightK: 6000, windows: [win('back', -4, 1.8, 4, 1), win('back', 0, 1.8, 4, 1), win('back', 4, 1.8, 4, 1)] },
  },
]
