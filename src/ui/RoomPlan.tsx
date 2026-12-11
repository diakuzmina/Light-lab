import { useEffect, useMemo, useRef, useState } from 'react'
import { useScene, type StudioWindow } from '../store/scene'
import { useUI } from '../store/ui'
import { bbox, insidePolygon, openingPlace, polygonArea, rectPolygon, roomPolygon, wallSeg, type P2 } from '../lib/room'
import { Segmented, Slider, Toggle } from './controls'

type Tool = 'edit' | 'window' | 'door' | 'draw'
type Sel = { type: 'corner' | 'op'; i: number } | null

/** Підкладений план (зображення) живе лише в цій вкладці: у сцену й посилання не потрапляє. */
interface Underlay {
  url: string
  ratio: number
  widthM: number
  x: number
  z: number
  opacity: number
}
let underlayMem: Underlay | null = null

const SNAP = 0.05
const snap = (v: number, on: boolean) => (on ? Math.round(v / SNAP) * SNAP : v)
const r2 = (v: number) => Math.round(v * 100) / 100

/** Назви стін прямокутника → номери стін контуру (задня, права, передня, ліва). */
function toIndexed(st: Parameters<typeof rectPolygon>[0], ops: StudioWindow[]): StudioWindow[] {
  return ops.map((w) => {
    if (typeof w.wall === 'number') return w
    const map = { back: [0, 1], right: [1, 1], front: [2, -1], left: [3, -1] } as const
    const [i, sgn] = map[w.wall]
    void st
    return { ...w, wall: i, pos: w.pos * sgn }
  })
}

/** Після зміни контуру: кожен отвір — на найближчу стіну, у ту ж точку. */
function reattach(ops: StudioWindow[], oldPoly: P2[], newPoly: P2[]): StudioWindow[] {
  return ops.map((w) => {
    const o = openingPlace({ plan: oldPoly, roomWidth: 1, roomDepth: 1 }, w)
    let best = { d: Infinity, i: 0, pos: 0 }
    for (let i = 0; i < newPoly.length; i++) {
      const s = wallSeg(newPoly, i)
      const t = Math.max(0, Math.min(s.len, (o.c[0] - s.a[0]) * s.dir[0] + (o.c[1] - s.a[1]) * s.dir[1]))
      const px = s.a[0] + s.dir[0] * t
      const pz = s.a[1] + s.dir[1] * t
      const d = Math.hypot(px - o.c[0], pz - o.c[1])
      if (d < best.d) best = { d, i, pos: t - s.len / 2 }
    }
    const s = wallSeg(newPoly, best.i)
    const lim = Math.max(0, s.len / 2 - w.width / 2 - 0.05)
    return { ...w, wall: best.i, pos: Math.max(-lim, Math.min(lim, best.pos)), width: Math.min(w.width, Math.max(0.3, s.len - 0.1)) }
  })
}

const TEMPLATES: { id: string; name: string; make: () => P2[] }[] = [
  {
    id: 'rect',
    name: 'Прямокутник 6×5',
    make: () => [
      [-3, -3],
      [3, -3],
      [3, 2],
      [-3, 2],
    ],
  },
  {
    id: 'L',
    name: 'Г-подібна',
    make: () => [
      [-3, -3.5],
      [4, -3.5],
      [4, 0],
      [1, 0],
      [1, 3],
      [-3, 3],
    ],
  },
  {
    id: 'alcove',
    name: 'З нішею',
    make: () => [
      [-4, -2.5],
      [-1.2, -2.5],
      [-1.2, -4],
      [1.2, -4],
      [1.2, -2.5],
      [4, -2.5],
      [4, 3.5],
      [-4, 3.5],
    ],
  },
  {
    id: 'loft',
    name: 'Лофт зі скошеним кутом',
    make: () => [
      [-5, -4],
      [3, -4],
      [5, -2],
      [5, 4],
      [-5, 4],
    ],
  },
]

