/**
 * Модні меблі для зйомки: консольне крісло з трубки, крісло з ременями, округлі букле,
 * модульний оксамитовий диван, пуф. Узагальнені форми без брендів. Розміри в метрах, перед — +z.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { M } from './lights/materials'
import { boucleNormalTex } from './setTextures'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const sh = { castShadow: true, receiveShadow: true }

/** Гнута трубка: ламана з округленими кутами радіуса bend. */
function bentTube(pts: THREE.Vector3[], r: number, bend: number, closed = false) {
  const path = new THREE.CurvePath<THREE.Vector3>()
  const n = pts.length
  const at = (i: number) => pts[(i + n) % n]
  const corners = pts.map((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) return null
    const a = at(i - 1)
    const b = at(i + 1)
    const ra = Math.min(bend, p.distanceTo(a) * 0.45)
    const rb = Math.min(bend, p.distanceTo(b) * 0.45)
    return { p1: p.clone().add(a.clone().sub(p).setLength(ra)), p2: p.clone().add(b.clone().sub(p).setLength(rb)), p }
  })
  const start = (i: number) => corners[i]?.p2 ?? pts[i]
  const end = (i: number) => corners[i]?.p1 ?? pts[i]
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n
    const s = start(i)
    const e = end(j)
    if (s.distanceTo(e) > 1e-4) path.add(new THREE.LineCurve3(s, e))
    const c = corners[j]
    if (c && (closed || j < n - 1)) path.add(new THREE.QuadraticBezierCurve3(c.p1, c.p, c.p2))
  }
  return new THREE.TubeGeometry(path, Math.max(24, segs * 16), r, 10, false)
}

function useGeo<T extends THREE.BufferGeometry>(make: () => T, deps: unknown[] = []) {
  const g = useMemo(make, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => g.dispose(), [g])
  return g
}

function useMat<T extends THREE.Material>(make: () => T, deps: unknown[]) {
  const m = useMemo(make, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => m.dispose(), [m])
  return m
}

const useLeather = (hex: string) =>
  useMat(() => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5, side: THREE.DoubleSide }), [hex])

const useBoucle = (hex: string, rep = 5) =>
  useMat(() => {
    const n = boucleNormalTex().clone()
    n.repeat.set(rep, rep)
    n.needsUpdate = true
    return new THREE.MeshPhysicalMaterial({ color: hex, roughness: 1, normalMap: n, normalScale: new THREE.Vector2(0.9, 0.9), sheen: 0.6, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.8 })
  }, [hex, rep])

const useVelvet = (hex: string) =>
  useMat(() => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.75, sheen: 1, sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.45), sheenRoughness: 0.35 }), [hex])

/** Провисле шкіряне полотно w × d (у площині XZ), провис sag по ширині. */
function sling(w: number, d: number, sag: number, along: 'x' | 'z' = 'x') {
  const g = new THREE.PlaneGeometry(w, d, 12, 8)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = along === 'x' ? (2 * p.getX(i)) / w : (2 * p.getZ(i)) / d
    p.setY(i, p.getY(i) - sag * (1 - t * t))
  }
  g.computeVertexNormals()
  return g
}

function RBox({ size, r, pos, rot, mat }: { size: [number, number, number]; r: number; pos: [number, number, number]; rot?: [number, number, number]; mat: THREE.Material }) {
  const g = useGeo(() => new RoundedBoxGeometry(size[0], size[1], size[2], 4, r), [size.join(), r])
  return <mesh geometry={g} position={pos} rotation={rot} material={mat} {...sh} />
}

/* ───────── Консольне крісло ───────── */

