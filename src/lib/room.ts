import type { Studio, StudioWindow } from '../store/scene'

/** Задня стіна циклорами (z), модель стоїть у z = 0. */
export const CYC_Z_BACK = -3

export type P2 = [number, number]
type RoomGeo = Pick<Studio, 'roomDepth' | 'roomWidth'> & { cyc?: boolean; plan?: P2[] }

/** Центр приміщення по z. З циклорамою кімната тягнеться від задньої стіни; без неї модель — трохи за центром кімнати. */
export function roomCenterZ(st: Pick<Studio, 'roomDepth'> & { cyc?: boolean; plan?: P2[] }) {
  if (st.plan && st.plan.length >= 3) {
    const zs = st.plan.map((p) => p[1])
    return (Math.min(...zs) + Math.max(...zs)) / 2
  }
  return st.cyc === false ? st.roomDepth * 0.1 : CYC_Z_BACK + st.roomDepth / 2 - 1
}

/** Центр приміщення по x (для плану довільної форми). */
export function roomCenterX(st: { plan?: P2[] }) {
  if (!st.plan || st.plan.length < 3) return 0
  const xs = st.plan.map((p) => p[0])
  return (Math.min(...xs) + Math.max(...xs)) / 2
}

/** Кути прямокутної кімнати: задня-ліва, задня-права, передня-права, передня-ліва (x, z). */
export function rectPolygon(st: RoomGeo): P2[] {
  const zc = roomCenterZ({ roomDepth: st.roomDepth, cyc: st.cyc })
  const hw = st.roomWidth / 2
  const hd = st.roomDepth / 2
  return [
    [-hw, zc - hd],
    [hw, zc - hd],
    [hw, zc + hd],
    [-hw, zc + hd],
  ]
}

/** Контур кімнати в плані. */
export function roomPolygon(st: RoomGeo): P2[] {
  return st.plan && st.plan.length >= 3 ? st.plan : rectPolygon(st)
}

export function polygonArea(p: P2[]) {
  let a = 0
  for (let i = 0; i < p.length; i++) {
    const [x1, z1] = p[i]
    const [x2, z2] = p[(i + 1) % p.length]
    a += x1 * z2 - x2 * z1
  }
  return a / 2
}

export function bbox(p: P2[]) {
  const xs = p.map((q) => q[0])
  const zs = p.map((q) => q[1])
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }
}

/** Точка всередині многокутника (парність перетинів). */
export function insidePolygon(p: P2[], x: number, z: number) {
  let inside = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i]
    const [xj, zj] = p[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

export interface WallSeg {
  a: P2
  b: P2
  len: number
  /** одиничний напрям уздовж стіни */
  dir: P2
  /** одиничний напрям усередину кімнати */
  inward: P2
}

/** Стіна № i контуру (від кута i до кута i+1). */
export function wallSeg(poly: P2[], i: number): WallSeg {
  const a = poly[((i % poly.length) + poly.length) % poly.length]
  const b = poly[(((i + 1) % poly.length) + poly.length) % poly.length]
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const len = Math.hypot(dx, dz) || 1
  const dir: P2 = [dx / len, dz / len]
  // орієнтація контуру: для ccw (у координатах x, z) нормаль усередину — ліворуч від напряму
  const ccw = polygonArea(poly) > 0
  const inward: P2 = ccw ? [-dir[1], dir[0]] : [dir[1], -dir[0]]
  return { a, b, len, dir, inward }
}

/**
 * Де стоїть вікно або двері: центр отвору в плані, напрям уздовж стіни і нормаль усередину.
 * Назви стін (left/right/back/front) — для прямокутної кімнати; число — номер стіни плану.
 */
export function openingPlace(st: RoomGeo, w: StudioWindow): { c: P2; dir: P2; inward: P2; len: number } {
  if (typeof w.wall === 'number') {
    const poly = roomPolygon(st)
    const s = wallSeg(poly, w.wall)
    const t = s.len / 2 + w.pos
    return { c: [s.a[0] + s.dir[0] * t, s.a[1] + s.dir[1] * t], dir: s.dir, inward: s.inward, len: s.len }
  }
  const zc = roomCenterZ({ roomDepth: st.roomDepth, cyc: st.cyc })
  const hw = st.roomWidth / 2
  const hd = st.roomDepth / 2
  if (w.wall === 'left') return { c: [-hw, zc + w.pos], dir: [0, 1], inward: [1, 0], len: st.roomDepth }
  if (w.wall === 'right') return { c: [hw, zc + w.pos], dir: [0, 1], inward: [-1, 0], len: st.roomDepth }
  if (w.wall === 'back') return { c: [w.pos, zc - hd], dir: [1, 0], inward: [0, 1], len: st.roomWidth }
  return { c: [w.pos, zc + hd], dir: [1, 0], inward: [0, -1], len: st.roomWidth }
}
