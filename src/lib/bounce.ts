import { skyState } from './sky'
import * as THREE from 'three'
import { getPanel, panelArea, SURFACES, type PanelDef } from '../data/panels'
import { computeEmission, coneSolidAngle, type Emission } from './lightPhysics'
import { isLightActive, modelChestPoint, type LightItem, type PanelItem, type SceneState, type Vec3 } from '../store/scene'

/**
 * Взаємодія світла з прапорами, відбивачами й рамами дифузії в Live-режимі.
 *
 * - Прапори та інші непрозорі панелі відкидають справжні тіні від приладів із тіньовою картою.
 *   Частину світла без тіней (RectAreaLight, прилади поза бюджетом тіней) послаблюємо
 *   за видимістю випромінювача з точки, куди наведено прилад (кілька променів через панелі).
 * - Відбивач стає новим джерелом: дифузна частина — RectAreaLight із яскравістю ρ·E/π,
 *   дзеркальна (срібло/золото) — спот у напрямку відбиття.
 * - Рама дифузії, освітлена ззаду, стає мʼяким джерелом розміром із освітлену пляму тканини.
 * - Чорні панелі поруч із моделлю зменшують розсіяне навколишнє світло (негативна заливка).
 */

export interface PanelFrame {
  c: THREE.Vector3
  n: THREE.Vector3
  u: THREE.Vector3
  v: THREE.Vector3
  def: PanelDef
  item: PanelItem
}

export interface PanelEmitter {
  incomingLux: number
  /** дифузна частина: прямокутник з центром у панелі */
  area: { w: number; h: number; L: number; color: [number, number, number] } | null
  /** дзеркальна частина */
  spot: { dir: Vec3; I: number; half: number; color: [number, number, number] } | null
  /** тіньовий спот для скріму (частина потоку, щоб модель мала мʼяку тінь) */
  shadowShare: number
  /** внесок в освітленість моделі, лк */
  modelLux: number
  /** який прилад дає найбільше */
  mainLightId: string | null
}

export interface BounceResult {
  vis: Record<string, number>
  panels: Record<string, PanelEmitter>
  ambientFactor: number
  veilE: number
  /** освітленість моделі від найсильнішого приладу (для порівняння), лк */
  keyLux: number
}

export function panelFrame(p: PanelItem): PanelFrame {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((p.pitch * Math.PI) / 180, (p.yaw * Math.PI) / 180, (p.roll * Math.PI) / 180, 'YXZ'))
  return {
    c: new THREE.Vector3(...p.position),
    n: new THREE.Vector3(0, 0, 1).applyQuaternion(q),
    u: new THREE.Vector3(1, 0, 0).applyQuaternion(q),
    v: new THREE.Vector3(0, 1, 0).applyQuaternion(q),
    def: getPanel(p.typeId),
    item: p,
  }
}

const _d = new THREE.Vector3()
const _p = new THREE.Vector3()

/** Чи перетинає відрізок a→b панель. */
function hits(f: PanelFrame, a: THREE.Vector3, b: THREE.Vector3) {
  _d.subVectors(b, a)
  const den = _d.dot(f.n)
  if (Math.abs(den) < 1e-6) return false
  const t = _p.subVectors(f.c, a).dot(f.n) / den
  if (t <= 0.002 || t >= 0.998) return false
  _p.copy(a).addScaledVector(_d, t).sub(f.c)
  const x = _p.dot(f.u) / (f.def.w / 2)
  const y = _p.dot(f.v) / (f.def.h / 2)
  return f.def.shape === 'disc' ? x * x + y * y < 1 : Math.abs(x) < 1 && Math.abs(y) < 1
}

export function blocked(frames: PanelFrame[], a: THREE.Vector3, b: THREE.Vector3, skip?: string) {
  for (const f of frames) if (f.item.visible && f.item.id !== skip && hits(f, a, b)) return true
  return false
}

interface LightGeo {
  l: LightItem
  em: Emission
  face: THREE.Vector3
  dir: THREE.Vector3
  samples: THREE.Vector3[]
}

