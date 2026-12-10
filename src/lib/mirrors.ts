import * as THREE from 'three'
import { computeEmission, coneSolidAngle } from './lightPhysics'
import { blocked, intensityToward, lightGeo, panelFrame } from './bounce'
import { isLightActive, type SceneState, type Vec3 } from '../store/scene'
import { mirrorSpread } from '../data/props'

/**
 * Дзеркала й рідке дзеркало в Live-режимі.
 * Падаюче світло від кожного приладу відбивається за законом r = 2(n·l)n − l.
 * Відбитий потік ρ·E·A переходить у спот із силою I = ρ·E·A / Ω, де Ω — тілесний кут
 * відбитого пучка: для пласкої поверхні він дорівнює кутовому розміру джерела,
 * а вигин, хвиля і зімʼятість розширюють його.
 */
export interface MirrorEmitter {
  dir: Vec3
  I: number
  half: number
  color: [number, number, number]
  incomingLux: number
  /** відстань уявного джерела за дзеркалом, м (спот ставимо туди — як дзеркальне зображення приладу) */
  back: number
}

let memo: { key: unknown[]; res: Record<string, MirrorEmitter> } | null = null

export function computeMirrors(s: Pick<SceneState, 'lights' | 'panels' | 'props' | 'camera' | 'soloId' | 'groupsOff'>): Record<string, MirrorEmitter> {
  const key = [s.lights, s.panels, s.props, s.camera, s.soloId, s.groupsOff]
  if (memo && memo.key.every((k, i) => k === key[i])) return memo.res
  const res: Record<string, MirrorEmitter> = {}
  const mirrors = (s.props ?? []).filter((p) => p.visible && (p.mirror || p.type === 'glass-water'))
  if (mirrors.length) {
    const frames = (s.panels ?? []).filter((p) => p.visible).map(panelFrame)
    const geos = s.lights.filter((l) => isLightActive(l, s as SceneState)).map((l) => lightGeo(l, computeEmission(l, s.camera)))
    for (const p of mirrors) {
      // склянка з водою працює як лінза: світло проходить і збирається в яскраву пляму за нею
      const glass = p.type === 'glass-water'
      const m = p.mirror ?? { w: 0.08, h: 0.1, bend: 0, wave: 0.15, waveFreq: 2, crumple: 0.1, reflect: 0.75, animate: true }
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((p.pitch * Math.PI) / 180, (p.yaw * Math.PI) / 180, (p.roll * Math.PI) / 180, 'YXZ'))
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
      const c = new THREE.Vector3(...p.position)
      if (glass) c.y += 0.07
      const A = p.type === 'mirror-round' ? (Math.PI * m.w * m.w) / 4 : m.w * m.h
      let I = 0
      let incoming = 0
      const dir = new THREE.Vector3()
      const col = new THREE.Vector3()
      let half = 0
      let back = 0
      const spread = mirrorSpread(m)
      for (const g of geos) {
        const toL = g.face.clone().sub(c)
        const dist = toL.length()
        toL.divideScalar(dist || 1)
        const cos = glass ? 1 : toL.dot(n)
        if (cos <= 0.02) continue
        if (frames.length && blocked(frames, g.face, c)) continue
        const { I: Il } = intensityToward(g, c)
        const E = (Il * cos) / Math.max(0.02, dist * dist)
        if (E <= 0) continue
        incoming += E
        // кутовий розмір джерела + розкид від деформацій
        const srcHalf = Math.atan((g.em.sizeM / 2 + 0.02) / Math.max(0.1, dist))
        // уявне джерело: для плаского дзеркала — на відстані приладу за поверхнею, опукла/зімʼята плівка наближає його
        const dv = glass ? 0 : dist / (1 + spread * 1.5 + Math.max(0, m.bend))
        const Rm = Math.max(m.w, m.h) / 2
        const h = glass ? 0.16 : Math.min(1.2, srcHalf + Math.atan(Rm / Math.max(0.2, dv)) + spread * 0.15)
        const Ii = (m.reflect * E * A * cos) / coneSolidAngle((h * 2 * 180) / Math.PI)
        const r = glass ? toL.clone().negate() : n.clone().multiplyScalar(2 * cos).sub(toL)
        dir.addScaledVector(r, Ii)
        col.addScaledVector(new THREE.Vector3(...g.em.color), Ii)
        half = Math.max(half, h)
        back += dv * Ii
        I += Ii
      }
      if (I > 1e-3) {
        dir.normalize()
        col.divideScalar(I)
        const Y = 0.2126 * col.x + 0.7152 * col.y + 0.0722 * col.z || 1
        res[p.id] = { dir: [dir.x, dir.y, dir.z], I, half, color: [col.x / Y, col.y / Y, col.z / Y], incomingLux: incoming, back: back / I }
      } else res[p.id] = { dir: [n.x, n.y, n.z], I: 0, half: 0.3, color: [1, 1, 1], incomingLux: incoming, back: 0 }
    }
  }
  memo = { key, res }
  return res
}
