import { useEffect, useRef } from 'react'
import type { Emission } from '../lib/lightPhysics'
import { doorCut } from '../three/lights/masks'

/**
 * Міні-превʼю плями світла на стіні за 2 м: профіль за кутом променя і «пером»,
 * шторки/ножі, колір. Яскравість нормована — показує форму, не експозицію.
 */
export function SpotPreview({ em, doors, blades, kind }: { em: Emission; doors: number[]; blades: number[]; kind: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const N = 96
    c.width = c.height = N
    const g = c.getContext('2d')!
    const img = g.createImageData(N, N)
    const d = 2
    const span = 2.4 // ширина кадру превʼю на стіні, м
    const outer = Math.min(85, em.beamDeg / 2) * (Math.PI / 180)
    const soft = em.mode === 'area' || em.mode === 'point'
    const inner = outer * (1 - Math.min(0.95, em.spotPenumbra))
    const cuts = kind === 'optical' ? blades : kind === 'barndoors' || kind === 'fresnel' || kind === 'reflector' ? doors.map(doorCut) : [0, 0, 0, 0]
    const sizeBlur = Math.min(0.5, em.sizeM / 2)
    const [cr, cg, cb] = em.color
    const mx = Math.max(cr, cg, cb)
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const u = (x / (N - 1) - 0.5) * span
        const v = (0.5 - y / (N - 1)) * span
        const r = Math.hypot(u, v)
        const th = Math.atan2(r, d)
        let I: number
        if (soft) {
          // ламбертівське + обмеження кутом (соти)
          I = Math.pow(Math.cos(th), 3)
          if (em.beamDeg < 120) I *= 1 - smooth(outer * 0.6, outer * 1.15, th)
        } else {
          I = (1 - smooth(inner, outer, th)) * Math.pow(Math.cos(th), 3)
        }
        // шторки: межі в нормованих координатах конуса
        const ext = Math.tan(outer) * d || 1
        const nu = u / ext
        const nv = v / ext
        const edge = 0.06 + sizeBlur * 0.4
        I *= 1 - smooth(1 - 2 * cuts[0] - edge, 1 - 2 * cuts[0] + edge, nv)
        I *= 1 - smooth(1 - 2 * cuts[1] - edge, 1 - 2 * cuts[1] + edge, -nv)
        I *= 1 - smooth(1 - 2 * cuts[2] - edge, 1 - 2 * cuts[2] + edge, -nu)
        I *= 1 - smooth(1 - 2 * cuts[3] - edge, 1 - 2 * cuts[3] + edge, nu)
        const k = Math.pow(Math.max(0, I), 1 / 2.2)
        const i = (y * N + x) * 4
        img.data[i] = (Math.pow(cr / mx, 1 / 2.2) * k * 255) | 0
        img.data[i + 1] = (Math.pow(cg / mx, 1 / 2.2) * k * 255) | 0
        img.data[i + 2] = (Math.pow(cb / mx, 1 / 2.2) * k * 255) | 0
        img.data[i + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  }, [em, doors, blades, kind])
  return <canvas ref={ref} className="spot-preview" title="Пляма на стіні за 2 м" />
}

function smooth(a: number, b: number, x: number) {
  if (a === b) return x < a ? 0 : 1
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