export function RoomPlanDialog() {
  const close = () => useUI.getState().setPlanOpen(false)
  const st = useScene((s) => s.studio)
  const models = useScene((s) => s.models)
  const lights = useScene((s) => s.lights)
  const camera = useScene((s) => s.camera)
  const [pts, setPts] = useState<P2[]>(() => roomPolygon(st).map((p) => [p[0], p[1]] as P2))
  const [ops, setOps] = useState<StudioWindow[]>(() => toIndexed(st, st.windows ?? []))
  const [height, setHeight] = useState(st.roomHeight)
  const [keepCyc, setKeepCyc] = useState(st.cyc !== false && !st.plan)
  const [tool, setTool] = useState<Tool>('edit')
  const [sel, setSel] = useState<Sel>(null)
  const [draft, setDraft] = useState<P2[]>([])
  const [hover, setHover] = useState<P2 | null>(null)
  const [snapOn, setSnapOn] = useState(true)
  const [under, setUnder] = useState<Underlay | null>(underlayMem)
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ type: 'corner' | 'op' | 'under'; i: number; start?: P2; orig?: P2 } | null>(null)

  useEffect(() => {
    underlayMem = under
  }, [under])

  // Вид: рамка навколо кімнати, моделі й камери (перераховується лише на кнопку «Вмістити» і шаблони)
  const fit = (poly: P2[]) => {
    const extra: P2[] = [...poly, [camera.position[0], camera.position[2]], ...models.map((m) => [m.position[0], m.position[2]] as P2)]
    const b = bbox(extra)
    const m = 1.2
    return { x: b.minX - m, y: b.minZ - m, w: b.maxX - b.minX + 2 * m, h: b.maxZ - b.minZ + 2 * m }
  }
  const [view, setView] = useState(() => fit(pts))

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return
      if (e.key === 'Escape') {
        if (draft.length) setDraft([])
        else close()
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        e.preventDefault()
        removeSel()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const toWorld = (e: { clientX: number; clientY: number }): P2 => {
    const el = svg.current!
    const p = el.createSVGPoint()
    p.x = e.clientX
    p.y = e.clientY
    const q = p.matrixTransform(el.getScreenCTM()!.inverse())
    return [q.x, q.y]
  }

  const nearestWall = (p: P2, poly = pts) => {
    let best = { d: Infinity, i: 0, t: 0 }
    for (let i = 0; i < poly.length; i++) {
      const s = wallSeg(poly, i)
      const t = Math.max(0, Math.min(s.len, (p[0] - s.a[0]) * s.dir[0] + (p[1] - s.a[1]) * s.dir[1]))
      const d = Math.hypot(s.a[0] + s.dir[0] * t - p[0], s.a[1] + s.dir[1] * t - p[1])
      if (d < best.d) best = { d, i, t }
    }
    return best
  }

  const setPoly = (next: P2[]) => {
    setOps((o) => reattach(o, pts, next))
    setPts(next)
  }

  const removeSel = () => {
    if (!sel) return
    if (sel.type === 'op') setOps((o) => o.filter((_, j) => j !== sel.i))
    else if (pts.length > 3) setPoly(pts.filter((_, j) => j !== sel.i))
    setSel(null)
  }

  const onDown = (e: React.PointerEvent) => {
    const p = toWorld(e)
    const target = e.target as SVGElement
    const kind = target.dataset.kind
    const idx = Number(target.dataset.i)
    if (tool === 'draw') {
      const q: P2 = [snap(p[0], snapOn), snap(p[1], snapOn)]
      if (draft.length >= 3 && Math.hypot(q[0] - draft[0][0], q[1] - draft[0][1]) < view.w * 0.025) {
        setPts(draft)
        setOps([])
        setDraft([])
        setTool('edit')
        setView(fit(draft))
        return
      }
      setDraft((d) => [...d, q])
      return
    }
    if (tool === 'window' || tool === 'door') {
      const w = nearestWall(p)
      if (w.d > view.w * 0.04) return
      const s = wallSeg(pts, w.i)
      const width = Math.min(tool === 'door' ? 0.9 : 1.4, s.len - 0.2)
      const lim = Math.max(0, s.len / 2 - width / 2 - 0.05)
      const op: StudioWindow = {
        kind: tool,
        wall: w.i,
        pos: Math.max(-lim, Math.min(lim, snap(w.t - s.len / 2, snapOn))),
        width,
        height: tool === 'door' ? Math.min(2.1, height - 0.1) : Math.min(1.6, height - 1.1),
        sill: tool === 'door' ? 0 : 0.85,
      }
      setOps((o) => [...o, op])
      setSel({ type: 'op', i: ops.length })
      setTool('edit')
      return
    }
    if (kind === 'corner') {
      drag.current = { type: 'corner', i: idx }
      setSel({ type: 'corner', i: idx })
    } else if (kind === 'op') {
      drag.current = { type: 'op', i: idx }
      setSel({ type: 'op', i: idx })
    } else if (kind === 'under' && under) {
      drag.current = { type: 'under', i: 0, start: p, orig: [under.x, under.z] }
    } else setSel(null)
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
  }

  const onMove = (e: React.PointerEvent) => {
    const p = toWorld(e)
    setHover(p)
    const d = drag.current
    if (!d) return
    if (d.type === 'corner') {
      const q: P2 = [snap(p[0], snapOn && !e.shiftKey), snap(p[1], snapOn && !e.shiftKey)]
      const next = pts.map((c, j) => (j === d.i ? q : c))
      setPts(next)
      setOps((o) => o.map((w) => clampOp(w, next)))
    } else if (d.type === 'op') {
      const w = ops[d.i]
      const s = wallSeg(pts, w.wall as number)
      const t = (p[0] - s.a[0]) * s.dir[0] + (p[1] - s.a[1]) * s.dir[1]
      const lim = Math.max(0, s.len / 2 - w.width / 2 - 0.05)
      setOps((o) => o.map((x, j) => (j === d.i ? { ...x, pos: Math.max(-lim, Math.min(lim, snap(t - s.len / 2, snapOn))) } : x)))
    } else if (d.type === 'under' && under && d.start && d.orig) {
      setUnder({ ...under, x: d.orig[0] + p[0] - d.start[0], z: d.orig[1] + p[1] - d.start[1] })
    }
  }

  const onUp = () => {
    drag.current = null
  }

  /** Подвійний клік по стіні — новий кут у цьому місці. */
  const onDouble = (e: React.MouseEvent) => {
    if (tool !== 'edit') return
    const p = toWorld(e)
    const w = nearestWall(p)
    if (w.d > view.w * 0.03) return
    const s = wallSeg(pts, w.i)
    const q: P2 = [snap(s.a[0] + s.dir[0] * w.t, snapOn), snap(s.a[1] + s.dir[1] * w.t, snapOn)]
    const next = [...pts.slice(0, w.i + 1), q, ...pts.slice(w.i + 1)]
    setPoly(next)
    setSel({ type: 'corner', i: w.i + 1 })
  }

  const clampOp = (w: StudioWindow, poly: P2[]): StudioWindow => {
    const s = wallSeg(poly, w.wall as number)
    const width = Math.min(w.width, Math.max(0.3, s.len - 0.1))
    const lim = Math.max(0, s.len / 2 - width / 2 - 0.05)
    return { ...w, width, pos: Math.max(-lim, Math.min(lim, w.pos)) }
  }

  const area = Math.abs(polygonArea(pts))
  const bb = bbox(pts)
  const modelsOutside = models.filter((m) => !insidePolygon(pts, m.position[0], m.position[2])).length
  const camOutside = !insidePolygon(pts, camera.position[0], camera.position[2])
  const u = view.w / 100 // одиниця інтерфейсу в метрах

  const apply = () => {
    // Camera behind a wall: slide it toward the subject until it is inside.
    if (camOutside) {
      const t = models[0]?.position ?? [0, 0, 0]
      const c = camera.position
      for (let k = 1; k <= 20; k++) {
        const f = k / 20
        const x = c[0] + (t[0] - c[0]) * f
        const z = c[2] + (t[2] - c[2]) * f
        if (insidePolygon(pts, x, z)) {
          const f2 = Math.min(1, f + 0.08)
          useScene.getState().updateCamera({ position: [c[0] + (t[0] - c[0]) * f2, c[1], c[2] + (t[2] - c[2]) * f2] })
          break
        }
      }
    }
    useScene.getState().updateStudio({
      plan: pts,
      windows: ops,
      roomWidth: r2(bb.maxX - bb.minX),
      roomDepth: r2(bb.maxZ - bb.minZ),
      roomHeight: height,
      cyc: keepCyc,
      roomId: undefined,
      daylight: st.daylight ?? 2500,
      daylightK: st.daylightK ?? 6000,
    })
    useUI.getState().say('План кімнати застосовано')
    close()
  }

  const selOp = sel?.type === 'op' ? ops[sel.i] : null
  const setOp = (p: Partial<StudioWindow>) => sel && setOps((o) => o.map((w, j) => (j === sel.i ? clampOp({ ...w, ...p }, pts) : w)))

  const grid = useMemo(() => {
    const lines: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = []
    for (let x = Math.floor(view.x); x <= view.x + view.w; x += 0.5) lines.push({ x1: x, y1: view.y, x2: x, y2: view.y + view.h, major: Math.abs(x % 1) < 1e-6 })
    for (let y = Math.floor(view.y); y <= view.y + view.h; y += 0.5) lines.push({ x1: view.x, y1: y, x2: view.x + view.w, y2: y, major: Math.abs(y % 1) < 1e-6 })
    return lines
  }, [view])

  const loadUnder = (f: File) => {
    const r = new FileReader()
    r.onload = () => {
      const url = r.result as string
      const img = new Image()
      img.onload = () => {
        const widthM = Math.max(4, bb.maxX - bb.minX + 2)
        setUnder({ url, ratio: img.naturalHeight / img.naturalWidth, widthM, x: bb.minX - 1, z: bb.minZ - 1, opacity: 0.5 })
      }
      img.src = url
    }
    r.readAsDataURL(f)
  }

  return (
    <div className="modal-back" onMouseDown={close}>
      <div className="modal plan-editor" onMouseDown={(e) => e.stopPropagation()} style={{ width: 'min(1180px, 96vw)', maxHeight: '94vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-head">
          <div>
            <div className="label">
              <span className="fr">FR.PL</span> — ПЛАН ПРИМІЩЕННЯ
            </div>
            <h2 className="serif" style={{ margin: '4px 0 0' }}>
              Намалюй кімнату
            </h2>
          </div>
          <button className="btn icon ghost" onClick={close} aria-label="Закрити">
            ×
          </button>
        </div>
        <div style={{ display: 'flex', gap: 16, padding: '0 20px 20px', minHeight: 0, flex: 1 }}>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Segmented
              full
              value={tool}
              onChange={(v) => {
                setTool(v)
                setDraft([])
              }}
              options={[
                { id: 'edit', label: 'Кути й отвори' },
                { id: 'window', label: '+ Вікно' },
                { id: 'door', label: '+ Двері' },
                { id: 'draw', label: 'Намалювати заново' },
              ]}
            />
            <svg
              ref={svg}
              viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
              style={{ width: '100%', aspectRatio: `${view.w} / ${view.h}`, maxHeight: '68vh', background: '#07080a', border: '1px solid var(--line)', cursor: tool === 'edit' ? 'default' : 'crosshair', touchAction: 'none', userSelect: 'none' }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerLeave={() => setHover(null)}
              onDoubleClick={onDouble}
            >
              {under && <image href={under.url} x={under.x} y={under.z} width={under.widthM} height={under.widthM * under.ratio} opacity={under.opacity} data-kind="under" style={{ cursor: 'move' }} preserveAspectRatio="none" />}
              {grid.map((l, i) => (
                <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.major ? 'rgba(239,232,218,.14)' : 'rgba(239,232,218,.06)'} strokeWidth={u * 0.12} pointerEvents="none" />
              ))}
              {draft.length === 0 && <polygon points={pts.map((p) => p.join(',')).join(' ')} fill="rgba(239,232,218,.06)" stroke="#efe8da" strokeWidth={u * 0.5} strokeLinejoin="round" />}
              {/* широкі прозорі смуги — щоб легко влучати в стіну */}
              {draft.length === 0 &&
                pts.map((_, i) => {
                  const s = wallSeg(pts, i)
                  const mx = (s.a[0] + s.b[0]) / 2
                  const mz = (s.a[1] + s.b[1]) / 2
                  return (
                    <g key={'w' + i}>
                      <line x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} stroke="transparent" strokeWidth={u * 3} data-kind="wall" data-i={i} style={{ cursor: tool === 'window' || tool === 'door' ? 'copy' : 'default' }} />
                      <text x={mx + s.inward[0] * u * 3} y={mz + s.inward[1] * u * 3} fontSize={u * 2.2} fill="rgba(239,232,218,.6)" textAnchor="middle" dominantBaseline="middle" pointerEvents="none" fontFamily="monospace">
                        {s.len.toFixed(2)}
                      </text>
                    </g>
                  )
                })}
              {draft.length === 0 &&
                ops.map((w, i) => {
                  const o = openingPlace({ plan: pts, roomWidth: 1, roomDepth: 1 }, w)
                  const h = w.width / 2
                  const on = sel?.type === 'op' && sel.i === i
                  return (
                    <line
                      key={'o' + i}
                      x1={o.c[0] - o.dir[0] * h}
                      y1={o.c[1] - o.dir[1] * h}
                      x2={o.c[0] + o.dir[0] * h}
                      y2={o.c[1] + o.dir[1] * h}
                      stroke={w.kind === 'door' ? '#b08a64' : '#9cc7ff'}
                      strokeWidth={u * (on ? 2.2 : 1.6)}
                      strokeLinecap="butt"
                      data-kind="op"
                      data-i={i}
                      style={{ cursor: 'grab', filter: on ? 'drop-shadow(0 0 0.06px #fff)' : undefined }}
                    />
                  )
                })}
              {draft.length === 0 &&
                pts.map((p, i) => (
                  <circle key={'c' + i} cx={p[0]} cy={p[1]} r={u * 1.3} fill={sel?.type === 'corner' && sel.i === i ? '#E2231A' : '#efe8da'} stroke="#07080a" strokeWidth={u * 0.3} data-kind="corner" data-i={i} style={{ cursor: 'move' }} />
                ))}
              {/* чернетка нового контуру */}
              {draft.length > 0 && (
                <>
                  <polyline points={[...draft, ...(hover ? [[snap(hover[0], snapOn), snap(hover[1], snapOn)] as P2] : [])].map((p) => p.join(',')).join(' ')} fill="none" stroke="#E2231A" strokeWidth={u * 0.5} />
                  {draft.map((p, i) => (
                    <circle key={i} cx={p[0]} cy={p[1]} r={u * (i === 0 ? 1.6 : 1)} fill={i === 0 ? '#E2231A' : '#efe8da'} pointerEvents="none" />
                  ))}
                </>
              )}
              {/* модель, прилади, камера — для орієнтиру */}
              {models.map((m) => (
                <circle key={m.id} cx={m.position[0]} cy={m.position[2]} r={0.25} fill="none" stroke="#efe8da" strokeWidth={u * 0.35} pointerEvents="none" />
              ))}
              {lights.map((l) => (
                <circle key={l.id} cx={l.position[0]} cy={l.position[2]} r={u * 0.9} fill="#efe8da" opacity={0.5} pointerEvents="none" />
              ))}
              <rect x={camera.position[0] - 0.18} y={camera.position[2] - 0.12} width={0.36} height={0.24} fill="#E2231A" pointerEvents="none" />
              {hover && (
                <text x={view.x + u * 1.5} y={view.y + view.h - u * 1.5} fontSize={u * 2.2} fill="rgba(239,232,218,.5)" fontFamily="monospace" pointerEvents="none">
                  x {hover[0].toFixed(2)} · z {hover[1].toFixed(2)} м
                </text>
              )}
            </svg>
            <p className="note" style={{ margin: 0 }}>
              {tool === 'draw'
                ? 'Клікай кути по черзі; клік по першому (червоному) кутку замикає контур. Esc — скасувати.'
                : tool === 'edit'
                  ? 'Тягни кути й отвори. Подвійний клік по стіні — новий кут. Delete — прибрати вибране. Shift — без привʼязки до сітки 5 см.'
                  : 'Клікни по стіні, щоб поставити отвір.'}
            </p>
          </div>
          <div style={{ width: 280, flexShrink: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="readout">
              <div>
                <div className="label">Площа</div>
                <div className="v">{area.toFixed(1)} м²</div>
              </div>
              <div>
                <div className="label">Габарити</div>
                <div className="v">
                  {(bb.maxX - bb.minX).toFixed(1)} × {(bb.maxZ - bb.minZ).toFixed(1)} м
                </div>
              </div>
            </div>
            {(modelsOutside > 0 || camOutside) && <p className="note warn">{camOutside ? 'Камера опинилась поза кімнатою — після застосування її буде підсунуто всередину.' : 'Модель опинилась поза кімнатою — підсунь її після застосування.'}</p>}
            <Slider label="Висота стелі" value={height} min={2.3} max={10} step={0.05} digits={2} unit="м" onChange={setHeight} />
            <div>
              <div className="label" style={{ marginBottom: 6 }}>
                Шаблони
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    className="btn small"
                    onClick={() => {
                      const p = t.make()
                      setPoly(p)
                      setView(fit(p))
                    }}
                  >
                    {t.name}
                  </button>
                ))}
                <button className="btn small" onClick={() => setView(fit(pts))}>
                  Вмістити
                </button>
              </div>
            </div>
            {sel?.type === 'corner' && (
              <div className="rows">
                <div className="label">Кут {sel.i + 1}</div>
                <div className="row2">
                  <Slider label="x" value={pts[sel.i][0]} min={-20} max={20} step={0.05} digits={2} unit="м" onChange={(v) => setPts(pts.map((c, j) => (j === sel.i ? [v, c[1]] : c)))} />
                  <Slider label="z" value={pts[sel.i][1]} min={-20} max={20} step={0.05} digits={2} unit="м" onChange={(v) => setPts(pts.map((c, j) => (j === sel.i ? [c[0], v] : c)))} />
                </div>
                <button className="btn small" disabled={pts.length <= 3} onClick={removeSel}>
                  Прибрати кут
                </button>
              </div>
            )}
            {selOp && (
              <div className="rows">
                <Segmented
                  full
                  small
                  value={selOp.kind ?? 'window'}
                  onChange={(v) => setOp({ kind: v, sill: v === 'door' ? 0 : Math.max(selOp.sill, 0.6), height: v === 'door' ? Math.min(2.1, height - 0.1) : Math.min(selOp.height, height - 1) })}
                  options={[
                    { id: 'window', label: 'Вікно' },
                    { id: 'door', label: 'Двері' },
                  ]}
                />
                <Slider label="Ширина" value={selOp.width} min={0.3} max={Math.max(0.4, wallSeg(pts, selOp.wall as number).len - 0.1)} step={0.05} digits={2} unit="м" onChange={(v) => setOp({ width: v })} />
                <Slider label="Висота" value={selOp.height} min={0.3} max={Math.max(0.4, height - selOp.sill - 0.05)} step={0.05} digits={2} unit="м" onChange={(v) => setOp({ height: v })} />
                {selOp.kind !== 'door' && <Slider label="Підвіконня" value={selOp.sill} min={0} max={Math.max(0.1, height - selOp.height - 0.05)} step={0.05} digits={2} unit="м" onChange={(v) => setOp({ sill: v })} />}
                <button className="btn small" onClick={removeSel}>
                  Прибрати {selOp.kind === 'door' ? 'двері' : 'вікно'}
                </button>
              </div>
            )}
            <div className="rows">
              <div className="label">Підкласти план (фото чи скан)</div>
              <label className="btn small" style={{ cursor: 'pointer' }}>
                {under ? 'Замінити зображення' : 'Завантажити зображення'}
                <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && loadUnder(e.target.files[0])} />
              </label>
              {under && (
                <>
                  <Slider label="Ширина зображення" value={under.widthM} min={2} max={60} step={0.1} digits={1} unit="м" onChange={(v) => setUnder({ ...under, widthM: v })} />
                  <Slider label="Прозорість" value={under.opacity * 100} min={10} max={100} step={1} digits={0} unit="%" onChange={(v) => setUnder({ ...under, opacity: v / 100 })} />
                  <p className="note">Тягни зображення мишею, щоб сумістити. Підбери ширину так, щоб відома стіна збіглась із розміром на сітці, і обведи контур інструментом «Намалювати заново».</p>
                  <button className="btn small" onClick={() => setUnder(null)}>
                    Прибрати підкладку
                  </button>
                </>
              )}
            </div>
            <Toggle label="Привʼязка до сітки 5 см" checked={snapOn} onChange={setSnapOn} />
            <Toggle label="Циклорама в кімнаті" checked={keepCyc} onChange={setKeepCyc} />
            <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
              <button className="btn" onClick={close} style={{ flex: 1 }}>
                Скасувати
              </button>
              <button className="btn primary" onClick={apply} disabled={pts.length < 3 || draft.length > 0} style={{ flex: 1 }}>
                Застосувати
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
