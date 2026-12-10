import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { useScene } from '../store/scene'
import { useTools, type AssistMode, type GridMode } from '../store/tools'
import { rig } from '../three/editorObjects'
import { formatFstop, fstopFor, keyFillRatio, measure, meterAt, type MeterReading, type RatioReading } from '../lib/meter'
import { Icon } from './controls'

const fmtEv = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace('.', ',')}`
const fmtLux = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace('.', ',')} клк` : `${Math.round(v)} лк`)

const FALSE_COLOR_LEGEND = [
  { c: '#5c2985', t: '< −5' },
  { c: '#1f4dd1', t: '−4' },
  { c: '#1c8a99', t: '−3' },
  { c: '#40bd40', t: '0 · 18%' },
  { c: '#e88aa8', t: '+1 · шкіра' },
  { c: '#e6d13a', t: '+2,5' },
  { c: '#e2231a', t: 'кліп' },
]

/** Перемикачі зебри / false color / сітки + жива експозиція обличчя і ключ/заливка. */
export function AssistBar() {
  const assist = useTools((s) => s.assist)
  const grid = useTools((s) => s.grid)
  const setAssist = useTools((s) => s.setAssist)
  const setGrid = useTools((s) => s.setGrid)
  const nextGrid: Record<GridMode, GridMode> = { none: 'thirds', thirds: 'golden', golden: 'none' }
  const gridLabel: Record<GridMode, string> = { none: 'Сітка', thirds: 'Третини', golden: 'Φ 1,618' }
  const toggle = (m: AssistMode) => setAssist(assist === m ? 'none' : m)
  return (
    <div className="assist">
      <div className="assist-row">
        <button className={'chip' + (assist === 'zebra' ? ' active' : '')} onClick={() => toggle('zebra')} title="Зебра: пересвіти ≥ 95%">
          Зебра
        </button>
        <button className={'chip' + (assist === 'false' ? ' active' : '')} onClick={() => toggle('false')} title="False color: зони експозиції в ступенях від середнього сірого">
          False color
        </button>
        <button className={'chip' + (grid !== 'none' ? ' active' : '')} onClick={() => setGrid(nextGrid[grid])} title="Сітка композиції: третини → золотий перетин → вимкнено">
          {gridLabel[grid]}
        </button>
      </div>
      {assist === 'false' && (
        <div className="fc-legend">
          {FALSE_COLOR_LEGEND.map((l) => (
            <span key={l.t}>
              <i style={{ background: l.c }} />
              {l.t}
            </span>
          ))}
        </div>
      )}
      <LiveExposure />
    </div>
  )
}

/** Жива експозиція: інцидентний вимір біля обличчя першої моделі і співвідношення ключ/заливка. */
function LiveExposure() {
  const [face, setFace] = useState<{ fstop: number; delta: number; lux: number } | null>(null)
  const [ratio, setRatio] = useState<RatioReading | null>(null)
  useEffect(() => {
    let dirty = true
    const unsub = useScene.subscribe((s, p) => {
      if (s.lights !== p.lights || s.panels !== p.panels || s.camera !== p.camera || s.models !== p.models || s.studio !== p.studio || s.props !== p.props || s.soloId !== p.soloId || s.groupsOff !== p.groupsOff) dirty = true
    })
    const iv = window.setInterval(() => {
      const scene = rig.r3f?.scene
      if (!dirty || !scene) return
      dirty = false
      const st = useScene.getState()
      const r = keyFillRatio(scene, st)
      setRatio(r)
      const m = st.models.find((x) => x.visible)
      if (!m) return setFace(null)
      const p = new THREE.Vector3(m.position[0], m.position[1] + m.height * 0.93 - (m.hipDrop ?? 0) * (m.height / 1.7), m.position[2])
      const n = new THREE.Vector3(...st.camera.position).sub(p).normalize()
      const meas = measure(scene, st, p.addScaledVector(n, 0.13), n, true, true)
      const N = fstopFor(meas.lux, st.camera.shutter, st.camera.iso)
      setFace({ fstop: N, delta: 2 * Math.log2(N / st.camera.aperture), lux: meas.lux })
    }, 400)
    return () => {
      unsub()
      window.clearInterval(iv)
    }
  }, [])
  if (!face) return null
  const warn = Math.abs(face.delta) > 0.7
  return (
    <div className="live-exp">
      <div title="Інцидентний вимір біля обличчя (купол до камери), з поточними витримкою та ISO">
        <span className="label">Обличчя</span>
        <b className="mono">{formatFstop(face.fstop)}</b>
        <span className={'mono ' + (warn ? 'warn' : 'dim')}>{fmtEv(face.delta)} EV</span>
      </div>
      {ratio && ratio.key && (
        <div title={`Ключ — ${ratio.key.name}. Співвідношення (ключ + заливка) : заливка`}>
          <span className="label">Ключ : заливка</span>
          <b className="mono">1 : {ratio.ratio >= 99 ? '∞' : ratio.ratio.toFixed(1).replace('.', ',')}</b>
          <span className="mono dim">{ratio.stops.toFixed(1).replace('.', ',')} ступ.</span>
        </div>
      )}
    </div>
  )
}