export function lightGeo(l: LightItem, em: Emission): LightGeo {
  const pos = new THREE.Vector3(...l.position)
  const target = new THREE.Vector3(...l.target)
  const dir = target.clone().sub(pos).normalize()
  const face = pos.clone().addScaledVector(dir, em.emitOffset)
  const samples: THREE.Vector3[] = [face]
  if (em.mode === 'area' && em.sizeM > 0.15) {
    const o = new THREE.Object3D()
    o.position.copy(pos)
    o.lookAt(target)
    o.rotateZ((l.roll * Math.PI) / 180)
    const u = new THREE.Vector3(1, 0, 0).applyQuaternion(o.quaternion)
    const v = new THREE.Vector3(0, 1, 0).applyQuaternion(o.quaternion)
    for (const i of [-0.4, 0.4])
      for (const j of [-0.4, 0, 0.4]) samples.push(face.clone().addScaledVector(u, i * em.areaW).addScaledVector(v, j * em.areaH))
  }
  return { l, em, face, dir, samples }
}

/** Сила світла приладу (кд) у напрямку на точку. */
export function intensityToward(g: LightGeo, to: THREE.Vector3) {
  const d = to.clone().sub(g.face)
  const dist = d.length()
  d.divideScalar(dist || 1)
  const cos = d.dot(g.dir)
  const e = g.em
  let I = 0
  if (e.areaL > 0) I += e.areaL * e.areaW * e.areaH * Math.max(0, cos)
  if (e.spotI > 0) {
    const cosOuter = Math.cos(e.spotHalf)
    const cosInner = Math.cos(e.spotHalf * (1 - e.spotPenumbra))
    const t = THREE.MathUtils.clamp((cos - cosOuter) / Math.max(1e-4, cosInner - cosOuter), 0, 1)
    I += e.spotI * t * t * (3 - 2 * t)
  }
  if (e.pointI > 0) I += e.pointI
  return { I, dist }
}

let memo: { key: unknown[]; res: BounceResult } | null = null

