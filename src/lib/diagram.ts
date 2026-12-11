/**
 * Схема світла зверху (2D canvas) у стилі бренду: темне тло, тонка сітка, моно-капс підписи,
 * червоний акцент для номерів приладів і камери.
 */
import type { LightItem, ModelItem, SetupSnapshot, Vec3 } from '../store/scene'
import { modelFacePoint } from '../store/scene'
import { getFixture, getModifier } from '../data/fixtures'
import { getPanel, SURFACES } from '../data/panels'
import { getProp } from '../data/props'
import { LENSES, formatAperture, formatShutter } from '../data/camera'
import { getFilter } from '../data/filters'
import { horizontalFov } from './optics'
import { computeEmission, formatImpulse, lightColor } from './lightPhysics'
import { CYC_Z_BACK, bbox, openingPlace, roomPolygon } from './room'
import { skyState } from './sky'
import type { Studio, StudioWindow } from '../store/scene'

/** Кінці вікна чи дверей на плані (t = 0 / 1). */
function windowXZ(st: Studio, w: StudioWindow, t: number): [number, number] {
  const o = openingPlace(st, w)
  const k = (t - 0.5) * w.width
  return [o.c[0] + o.dir[0] * k, o.c[1] + o.dir[1] * k]
}

const C = {
  bg: '#05070b',
  panel: '#0b0e14',
  text: '#efe8da',
  text2: 'rgba(239,232,218,0.62)',
  text3: 'rgba(239,232,218,0.34)',
  line: 'rgba(239,232,218,0.08)',
  line2: 'rgba(239,232,218,0.18)',
  accent: '#e2231a',
}
export const MONO = `'JetBrains Mono', ui-monospace, monospace`
export const SERIF = `'Cormorant Garamond', 'Times New Roman', serif`
export const SANS = `'Inter Variable', Inter, system-ui, sans-serif`

const DEG = Math.PI / 180
const pad2 = (n: number) => String(n).padStart(2, '0')
const f1 = (n: number) => n.toFixed(1).replace('.', ',')

