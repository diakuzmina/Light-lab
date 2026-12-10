import * as THREE from 'three'

export interface CycParams {
  shape: 'L' | 'U'
  width: number
  depth: number
  height: number
  radius: number
  /** z задньої стіни */
  zBack: number
  /** Чи будувати плоску підлогу циклорами (інакше лише коуш і стіни). */
  withFloor: boolean
}

interface PlanSample {
  x: number
  z: number
  nx: number // внутрішня нормаль у плані
  nz: number
  s: number // довжина вздовж шляху
}

/**
 * Шлях стіни у плані (x, z) з нормаллю всередину студії.
 * L: лише задня стіна. U: ліва стіна → заокруглений кут → задня → кут → права.
 * Радіус вертикальних кутів = радіусу коуша, тому кут стає сферичним сегментом без шва.
 */
function planPath(p: CycParams): PlanSample[] {
  const { width: W, depth: D, radius: R, zBack } = p
  const zFront = zBack + D
  const pts: PlanSample[] = []
  const push = (x: number, z: number, nx: number, nz: number) => {
    const prev = pts[pts.length - 1]
    const s = prev ? prev.s + Math.hypot(x - prev.x, z - prev.z) : 0
    pts.push({ x, z, nx, nz, s })
  }
  const line = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, steps: number, skipFirst: boolean) => {
    for (let i = skipFirst ? 1 : 0; i <= steps; i++) {
      const t = i / steps
      push(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, nx, nz)
    }
  }
  const arc = (cx: number, cz: number, a0: number, a1: number, steps: number) => {
    for (let i = 1; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps
      const c = Math.cos(a)
      const s = Math.sin(a)
      push(cx + R * c, cz + R * s, -c, -s)
    }
  }

  if (p.shape === 'L') {
    line(-W / 2, zBack, W / 2, zBack, 0, 1, 24, false)
  } else {
    const segs = 20
    line(-W / 2, zFront, -W / 2, zBack + R, 1, 0, 16, false)
    arc(-W / 2 + R, zBack + R, Math.PI, Math.PI * 1.5, segs)
    line(-W / 2 + R, zBack, W / 2 - R, zBack, 0, 1, 20, true)
    arc(W / 2 - R, zBack + R, Math.PI * 1.5, Math.PI * 2, segs)
    line(W / 2, zBack + R, W / 2, zFront, -1, 0, 16, true)
  }
  return pts
}

/** Профіль коуша + стіни: зміщення всередину від стіни, висота і нормаль у площині профілю. */
function profile(R: number, H: number) {
  const out: { off: number; y: number; nIn: number; nUp: number }[] = []
  const steps = 18
  for (let i = 0; i <= steps; i++) {
    const th = (i / steps) * (Math.PI / 2)
    out.push({ off: R - R * Math.sin(th), y: R - R * Math.cos(th), nIn: Math.sin(th), nUp: Math.cos(th) })
  }
  const wallSteps = 6
  for (let i = 1; i <= wallSteps; i++) {
    const y = R + ((H - R) * i) / wallSteps
    out.push({ off: 0, y, nIn: 1, nUp: 0 })
  }
  return out
}

export function buildCycGeometry(p: CycParams): THREE.BufferGeometry {
  const R = Math.min(p.radius, p.height * 0.8, p.depth * 0.6, p.shape === 'U' ? p.width * 0.45 : 99)
  const params = { ...p, radius: R }
  const plan = planPath(params)
  const prof = profile(R, p.height)
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const totalS = plan[plan.length - 1].s

  for (const ps of plan) {
    for (const pr of prof) {
      positions.push(ps.x + ps.nx * pr.off, pr.y, ps.z + ps.nz * pr.off)
      const n = new THREE.Vector3(ps.nx * pr.nIn, pr.nUp, ps.nz * pr.nIn).normalize()
      normals.push(n.x, n.y, n.z)
      uvs.push(ps.s / totalS, pr.y / p.height)
    }
  }
  const cols = prof.length
  for (let i = 0; i < plan.length - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j
      const b = (i + 1) * cols + j
      const c = (i + 1) * cols + j + 1
      const d = i * cols + j + 1
      indices.push(a, b, d, b, c, d)
    }
  }

  if (p.withFloor) {
    // Плоска підлога циклорами від лінії початку коуша до переднього краю.
    const zFront = p.zBack + p.depth
    const x0 = p.shape === 'U' ? -p.width / 2 + R : -p.width / 2
    const x1 = -x0
    const z0 = p.zBack + R
    const nx = 12
    const nz = 12
    const base = positions.length / 3
    for (let i = 0; i <= nz; i++) {
      for (let j = 0; j <= nx; j++) {
        const x = x0 + ((x1 - x0) * j) / nx
        const z = z0 + ((zFront - z0) * i) / nz
        positions.push(x, 0, z)
        normals.push(0, 1, 0)
        uvs.push(j / nx, i / nz)
      }
    }
    for (let i = 0; i < nz; i++) {
      for (let j = 0; j < nx; j++) {
        const a = base + i * (nx + 1) + j
        const b = a + 1
        const c = a + (nx + 1) + 1
        const d = a + (nx + 1)
        indices.push(a, d, b, b, d, c)
      }
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeBoundingSphere()
  return g
}
