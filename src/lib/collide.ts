import type { SceneState, Vec3 } from '../store/scene'
import { getPanel } from '../data/panels'
import { getModifier } from '../data/fixtures'
import { propFootprint } from '../data/props'
import { standLayout } from '../three/lights/Stands'
import { CYC_Z_BACK, insidePolygon, roomPolygon, type P2 } from './room'

/**
 * Зіткнення при перетягуванні. Кожен обʼєкт — кілька «капсул» у плані (відрізок або точка з радіусом)
 * з діапазоном висот: стійка приладу, голова приладу, модель, реквізит, полотно прапора.
 * Рухомий обʼєкт відштовхується від інших тіл і стін, як у справжній студії.
 */

export type MoveType = 'light' | 'panel' | 'prop' | 'model' | 'camera'

interface Body {
  ax: number
  az: number
  bx: number
  bz: number
  r: number
  y0: number
  y1: number
  /** чи стоїть на підлозі (тільки такі тіла впираються в стіни) */
  floor: boolean
}

/** Реквізит, крізь який можна пройти: полотна фону, тканина на моделі, дрібниці на столі. */
const SOFT_PROPS = new Set(['paper', 'muslin', 'fur', 'plastic', 'canvas', 'latex', 'latex-podium', 'glass-stage', 'reeded-glass', 'chiffon', 'bottle', 'glass-water', 'flowers'])

const pt = (x: number, z: number, r: number, y0: number, y1: number, floor = true): Body => ({ ax: x, az: z, bx: x, bz: z, r, y0, y1, floor })

function bodiesOf(s: SceneState, type: MoveType, id: string, at?: Vec3): Body[] {
  if (type === 'model') {
    const m = s.models.find((x) => x.id === id)
    if (!m || !m.visible) return []
    const p = at ?? m.position
    return [pt(p[0], p[2], 0.22, 0, m.height)]
  }
  if (type === 'camera') {
    const p = at ?? s.camera.position
    return [pt(p[0], p[2], 0.15, 0, p[1] + 0.1)]
  }
  if (type === 'light') {
    const l = s.lights.find((x) => x.id === id)
    if (!l || !l.visible) return []
    const p = at ?? l.position
    const out: Body[] = [pt(p[0], p[2], 0.17, p[1] - 0.17, p[1] + 0.17, false)]
    // насадка: корпус від голови до фронту і сам фронт (софтбокс, тарілка, октобокс)
    const mod = getModifier(l.modifierId)
    if (mod.w > 0.12) {
      let dx = l.target[0] - p[0]
      let dy = l.target[1] - p[1]
      let dz = l.target[2] - p[2]
      const n = Math.hypot(dx, dy, dz) || 1
      dx /= n
      dy /= n
      dz /= n
      const depth = Math.max(0.1, mod.depth)
      const fx = p[0] + dx * depth
      const fy = p[1] + dy * depth
      const fz = p[2] + dz * depth
      const flat = Math.hypot(dx, dz)
      // поперечний горизонтальний напрям фронту
      const sx = flat > 1e-3 ? -dz / flat : 1
      const sz = flat > 1e-3 ? dx / flat : 0
      const hw = mod.w / 2
      const vh = (mod.h / 2) * flat
      const r = Math.min(0.6, Math.max(0.04, (mod.h / 2) * Math.abs(dy)))
      out.push({ ax: fx - sx * hw, az: fz - sz * hw, bx: fx + sx * hw, bz: fz + sz * hw, r, y0: fy - vh - 0.03, y1: fy + vh + 0.03, floor: false })
      out.push({ ax: p[0], az: p[2], bx: fx, bz: fz, r: Math.min(0.25, mod.w / 4), y0: Math.min(p[1], fy) - 0.1, y1: Math.max(p[1], fy) + 0.1, floor: false })
    }
    if (l.stand.type === 'rail' || l.stand.type === 'clamp' || l.stand.type === 'cable') return out
    const lay = standLayout(p, l.target, l.stand)
    out.push(pt(lay.base[0], lay.base[2], 0.17, 0, Math.max(0.3, lay.top[1])))
    return out
  }
  if (type === 'panel') {
    const pa = s.panels.find((x) => x.id === id)
    if (!pa || !pa.visible) return []
    const d = getPanel(pa.typeId)
    const c = at ?? pa.position
    const yaw = (pa.yaw * Math.PI) / 180
    const sx = Math.cos(yaw)
    const sz = -Math.sin(yaw)
    const bx = -Math.sin(yaw)
    const bz = -Math.cos(yaw)
    const hw = d.w / 2
    const sheet = (r: number, y0: number, y1: number, floor: boolean): Body => ({ ax: c[0] - sx * hw, az: c[2] - sz * hw, bx: c[0] + sx * hw, bz: c[2] + sz * hw, r, y0, y1, floor })
    if (d.mount === 'floor') return [sheet(0.05, 0, c[1] + d.h / 2, true)]
    if (d.mount === 'rolling') return [sheet(0.16, 0, c[1] + d.h / 2, true)]
    const out: Body[] = []
    const pitch = Math.abs(pa.pitch)
    if (pitch < 55) {
      const half = (d.h / 2) * Math.cos((pitch * Math.PI) / 180)
      out.push(sheet(0.03, c[1] - half, c[1] + half, false))
    }
    if (d.mount === 'cstand') {
      const off = hw + 0.45
      out.push(pt(c[0] + sx * off + bx * 0.15, c[2] + sz * off + bz * 0.15, 0.17, 0, c[1]))
    } else if (d.mount === 'stand' || d.mount === 'low') {
      out.push(pt(c[0] + bx * 0.06, c[2] + bz * 0.06, d.mount === 'low' ? 0.13 : 0.17, 0, c[1]))
    }
    return out
  }
  const pr = s.props.find((x) => x.id === id)
  if (!pr || !pr.visible || SOFT_PROPS.has(pr.type)) return []
  const p = at ?? pr.position
  return [pt(p[0], p[2], propFootprint(pr.type) * 0.85, Math.max(0, p[1] - 0.6), p[1] + 1)]
}