function toHex([r, g, b]: [number, number, number]) {
  const m = Math.max(r, g, b, 1e-6)
  const enc = (v: number) => {
    const x = Math.min(1, Math.max(0, v / m))
    const s = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055
    return Math.round(s * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${enc(r)}${enc(g)}${enc(b)}`
}

/** Модель, до якої міряємо відстань: найближча видима. */
function nearestModel(models: ModelItem[], p: Vec3) {
  let best: ModelItem | undefined
  let bd = Infinity
  for (const m of models) {
    if (!m.visible) continue
    const d = Math.hypot(m.position[0] - p[0], m.position[2] - p[2])
    if (d < bd) {
      bd = d
      best = m
    }
  }
  return best
}

export function lightDistance(setup: SetupSnapshot, l: LightItem) {
  const face = modelFacePoint(nearestModel(setup.models, l.position))
  return Math.hypot(face[0] - l.position[0], face[1] - l.position[1], face[2] - l.position[2])
}

export function lightName(l: LightItem) {
  return l.name || `${getFixture(l.fixtureId).short} · ${getModifier(l.modifierId).name}`
}

export function powerText(l: LightItem) {
  const fx = getFixture(l.fixtureId)
  if (fx.category === 'impulse') return `${formatImpulse(l.power)} · ${Math.round((fx.energy ?? 0) * Math.pow(2, l.power))} Дж`
  return `${Math.round(l.power)}% · ${Math.round(((fx.watts ?? 0) * l.power) / 100)} Вт`
}

export function colorText(l: LightItem) {
  const fx = getFixture(l.fixtureId)
  const base = l.colorMode === 'hsi' && fx.rgb ? `HSI ${Math.round(l.hue)}° · ${Math.round(l.sat)}%` : `${Math.round(l.cct)} K`
  const filters = (l.filters ?? []).map((f) => getFilter(f.id).name)
  return filters.length ? `${base} + ${filters.join(', ')}` : base
}

export function modifierText(l: LightItem) {
  const mod = getModifier(l.modifierId)
  const extra: string[] = []
  if (l.mod.grid) extra.push(`сота ${l.mod.grid}°`)
  if (mod.hasDiffusers && l.mod.innerDiff) extra.push('внутр. диф.')
  if (mod.hasDiffusers && l.mod.outerDiff) extra.push('зовн. диф.')
  if (l.gobo?.id) extra.push('гобо')
  return extra.length ? `${mod.name} (${extra.join(', ')})` : mod.name
}

export function cameraLines(setup: SetupSnapshot) {
  const c = setup.camera
  const lens = LENSES.find((x) => x.id === c.lensId)
  const dist = Math.hypot(c.target[0] - c.position[0], c.target[1] - c.position[1], c.target[2] - c.position[2])
  return {
    lens: lens?.name ?? '—',
    focal: `${Math.round(c.focal)} мм`,
    exposure: `${formatAperture(c.aperture)} · ${formatShutter(c.shutter)} · ISO ${c.iso}`,
    wb: `${c.wbK} K`,
    aspect: c.aspect,
    height: `${f1(c.position[1])} м`,
    dist: `${f1(dist)} м`,
  }
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface DiagramOptions {
  /** заголовок і підпис бренду всередині схеми */
  title?: boolean
  legend?: boolean
  /** мініатюра (пресети): короткі підписи, без назв панелей і реквізиту */
  compact?: boolean
}

/** Малює схему у прямокутнику (x, y, w, h) контексту. */
export function drawDiagram(ctx: CanvasRenderingContext2D, box: Box, setup: SetupSnapshot, opts: DiagramOptions = {}) {
  const { studio, models, camera, lights, panels, props } = setup
  const u = Math.min(box.w, box.h) / 100 // базова одиниця шрифтів/ліній
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  ctx.fillStyle = C.bg
  ctx.fillRect(box.x, box.y, box.w, box.h)

  // ── межі сцени: усе, що треба показати, + поля
  const pts: [number, number][] = []
  const add = (p: Vec3 | [number, number, number]) => pts.push([p[0], p[2]])
  models.filter((m) => m.visible).forEach((m) => add(m.position))
  lights.filter((l) => l.visible).forEach((l) => add(l.position))
  panels.filter((p) => p.visible).forEach((p) => add(p.position))
  props.filter((p) => p.visible).forEach((p) => add(p.position))
  if (camera.visible !== false) add(camera.position)
  if (!pts.length) pts.push([0, 0])
  const outdoor = !!studio.outdoor
  const cycOn = studio.cyc !== false && !outdoor
  const hw = studio.cycWidth / 2
  const tight = !!opts.compact // мініатюра: лише сама схема, без усієї кімнати
  for (const w of outdoor || tight ? [] : (studio.windows ?? [])) pts.push(windowXZ(studio, w, 0), windowXZ(studio, w, 1))
  if (cycOn && !tight) pts.push([-hw, CYC_Z_BACK], [hw, CYC_Z_BACK])
  // без циклорами стіни — частина світла (відбиття, вікна): план охоплює всю кімнату
  else if (!outdoor && !tight) {
    const bb = bbox(roomPolygon(studio))
    pts.push([bb.minX + 0.6, bb.minZ + 0.6], [bb.maxX - 0.6, bb.maxZ - 1.4])
  }
  let minX = Math.min(...pts.map((p) => p[0])) - 0.6
  let maxX = Math.max(...pts.map((p) => p[0])) + 0.6
  let minZ = Math.min(cycOn && !tight ? CYC_Z_BACK - 0.3 : Infinity, ...pts.map((p) => p[1])) - 0.6
  let maxZ = Math.max(...pts.map((p) => p[1])) + (tight ? 0.6 : 1.4)
  // обмеження кімнатою
  if (!outdoor) {
    const bb = bbox(roomPolygon(studio))
    minX = Math.max(minX, bb.minX)
    maxX = Math.min(maxX, bb.maxX)
    minZ = Math.max(minZ, bb.minZ)
    maxZ = Math.min(maxZ, bb.maxZ)
  }
  const top = opts.title ? 9 * u : 2 * u
  const bottom = opts.legend ? 9 * u : 2 * u
  const inner = { x: box.x + 3 * u, y: box.y + top, w: box.w - 6 * u, h: box.h - top - bottom }
  const scale = Math.min(inner.w / (maxX - minX), inner.h / (maxZ - minZ))
  const ox = inner.x + (inner.w - (maxX - minX) * scale) / 2
  const oy = inner.y + (inner.h - (maxZ - minZ) * scale) / 2
  const X = (x: number) => ox + (x - minX) * scale
  const Y = (z: number) => oy + (z - minZ) * scale

  // ── сітка 0.5 / 1 м
  ctx.lineWidth = Math.max(1, u * 0.08)
  for (let gx = Math.ceil(minX * 2) / 2; gx <= maxX; gx += 0.5) {
    ctx.strokeStyle = Math.abs(gx % 1) < 1e-6 ? C.line2 : C.line
    ctx.globalAlpha = Math.abs(gx % 1) < 1e-6 ? 0.5 : 1
    ctx.beginPath()
    ctx.moveTo(X(gx), Y(minZ))
    ctx.lineTo(X(gx), Y(maxZ))
    ctx.stroke()
  }
  for (let gz = Math.ceil(minZ * 2) / 2; gz <= maxZ; gz += 0.5) {
    ctx.strokeStyle = Math.abs(gz % 1) < 1e-6 ? C.line2 : C.line
    ctx.globalAlpha = Math.abs(gz % 1) < 1e-6 ? 0.5 : 1
    ctx.beginPath()
    ctx.moveTo(X(minX), Y(gz))
    ctx.lineTo(X(maxX), Y(gz))
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  // ── стіни кімнати й вікна
  if (outdoor) {
    // сонце: стрілка з боку, звідки світить
    const sky = skyState(studio)
    const cx = (X(minX) + X(maxX)) / 2
    const cy = (Y(minZ) + Y(maxZ)) / 2
    const R = Math.min(X(maxX) - X(minX), Y(maxZ) - Y(minZ)) * 0.46
    const sx = cx + Math.sin((sky.az * Math.PI) / 180) * R
    const sy = cy + Math.cos((sky.az * Math.PI) / 180) * R
    ctx.strokeStyle = '#ffc24a'
    ctx.fillStyle = '#ffc24a'
    ctx.lineWidth = u * 0.5
    ctx.beginPath()
    ctx.arc(sx, sy, u * 1.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.setLineDash([u, u])
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(sx + (cx - sx) * 0.35, sy + (cy - sy) * 0.35)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.font = `${u * 1.4}px ${MONO}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(`СОНЦЕ ${sky.elev > 0 ? Math.round(sky.elev) + '°' : 'ЗА ОБРІЄМ'} · ${sky.weather.name.toUpperCase()}`, sx, sy + u * 2.2)
  } else if (!cycOn) {
    ctx.strokeStyle = C.text2
    ctx.lineWidth = u * 0.7
    const poly = roomPolygon(studio)
    ctx.beginPath()
    poly.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Y(z)) : ctx.moveTo(X(x), Y(z))))
    ctx.closePath()
    ctx.stroke()
  }
  for (const w of outdoor ? [] : (studio.windows ?? [])) {
    const [a, b] = [windowXZ(studio, w, 0), windowXZ(studio, w, 1)]
    ctx.strokeStyle = w.kind === 'door' ? '#b08a64' : '#9cc7ff'
    ctx.lineWidth = u * 1.1
    ctx.beginPath()
    ctx.moveTo(X(a[0]), Y(a[1]))
    ctx.lineTo(X(b[0]), Y(b[1]))
    ctx.stroke()
    // блекаут: темні половини від країв до центру
    const bo = w.kind === 'door' ? 0 : Math.min(1, w.blackout ?? 0)
    if (bo > 0.01) {
      ctx.strokeStyle = '#2a2b30'
      const lerp = (t: number) => [X(a[0] + (b[0] - a[0]) * t), Y(a[1] + (b[1] - a[1]) * t)] as const
      for (const [t0, t1] of [[0, bo / 2], [1 - bo / 2, 1]]) {
        const p0 = lerp(t0)
        const p1 = lerp(t1)
        ctx.beginPath()
        ctx.moveTo(p0[0], p0[1])
        ctx.lineTo(p1[0], p1[1])
        ctx.stroke()
      }
    }
  }
  // ── циклорама
  const preObstacles: Box[] = []
  if (cycOn) {
    const zb = CYC_Z_BACK
    const zf = CYC_Z_BACK + studio.cycDepth
    ctx.fillStyle = 'rgba(239,232,218,0.035)'
    ctx.fillRect(X(-hw), Y(zb), hw * 2 * scale, studio.cycDepth * scale)
    ctx.strokeStyle = C.text2
    ctx.lineWidth = u * 0.45
    ctx.beginPath()
    if (studio.cycShape === 'U') {
      ctx.moveTo(X(-hw), Y(zf))
      ctx.lineTo(X(-hw), Y(zb))
      ctx.lineTo(X(hw), Y(zb))
      ctx.lineTo(X(hw), Y(zf))
    } else {
      ctx.moveTo(X(-hw), Y(zb))
      ctx.lineTo(X(hw), Y(zb))
    }
    ctx.stroke()
    ctx.setLineDash([u * 0.8, u * 0.8])
    ctx.lineWidth = u * 0.15
    ctx.strokeStyle = C.text3
    ctx.beginPath()
    ctx.moveTo(X(-hw + (studio.cycShape === 'U' ? studio.cycRadius : 0)), Y(zb + studio.cycRadius))
    ctx.lineTo(X(hw - (studio.cycShape === 'U' ? studio.cycRadius : 0)), Y(zb + studio.cycRadius))
    ctx.stroke()
    ctx.setLineDash([])
    ctx.font = `${u * 1.5}px ${MONO}`
    ctx.fillStyle = C.text3
    ctx.textAlign = 'left'
    ctx.textBaseline = 'bottom'
    ctx.letterSpacing = `${u * 0.2}px`
    const cycText = `ЦИКЛОРАМА ${f1(studio.cycWidth)} × ${f1(studio.cycDepth)} × ${f1(studio.cycHeight)} М`
    ctx.fillText(cycText, X(-hw) + u, Y(zb) - u * 0.6)
    const tw = ctx.measureText(cycText).width
    preObstacles.push({ x: X(-hw) + u, y: Y(zb) - u * 2.4, w: tw, h: u * 1.9 })
  }

  type Line = { t: string; c?: string; s?: number; font?: string }
  const compact = !!opts.compact
  const fs = compact ? 1.35 : 1 // мініатюри: відносно більший шрифт
  /** Підписи розставляються наприкінці: кожен шукає вільне місце навколо свого обʼєкта. */
  const reqs: { lines: Line[]; ax: number; ay: number; pref: number; r0: number; swatch?: string; prio: number }[] = []
  const obstacles: Box[] = [...preObstacles]
  const obstacle = (x: number, y: number, rx: number, ry = rx) => obstacles.push({ x: x - rx, y: y - ry, w: rx * 2, h: ry * 2 })
  const queue = (prio: number, lines: Line[], ax: number, ay: number, pref: number, r0 = u * 1.2, swatch?: string) => reqs.push({ lines, ax, ay, pref, r0, swatch, prio })
  const lineFont = (ln: Line) => {
    const sz = (ln.s ?? 1.55) * u * fs
    ctx.font = `${sz}px ${ln.font ?? MONO}`
    ctx.letterSpacing = `${sz * 0.12}px`
    return sz
  }
  const measure = (lines: Line[]) => {
    let w = 0
    let h = 0
    for (const ln of lines) {
      const sz = lineFont(ln)
      w = Math.max(w, ctx.measureText(ln.t).width)
      h += sz * 1.35
    }
    return { w, h: h - (lines.length ? (lines[lines.length - 1].s ?? 1.55) * u * fs * 0.35 : 0) }
  }
  const drawLines = (lines: Line[], x: number, y: number) => {
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    let yy = y
    for (const ln of lines) {
      const sz = lineFont(ln)
      ctx.fillStyle = ln.c ?? C.text2
      ctx.fillText(ln.t, x, yy)
      yy += sz * 1.35
    }
  }
  const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const placeLabels = () => {
    const placed: Box[] = []
    const pad = u * 0.5
    const bounds = { x: box.x + u, y: box.y + (opts.title ? 8 * u : u), w: box.w - 2 * u, h: box.h - (opts.title ? 8 * u : u) - (opts.legend ? 7 * u : u) }
    for (const r of [...reqs].sort((a, b) => a.prio - b.prio)) {
      const m = measure(r.lines)
      const sw = r.swatch ? u * 1.7 * fs : 0
      const w = m.w + sw + pad * 2
      const h = m.h + pad * 2
      let best: { b: Box; score: number; dist: number } | null = null
      const area = w * h
      // кандидати — щільно біля обʼєкта в різних напрямках; що вилазить за рамку — зсуваємо всередину,
      // а не відкидаємо далеко (прилади часто стоять біля стін)
      const angs = [0, 0.5, -0.5, 1, -1, 1.57, -1.57, 2.1, -2.1, 2.6, -2.6, Math.PI]
      for (const dist of [r.r0, r.r0 + 1.5 * u, r.r0 + 3.5 * u, r.r0 + 6 * u, r.r0 + 10 * u]) {
        for (const da of angs) {
          const a = r.pref + da
          const cx = Math.cos(a)
          const cy = Math.sin(a)
          const ext = Math.abs(cx) * (w / 2) + Math.abs(cy) * (h / 2)
          const b = { x: r.ax + cx * (dist + ext) - w / 2, y: r.ay + cy * (dist + ext) - h / 2, w, h }
          b.x = Math.min(Math.max(b.x, bounds.x), bounds.x + bounds.w - w)
          b.y = Math.min(Math.max(b.y, bounds.y), bounds.y + bounds.h - h)
          // справжня відстань від обʼєкта до найближчої точки підпису
          const nx = Math.min(Math.max(r.ax, b.x), b.x + b.w)
          const ny = Math.min(Math.max(r.ay, b.y), b.y + b.h)
          const gap = Math.hypot(nx - r.ax, ny - r.ay)
          // підпис не має накривати сам обʼєкт
          const cover = gap < r.r0 * 0.6 ? 60 : 0
          let score = (Math.max(0, gap - r.r0) / u) * 2.2 + Math.abs(da) * 1.2 + cover
          for (const p of placed) score += (overlap(b, p) / area) * 400
          for (const o of obstacles) score += (overlap(b, o) / Math.min(area, o.w * o.h + 1)) * 120
          if (!best || score < best.score) best = { b, score, dist: gap }
        }
        if (best && best.score < (best.dist / u) * 2.2 + 4) break
      }
      if (!best) continue
      const b = best.b
      placed.push(b)
      // виносна лінія з точкою, якщо підпис не впритул до обʼєкта
      if (best.dist > r.r0 + u * 0.8) {
        const nx = Math.min(Math.max(r.ax, b.x), b.x + b.w)
        const ny = Math.min(Math.max(r.ay, b.y), b.y + b.h)
        ctx.strokeStyle = r.swatch ?? 'rgba(239,232,218,0.7)'
        ctx.globalAlpha = 0.75
        ctx.lineWidth = Math.max(1.5, u * 0.18)
        ctx.beginPath()
        ctx.moveTo(r.ax, r.ay)
        ctx.lineTo(nx, ny)
        ctx.stroke()
        ctx.fillStyle = ctx.strokeStyle
        ctx.beginPath()
        ctx.arc(nx, ny, u * 0.35, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = 1
      }
      ctx.fillStyle = 'rgba(8,9,12,0.78)'
      ctx.fillRect(b.x, b.y, b.w, b.h)
      if (r.swatch) {
        ctx.fillStyle = r.swatch
        ctx.fillRect(b.x + pad, b.y + pad + u * 0.25, u * 1.1 * fs, u * 1.1 * fs)
      }
      drawLines(r.lines, b.x + pad + sw, b.y + pad)
    }
  }

  // ── камера: клин поля зору
  const camDir = Math.atan2(camera.target[0] - camera.position[0], camera.target[2] - camera.position[2])
  const camDist = Math.hypot(camera.target[0] - camera.position[0], camera.target[2] - camera.position[2])
  const hfov = horizontalFov(camera.sensorId, camera.aspect, camera.focal) * DEG
  if (camera.visible !== false) {
    const L = Math.max(camDist * 1.12, 1.5)
    const cx = X(camera.position[0])
    const cy = Y(camera.position[2])
    const ray = (a: number) => [X(camera.position[0] + Math.sin(a) * L), Y(camera.position[2] + Math.cos(a) * L)] as const
    const [ax, ay] = ray(camDir - hfov / 2)
    const [bx, by] = ray(camDir + hfov / 2)
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, L * scale)
    grad.addColorStop(0, 'rgba(226,35,26,0.22)')
    grad.addColorStop(1, 'rgba(226,35,26,0.02)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(226,35,26,0.55)'
    ctx.lineWidth = u * 0.15
    ctx.setLineDash([u * 0.6, u * 0.5])
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(cx, cy)
    ctx.lineTo(bx, by)
    ctx.stroke()
    ctx.setLineDash([])
    // корпус
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(-camDir)
    const bw = Math.max(u * 3.2, 0.14 * scale)
    const bh = Math.max(u * 2.2, 0.09 * scale)
    ctx.fillStyle = C.accent
    ctx.fillRect(-bw / 2, -bh, bw, bh)
    ctx.fillRect(-bw * 0.22, 0, bw * 0.44, bh * 0.55)
    ctx.restore()
    const cl = cameraLines(setup)
    obstacle(cx, cy, Math.max(bw, bh) * 0.7)
    // підпис з протилежного боку від напрямку зйомки
    queue(
      1,
      compact
        ? [{ t: 'КАМЕРА', c: C.accent, s: 1.5 }, { t: cl.focal, c: C.text3, s: 1.3 }]
        : [
            { t: 'КАМЕРА', c: C.accent, s: 1.7 },
            { t: `${cl.focal} · ${cl.exposure}` },
            { t: `h ${cl.height} · до моделі ${cl.dist}`, c: C.text3 },
          ],
      cx,
      cy,
      Math.atan2(-Math.cos(camDir), -Math.sin(camDir)),
      Math.max(bw, bh) * 0.7,
    )
  }

  // ── моделі
  for (const m of models) {
    if (!m.visible) continue
    const mx = X(m.position[0])
    const my = Y(m.position[2])
    const sh = Math.max(u * 2.6, 0.24 * scale)
    const ry = m.rotationY * DEG
    ctx.save()
    ctx.translate(mx, my)
    ctx.rotate(-ry)
    ctx.fillStyle = C.text
    ctx.beginPath()
    ctx.ellipse(0, 0, sh, sh * 0.55, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = C.bg
    ctx.beginPath()
    ctx.arc(0, 0, sh * 0.42, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = C.text
    ctx.beginPath()
    ctx.arc(0, 0, sh * 0.32, 0, Math.PI * 2)
    ctx.fill()
    // ніс — напрям погляду
    ctx.beginPath()
    ctx.moveTo(-sh * 0.12, sh * 0.3)
    ctx.lineTo(0, sh * 0.55)
    ctx.lineTo(sh * 0.12, sh * 0.3)
    ctx.fill()
    ctx.restore()
    obstacle(mx, my, sh, sh * 0.6)
    queue(2, compact ? [{ t: m.name.toUpperCase(), c: C.text, s: 1.4 }] : [{ t: m.name.toUpperCase(), c: C.text, s: 1.5 }, { t: `${f1(m.height)} м`, c: C.text3, s: 1.3 }], mx, my, 0, sh + u * 0.4)
  }

  // ── панелі
  for (const p of panels) {
    if (!p.visible) continue
    const def = getPanel(p.typeId)
    const yaw = p.yaw * DEG
    const half = (def.w / 2) * Math.abs(Math.cos(p.roll * DEG)) + (def.h / 2) * Math.abs(Math.sin(p.roll * DEG))
    const dx = Math.cos(yaw) * half
    const dz = -Math.sin(yaw) * half
    const nx = Math.sin(yaw)
    const nz = Math.cos(yaw)
    const sf = SURFACES[p.surface]
    const col = p.surface === 'black' ? '#2a2d33' : p.surface === 'gold' ? '#d6a94a' : p.surface === 'silver' ? '#b8bcc4' : p.surface === 'sunfire' ? '#e0b56a' : C.text
    ctx.lineCap = 'butt'
    ctx.strokeStyle = col
    ctx.lineWidth = Math.max(u * 0.7, 0.03 * scale)
    if (def.kind === 'scrim') ctx.setLineDash([u * 0.6, u * 0.4])
    ctx.beginPath()
    ctx.moveTo(X(p.position[0] - dx), Y(p.position[2] - dz))
    ctx.lineTo(X(p.position[0] + dx), Y(p.position[2] + dz))
    ctx.stroke()
    ctx.setLineDash([])
    if (p.surface === 'black') {
      ctx.strokeStyle = C.text3
      ctx.lineWidth = u * 0.12
      ctx.stroke()
    }
    // мітка робочого боку
    ctx.strokeStyle = C.text3
    ctx.lineWidth = u * 0.12
    ctx.beginPath()
    ctx.moveTo(X(p.position[0]), Y(p.position[2]))
    ctx.lineTo(X(p.position[0] + nx * 0.18), Y(p.position[2] + nz * 0.18))
    ctx.stroke()
    {
      const x1 = X(p.position[0] - dx)
      const y1 = Y(p.position[2] - dz)
      const x2 = X(p.position[0] + dx)
      const y2 = Y(p.position[2] + dz)
      // лінію панелі ділимо на шматки — підписи не лягають на неї
      for (let k = 0; k <= 4; k++) obstacle(x1 + ((x2 - x1) * k) / 4, y1 + ((y2 - y1) * k) / 4, u * 0.8)
      if (!compact) queue(3, [{ t: (p.name || def.name).toUpperCase(), c: C.text2, s: 1.3 }, { t: sf.name, c: C.text3, s: 1.2 }], X(p.position[0]), Y(p.position[2]), Math.atan2(-nz, -nx), u * 1.2)
    }
  }

  // ── реквізит
  for (const p of props) {
    if (!p.visible) continue
    const def = getProp(p.type)
    const s = Math.max(u * 1.6, 0.25 * scale)
    ctx.save()
    ctx.translate(X(p.position[0]), Y(p.position[2]))
    ctx.rotate(-p.yaw * DEG)
    ctx.strokeStyle = def.mirror ? '#9fc3ff' : C.text3
    ctx.lineWidth = u * 0.2
    if (def.mirror) {
      ctx.beginPath()
      ctx.moveTo(-s, 0)
      ctx.lineTo(s, 0)
      ctx.lineWidth = u * 0.5
      ctx.stroke()
    } else ctx.strokeRect(-s / 2, -s / 2, s, s)
    ctx.restore()
    obstacle(X(p.position[0]), Y(p.position[2]), s * 0.7)
    if (!compact) queue(4, [{ t: (p.name || def.name).toUpperCase(), c: C.text3, s: 1.2 }], X(p.position[0]), Y(p.position[2]), Math.PI / 2, s * 0.7 + u * 0.3)
  }

  // ── прилади
  const visibleLights = lights.filter((l) => l.visible)
  visibleLights.forEach((l) => {
    const n = lights.indexOf(l) + 1
    const fx = getFixture(l.fixtureId)
    const mod = getModifier(l.modifierId)
    const on = l.enabled
    const lx = X(l.position[0])
    const ly = Y(l.position[2])
    let dir = Math.atan2(l.target[0] - l.position[0], l.target[2] - l.position[2])
    const planar = Math.hypot(l.target[0] - l.position[0], l.target[2] - l.position[2])
    if (planar < 0.05) dir = 0
    // нахил: прилад, що світить майже вертикально (над головою чи знизу), малюємо видом зверху
    const vert = l.target[1] - l.position[1]
    const tilt = Math.atan2(Math.abs(vert), planar)
    const overhead = tilt > 55 * DEG
    const em = computeEmission(l, camera)
    if (overhead) {
      // пляма світла на рівні цілі
      if (on) {
        const beamO = Math.min(140, mod.kind === 'bare' ? 120 : mod.beam) * DEG
        const rr = Math.min(2.5, Math.max(0.4, Math.abs(vert) * Math.tan(beamO / 2))) * scale
        const tx = X(l.target[0])
        const ty = Y(l.target[2])
        const g = ctx.createRadialGradient(tx, ty, 0, tx, ty, rr)
        g.addColorStop(0, 'rgba(239,232,218,0.2)')
        g.addColorStop(1, 'rgba(239,232,218,0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(tx, ty, rr, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.save()
      ctx.translate(lx, ly)
      ctx.rotate(-dir)
      const fw = Math.max(u * 2.4, (mod.kind === 'bare' ? em.sizeM : mod.w) * scale)
      // уздовж напрямку фронт видно скорочено: h·sin(нахилу)
      const fl = Math.max(u * 1.6, (mod.kind === 'bare' ? em.sizeM : mod.h || mod.w) * Math.sin(tilt) * scale)
      ctx.fillStyle = on ? C.text : C.text3
      ctx.strokeStyle = on ? C.text : C.text3
      ctx.lineWidth = u * 0.35
      ctx.beginPath()
      if (mod.kind === 'octa') {
        for (let i = 0; i < 8; i++) {
          const a = ((i + 0.5) / 8) * Math.PI * 2
          const px = (Math.cos(a) * fw) / 2
          const py = (Math.sin(a) * fl) / 2
          if (i) ctx.lineTo(px, py)
          else ctx.moveTo(px, py)
        }
        ctx.closePath()
      } else if (mod.kind === 'softbox' || mod.kind === 'strip' || mod.kind === 'paneldiff' || mod.kind === 'tubediff') {
        ctx.rect(-fw / 2, -fl / 2, fw, fl)
      } else {
        ctx.ellipse(0, 0, fw / 2, fl / 2, 0, 0, Math.PI * 2)
      }
      ctx.globalAlpha = 0.22
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.stroke()
      // центр приладу й позначка «вниз»/«вгору»
      ctx.beginPath()
      ctx.arc(0, 0, u * 0.55, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    } else {
      // промінь
      const beam = Math.min(140, mod.kind === 'bare' ? 120 : mod.beam) * DEG
      const reach = Math.min(Math.hypot(l.target[0] - l.position[0], l.target[2] - l.position[2]) || 1.5, 4)
      if (on) {
        const grad = ctx.createRadialGradient(lx, ly, 0, lx, ly, reach * scale)
        grad.addColorStop(0, 'rgba(239,232,218,0.16)')
        grad.addColorStop(1, 'rgba(239,232,218,0)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.moveTo(lx, ly)
        ctx.arc(lx, ly, reach * scale, Math.PI / 2 - dir - beam / 2, Math.PI / 2 - dir + beam / 2)
        ctx.closePath()
        ctx.fill()
        ctx.strokeStyle = 'rgba(239,232,218,0.28)'
        ctx.lineWidth = u * 0.12
        ctx.setLineDash([u * 0.4, u * 0.6])
        ctx.beginPath()
        ctx.moveTo(lx, ly)
        ctx.lineTo(X(l.target[0]), Y(l.target[2]))
        ctx.stroke()
        ctx.setLineDash([])
      }
      // насадка у реальному масштабі (мінімум — читабельний розмір)
      ctx.save()
      ctx.translate(lx, ly)
      ctx.rotate(-dir)
      const fw = Math.max(u * 2.4, (mod.kind === 'bare' ? em.sizeM : mod.w) * scale)
      const depth = Math.max(u * 1.2, Math.min(mod.depth || 0.1, 0.7) * scale)
      ctx.fillStyle = on ? C.text : C.text3
      ctx.strokeStyle = on ? C.text : C.text3
      ctx.lineWidth = u * 0.35
      switch (mod.kind) {
        case 'softbox':
        case 'octa':
        case 'strip':
        case 'lantern':
        case 'paneldiff':
        case 'tubediff':
          ctx.beginPath()
          ctx.moveTo(-u * 0.6, -depth)
          ctx.lineTo(u * 0.6, -depth)
          ctx.lineTo(fw / 2, 0)
          ctx.lineTo(-fw / 2, 0)
          ctx.closePath()
          ctx.globalAlpha = 0.25
          ctx.fill()
          ctx.globalAlpha = 1
          ctx.stroke()
          ctx.lineWidth = u * 0.7
          ctx.beginPath()
          ctx.moveTo(-fw / 2, 0)
          ctx.lineTo(fw / 2, 0)
          ctx.stroke()
          break
        case 'umbrella':
        case 'para':
        case 'beauty':
        case 'reflector': {
          const r = fw / 2
          ctx.beginPath()
          ctx.moveTo(-r, 0)
          ctx.quadraticCurveTo(0, -depth * 1.6, r, 0)
          ctx.stroke()
          if (mod.kind === 'beauty') {
            ctx.beginPath()
            ctx.arc(0, -depth * 0.2, u * 0.4, 0, Math.PI * 2)
            ctx.fill()
          }
          break
        }
        default: {
          // голий прилад, тубус, шторки, френель, оптичний спот
          ctx.fillRect(-u * 1.1, -u * 2, u * 2.2, u * 2)
          if (mod.kind === 'barndoors') {
            ctx.beginPath()
            ctx.moveTo(-u * 1.1, 0)
            ctx.lineTo(-u * 2, u * 1.2)
            ctx.moveTo(u * 1.1, 0)
            ctx.lineTo(u * 2, u * 1.2)
            ctx.stroke()
          }
          if (mod.kind === 'snoot' || mod.kind === 'optical') ctx.fillRect(-u * 0.5, 0, u, u * 1.6)
        }
      }
      ctx.restore()
    }
    // номер
    const ovR = overhead ? Math.max(u * 2.4, (mod.kind === 'bare' ? em.sizeM : mod.w) * scale) / 2 : 0
    const bx = overhead ? lx - ovR * 0.72 - u * 1.2 : lx - Math.sin(dir) * (u * 2.6)
    const by = overhead ? ly - ovR * 0.72 - u * 1.2 : ly - Math.cos(dir) * (u * 2.6)
    ctx.fillStyle = on ? C.accent : '#3a3d44'
    ctx.beginPath()
    ctx.arc(bx, by, u * 1.45, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = `${u * 1.5}px ${MONO}`
    ctx.letterSpacing = '0px'
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(pad2(n), bx, by + u * 0.05)
    // підпис: з боку, протилежного напрямку світла
    const d = lightDistance(setup, l)
    const lines: Line[] = compact
      ? [
          { t: `${pad2(n)} · ${(l.name || mod.name).toUpperCase()}`, c: on ? C.text : C.text3, s: 1.45 },
        ]
      : [
          { t: `${pad2(n)} · ${lightName(l).toUpperCase()}`, c: on ? C.text : C.text3, s: 1.6 },
          ...(l.name ? [{ t: `${fx.short} · ${mod.name}`, c: C.text2, s: 1.35 }] : []),
          { t: on ? powerText(l) : 'ВИМКНЕНО', c: on ? C.text2 : C.accent, s: 1.35 },
          { t: `d ${f1(d)} м · h ${f1(l.position[1])} м${overhead ? (vert < 0 ? ' · згори ↓' : ' · знизу ↑') : ''}`, c: C.text3, s: 1.35 },
        ]
    obstacle(lx, ly, Math.max(u * 2.4, ovR))
    obstacle(bx, by, u * 1.6)
    queue(0, lines, bx, by, overhead ? -Math.PI * 0.75 : Math.atan2(-Math.cos(dir), -Math.sin(dir)), u * 1.8, toHex(lightColor(l, fx, mod)))
  })

  // світло першим (найважливіше), далі камера, модель, панелі, реквізит; на мініатюрах — лише номери приладів
  if (!compact) placeLabels()

  // ── заголовок
  if (opts.title) {
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.font = `${u * 1.6}px ${MONO}`
    ctx.letterSpacing = `${u * 0.3}px`
    ctx.fillStyle = C.accent
    ctx.fillText('FR.∞ — СХЕМА СВІТЛА · ВИД ЗВЕРХУ', box.x + 3 * u, box.y + 2.4 * u)
    ctx.font = `italic ${u * 3.6}px ${SERIF}`
    ctx.letterSpacing = '0px'
    ctx.fillStyle = C.text
    ctx.fillText(setup.setupName || 'Без назви', box.x + 3 * u, box.y + 4.4 * u)
    ctx.textAlign = 'right'
    ctx.font = `${u * 1.4}px ${MONO}`
    ctx.letterSpacing = `${u * 0.25}px`
    ctx.fillStyle = C.text3
    ctx.fillText('DINA VISUELLE LIGHT STUDIO', box.x + box.w - 3 * u, box.y + 2.4 * u)
  }

  // ── масштаб і легенда
  if (opts.legend) {
    const y0 = box.y + box.h - 5 * u
    const x0 = box.x + 3 * u
    ctx.strokeStyle = C.text2
    ctx.lineWidth = u * 0.2
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x0 + scale, y0)
    ctx.moveTo(x0, y0 - u * 0.6)
    ctx.lineTo(x0, y0 + u * 0.6)
    ctx.moveTo(x0 + scale, y0 - u * 0.6)
    ctx.lineTo(x0 + scale, y0 + u * 0.6)
    ctx.stroke()
    ctx.font = `${u * 1.35}px ${MONO}`
    ctx.letterSpacing = `${u * 0.15}px`
    ctx.fillStyle = C.text3
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText('1 М · СІТКА 0,5 М', x0, y0 + u * 1.2)
    ctx.textAlign = 'right'
    ctx.fillText('d — ДО ОБЛИЧЧЯ МОДЕЛІ · h — ВИСОТА ПРИЛАДУ', box.x + box.w - 3 * u, y0 + u * 1.2)
  }
  ctx.restore()
}

/** Схема як окреме зображення. */
export function renderDiagram(setup: SetupSnapshot, w = 2400, h = 2000) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  drawDiagram(c.getContext('2d')!, { x: 0, y: 0, w, h }, setup, { title: true, legend: true })
  return c
}