export function Cantilever({ hex }: { hex: string }) {
  const leather = useLeather(hex)
  const frame = useGeo(() => {
    const L = -0.24
    const R = 0.24
    return bentTube(
      [V(L, 0.84, -0.2), V(L, 0.44, -0.17), V(L, 0.43, 0.24), V(L, 0.012, 0.3), V(L, 0.012, -0.18), V(R, 0.012, -0.18), V(R, 0.012, 0.3), V(R, 0.43, 0.24), V(R, 0.44, -0.17), V(R, 0.84, -0.2)],
      0.012,
      0.07,
      true,
    )
  })
  const arms = useGeo(() => {
    const parts = [-1, 1].map((s) => bentTube([V(s * 0.245, 0.62, -0.18), V(s * 0.25, 0.68, 0.06), V(s * 0.255, 0.62, 0.25), V(s * 0.245, 0.44, 0.255)], 0.011, 0.1))
    return mergeGeos(parts)
  })
  const pads = useGeo(() => mergeGeos([-1, 1].map((s) => bentTube([V(s * 0.246, 0.635, -0.12), V(s * 0.25, 0.672, 0.05), V(s * 0.253, 0.64, 0.19)], 0.018, 0.1))))
  const seat = useGeo(() => sling(0.47, 0.42, 0.025))
  const back = useGeo(() => {
    const g = new THREE.PlaneGeometry(0.5, 0.21, 12, 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = (2 * p.getX(i)) / 0.5
      p.setZ(i, -0.025 * (1 - t * t))
    }
    g.computeVertexNormals()
    return g
  })
  return (
    <group>
      <mesh geometry={frame} material={M.chrome} {...sh} />
      <mesh geometry={arms} material={M.chrome} {...sh} />
      <mesh geometry={pads} material={leather} {...sh} />
      <mesh geometry={seat} position={[0, 0.445, 0.03]} material={leather} {...sh} />
      <mesh geometry={back} position={[0, 0.7, -0.19]} rotation-x={-0.08} material={leather} {...sh} />
    </group>
  )
}

/* ───────── Крісло з ременями ───────── */

export function Sling({ hex }: { hex: string }) {
  const leather = useLeather(hex)
  const frame = useGeo(() => {
    const parts = [-1, 1].map((s) => bentTube([V(s * 0.37, 0.012, 0.32), V(s * 0.37, 0.012, -0.3), V(s * 0.37, 0.74, -0.32), V(s * 0.37, 0.6, 0.32)], 0.011, 0.05, true))
    parts.push(bentTube([V(-0.37, 0.42, 0.3), V(0.37, 0.42, 0.3)], 0.011, 0))
    parts.push(bentTube([V(-0.37, 0.3, -0.27), V(0.37, 0.3, -0.27)], 0.011, 0))
    parts.push(bentTube([V(-0.37, 0.72, -0.315), V(0.37, 0.72, -0.315)], 0.011, 0))
    parts.push(bentTube([V(-0.37, 0.012, 0.0), V(0.37, 0.012, 0.0)], 0.011, 0))
    return mergeGeos(parts)
  })
  // сидіння: від переднього бруса (0.42) до заднього (0.30) з провисом
  const seat = useGeo(() => {
    const g = new THREE.PlaneGeometry(0.7, 1, 2, 12)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) + 0.5 // 0 — зад, 1 — перед
      const z = -0.27 + t * 0.57
      const y = 0.3 + t * 0.12 - 0.07 * Math.sin(t * Math.PI)
      p.setXYZ(i, p.getX(i), y, z)
    }
    g.computeVertexNormals()
    return g
  })
  const strap = useGeo(() => new THREE.PlaneGeometry(0.64, 0.11))
  const back = useGeo(() => {
    const g = new THREE.PlaneGeometry(0.74, 0.2, 10, 1)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = (2 * p.getX(i)) / 0.74
      p.setZ(i, -0.04 * (1 - t * t))
    }
    g.computeVertexNormals()
    return g
  })
  return (
    <group>
      <mesh geometry={frame} material={M.chrome} {...sh} />
      <mesh geometry={seat} material={leather} {...sh} />
      <mesh geometry={back} position={[0, 0.6, -0.3]} material={leather} {...sh} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={strap} position={[s * 0.365, 0.52, 0.01]} rotation-y={Math.PI / 2} rotation-x={-0.12} material={leather} {...sh} />
      ))}
    </group>
  )
}

/* ───────── Букле: крісло й диван ───────── */