function allOthers(s: SceneState, type: MoveType, id: string, ignore: Set<string>): Body[] {
  const out: Body[] = []
  const add = (t: MoveType, i: string) => {
    if ((t === type && i === id) || ignore.has(t + ':' + i)) return
    out.push(...bodiesOf(s, t, i))
  }
  s.models.forEach((m) => add('model', m.id))
  s.lights.forEach((l) => add('light', l.id))
  s.panels.forEach((p) => add('panel', p.id))
  s.props.forEach((p) => add('prop', p.id))
  if (!s.studio.outdoor) add('camera', 'camera')
  return out
}

/** Найближчі точки двох відрізків у плані. */
function closest(a: Body, b: Body): [number, number, number, number] {
  const d1x = a.bx - a.ax
  const d1z = a.bz - a.az
  const d2x = b.bx - b.ax
  const d2z = b.bz - b.az
  const rx = a.ax - b.ax
  const rz = a.az - b.az
  const A = d1x * d1x + d1z * d1z
  const E = d2x * d2x + d2z * d2z
  const F = d2x * rx + d2z * rz
  let s = 0
  let t = 0
  if (A < 1e-9 && E < 1e-9) return [a.ax, a.az, b.ax, b.az]
  if (A < 1e-9) t = Math.min(1, Math.max(0, F / E))
  else {
    const C = d1x * rx + d1z * rz
    if (E < 1e-9) s = Math.min(1, Math.max(0, -C / A))
    else {
      const B = d1x * d2x + d1z * d2z
      const den = A * E - B * B
      s = den > 1e-9 ? Math.min(1, Math.max(0, (B * F - C * E) / den)) : 0
      t = (B * s + F) / E
      if (t < 0) {
        t = 0
        s = Math.min(1, Math.max(0, -C / A))
      } else if (t > 1) {
        t = 1
        s = Math.min(1, Math.max(0, (B - C) / A))
      }
    }
  }
  return [a.ax + d1x * s, a.az + d1z * s, b.ax + d2x * t, b.az + d2z * t]
}

/** На скільки (у плані) треба зсунути тіло a, щоб воно не перетиналося з b; null — не перетинаються. */
function push(a: Body, b: Body): [number, number] | null {
  if (a.y1 <= b.y0 || b.y1 <= a.y0) return null
  const [px, pz, qx, qz] = closest(a, b)
  let dx = px - qx
  let dz = pz - qz
  const d = Math.hypot(dx, dz)
  const pen = a.r + b.r - d
  if (pen <= 0.001) return null
  if (d < 1e-6) {
    // точно в центрі — виштовхуємо вбік від центру іншого тіла
    dx = (a.ax + a.bx) / 2 - (b.ax + b.bx) / 2 || 1
    dz = (a.az + a.bz) / 2 - (b.az + b.bz) / 2
    const n = Math.hypot(dx, dz)
    return [(dx / n) * pen, (dz / n) * pen]
  }
  return [(dx / d) * pen, (dz / d) * pen]
}