/**
 * Режим експонометра: клік у вʼюпорті по будь-якій поверхні → показ, як у інцидентного
 * експонометра в цій точці, з розкладом по джерелах.
 */
export function MeterLayer({ wrap }: { wrap: React.RefObject<HTMLDivElement | null> }) {
  const meter = useTools((s) => s.meter)
  const setMeter = useTools((s) => s.setMeter)
  const [hit, setHit] = useState<{ x: number; y: number; r: MeterReading } | null>(null)

  useEffect(() => {
    const el = wrap.current
    if (!meter || !el) return
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return
      const target = e.target as HTMLElement
      if (target.tagName !== 'CANVAS') return
      const r3f = rig.r3f
      if (!r3f) return
      e.stopPropagation()
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
      const ray = new THREE.Raycaster()
      ray.setFromCamera(ndc, r3f.camera)
      const hits = ray.intersectObjects(r3f.scene.children, true).filter((h) => {
        const m = h.object as THREE.Mesh
        if (!m.isMesh) return false
        for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!p.visible || p.userData.editorOnly) return false
        return true
      })
      if (!hits.length) return setHit(null)
      setHit({ x: e.clientX - rect.left, y: e.clientY - rect.top, r: meterAt(r3f.scene, useScene.getState(), hits[0].point) })
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMeter(false)
    }
    el.addEventListener('pointerdown', down, true)
    window.addEventListener('keydown', key)
    return () => {
      el.removeEventListener('pointerdown', down, true)
      window.removeEventListener('keydown', key)
    }
  }, [meter, wrap, setMeter])

  if (!meter) return null
  if (!hit) return <div className="meter-hint mono">ЕКСПОНОМЕТР · клікни по моделі чи будь-якій поверхні · Esc — вийти</div>
  const { r } = hit
  const cam = useScene.getState().camera
  const left = Math.min(hit.x + 16, (wrap.current?.clientWidth ?? 800) - 270)
  const top = Math.min(hit.y - 10, (wrap.current?.clientHeight ?? 600) - 60 - r.parts.length * 22 - 120)
  return (
    <>
      <span className="meter-dot" style={{ left: hit.x, top: hit.y }} />
      <div className="meter-card" style={{ left, top: Math.max(8, top) }}>
        <div className="meter-head">
          <span className="label">
            <span className="fr">EXP</span> — ЕКСПОНОМЕТР
          </span>
          <button className="btn icon ghost" style={{ width: 22, height: 22 }} onClick={() => setHit(null)}>
            {Icon.close}
          </button>
        </div>
        <div className="meter-big mono">{formatFstop(r.fstop)}</div>
        <div className="meter-sub mono">
          {fmtLux(r.lux)} · ISO {cam.iso} · {cam.shutter >= 1 ? cam.shutter : `1/${Math.round(1 / cam.shutter)}`} с
        </div>
        <div className={'meter-delta mono' + (Math.abs(r.deltaEv) > 0.7 ? ' warn' : '')}>
          {Math.abs(r.deltaEv) < 0.15 ? 'Точно в експозицію' : `При ${formatFstop(cam.aperture)}: ${fmtEv(r.deltaEv)} EV ${r.deltaEv > 0 ? '(пересвіт)' : '(недосвіт)'}`}
        </div>
        <div className="meter-parts">
          {r.parts.map((p) => (
            <div key={p.id} className="meter-part">
              <span className="nm">{p.name}</span>
              <span className="mono">{p.lux > 0.5 ? `${Math.round((p.lux / r.lux) * 100)}%` : '—'}</span>
              <span className="mono dim">{p.blocked > 0.5 ? 'в тіні' : fmtLux(p.lux)}</span>
            </div>
          ))}
          {r.ambient > 0.5 && (
            <div className="meter-part">
              <span className="nm">Навколишнє і відбите</span>
              <span className="mono">{Math.round((r.ambient / r.lux) * 100)}%</span>
              <span className="mono dim">{fmtLux(r.ambient)}</span>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