export function computeBounce(s: Pick<SceneState, 'lights' | 'panels' | 'models' | 'camera' | 'soloId' | 'groupsOff' | 'studio'>): BounceResult {
  const key = [s.lights, s.panels, s.models, s.camera, s.soloId, s.groupsOff, s.studio]
  if (memo && memo.key.every((k, i) => k === key[i])) return memo.res

  const frames = (s.panels ?? []).filter((p) => p.visible).map(panelFrame)
  const active = s.lights.filter((l) => isLightActive(l, s))
  const geos = active.map((l) => lightGeo(l, computeEmission(l, s.camera)))
  const chest = new THREE.Vector3(...modelChestPoint(s.models[0]))

  // 1. Видимість приладів з точки наведення
  const vis: Record<string, number> = {}
  for (const g of geos) {
    if (!frames.length) {
      vis[g.l.id] = 1
      continue
    }
    const t = new THREE.Vector3(...g.l.target)
    let ok = 0
    for (const sp of g.samples) if (!blocked(frames, sp, t)) ok++
    vis[g.l.id] = ok / g.samples.length
  }

  // освітленість моделі від найсильнішого приладу
  let keyLux = 0
  for (const g of geos) {
    const { I, dist } = intensityToward(g, chest)
    const visC = frames.length ? (blocked(frames, g.face, chest) ? 0 : 1) : 1
    keyLux = Math.max(keyLux, (I / Math.max(0.04, dist * dist)) * visC)
  }

  // 2. Панелі як нові джерела
  const panels: Record<string, PanelEmitter> = {}
  for (const f of frames) {
    const surf = SURFACES[f.item.surface] ?? SURFACES.white
    const isScrim = f.def.kind === 'scrim'
    const A = panelArea(f.def)
    let incoming = 0
    let Lsum = new THREE.Vector3()
    let Aeff = 0
    let specI = 0
    let specColor = new THREE.Vector3()
    let mainId: string | null = null
    let mainE = 0
    let specDir = new THREE.Vector3()
    for (const g of geos) {
      const toLight = g.face.clone().sub(f.c)
      const dist = toLight.length()
      toLight.divideScalar(dist || 1)
      const cosInc = toLight.dot(f.n)
      // відбивач освітлюється спереду, скрім — ззаду (світло проходить крізь тканину)
      const c = isScrim ? -cosInc : cosInc
      if (c <= 0.02) continue
      if (blocked(frames, g.face, f.c, f.item.id)) continue
      const { I } = intensityToward(g, f.c)
      const E = (I * c) / Math.max(0.02, dist * dist)
      if (E <= 0) continue
      incoming += E
      // яку частину панелі накриває промінь
      const half = Math.min(80, (g.em.beamDeg || 120) / 2) * (Math.PI / 180)
      const rf = dist * Math.tan(half) + g.em.sizeM / 2
      const Afp = (Math.PI * rf * rf) / Math.max(0.25, c)
      const Ai = Math.min(A, Afp)
      Aeff = Math.max(Aeff, Ai)
      const col = new THREE.Vector3(g.em.color[0] * surf.tint[0], g.em.color[1] * surf.tint[1], g.em.color[2] * surf.tint[2])
      if (isScrim) {
        const L = ((surf.transmit ?? 0.5) * E) / Math.PI
        Lsum.addScaledVector(col, L * Ai)
      } else {
        const Ld = (surf.reflect * (1 - surf.spec) * E) / Math.PI
        Lsum.addScaledVector(col, Ld * Ai)
        if (surf.spec > 0) {
          const beam = surf.specBeam ?? 55
          const Ii = (surf.reflect * surf.spec * E * Ai) / coneSolidAngle(beam)
          specI += Ii
          specColor.addScaledVector(col, Ii)
          // закон відбиття: r = 2(n·l)n − l
          const r = f.n.clone().multiplyScalar(2 * cosInc).sub(toLight)
          specDir.addScaledVector(r, Ii)
        }
      }
      if (E > mainE) {
        mainE = E
        mainId = g.l.id
      }
    }

    let area: PanelEmitter['area'] = null
    let spot: PanelEmitter['spot'] = null
    let modelLux = 0
    const toModel = chest.clone().sub(f.c)
    const dm = Math.max(0.15, toModel.length())
    toModel.divideScalar(dm)
    const cosOut = toModel.dot(f.n)
    if (Aeff > 0 && Lsum.lengthSq() > 0) {
      const Lrgb = Lsum.divideScalar(Aeff)
      const Y = 0.2126 * Lrgb.x + 0.7152 * Lrgb.y + 0.0722 * Lrgb.z
      if (Y > 1e-3) {
        const k = Math.sqrt(Aeff / A)
        const sq = f.def.shape === 'disc' ? Math.sqrt(Math.PI / 4) : 1
        area = { w: f.def.w * k * sq, h: f.def.h * k * sq, L: Y, color: [Lrgb.x / Y, Lrgb.y / Y, Lrgb.z / Y] }
        if (cosOut > 0) modelLux += (Y * Aeff * cosOut) / (dm * dm + Aeff / Math.PI)
      }
    }
    if (specI > 1e-3) {
      const d = specDir.normalize()
      const cY = 0.2126 * specColor.x + 0.7152 * specColor.y + 0.0722 * specColor.z || 1
      const half = ((SURFACES[f.item.surface].specBeam ?? 55) / 2) * (Math.PI / 180)
      spot = { dir: [d.x, d.y, d.z], I: specI, half, color: [specColor.x / cY, specColor.y / cY, specColor.z / cY] }
      const cosM = d.dot(toModel)
      if (cosM > Math.cos(half * 1.3)) modelLux += (specI * Math.min(1, (cosM - Math.cos(half * 1.3)) / (1 - Math.cos(half * 1.3)) * 2)) / (dm * dm)
    }
    panels[f.item.id] = { incomingLux: incoming, area, spot, shadowShare: isScrim ? 0.4 : 0, modelLux, mainLightId: mainId }
  }

  // 3. Негативна заливка: чорні площини поруч закривають частину розсіяного світла
  let neg = 0
  for (const f of frames) {
    const surf = SURFACES[f.item.surface]
    if (!surf || surf.reflect > 0.1) continue
    const d = chest.clone().sub(f.c)
    const dist = Math.max(0.3, d.length())
    const cos = Math.abs(d.normalize().dot(f.n))
    const A = panelArea(f.def)
    // тілесний кут панелі (з поправкою на близьку відстань), частка від півсфери
    neg += (A * cos) / (dist * dist + A / Math.PI) / (2 * Math.PI)
  }
  const ambientFactor = 1 - Math.min(0.7, neg)

  // 4. «Вуаль» для haze: розсіяне світло в обʼємі приміщення
  const st = s.studio
  const roomA = 2 * (st.roomWidth * st.roomDepth + st.roomWidth * st.roomHeight + st.roomDepth * st.roomHeight)
  const totalFlux = geos.reduce((a, g) => a + g.em.flux, 0)
  const veilE = st.outdoor ? skyState(st).skyLux * ambientFactor * 0.15 : st.ambientLux * ambientFactor + (0.6 * totalFlux) / roomA

  const res: BounceResult = { vis, panels, ambientFactor, veilE, keyLux }
  memo = { key, res }
  return res
}