function walls(s: SceneState): { poly: P2[]; extra: Body[] } | null {
  const st = s.studio
  if (st.outdoor) return null
  const poly = roomPolygon({ roomWidth: st.roomWidth, roomDepth: st.roomDepth, cyc: st.cyc, plan: st.plan })
  const extra: Body[] = []
  if (st.cyc !== false && !st.plan) {
    // задня стінка циклорами з плавним вигином біля підлоги — не заходимо у вигин
    const z = CYC_Z_BACK + st.cycRadius * 0.45
    const hw = st.cycWidth / 2
    extra.push({ ax: -hw, az: z, bx: hw, bz: z, r: 0.01, y0: 0, y1: st.cycHeight, floor: true })
  }
  return { poly, extra }
}

/** Зсув, що повертає тіло всередину кімнати на відстань його радіуса від стін. */
function wallPush(b: Body, poly: P2[]): [number, number] {
  let ox = 0
  let oz = 0
  for (const [x0, z0] of b.ax === b.bx && b.az === b.bz ? [[b.ax, b.az]] : [[b.ax, b.az], [b.bx, b.bz]]) {
    const x = x0 + ox
    const z = z0 + oz
    const inside = insidePolygon(poly, x, z)
    let best = Infinity
    let qx = 0
    let qz = 0
    for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i]
      const [bx, bz] = poly[(i + 1) % poly.length]
      const ex = bx - ax
      const ez = bz - az
      const t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)))
      const cx = ax + ex * t
      const cz = az + ez * t
      const d = Math.hypot(x - cx, z - cz)
      if (d < best) {
        best = d
        qx = cx
        qz = cz
      }
    }
    if (inside && best >= b.r) continue
    // напрям усередину: від стіни до точки (якщо всередині) чи від точки до стіни (якщо зовні)
    let nx = inside ? x - qx : qx - x
    let nz = inside ? z - qz : qz - z
    const n = Math.hypot(nx, nz) || 1
    nx /= n
    nz /= n
    const need = inside ? b.r - best : best + b.r
    ox += nx * need
    oz += nz * need
  }
  return [ox, oz]
}

/** Обʼєкти, з якими вибраний уже перетинається на початку руху: їх не чіпаємо, щоб він не застряг. */
export function overlapsNow(s: SceneState, type: MoveType, id: string): Set<string> {
  const ignore = new Set<string>()
  const mine = bodiesOf(s, type, id)
  const check = (t: MoveType, i: string) => {
    if (t === type && i === id) return
    if (bodiesOf(s, t, i).some((o) => mine.some((m) => push(m, o)))) ignore.add(t + ':' + i)
  }
  s.models.forEach((m) => check('model', m.id))
  s.lights.forEach((l) => check('light', l.id))
  s.panels.forEach((p) => check('panel', p.id))
  s.props.forEach((p) => check('prop', p.id))
  check('camera', 'camera')
  return ignore
}

/** Куди насправді стане обʼєкт, якщо його тягнуть у точку want. */
export function resolveMove(s: SceneState, type: MoveType, id: string, want: Vec3, ignore: Set<string>): Vec3 {
  const others = allOthers(s, type, id, ignore)
  const room = walls(s)
  if (room) others.push(...room.extra)
  const p: Vec3 = [want[0], want[1], want[2]]
  for (let it = 0; it < 6; it++) {
    const mine = bodiesOf(s, type, id, p)
    if (!mine.length) return p
    let moved = false
    for (const m of mine) {
      for (const o of others) {
        const d = push(m, o)
        if (!d) continue
        p[0] += d[0]
        p[2] += d[1]
        m.ax += d[0]
        m.bx += d[0]
        m.az += d[1]
        m.bz += d[1]
        moved = true
      }
    }
    if (room) {
      for (const m of bodiesOf(s, type, id, p)) {
        if (!m.floor) continue
        const [dx, dz] = wallPush(m, room.poly)
        if (Math.abs(dx) + Math.abs(dz) < 1e-6) continue
        p[0] += dx
        p[2] += dz
        moved = true
      }
    }
    if (!moved) break
  }
  return p
}