export function BoucleChair({ hex }: { hex: string }) {
  const m = useBoucle(hex, 4)
  return (
    <group>
      <RBox size={[0.86, 0.36, 0.82]} r={0.14} pos={[0, 0.18, 0]} mat={m} />
      <RBox size={[0.86, 0.62, 0.28]} r={0.13} pos={[0, 0.47, -0.27]} mat={m} />
      {[-1, 1].map((s) => (
        <RBox key={s} size={[0.24, 0.42, 0.8]} r={0.11} pos={[s * 0.31, 0.41, 0.01]} mat={m} />
      ))}
      <RBox size={[0.42, 0.12, 0.56]} r={0.05} pos={[0, 0.4, 0.08]} mat={m} />
    </group>
  )
}

export function BoucleSofa({ hex }: { hex: string }) {
  const m = useBoucle(hex, 7)
  return (
    <group>
      <RBox size={[1.9, 0.36, 0.92]} r={0.15} pos={[0, 0.18, 0]} mat={m} />
      <RBox size={[1.9, 0.5, 0.3]} r={0.14} pos={[0, 0.55, -0.31]} mat={m} />
      {[-1, 1].map((s) => (
        <RBox key={s} size={[0.26, 0.44, 0.9]} r={0.12} pos={[s * 0.82, 0.42, 0]} mat={m} />
      ))}
      {[-1, 1].map((s) => (
        <RBox key={s} size={[0.68, 0.12, 0.6]} r={0.05} pos={[s * 0.35, 0.4, 0.08]} mat={m} />
      ))}
    </group>
  )
}

export function ModularSofa({ hex }: { hex: string }) {
  const m = useVelvet(hex)
  return (
    <group>
      {[-0.9, 0, 0.9].map((x) => (
        <group key={x} position-x={x}>
          <RBox size={[0.89, 0.3, 0.98]} r={0.06} pos={[0, 0.15, 0]} mat={m} />
          <RBox size={[0.87, 0.11, 0.9]} r={0.05} pos={[0, 0.35, 0.03]} mat={m} />
          <RBox size={[0.85, 0.42, 0.2]} r={0.08} pos={[0, 0.58, -0.36]} rot={[-0.18, 0, 0]} mat={m} />
        </group>
      ))}
    </group>
  )
}

export function Pouf({ hex }: { hex: string }) {
  const m = useBoucle(hex, 4)
  const g = useGeo(() => {
    const prof: [number, number][] = [
      [0, 0],
      [0.25, 0],
      [0.28, 0.04],
      [0.29, 0.2],
      [0.28, 0.34],
      [0.24, 0.392],
      [0.12, 0.402],
      [0, 0.404],
    ]
    const curve = new THREE.SplineCurve(prof.map(([x, y]) => new THREE.Vector2(x, y)))
    return new THREE.LatheGeometry(curve.getPoints(28), 48)
  })
  return <mesh geometry={g} material={m} {...sh} />
}

/** Склеює кілька геометрій з однаковими атрибутами (тут — трубки). */
export function mergeGeos(gs: THREE.BufferGeometry[]) {
  const ix = gs.map((g) => (g.index ? g : g.toNonIndexed()))
  let nPos = 0
  let nIdx = 0
  for (const g of ix) {
    nPos += g.attributes.position.count
    nIdx += g.index ? g.index.count : g.attributes.position.count
  }
  const pos = new Float32Array(nPos * 3)
  const nor = new Float32Array(nPos * 3)
  const uv = new Float32Array(nPos * 2)
  const idx = new Uint32Array(nIdx)
  let vo = 0
  let io = 0
  for (const g of ix) {
    const c = g.attributes.position.count
    pos.set(g.attributes.position.array as Float32Array, vo * 3)
    nor.set(g.attributes.normal.array as Float32Array, vo * 3)
    if (g.attributes.uv) uv.set(g.attributes.uv.array as Float32Array, vo * 2)
    if (g.index) {
      const a = g.index.array
      for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo
      io += a.length
    } else {
      for (let i = 0; i < c; i++) idx[io + i] = vo + i
      io += c
    }
    vo += c
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}
