/**
 * Декорації готових локацій: капсула з неоновими дротами, бетонна зала з верхніми ліхтарями,
 * шифоновий купол на кільці, басейн під дощем, бордова зала з молдингами й люстрою з намиста,
 * зарослий павільйон, класична кімната з аркою, тюлева кімната з гойдалкою.
 * Усе процедурне. Практичне світло декорацій (світна капсула, верхні ліхтарі, лампочки люстр)
 * живе тут, а основні прилади локації ставляться як звичайні прилади (див. data/rooms.ts).
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useScene, type Studio, type StudioWindow } from '../store/scene'
import { openingPlace, roomCenterZ } from '../lib/room'
import { kelvinToLinearRGB } from '../lib/color'
import { mergeGeos } from './furniture'
import { concreteTexture } from './textures'
import { crumpleNormalTex } from './setTextures'

type V3 = [number, number, number]
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const m4 = (p: THREE.Vector3, q: THREE.Quaternion = new THREE.Quaternion(), s: THREE.Vector3 = V(1, 1, 1)) => new THREE.Matrix4().compose(p, q, s)
const qEuler = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z))
/** поворот, що веде вісь Y у напрям d */
const qAlong = (d: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())

/** Звільняє геометрії й матеріали, коли декорація зникає. */
function useDispose(list: { dispose: () => void }[]) {
  useEffect(() => () => list.forEach((x) => x.dispose()), [list])
}

function Instances({ geo, mat, items, colors, castShadow = false }: { geo: THREE.BufferGeometry; mat: THREE.Material; items: THREE.Matrix4[]; colors?: THREE.Color[]; castShadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    items.forEach((x, i) => m.setMatrixAt(i, x))
    colors?.forEach((c, i) => m.setColorAt(i, c))
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [items, colors])
  if (!items.length) return null
  return <instancedMesh key={items.length} ref={ref} args={[geo, mat, items.length]} castShadow={castShadow} receiveShadow />
}

// ───────────────────────── тканини

/**
 * Полотно, що звисає від верхньої лінії до підлоги і далі лягає шлейфом.
 * Локально: ширина вздовж x, шлейф іде в +z; yaw повертає все навколо вертикалі.
 */
function hangingCloth(o: { x: number; z: number; top: number; width: number; run: number; yaw: number; folds: number; amp: number; seed: number; spread?: number }) {
  const r = 0.22
  const a = Math.max(0, o.top - r)
  const arc = (r * Math.PI) / 2
  const total = a + arc + o.run
  const nu = Math.max(10, Math.round(o.folds * 6))
  const g = new THREE.PlaneGeometry(1, 1, nu, 56)
  const pos = g.attributes.position as THREE.BufferAttribute
  const rnd = rng(o.seed)
  const ph = rnd() * 6.28
  const ph2 = rnd() * 6.28
  const cy = Math.cos(o.yaw)
  const sy = Math.sin(o.yaw)
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5
    const s = (0.5 - pos.getY(i)) * total
    let y: number, zf: number, ny: number, nz: number
    if (s <= a) {
      y = o.top - s
      zf = 0
      ny = 0
      nz = 1
    } else if (s <= a + arc) {
      const th = (s - a) / r
      y = r - r * Math.sin(th)
      zf = r - r * Math.cos(th)
      ny = Math.sin(th)
      nz = Math.cos(th)
    } else {
      y = 0
      zf = r + (s - a - arc)
      ny = 1
      nz = 0
    }
    const k = Math.min(1, s / Math.max(0.3, o.top))
    const w = o.width * (1 + (o.spread ?? 0.3) * k)
    const wave = Math.sin(u * o.folds * Math.PI * 2 + ph + s * 0.6) + 0.35 * Math.sin(u * o.folds * 5.3 + ph2 - s * 0.9)
    let d = o.amp * wave * (0.25 + 0.75 * k)
    if (ny > 0.5) d = Math.abs(d) * 0.8
    const xl = (u - 0.5) * w
    y = Math.max(0.004, y + ny * d + 0.004)
    zf += nz * d
    pos.setXYZ(i, o.x + xl * cy + zf * sy, y, o.z - xl * sy + zf * cy)
  }
  g.computeVertexNormals()
  return g
}

/** Фестон: смуга тканини, підвішена в двох точках і провисла між ними. */
function swag(a: V3, b: V3, sag: number, depth: number, folds: number, amp: number, seed: number) {
  const g = new THREE.PlaneGeometry(1, 1, 44, 14)
  const pos = g.attributes.position as THREE.BufferAttribute
  const A = V(...a)
  const B = V(...b)
  const dir = V(b[0] - a[0], 0, b[2] - a[2]).normalize()
  const n = V(-dir.z, 0, dir.x)
  const ph = rng(seed)() * 6.28
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getX(i) + 0.5
    const v = 0.5 - pos.getY(i)
    const bell = 4 * t * (1 - t)
    const drop = bell * (sag * (0.35 + 0.65 * v) + depth * v)
    const off = amp * Math.sin(v * folds * Math.PI * 2 + ph + t * 2.5) * bell + v * bell * 0.1
    p.lerpVectors(A, B, t)
    p.y -= drop
    p.addScaledVector(n, off)
    pos.setXYZ(i, p.x, p.y, p.z)
  }
  g.computeVertexNormals()
  return g
}

/** Тканина, що лежить на підлозі кільцем з мʼякими горбами. */
function floorPool(cx: number, cz: number, r0: number, r1: number, amp: number, seed: number) {
  const g = new THREE.RingGeometry(r0, r1, 96, 14)
  const pos = g.attributes.position as THREE.BufferAttribute
  const rnd = rng(seed)
  const f = [1 + rnd() * 2, 3 + rnd() * 3, 7 + rnd() * 4]
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6]
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const ang = Math.atan2(y, x)
    const rr = Math.hypot(x, y)
    // нерівний край: радіус «гуляє»
    const edge = 1 + 0.12 * Math.sin(ang * 3 + ph[0]) + 0.06 * Math.sin(ang * 7 + ph[1])
    const k = (rr - r0) / (r1 - r0)
    const R = r0 + (rr - r0) * edge
    const h = amp * Math.max(0, Math.sin(ang * f[1] + rr * f[0] + ph[1]) * 0.6 + Math.sin(ang * f[2] - rr * 5 + ph[2]) * 0.4 + 0.3) * (1 - k * 0.7)
    pos.setXYZ(i, cx + Math.cos(ang) * R, 0.006 + h, cz - Math.sin(ang) * R)
  }
  g.computeVertexNormals()
  return g
}

const sheerMat = (hex: string, opacity: number) =>
  new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })

// ───────────────────────── намисто й кришталь

/** Точки провислої нитки між p і q (парабола), крок ≈ step. */
function strand(p: THREE.Vector3, q: THREE.Vector3, sag: number, step: number) {
  const n = Math.max(2, Math.round(p.distanceTo(q) / step))
  const out: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    out.push(new THREE.Vector3().lerpVectors(p, q, t).add(V(0, -sag * 4 * t * (1 - t), 0)))
  }
  return out
}

const beadMat = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.04, metalness: 0.25, transparent: true, opacity: 0.85 })
const darkMetal = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.45, metalness: 0.8 })
const brass = new THREE.MeshStandardMaterial({ color: '#b08a4a', roughness: 0.3, metalness: 0.9 })

/** Люстра з нитками намиста: корона, верхнє кільце з фестонами, нижнє кільце і довгі хвости. */
function BeadChandelier({ x, z, top }: { x: number; z: number; top: number }) {
  const data = useMemo(() => {
    const rnd = rng(77)
    const pts: THREE.Vector3[] = []
    const crown = V(x, top - 0.7, z)
    const yU = top - 1.25
    const yL = top - 1.8
    const RU = 0.62
    const RL = 0.24
    const N = 40
    const ringU = (i: number) => V(x + Math.cos((i / N) * Math.PI * 2) * RU, yU, z + Math.sin((i / N) * Math.PI * 2) * RU)
    const ringL = (i: number) => V(x + Math.cos((i / N) * Math.PI * 2) * RL, yL, z + Math.sin((i / N) * Math.PI * 2) * RL)
    for (let i = 0; i < N; i++) {
      const c = crown.clone().add(V(Math.cos((i / N) * Math.PI * 2) * 0.12, 0, Math.sin((i / N) * Math.PI * 2) * 0.12))
      pts.push(...strand(c, ringU(i), 0.03, 0.022))
      // фестони між точками кільця, кілька ярусів
      for (const [span, sag] of [
        [2, 0.1],
        [3, 0.2],
        [4, 0.32],
      ] as const)
        if (i % span === 0) pts.push(...strand(ringU(i), ringU(i + span), sag, 0.024))
      pts.push(...strand(ringU(i), ringL(i), 0.18, 0.024))
      // хвости знизу
      if (i % 2 === 0) {
        const len = 0.35 + rnd() * 0.6
        const b = ringL(i)
        pts.push(...strand(b, b.clone().add(V((rnd() - 0.5) * 0.06, -len, (rnd() - 0.5) * 0.06)), 0, 0.022))
      }
    }
    const items = pts.map((p) => m4(p))
    return { items, crown, yU, yL, RU, RL }
  }, [x, z, top])
  const geo = useMemo(() => new THREE.IcosahedronGeometry(0.009, 0), [])
  useDispose(useMemo(() => [geo], [geo]))
  const bulb = useMemo(() => new THREE.Color('#ffc58a').multiplyScalar(3000), [])
  return (
    <group>
      <mesh position={[x, (top + data.crown.y) / 2, z]}>
        <cylinderGeometry args={[0.004, 0.004, top - data.crown.y, 6]} />
        <meshStandardMaterial color="#888" metalness={0.8} roughness={0.4} />
      </mesh>
      <mesh position={data.crown} material={darkMetal}>
        <cylinderGeometry args={[0.14, 0.1, 0.06, 24]} />
      </mesh>
      <mesh position={[x, data.yU, z]} rotation-x={Math.PI / 2} material={darkMetal}>
        <torusGeometry args={[data.RU, 0.012, 8, 64]} />
      </mesh>
      <mesh position={[x, data.yL, z]} rotation-x={Math.PI / 2} material={darkMetal}>
        <torusGeometry args={[data.RL, 0.01, 8, 40]} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.2
        const px = x + Math.cos(a) * data.RU
        const pz = z + Math.sin(a) * data.RU
        return (
          <group key={i} position={[px, data.yU, pz]}>
            <mesh position-y={0.07}>
              <cylinderGeometry args={[0.012, 0.012, 0.14, 10]} />
              <meshStandardMaterial color="#f2eee6" roughness={0.6} />
            </mesh>
            <mesh position-y={0.15}>
              <sphereGeometry args={[0.009, 8, 6]} />
              <meshBasicMaterial color={bulb} toneMapped={false} />
            </mesh>
          </group>
        )
      })}
      <pointLight position={[x, data.yU + 0.15, z]} color="#ffbe80" intensity={6} decay={2} />
      <Instances geo={geo} mat={beadMat} items={data.items} />
    </group>
  )
}

/** Кришталева люстра-кошик: кільця, вертикальні нитки й підвіски-призми. */
function CrystalChandelier({ x, z, top }: { x: number; z: number; top: number }) {
  const data = useMemo(() => {
    const beads: THREE.Matrix4[] = []
    const drops: THREE.Matrix4[] = []
    const rings: { y: number; r: number }[] = [
      { y: top - 0.35, r: 0.12 },
      { y: top - 0.5, r: 0.34 },
      { y: top - 0.78, r: 0.4 },
      { y: top - 1.02, r: 0.3 },
      { y: top - 1.16, r: 0.12 },
    ]
    const N = 28
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2
      for (let k = 0; k < rings.length - 1; k++) {
        const p = V(x + Math.cos(a) * rings[k].r, rings[k].y, z + Math.sin(a) * rings[k].r)
        const q = V(x + Math.cos(a) * rings[k + 1].r, rings[k + 1].y, z + Math.sin(a) * rings[k + 1].r)
        for (const pt of strand(p, q, -0.02, 0.03)) beads.push(m4(pt))
      }
      const r2 = rings[2]
      drops.push(m4(V(x + Math.cos(a) * (r2.r + 0.02), r2.y - 0.06, z + Math.sin(a) * (r2.r + 0.02)), qEuler(0, a, 0), V(1, 1.6, 1)))
    }
    return { beads, drops, rings }
  }, [x, z, top])
  const g1 = useMemo(() => new THREE.OctahedronGeometry(0.014, 0), [])
  const g2 = useMemo(() => new THREE.OctahedronGeometry(0.03, 0), [])
  useDispose(useMemo(() => [g1, g2], [g1, g2]))
  return (
    <group>
      <mesh position={[x, top - 0.17, z]} material={brass}>
        <cylinderGeometry args={[0.006, 0.006, 0.34, 6]} />
      </mesh>
      {data.rings.map((r, i) => (
        <mesh key={i} position={[x, r.y, z]} rotation-x={Math.PI / 2} material={brass}>
          <torusGeometry args={[r.r, 0.008, 6, 48]} />
        </mesh>
      ))}
      <mesh position={[x, top - 1.2, z]} material={brass}>
        <sphereGeometry args={[0.05, 16, 12]} />
      </mesh>
      <mesh position={[x, top - 0.75, z]}>
        <sphereGeometry args={[0.03, 10, 8]} />
        <meshBasicMaterial color={new THREE.Color('#ffd2a0').multiplyScalar(2500)} toneMapped={false} />
      </mesh>
      <pointLight position={[x, top - 0.75, z]} color="#ffc890" intensity={5} decay={2} />
      <Instances geo={g1} mat={beadMat} items={data.beads} />
      <Instances geo={g2} mat={beadMat} items={data.drops} />
    </group>
  )
}

// ───────────────────────── вікна з аркою

function skyColor(st: Studio) {
  const [r, g, b] = kelvinToLinearRGB(st.daylightK ?? 6000)
  const m = Math.max(r, g, b)
  return new THREE.Color(r / m, g / m, b / m).multiplyScalar(st.daylight ?? 3000)
}

/** Напівкругла фрамуга над вікном: світне скло й рама з променями. */
function ArchTop({ st, w }: { st: Studio; w: StudioWindow }) {
  const o = openingPlace(st, w)
  const R = w.width / 2
  const y = w.sill + w.height
  const glass = useMemo(() => skyColor(st), [st])
  return (
    <group position={[o.c[0] + o.inward[0] * 0.012, y, o.c[1] + o.inward[1] * 0.012]} rotation-y={Math.atan2(o.inward[0], o.inward[1])}>
      <mesh>
        <circleGeometry args={[R, 32, 0, Math.PI]} />
        <meshBasicMaterial color={glass} toneMapped={false} />
      </mesh>
      <mesh position-z={0.012}>
        <ringGeometry args={[R - 0.02, R + 0.05, 32, 1, 0, Math.PI]} />
        <meshStandardMaterial color="#e9e6df" roughness={0.6} side={THREE.DoubleSide} />
      </mesh>
      {[0.25, 0.5, 0.75].map((t) => (
        <mesh key={t} position={[Math.cos(t * Math.PI) * R * 0.5, Math.sin(t * Math.PI) * R * 0.5, 0.012]} rotation-z={t * Math.PI}>
          <boxGeometry args={[R, 0.03, 0.03]} />
          <meshStandardMaterial color="#e9e6df" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 0.015, 0.012]}>
        <boxGeometry args={[w.width + 0.05, 0.05, 0.04]} />
        <meshStandardMaterial color="#e9e6df" roughness={0.6} />
      </mesh>
    </group>
  )
}

function ArchWindows({ st }: { st: Studio }) {
  return (
    <>
      {(st.windows ?? [])
        .filter((w) => w.kind !== 'door')
        .map((w, i) => (
          <ArchTop key={i} st={st} w={w} />
        ))}
    </>
  )
}

// ───────────────────────── 1. капсула з неоновими дротами

const EL = new THREE.Color('#eaf6ff').multiplyScalar(2600)
const TEAL = new THREE.Color('#2fd6cf')

function Lab({ st, zb }: { st: Studio; zb: number }) {
  const H = st.roomHeight
  const cx = 1.6
  const cz = zb + 1.2
  const res = useMemo(() => {
    const rnd = rng(5)
    // неонові дроти: клубок по підлозі і дві петлі зі стелі
    const wires: THREE.BufferGeometry[] = []
    const floorPath = (x0: number, z0: number, n: number) => {
      const pts: THREE.Vector3[] = []
      let x = x0
      let z = z0
      let a = rnd() * 6
      for (let i = 0; i < n; i++) {
        a += (rnd() - 0.5) * 1.8
        x += Math.cos(a) * 0.35
        z += Math.sin(a) * 0.35
        pts.push(V(x, 0.012, z))
      }
      return pts
    }
    for (let k = 0; k < 4; k++) wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(floorPath(-1.6 + k * 0.5, zb + 2 + k * 0.3, 16)), 160, 0.006, 5))
    for (const [x, z, h] of [
      [-2.3, zb + 1.2, 0.56],
      [-1.4, zb + 1.5, 0.56],
    ]) {
      const pts = [V(x - 0.08, H, z), V(x - 0.1, H * 0.6, z), V(x - 0.04, h + 0.4, z + 0.05), V(x + 0.05, h, z + 0.1), V(x + 0.3, 0.012, z + 0.6), V(x + 0.9, 0.012, z + 0.9), V(x + 1.2, 0.012, z + 1.6)]
      const up = [V(x + 0.12, H, z), V(x + 0.1, H * 0.55, z + 0.02), V(x + 0.05, h + 0.3, z + 0.1)]
      wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 140, 0.006, 5))
      wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(up), 60, 0.006, 5))
    }
    // жмут кабелів на кришці капсули
    const cables: THREE.BufferGeometry[] = []
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2
      const r0 = rnd() * 0.5
      const p0 = V(cx + Math.cos(a) * r0, 2.75, cz + Math.sin(a) * r0)
      const out = 0.55 + rnd() * 0.35
      const up = 0.25 + rnd() * 0.45
      const pts = [p0, p0.clone().add(V(0, up * 0.6, 0)), V(cx + Math.cos(a) * out, 2.75 + up, cz + Math.sin(a) * out), V(cx + Math.cos(a) * (out + 0.15), 2.75 + up * 0.5 - rnd() * 0.4, cz + Math.sin(a) * (out + 0.15))]
      cables.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.01 + rnd() * 0.012, 5))
    }
    // ребра основи
    const ribs: THREE.BufferGeometry[] = []
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      const b = new THREE.BoxGeometry(0.07, 0.42, 0.06)
      b.rotateY(-a)
      b.translate(cx + Math.cos(a) * 0.82, 0.21, cz + Math.sin(a) * 0.82)
      ribs.push(b)
    }
    return { wire: mergeGeos(wires), cable: mergeGeos(cables), ribs: mergeGeos(ribs) }
  }, [H, zb, cz])
  const mats = useMemo(
    () => ({
      wire: new THREE.MeshBasicMaterial({ color: EL, toneMapped: false }),
      glass: new THREE.MeshStandardMaterial({ color: '#bff3ef', roughness: 0.05, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
      glow: new THREE.MeshBasicMaterial({ color: TEAL.clone().multiplyScalar(260), toneMapped: false, transparent: true, opacity: 0.55 }),
      strip: new THREE.MeshBasicMaterial({ color: new THREE.Color('#e8ffff').multiplyScalar(2400), toneMapped: false }),
      tube: new THREE.MeshBasicMaterial({ color: TEAL.clone().multiplyScalar(1600), toneMapped: false }),
      metal: new THREE.MeshStandardMaterial({ color: '#384047', roughness: 0.5, metalness: 0.7 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.8 }),
      block: new THREE.MeshStandardMaterial({ color: '#8f8d88', roughness: 0.95 }),
      crate: new THREE.MeshStandardMaterial({ color: '#4a5236', roughness: 0.85 }),
    }),
    [],
  )
  useDispose(useMemo(() => [res.wire, res.cable, res.ribs, ...Object.values(mats)], [res, mats]))
  return (
    <group>
      {/* капсула */}
      <mesh position={[cx, 0.2, cz]} material={mats.metal} castShadow receiveShadow>
        <cylinderGeometry args={[0.8, 0.86, 0.4, 40]} />
      </mesh>
      <mesh geometry={res.ribs} material={mats.metal} castShadow />
      <mesh position={[cx, 1.45, cz]} material={mats.glow}>
        <cylinderGeometry args={[0.56, 0.56, 2.05, 40, 1, true]} />
      </mesh>
      <mesh position={[cx - 0.18, 1.45, cz + 0.5]} material={mats.strip}>
        <boxGeometry args={[0.035, 1.7, 0.02]} />
      </mesh>
      <mesh position={[cx, 1.45, cz]} material={mats.glass}>
        <cylinderGeometry args={[0.62, 0.62, 2.1, 48, 1, true]} />
      </mesh>
      <mesh position={[cx, 2.63, cz]} material={mats.metal} castShadow>
        <cylinderGeometry args={[0.72, 0.68, 0.26, 40]} />
      </mesh>
      <mesh geometry={res.cable} material={mats.rubber} castShadow />
      <mesh position={[cx + 0.78, 1.4, cz - 0.05]} material={mats.metal} castShadow>
        <boxGeometry args={[0.2, 2.6, 0.32]} />
      </mesh>
      <pointLight position={[cx, 1.45, cz]} color={TEAL} intensity={160} decay={2} />
      {/* бірюзова трубка на стіні */}
      <mesh position={[-1.2, 0.95, zb + 0.06]} material={mats.tube}>
        <boxGeometry args={[0.04, 1.4, 0.04]} />
      </mesh>
      <rectAreaLight position={[-1.2, 0.95, zb + 0.1]} width={0.05} height={1.4} color={TEAL} intensity={1600} userData={{ shotIntensity: 1600 }} />
      {/* неонові дроти */}
      <mesh geometry={res.wire} material={mats.wire} />
      <pointLight position={[-1.4, 0.3, zb + 2.4]} color="#eaf6ff" intensity={12} decay={2} />
      {/* бетонні блоки й ящик */}
      <mesh position={[-2.0, 0.28, zb + 1.5]} material={mats.block} castShadow receiveShadow>
        <boxGeometry args={[0.9, 0.56, 0.62]} />
      </mesh>
      <mesh position={[-0.2, 0.38, zb + 0.6]} material={mats.block} castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.76, 0.6]} />
      </mesh>
      <group position={[2.9, 0.18, zb + 2.3]} rotation-y={0.4}>
        <mesh material={mats.crate} castShadow receiveShadow>
          <boxGeometry args={[0.75, 0.36, 0.45]} />
        </mesh>
        {[-0.25, 0.25].map((x) => (
          <mesh key={x} position={[x, 0, 0]} material={mats.rubber}>
            <boxGeometry args={[0.04, 0.37, 0.46]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

// ───────────────────────── 2. бетонна зала з верхніми ліхтарями і шаховою доріжкою

function checkerTex() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = c.getContext('2d')!
  const n = 12
  const s = 1024 / n
  const r = rng(3)
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = (i + j) % 2 ? 18 + r() * 8 : 226 + r() * 14
      g.fillStyle = `rgb(${v},${v},${v - 4})`
      g.fillRect(i * s, j * s, s, s)
    }
  // потертості
  for (let k = 0; k < 900; k++) {
    g.fillStyle = `rgba(128,128,128,${r() * 0.08})`
    g.fillRect(r() * 1024, r() * 1024, 1 + r() * 6, 1 + r() * 2)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Стіни під штукатурку: та сама бетонна текстура, тонована кольором стін. */
function PlasterWalls({ st, zb, hex }: { st: Studio; zb: number; hex: string }) {
  const W = st.roomWidth
  const H = st.roomHeight
  const D = st.roomDepth
  const zc = zb + D / 2
  const mat = useMemo(() => {
    const t = concreteTexture().clone()
    t.repeat.set(W / 3, H / 3)
    t.needsUpdate = true
    return new THREE.MeshStandardMaterial({ color: hex, map: t, roughness: 0.95 })
  }, [W, H, hex])
  const side = useMemo(() => {
    const t = concreteTexture().clone()
    t.repeat.set(D / 3, H / 3)
    t.needsUpdate = true
    return new THREE.MeshStandardMaterial({ color: hex, map: t, roughness: 0.95 })
  }, [D, H, hex])
  useDispose(useMemo(() => [mat, side, mat.map!, side.map!], [mat, side]))
  return (
    <group>
      <mesh position={[0, H / 2, zb + 0.004]} material={mat} receiveShadow userData={{ room: true }}>
        <planeGeometry args={[W, H]} />
      </mesh>
      <mesh position={[-W / 2 + 0.004, H / 2, zc]} rotation-y={Math.PI / 2} material={side} receiveShadow userData={{ room: true }}>
        <planeGeometry args={[D, H]} />
      </mesh>
      <mesh position={[W / 2 - 0.004, H / 2, zc]} rotation-y={-Math.PI / 2} material={side} receiveShadow userData={{ room: true }}>
        <planeGeometry args={[D, H]} />
      </mesh>
    </group>
  )
}

function Skylight({ st, zb }: { st: Studio; zb: number }) {
  const W = st.roomWidth
  const H = st.roomHeight
  const sky = useMemo(() => skyColor(st), [st])
  const L = st.daylight ?? 2500
  const tex = useMemo(() => checkerTex(), [])
  useDispose(useMemo(() => [tex], [tex]))
  const beam = '#3a3936'
  const lz = zb + 2.0
  return (
    <group>
      <PlasterWalls st={st} zb={zb} hex="#6d6b67" />
      {/* балки перекриття */}
      {[zb + 1.2, zb + 2.8, zb + 4.6].map((z) => (
        <mesh key={z} position={[0, H - 0.25, z]} castShadow>
          <boxGeometry args={[W, 0.5, 0.32]} />
          <meshStandardMaterial color={beam} roughness={0.95} />
        </mesh>
      ))}
      {[-1.5, 1.5].map((x) => (
        <mesh key={x} position={[x, H - 0.18, zb + st.roomDepth / 2]} castShadow>
          <boxGeometry args={[0.26, 0.36, st.roomDepth]} />
          <meshStandardMaterial color={beam} roughness={0.95} />
        </mesh>
      ))}
      {/* верхні ліхтарі: матове скло, денне світло вниз */}
      {[-3, 0, 3].map((x) => (
        <group key={x} position={[x, H - 0.01, lz]}>
          <mesh rotation-x={Math.PI / 2}>
            <planeGeometry args={[1.7, 1.1]} />
            <meshBasicMaterial color={sky} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
          <rectAreaLight position-y={-0.05} rotation-x={-Math.PI / 2} width={1.7} height={1.1} color={sky.clone().multiplyScalar(1 / Math.max(sky.r, sky.g, sky.b))} intensity={L} userData={{ shotIntensity: L }} />
        </group>
      ))}
      {/* шахова доріжка */}
      <mesh position={[0, 0.004, -0.1]} rotation={[-Math.PI / 2, 0, 0.18]} receiveShadow>
        <planeGeometry args={[3.6, 3.6]} />
        <meshStandardMaterial map={tex} roughness={0.35} />
      </mesh>
    </group>
  )
}

// ───────────────────────── 3. шифоновий купол на кільці

function Hoop({ zb }: { zb: number }) {
  const cx = 0
  const cz = zb + 2.6
  const R = 1.7
  const top = 3.4
  const geos = useMemo(() => {
    const rnd = rng(11)
    const drapes: THREE.BufferGeometry[] = []
    const n = 9
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.3
      // спереду лишаємо прохід для камери
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.35) continue
      const ox = Math.cos(a)
      const oz = Math.sin(a)
      drapes.push(hangingCloth({ x: cx + ox * R, z: cz + oz * R, top, width: 0.32 + rnd() * 0.25, run: 0.5 + rnd() * 0.8, yaw: Math.atan2(ox, oz) + (rnd() - 0.5) * 0.5, folds: 2 + rnd(), amp: 0.06, seed: i * 7, spread: 0.9 }))
    }
    const at = (a: number): V3 => [cx + Math.cos(a) * R, top, cz + Math.sin(a) * R]
    const swags = [
      swag(at(3.6), at(0.4), 0.9, 0.35, 3, 0.06, 1),
      swag(at(4.1), at(1.2), 1.2, 0.3, 3, 0.05, 2),
      swag(at(3.1), at(5.9), 0.6, 0.3, 3, 0.05, 3),
    ]
    // ланцюги до стелі
    return { drapes: mergeGeos(drapes), swags: mergeGeos(swags) }
  }, [cz])
  const mat = useMemo(() => sheerMat('#f7eef3', 0.7), [])
  useDispose(useMemo(() => [geos.drapes, geos.swags, mat], [geos, mat]))
  const links = useMemo(() => {
    const items: THREE.Matrix4[] = []
    for (const a of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
      const p = V(cx + Math.cos(a) * R, top, cz + Math.sin(a) * R)
      const q = V(cx + Math.cos(a) * (R + 0.4), 4.2, cz + Math.sin(a) * (R + 0.4))
      const d = q.clone().sub(p)
      const n = Math.round(d.length() / 0.05)
      for (let i = 0; i < n; i++) items.push(m4(p.clone().addScaledVector(d, (i + 0.5) / n), qAlong(d).multiply(qEuler(0, (i % 2) * (Math.PI / 2), 0)), V(1, 1, 1)))
    }
    return items
  }, [cz])
  const link = useMemo(() => {
    const g = new THREE.TorusGeometry(0.018, 0.005, 6, 12)
    g.scale(1, 1.6, 1)
    g.rotateY(Math.PI / 2)
    return g
  }, [])
  useDispose(useMemo(() => [link], [link]))
  return (
    <group>
      <mesh position={[cx, top, cz]} rotation-x={Math.PI / 2} material={darkMetal} castShadow>
        <torusGeometry args={[R, 0.03, 10, 96]} />
      </mesh>
      <Instances geo={link} mat={darkMetal} items={links} />
      <mesh geometry={geos.drapes} material={mat} receiveShadow />
      <mesh geometry={geos.swags} material={mat} receiveShadow />
    </group>
  )
}

// ───────────────────────── 4. басейн під дощем

function Rain({ st, zb }: { st: Studio; zb: number }) {
  const H = st.roomHeight
  const px = 0.4
  const pz = zb + 2.4
  const PW = 4.4
  const PD = 3.0
  const N = 1500
  const ref = useRef<THREE.InstancedMesh>(null)
  const drops = useMemo(() => {
    const rnd = rng(9)
    return Array.from({ length: N }, () => ({ x: px + (rnd() - 0.5) * (PW - 0.3), z: pz + (rnd() - 0.5) * (PD - 0.3), y: 0.1 + rnd() * (H - 0.3), v: 6.5 + rnd() * 2.5 }))
  }, [H, pz])
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.004, 0.24)
    // нормаль дивиться назад-вгору: краплю підсвічує контрове світло, як у житті (розсіювання вперед)
    const n = g.attributes.normal as THREE.BufferAttribute
    const d = V(0, 0.35, -1).normalize()
    for (let i = 0; i < n.count; i++) n.setXYZ(i, d.x, d.y, d.z)
    return g
  }, [])
  const mats = useMemo(
    () => ({
      drop: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, transparent: true, opacity: 0.6, depthWrite: false }),
      water: new THREE.MeshStandardMaterial({ color: '#030405', roughness: 0.05, metalness: 0.1, normalMap: crumpleNormalTex(), normalScale: new THREE.Vector2(0.12, 0.12) }),
      tile: new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.3 }),
    }),
    [],
  )
  useDispose(useMemo(() => [geo, mats.drop, mats.water, mats.tile], [geo, mats]))
  const tmp = useMemo(() => new THREE.Matrix4(), [])
  useFrame((_, dt) => {
    const m = ref.current
    if (!m) return
    const step = Math.min(dt, 0.05)
    for (let i = 0; i < N; i++) {
      const d = drops[i]
      d.y -= d.v * step
      if (d.y < 0.1) d.y += H - 0.3
      tmp.makeTranslation(d.x, d.y, d.z)
      m.setMatrixAt(i, tmp)
    }
    m.instanceMatrix.needsUpdate = true
    const n = mats.water.normalMap
    if (n) n.offset.set((n.offset.x + step * 0.07) % 1, (n.offset.y + step * 0.11) % 1)
  })
  const rim = 0.12
  return (
    <group>
      <mesh position={[px, 0.09, pz]} rotation-x={-Math.PI / 2} material={mats.water} receiveShadow>
        <planeGeometry args={[PW, PD]} />
      </mesh>
      {[
        [px, pz - PD / 2 - rim / 2, PW + rim * 2, rim],
        [px, pz + PD / 2 + rim / 2, PW + rim * 2, rim],
        [px - PW / 2 - rim / 2, pz, rim, PD],
        [px + PW / 2 + rim / 2, pz, rim, PD],
      ].map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, 0.07, z]} material={mats.tile} castShadow receiveShadow>
          <boxGeometry args={[w, 0.14, d]} />
        </mesh>
      ))}
      <instancedMesh ref={ref} args={[geo, mats.drop, N]} frustumCulled={false} />
    </group>
  )
}

// ───────────────────────── 5. бордова зала з молдингами й люстрою

function Moldings({ W, H, z, hex, rot = 0, x = 0 }: { W: number; H: number; z: number; hex: string; rot?: number; x?: number }) {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const bar = (cx: number, cy: number, w: number, h: number, d = 0.03) => {
      const b = new THREE.BoxGeometry(w, h, d)
      b.translate(cx, cy, d / 2)
      parts.push(b)
    }
    bar(0, 0.07, W, 0.14, 0.025) // плінтус
    bar(0, 0.98, W, 0.05, 0.04) // поруччя
    bar(0, H - 0.08, W, 0.16, 0.06) // карниз
    const n = Math.max(1, Math.round(W / 1.9))
    const pw = W / n
    const frame = (cx: number, y0: number, y1: number) => {
      const w = pw - 0.36
      bar(cx, y0, w, 0.04)
      bar(cx, y1, w, 0.04)
      bar(cx - w / 2, (y0 + y1) / 2, 0.04, y1 - y0)
      bar(cx + w / 2, (y0 + y1) / 2, 0.04, y1 - y0)
    }
    for (let i = 0; i < n; i++) {
      const cx = -W / 2 + pw * (i + 0.5)
      frame(cx, 0.3, 0.8)
      frame(cx, 1.2, H - 0.42)
    }
    return mergeGeos(parts)
  }, [W, H])
  useDispose(useMemo(() => [geo], [geo]))
  return (
    <mesh geometry={geo} position={[x, 0, z]} rotation-y={rot} castShadow receiveShadow>
      <meshStandardMaterial color={hex} roughness={0.75} />
    </mesh>
  )
}

function Parlor({ st, zb }: { st: Studio; zb: number }) {
  const W = st.roomWidth
  const D = st.roomDepth
  const H = st.roomHeight
  const zc = zb + D / 2
  return (
    <group>
      <PlasterWalls st={st} zb={zb} hex="#8e2a40" />
      <Moldings W={W} H={H} z={zb + 0.02} hex="#6b1729" />
      <Moldings W={D} H={H} z={0} x={-W / 2 + 0.02} rot={Math.PI / 2} hex="#6b1729" />
      <Moldings W={D} H={H} z={0} x={W / 2 - 0.02} rot={-Math.PI / 2} hex="#6b1729" />
      <group position={[0, 0, zc]} />
      <BeadChandelier x={0.2} z={zb + 1.9} top={H} />
    </group>
  )
}

// ───────────────────────── 6. зарослий павільйон

const DRY = ['#7a4e2b', '#93633a', '#b0804e', '#5e3e22', '#8a5a2e', '#a0623a', '#6b5a33', '#b8743c', '#c39a62', '#7d3b24']
const GREEN = ['#2a4220', '#36532a', '#43612d', '#1f3419', '#4f6e31', '#2f5030']
const MOSS = ['#4f6a26', '#5f7a2c', '#3d5a22', '#6b8434', '#465f2a', '#38501f']

/** Вайя папороті: вигнутий стрижень з парними листочками, що меншають до кінчика. Росте вздовж +y, гнеться в +z. */
function fernFrond(L: number, n = 22) {
  const pos: number[] = []
  const idx: number[] = []
  let p = V(0, 0, 0)
  const step = L / n
  for (let i = 0; i < n; i++) {
    const t = i / n
    const th = t * 1.5
    const d = V(0, Math.cos(th), Math.sin(th))
    const q = p.clone().addScaledVector(d, step)
    const pl = L * 0.2 * Math.sin(Math.PI * (0.12 + 0.88 * t)) * (1 - 0.55 * t)
    const pw = pl * 0.22
    for (const side of [-1, 1]) {
      const base = p.clone().lerp(q, 0.5)
      const out = V(side, 0, 0).multiplyScalar(pl).addScaledVector(d, pl * 0.35).add(V(0, -pl * 0.15, 0))
      const tip = base.clone().add(out)
      const mid = base.clone().addScaledVector(out, 0.45)
      const v = pos.length / 3
      pos.push(base.x, base.y, base.z, mid.x, mid.y + pw, mid.z + pw * 0.4, tip.x, tip.y, tip.z, mid.x, mid.y - pw, mid.z - pw * 0.4)
      idx.push(v, v + 1, v + 2, v, v + 2, v + 3)
    }
    // стрижень
    const v = pos.length / 3
    const w = 0.004 * (1 - t)
    pos.push(p.x - w, p.y, p.z, p.x + w, p.y, p.z, q.x + w, q.y, q.z, q.x - w, q.y, q.z)
    idx.push(v, v + 1, v + 2, v, v + 2, v + 3)
    p = q
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Лист монстери з прорізами, трохи вигнутий. Площина XY, черешок у (0,0). */
function monsteraLeaf() {
  const sh = new THREE.Shape()
  const N = 90
  const slits = [0.7, 1.15, 1.6, 2.05, 2.5]
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2
    // серцеподібний контур
    let r = 0.16 * (1 - 0.18 * Math.cos(a)) * (a < 0.2 || a > Math.PI * 2 - 0.2 ? 0.75 : 1)
    const aa = a > Math.PI ? Math.PI * 2 - a : a
    for (const sl of slits) if (Math.abs(aa - sl) < 0.03) r *= 0.62
    const x = Math.sin(a) * r * 0.95
    const y = 0.16 - Math.cos(a) * r * 1.05
    if (i === 0) sh.moveTo(x, y)
    else sh.lineTo(x, y)
  }
  const g = new THREE.ShapeGeometry(sh, 2)
  g.scale(1.25, 1.25, 1)
  const pp = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i)
    const y = pp.getY(i)
    pp.setZ(i, -x * x * 2.2 - (y - 0.16) * (y - 0.16) * 0.8)
  }
  g.computeVertexNormals()
  return g
}

function Overgrown({ st, zb }: { st: Studio; zb: number }) {
  const W = st.roomWidth
  const H = st.roomHeight
  const arch = useMemo(() => (st.windows ?? []).find((w) => w.wall === 'back'), [st.windows])
  const data = useMemo(() => {
    const rnd = rng(21)
    const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
    const clumps: THREE.Matrix4[] = []
    const clumpC: THREE.Color[] = []
    const twigs: THREE.BufferGeometry[] = []
    const ax = arch?.pos ?? -0.4
    const aw = (arch?.width ?? 1.4) / 2
    const aTop = (arch?.sill ?? 0.8) + (arch?.height ?? 2.2) + aw
    const dryClump = (p: THREE.Vector3, s: number, tone: string) => {
      clumps.push(m4(p, qEuler(rnd() * 6, rnd() * 6, rnd() * 6), V(s * (0.6 + rnd() * 0.5), s * (1.1 + rnd() * 0.9), s * (0.6 + rnd() * 0.5))))
      clumpC.push(new THREE.Color(rnd() < 0.7 ? tone : pick(DRY)).multiplyScalar(0.38 + rnd() * 0.45))
    }
    // ── сухі рослини каскадом зі стелі
    const strand = (x: number, z: number, len: number, out: THREE.Vector3) => {
      const tone = pick(DRY)
      const sw = V((rnd() - 0.5) * 0.4, 0, (rnd() - 0.5) * 0.3)
      const curve = new THREE.CatmullRomCurve3([V(x, H, z), V(x + sw.x * 0.3, H - len * 0.35, z + sw.z * 0.3), V(x + sw.x * 0.7, H - len * 0.7, z + sw.z * 0.7), V(x + sw.x, H - len, z + sw.z)])
      twigs.push(new THREE.TubeGeometry(curve, 10, 0.005, 3))
      const panicle = rnd() < 0.18
      // уздовж стебла
      const n = Math.round(len * (panicle ? 45 : 8))
      for (let k = 0; k < n; k++) {
        const t = 0.15 + 0.85 * Math.pow(rnd(), 0.6)
        const sp = 0.02 + t * 0.06
        dryClump(curve.getPoint(t).add(V((rnd() - 0.5) * sp, (rnd() - 0.5) * 0.04, (rnd() - 0.5) * sp)), (panicle ? 0.022 : 0.016) * (0.6 + t * 0.7), tone)
      }
      // бічні гілочки з китицями
      const nt = Math.round(len * 9)
      for (let k = 0; k < nt; k++) {
        const t = 0.2 + rnd() * 0.8
        const a = curve.getPoint(t)
        const d = V((rnd() - 0.5) * 2, -0.2 - rnd() * 0.9, (rnd() - 0.5) * 2).add(out.clone().multiplyScalar(0.4)).normalize()
        const l = 0.15 + rnd() * 0.5 * (0.5 + t)
        const b = a.clone().addScaledVector(d, l).add(V(0, -l * 0.3, 0))
        const tc = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).add(V(0, l * 0.25, 0)), b)
        twigs.push(new THREE.TubeGeometry(tc, 4, 0.0025, 3))
        // кінчик гілочки розсипається віничком дрібних суцвіть
        const m = 3 + Math.floor(rnd() * 8)
        for (let j = 0; j < m; j++) {
          const e = tc.getPoint(0.55 + (0.45 * j) / m)
          const f = V((rnd() - 0.5) * 0.12, -rnd() * 0.1, (rnd() - 0.5) * 0.12)
          dryClump(e.add(f), 0.01 + rnd() * 0.016, tone)
        }
      }
    }
    for (let i = 0; i < 88; i++) {
      const x = (rnd() - 0.5) * (W - 0.6)
      const z = zb + 0.15 + Math.pow(rnd(), 1.6) * 1.9
      let len = 1.2 + rnd() * 2.8
      if (Math.abs(x - ax) < aw + 0.4) len = Math.min(len, H - aTop - 0.1 + rnd() * 0.3)
      strand(x, z, Math.max(0.6, len), V(0, 0, 1))
    }
    for (let i = 0; i < 34; i++) {
      const x = -W / 2 + 0.15 + Math.pow(rnd(), 1.4) * 1.5
      const z = zb + 1.2 + rnd() * (st.roomDepth - 2.5)
      strand(x, z, 0.8 + rnd() * 2.2, V(1, 0, 0))
    }
    // ── моховий арковий проріз навколо заднього вікна
    const moss: THREE.Matrix4[] = []
    const mossC: THREE.Color[] = []
    const sideH = aTop - aw
    const per = 2 * sideH + Math.PI * aw
    for (let i = 0; i < 9000; i++) {
      const s = rnd() * per
      let px: number, py: number, nx: number, ny: number
      if (s < sideH) [px, py, nx, ny] = [ax - aw, s, -1, 0]
      else if (s < 2 * sideH) [px, py, nx, ny] = [ax + aw, s - sideH, 1, 0]
      else {
        const th = ((s - 2 * sideH) / (Math.PI * aw)) * Math.PI
        ;[nx, ny] = [Math.cos(th), Math.sin(th)]
        ;[px, py] = [ax + nx * aw, sideH + ny * aw]
      }
      const o = Math.pow(rnd(), 0.8) * (0.45 + 0.25 * Math.sin(s * 3.1))
      const sc = 0.022 + rnd() * 0.04
      moss.push(m4(V(px + nx * o + (rnd() - 0.5) * 0.06, py + ny * o + (rnd() - 0.5) * 0.06, zb + 0.04 + rnd() * 0.14 * (1 - o)), qEuler(rnd() * 6, rnd() * 6, rnd() * 6), V(sc, sc, sc * 0.6)))
      mossC.push(new THREE.Color(rnd() < 0.1 ? pick(DRY) : pick(MOSS)).multiplyScalar(0.22 + rnd() * 0.35))
    }
    // мох на підлозі під стіною й купа сухостою зліва
    for (let i = 0; i < 900; i++) {
      const x = (rnd() - 0.5) * (W - 1)
      const z = zb + 0.1 + Math.pow(rnd(), 2) * 1.2
      const sc = 0.05 + rnd() * 0.09
      moss.push(m4(V(x, sc * 0.3, z), qEuler(rnd() * 6, rnd() * 6, rnd() * 6), V(sc, sc * 0.5, sc)))
      mossC.push(new THREE.Color(pick(MOSS)).multiplyScalar(0.3 + rnd() * 0.35))
    }
    for (let i = 0; i < 700; i++) {
      const a = rnd() * 6.28
      const r = Math.sqrt(rnd()) * 1.1
      const x = -W / 2 + 1.6 + Math.cos(a) * r * 1.3
      const z = zb + 3.2 + Math.sin(a) * r
      const sc = 0.03 + rnd() * 0.05
      dryClump(V(x, 0.02 + (1.1 - r) * 0.08 * rnd(), z), sc, pick(DRY))
    }
    // ── трави, очерет і папороть уздовж задньої стіни
    const blades: THREE.Matrix4[] = []
    const bladeC: THREE.Color[] = []
    const grass = (x: number, z: number, h: number, y = 0, tilt = 0.5) => {
      blades.push(m4(V(x, y, z), qEuler((rnd() - 0.5) * tilt, rnd() * 6, (rnd() - 0.5) * tilt), V(1, h, 1)))
      bladeC.push(new THREE.Color(rnd() < 0.3 ? pick(DRY) : pick(GREEN)).multiplyScalar(0.55 + rnd() * 0.4))
    }
    for (let i = 0; i < 1500; i++) {
      const x = (rnd() - 0.5) * (W - 1)
      const z = zb + 0.15 + Math.pow(rnd(), 1.5) * 1.9
      const tall = x > 1.8 ? 1.7 : 1
      grass(x, z, (0.35 + rnd() * 1.0 * (1 - (z - zb) / 2.6)) * tall)
    }
    const fronds: THREE.Matrix4[] = []
    const frondC: THREE.Color[] = []
    const fern = (p: THREE.Vector3, q: THREE.Quaternion, s: number, pale = false) => {
      fronds.push(m4(p, q, V(s, s, s)))
      frondC.push(new THREE.Color(pale ? '#9fae8f' : pick(GREEN)).multiplyScalar(pale ? 0.8 : 0.75 + rnd() * 0.45))
    }
    // кущі папороті на підлозі
    for (let c = 0; c < 14; c++) {
      const cx = (rnd() - 0.5) * (W - 2)
      const cz = zb + 0.5 + rnd() * 1.6
      const n = 6 + Math.floor(rnd() * 5)
      const pale = rnd() < 0.2
      for (let k = 0; k < n; k++) {
        const yaw = (k / n) * 6.28 + rnd() * 0.5
        fern(V(cx, 0, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2 - rnd() * 0.3, yaw, 0, 'YXZ')), 0.8 + rnd() * 0.6, pale)
      }
    }
    // папороть звисає з моху над аркою
    for (let k = 0; k < 16; k++) {
      const th = 0.25 + rnd() * 2.6
      const p = V(ax + Math.cos(th) * (aw + 0.15), sideH + Math.sin(th) * (aw + 0.15), zb + 0.15)
      fern(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI - 0.5 - rnd() * 0.5, (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 0.6, 'YXZ')), 0.7 + rnd() * 0.5, rnd() < 0.3)
    }
    // ── вітрина: зелень на склі
    const table = { x: 0.3, z: zb + 2.5, w: 3.2, d: 0.75, h: 0.62 }
    for (let i = 0; i < 420; i++) {
      const x = table.x + (rnd() - 0.5) * table.w * 0.96
      const z = table.z + (rnd() - 0.5) * table.d * 0.9
      grass(x, z, 0.15 + rnd() * 0.35, table.h + 0.012, 2.2)
    }
    for (let k = 0; k < 22; k++) {
      const p = V(table.x + (rnd() - 0.5) * table.w * 0.9, table.h + 0.02, table.z + (rnd() - 0.5) * table.d * 0.6)
      fern(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.1 - rnd() * 0.35, rnd() * 6.28, 0, 'YXZ')), 0.55 + rnd() * 0.4, rnd() < 0.15)
    }
    // ── монстера
    const big: THREE.Matrix4[] = []
    const bigC: THREE.Color[] = []
    const stalks: THREE.BufferGeometry[] = []
    const mon = (base: THREE.Vector3, top: THREE.Vector3, s: number) => {
      const c = new THREE.QuadraticBezierCurve3(base, V(base.x, top.y, base.z), top)
      stalks.push(new THREE.TubeGeometry(c, 6, 0.006, 4))
      const dir = top.clone().sub(base).setY(0).normalize()
      const yaw = Math.atan2(dir.x, dir.z)
      big.push(m4(top, new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5 - rnd() * 0.6, yaw, (rnd() - 0.5) * 0.5, 'YXZ')), V(s, s, s)))
      bigC.push(new THREE.Color(pick(['#3d6b2c', '#4a7a32', '#2f5a26'])).multiplyScalar(0.9 + rnd() * 0.4))
    }
    for (let c = 0; c < 5; c++) {
      const bx = table.x + (rnd() - 0.5) * table.w * 0.8
      const bz = table.z - table.d / 2 - 0.25 - rnd() * 0.3
      const n = 3 + Math.floor(rnd() * 3)
      for (let k = 0; k < n; k++) {
        const a = rnd() * 6.28
        const r = 0.15 + rnd() * 0.35
        mon(V(bx, 0, bz), V(bx + Math.sin(a) * r, 0.55 + rnd() * 0.5, bz + Math.abs(Math.cos(a)) * r * 0.8), 1 + rnd() * 0.9)
      }
    }
    for (let k = 0; k < 6; k++) {
      const bx = table.x + (rnd() - 0.5) * table.w * 0.8
      const bz = table.z + (rnd() - 0.5) * 0.2
      mon(V(bx, table.h, bz), V(bx + (rnd() - 0.5) * 0.4, table.h + 0.15 + rnd() * 0.25, bz + (rnd() - 0.2) * 0.4), 0.8 + rnd() * 0.6)
    }
    // цятки на шапці мухомора
    const dots: THREE.Matrix4[] = []
    for (let i = 0; i < 26; i++) {
      const th = Math.acos(1 - rnd() * 0.85)
      const ph = rnd() * 6.28
      const n = V(Math.sin(th) * Math.cos(ph), Math.cos(th) * 0.55, Math.sin(th) * Math.sin(ph))
      const p = V(Math.sin(th) * Math.cos(ph) * 0.34, Math.cos(th) * 0.34 * 0.55, Math.sin(th) * Math.sin(ph) * 0.34)
      const s = 0.018 + rnd() * 0.022
      dots.push(m4(p, qAlong(n), V(s, s * 0.35, s)))
    }
    return { clumps, clumpC, twigs: mergeGeos(twigs), stalks: mergeGeos(stalks), blades, bladeC, fronds, frondC, big, bigC, moss, mossC, dots, table }
  }, [W, H, zb, arch, st.roomDepth])
  const geos = useMemo(() => {
    const clump = new THREE.IcosahedronGeometry(1, 0)
    const blade = new THREE.PlaneGeometry(0.018, 1, 1, 5)
    blade.translate(0, 0.5, 0)
    const bp = blade.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < bp.count; i++) {
      const y = bp.getY(i)
      bp.setX(i, bp.getX(i) * (1 - y * 0.85))
      bp.setZ(i, y * y * 0.28)
    }
    blade.computeVertexNormals()
    const frond = fernFrond(0.75)
    const big = monsteraLeaf()
    const mossG = new THREE.IcosahedronGeometry(1, 1)
    const dot = new THREE.SphereGeometry(1, 8, 4)
    return { clump, blade, frond, big, mossG, dot }
  }, [])
  const mats = useMemo(
    () => ({
      leaf: new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }),
      dry: new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }),
      moss: new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }),
      twig: new THREE.MeshStandardMaterial({ color: '#3a2a1a', roughness: 0.9 }),
      stalk: new THREE.MeshStandardMaterial({ color: '#3b5a2a', roughness: 0.7 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#b9c9c2', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, envMapIntensity: 1.5 }),
      top: new THREE.MeshPhysicalMaterial({ color: '#8ea39a', roughness: 0.02, transparent: true, opacity: 0.35, depthWrite: false, clearcoat: 1, envMapIntensity: 2 }),
      wood: new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 0.6 }),
      cap: new THREE.MeshPhysicalMaterial({ color: '#8f1f14', roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
      spot: new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.9 }),
      flesh: new THREE.MeshStandardMaterial({ color: '#e6dccb', roughness: 0.85 }),
    }),
    [],
  )
  useDispose(useMemo(() => [data.twigs, data.stalks, ...Object.values(geos), ...Object.values(mats)], [data, geos, mats]))
  const t = data.table
  const frame: [number, number, number, number, number, number][] = [
    // x, y, z, sx, sy, sz — каркас вітрини
    [t.x, t.h, t.z - t.d / 2, t.w, 0.04, 0.04],
    [t.x, t.h, t.z + t.d / 2, t.w, 0.04, 0.04],
    [t.x - t.w / 2, t.h, t.z, 0.04, 0.04, t.d],
    [t.x + t.w / 2, t.h, t.z, 0.04, 0.04, t.d],
    [t.x, 0.06, t.z - t.d / 2, t.w, 0.12, 0.04],
    [t.x, 0.06, t.z + t.d / 2, t.w, 0.12, 0.04],
    [t.x, 0.02, t.z, t.w, 0.04, t.d],
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => [t.x + (sx * t.w) / 2, t.h / 2, t.z + (sz * t.d) / 2, 0.05, t.h, 0.05] as [number, number, number, number, number, number])),
  ]
  const mx = t.x - t.w / 2 - 0.05
  const mz = t.z - t.d / 2 - 0.35
  return (
    <group>
      <ArchWindows st={st} />
      <Instances geo={geos.mossG} mat={mats.moss} items={data.moss} colors={data.mossC} />
      <mesh geometry={data.twigs} material={mats.twig} />
      <mesh geometry={data.stalks} material={mats.stalk} />
      <Instances geo={geos.clump} mat={mats.dry} items={data.clumps} colors={data.clumpC} castShadow />
      <Instances geo={geos.blade} mat={mats.leaf} items={data.blades} colors={data.bladeC} castShadow />
      <Instances geo={geos.frond} mat={mats.leaf} items={data.fronds} colors={data.frondC} castShadow />
      <Instances geo={geos.big} mat={mats.leaf} items={data.big} colors={data.bigC} castShadow />
      {/* скляна вітрина в темній дерев'яній рамі */}
      {frame.map(([x, y, z, sx, sy, sz], i) => (
        <mesh key={i} position={[x, y, z]} material={mats.wood} castShadow receiveShadow>
          <boxGeometry args={[sx, sy, sz]} />
        </mesh>
      ))}
      <mesh position={[t.x, t.h / 2 + 0.04, t.z]} material={mats.glass}>
        <boxGeometry args={[t.w - 0.04, t.h - 0.08, t.d - 0.04]} />
      </mesh>
      <mesh position={[t.x, t.h + 0.006, t.z]} rotation-x={-Math.PI / 2} material={mats.top}>
        <planeGeometry args={[t.w, t.d]} />
      </mesh>
      {/* мухомор */}
      <group position={[mx, 0, mz]} rotation-z={0.06}>
        <mesh position-y={0.42} material={mats.flesh} castShadow>
          <cylinderGeometry args={[0.07, 0.12, 0.84, 20]} />
        </mesh>
        <mesh position-y={0.66} material={mats.flesh}>
          <cylinderGeometry args={[0.1, 0.075, 0.07, 20, 1, true]} />
        </mesh>
        <mesh position-y={0.84} scale={[1, 0.55, 1]} material={mats.cap} castShadow>
          <sphereGeometry args={[0.34, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <mesh position-y={0.84} rotation-x={Math.PI / 2} material={mats.flesh}>
          <circleGeometry args={[0.335, 32]} />
        </mesh>
        <group position-y={0.84}>
          <Instances geo={geos.dot} mat={mats.spot} items={data.dots} />
        </group>
      </group>
    </group>
  )
}

// ───────────────────────── 7. класична кімната з аркою

function duvet() {
  const g = new THREE.PlaneGeometry(1.25, 1.75, 50, 60)
  const pos = g.attributes.position as THREE.BufferAttribute
  const r = rng(41)
  const f = Array.from({ length: 6 }, () => [1 + r() * 9, 1 + r() * 9, r() * 6] as const)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    let h = 0
    for (const [a, b, p] of f) h += Math.sin(x * a + y * b + p) * 0.012
    // поза краєм матраца ковдра звисає донизу
    const over = Math.max(0, Math.abs(x) - 0.43)
    pos.setXYZ(i, Math.sign(x) * Math.min(Math.abs(x), 0.43 + over * 0.15), 0.025 + Math.abs(h) - over * 1.0, -y)
  }
  g.computeVertexNormals()
  return g
}

function Classic({ st, zb }: { st: Studio; zb: number }) {
  const W = st.roomWidth
  const H = st.roomHeight
  const geos = useMemo(() => {
    const sheers: THREE.BufferGeometry[] = []
    for (const w of st.windows ?? []) {
      if (w.kind === 'door') continue
      const o = openingPlace(st, w)
      // вздовж стіни
      const along = V(-o.inward[1], 0, o.inward[0])
      for (const side of [-1, 1]) {
        const c = V(o.c[0], 0, o.c[1]).addScaledVector(along, side * (w.width / 2 + 0.1)).add(V(o.inward[0] * 0.18, 0, o.inward[1] * 0.18))
        sheers.push(hangingCloth({ x: c.x, z: c.z, top: H - 0.12, width: 0.75, run: 0.35, yaw: Math.atan2(o.inward[0], o.inward[1]), folds: 4, amp: 0.04, seed: side + 3 }))
      }
    }
    const drape = hangingCloth({ x: -W / 2 + 0.14, z: zb + 2.2, top: H - 0.1, width: 3.6, run: 0.45, yaw: Math.PI / 2, folds: 9, amp: 0.07, seed: 8, spread: 0.08 })
    return { sheer: sheers.length ? mergeGeos(sheers) : null, drape, duvet: duvet() }
  }, [st, W, H, zb])
  const mats = useMemo(
    () => ({
      sheer: sheerMat('#fbfaf7', 0.45),
      drape: new THREE.MeshStandardMaterial({ color: '#0f0f11', roughness: 0.9, side: THREE.DoubleSide }),
      linen: new THREE.MeshStandardMaterial({ color: '#f3f2ee', roughness: 0.9, side: THREE.DoubleSide }),
      frame: new THREE.MeshStandardMaterial({ color: '#e8e4dc', roughness: 0.7 }),
    }),
    [],
  )
  useDispose(useMemo(() => [geos.drape, geos.duvet, ...(geos.sheer ? [geos.sheer] : []), ...Object.values(mats)], [geos, mats]))
  const bx = W / 2 - 1.0
  const bz = zb + 1.5
  return (
    <group>
      <ArchWindows st={st} />
      {geos.sheer && <mesh geometry={geos.sheer} material={mats.sheer} />}
      <mesh geometry={geos.drape} material={mats.drape} castShadow receiveShadow />
      {/* ліжко з білою постіллю */}
      <group position={[bx, 0, bz]}>
        <mesh position-y={0.17} material={mats.frame} castShadow receiveShadow>
          <boxGeometry args={[0.92, 0.3, 2.0]} />
        </mesh>
        <mesh position-y={0.39} material={mats.linen} castShadow receiveShadow>
          <boxGeometry args={[0.88, 0.14, 1.96]} />
        </mesh>
        <mesh geometry={geos.duvet} position={[0, 0.46, 0.15]} material={mats.linen} castShadow receiveShadow />
        {[-0.2, 0.2].map((x) => (
          <mesh key={x} position={[x, 0.53, -0.78]} scale={[0.32, 0.09, 0.2]} material={mats.linen} castShadow>
            <sphereGeometry args={[1, 20, 12]} />
          </mesh>
        ))}
      </group>
      <CrystalChandelier x={-0.5} z={zb + 2.0} top={H} />
    </group>
  )
}

// ───────────────────────── 8. тюлева кімната з гойдалкою

function Tulle({ st, zb }: { st: Studio; zb: number }) {
  const W = st.roomWidth
  const H = st.roomHeight
  const sx = 0
  const sz = zb + 1.3
  const geos = useMemo(() => {
    const rnd = rng(31)
    const parts: THREE.BufferGeometry[] = []
    const y = H - 0.04
    for (const [z, sag] of [
      [zb + 0.4, 0.6],
      [zb + 1.1, 0.9],
      [zb + 1.9, 0.7],
    ] as const)
      parts.push(swag([-W / 2 + 0.1, y, z], [W / 2 - 0.1, y, z + 0.2], sag, 0.45, 3, 0.07, Math.round(z * 10)))
    parts.push(swag([-1.2, y, zb + 0.1], [-1.0, y, zb + 2.6], 0.8, 0.4, 3, 0.06, 4))
    parts.push(swag([1.3, y, zb + 0.1], [1.1, y, zb + 2.4], 0.7, 0.4, 3, 0.06, 5))
    for (const [x, z, yaw, run] of [
      [-W / 2 + 0.3, zb + 0.3, 0.8, 1.4],
      [-W / 2 + 0.35, zb + 2.6, 1.6, 1.0],
      [W / 2 - 0.3, zb + 0.3, -0.8, 1.5],
      [W / 2 - 0.35, zb + 2.4, -1.4, 1.1],
      [-0.8, zb + 0.2, 0.2, 1.2],
      [0.9, zb + 0.2, -0.2, 1.3],
    ] as const)
      parts.push(hangingCloth({ x, z, top: y, width: 0.9 + rnd() * 0.5, run, yaw, folds: 3 + rnd() * 2, amp: 0.06, seed: Math.round(x * 13 + z * 7), spread: 0.9 }))
    parts.push(floorPool(sx, sz, 0.35, 1.9, 0.08, 2))
    return mergeGeos(parts)
  }, [W, H, zb, sz])
  const mats = useMemo(
    () => ({
      tulle: sheerMat('#f8f2e8', 0.55),
      rope: new THREE.MeshStandardMaterial({ color: '#d8ccb4', roughness: 0.9 }),
      wood: new THREE.MeshStandardMaterial({ color: '#b68a58', roughness: 0.6 }),
    }),
    [],
  )
  useDispose(useMemo(() => [geos, ...Object.values(mats)], [geos, mats]))
  const seat = 0.55
  return (
    <group>
      <mesh geometry={geos} material={mats.tulle} receiveShadow />
      {/* гойдалка на мотузках */}
      {[-0.3, 0.3].map((x) => (
        <group key={x}>
          <mesh position={[sx + x, (H + seat) / 2, sz]} material={mats.rope} castShadow>
            <cylinderGeometry args={[0.012, 0.012, H - seat, 8]} />
          </mesh>
          <mesh position={[sx + x, seat - 0.2, sz]} material={mats.rope} castShadow>
            <coneGeometry args={[0.05, 0.36, 10, 1, true]} />
          </mesh>
        </group>
      ))}
      <mesh position={[sx, seat, sz]} material={mats.wood} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.04, 0.26]} />
      </mesh>
    </group>
  )
}

// ─────────────────────────

// ───────────────────────── спільне для готики й кладовища

/** Гілки: рекурсивні вигнуті трубки. Повертає геометрію і кінчики (для свічок). */
function branches(roots: { p: THREE.Vector3; d: THREE.Vector3; len: number; r: number }[], seed: number, depth = 3) {
  const rnd = rng(seed)
  const geos: THREE.BufferGeometry[] = []
  const tips: THREE.Vector3[] = []
  const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, r: number, lvl: number) => {
    const bend = V((rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.9).multiplyScalar(len)
    const mid = p.clone().addScaledVector(d, len * 0.5).add(bend.clone().multiplyScalar(0.5))
    const end = p.clone().addScaledVector(d, len).add(bend)
    end.y = Math.max(0.02, end.y)
    const c = new THREE.CatmullRomCurve3([p, mid, end])
    const tube = new THREE.TubeGeometry(c, 8, r, 6)
    // звуження до кінця
    const pos = tube.attributes.position as THREE.BufferAttribute
    const pt = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      const seg = Math.floor(i / 7) / 8
      c.getPoint(seg, pt)
      const v = V(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(pt).multiplyScalar(1 - seg * 0.45)
      pos.setXYZ(i, pt.x + v.x, pt.y + v.y, pt.z + v.z)
    }
    geos.push(tube)
    if (lvl >= depth) {
      tips.push(end)
      return
    }
    const nd = end.clone().sub(mid).normalize()
    const kids = 1 + (rnd() < 0.6 ? 1 : 0)
    for (let k = 0; k < kids; k++) {
      const q = new THREE.Quaternion().setFromAxisAngle(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), 0.6 + rnd() * 0.8)
      grow(end, nd.clone().applyQuaternion(q).normalize(), len * (0.6 + rnd() * 0.25), r * 0.62, lvl + 1)
    }
  }
  for (const o of roots) grow(o.p, o.d.clone().normalize(), o.len, o.r, 0)
  return { geo: mergeGeos(geos), tips }
}

const FLAME = new THREE.Color('#ffb25c').multiplyScalar(4500)

/** Свічки: стовпчики різної висоти з полум'ям. */
function Candles({ spots }: { spots: { p: THREE.Vector3; h: number }[] }) {
  const data = useMemo(() => {
    const body = spots.map((c) => m4(c.p.clone().add(V(0, c.h / 2, 0)), undefined, V(1, c.h, 1)))
    const flame = spots.map((c) => m4(c.p.clone().add(V(0, c.h + 0.022, 0)), undefined, V(0.6, 1.6, 0.6)))
    return { body, flame }
  }, [spots])
  const geos = useMemo(() => ({ body: new THREE.CylinderGeometry(0.018, 0.02, 1, 10), flame: new THREE.SphereGeometry(0.011, 8, 6) }), [])
  const mats = useMemo(() => ({ body: new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.6, emissive: '#3a2410', emissiveIntensity: 1 }), flame: new THREE.MeshBasicMaterial({ color: FLAME, toneMapped: false }) }), [])
  useDispose(useMemo(() => [geos.body, geos.flame, mats.body, mats.flame], [geos, mats]))
  return (
    <>
      <Instances geo={geos.body} mat={mats.body} items={data.body} castShadow />
      <Instances geo={geos.flame} mat={mats.flame} items={data.flame} />
    </>
  )
}

/** Стрілчаста арка (рівностороння): контур від лівої п'яти до правої. */
function pointedShape(r: number) {
  const s = new THREE.Shape()
  s.moveTo(-r, 0)
  s.absarc(r, 0, 2 * r, Math.PI, (2 * Math.PI) / 3, true)
  s.absarc(-r, 0, 2 * r, Math.PI / 3, 0, true)
  s.lineTo(-r, 0)
  return s
}

/** Стрілчаста фрамуга над вікном з ажурними імпостами. */
function PointedTop({ st, w }: { st: Studio; w: StudioWindow }) {
  const o = openingPlace(st, w)
  const R = w.width / 2
  const glass = useMemo(() => skyColor(st), [st])
  const geo = useMemo(() => new THREE.ShapeGeometry(pointedShape(R), 24), [R])
  const frame = useMemo(() => {
    const pts = pointedShape(R).getPoints(40).map((p) => V(p.x, p.y, 0))
    const parts: THREE.BufferGeometry[] = [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.035, 6, true)]
    // ажур: коло і вертикальний імпост
    const ring = new THREE.TorusGeometry(R * 0.42, 0.025, 6, 32)
    ring.translate(0, R * 0.8, 0)
    parts.push(ring)
    const bar = new THREE.BoxGeometry(0.04, R * 1.7, 0.04)
    bar.translate(0, R * 0.85, 0)
    parts.push(bar)
    return mergeGeos(parts)
  }, [R])
  useDispose(useMemo(() => [geo, frame], [geo, frame]))
  return (
    <group position={[o.c[0] + o.inward[0] * 0.012, w.sill + w.height, o.c[1] + o.inward[1] * 0.012]} rotation-y={Math.atan2(o.inward[0], o.inward[1])}>
      <mesh geometry={geo}>
        <meshBasicMaterial color={glass} toneMapped={false} />
      </mesh>
      <mesh geometry={frame} position-z={0.015}>
        <meshStandardMaterial color="#2a2826" roughness={0.8} />
      </mesh>
    </group>
  )
}

// ───────────────────────── 9. готична сцена з підвісним ліжком

function Gothic({ st, zb }: { st: Studio; zb: number }) {
  const W = st.roomWidth
  const H = st.roomHeight
  const bx = 0.6
  const by = 0.8
  const bz = zb + 1.8
  const data = useMemo(() => {
    const rnd = rng(66)
    // чорна глянцева плівка на стінах
    const film: THREE.BufferGeometry[] = []
    for (let x = -W / 2 + 0.6; x < W / 2; x += 1.1) film.push(hangingCloth({ x, z: zb + 0.12, top: H, width: 1.25, run: 0.3, yaw: 0, folds: 2.5, amp: 0.12, seed: Math.round(x * 31) + 100 }))
    for (const sx of [-1, 1])
      for (let z = zb + 0.8; z < zb + st.roomDepth - 1; z += 1.2) film.push(hangingCloth({ x: sx * (W / 2 - 0.12), z, top: H, width: 1.3, run: 0.25, yaw: -sx * (Math.PI / 2), folds: 2.5, amp: 0.1, seed: Math.round(z * 17) + sx * 5 }))
    // тюль клаптями зі стелі
    const tulle: THREE.BufferGeometry[] = []
    for (const [x, z, run] of [
      [-2.6, zb + 2.0, 0.6],
      [-1.6, zb + 3.4, 0.4],
      [2.4, zb + 1.6, 0.8],
      [2.9, zb + 3.2, 0.5],
      [-0.4, zb + 1.0, 0.3],
    ] as const)
      tulle.push(hangingCloth({ x, z, top: H, width: 0.9 + rnd() * 0.4, run, yaw: (rnd() - 0.5) * 1.2, folds: 3, amp: 0.09, seed: Math.round(x * 13 + z), spread: 0.4 }))
    tulle.push(swag([-3, H - 0.05, zb + 1.2], [1.2, H - 0.05, zb + 0.9], 1.1, 0.4, 3, 0.08, 9))
    // гілки навколо ліжка і по підлозі
    const roots = [] as { p: THREE.Vector3; d: THREE.Vector3; len: number; r: number }[]
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2
      if (Math.sin(a) > 0.5) continue // спереду — прохід до ліжка
      roots.push({ p: V(bx + Math.cos(a) * 1.25, 0, bz + Math.sin(a) * 0.8), d: V(Math.cos(a) * 0.9, 0.6 + rnd() * 0.5, Math.sin(a) * 0.6), len: 0.6 + rnd() * 0.5, r: 0.07 })
    }
    for (let i = 0; i < 5; i++) roots.push({ p: V(bx - 1.8 + rnd() * 3.6, 0.03, bz + 0.9 + rnd() * 0.8), d: V(rnd() - 0.5, 0.12, rnd() * 0.6), len: 0.7 + rnd() * 0.5, r: 0.045 })
    // «дерево»-канделябр ліворуч
    roots.push({ p: V(bx - 2.0, 0, bz - 0.2), d: V(0.1, 1, 0.05), len: 1.2, r: 0.07 })
    const br = branches(roots, 7, 3)
    // свічки: на кінчиках гілок, купками на підлозі
    const spots: { p: THREE.Vector3; h: number }[] = []
    br.tips.forEach((t, i) => {
      if (i % 2 === 0 && t.y > 0.3) spots.push({ p: t.clone(), h: 0.06 + rnd() * 0.08 })
    })
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2
      const r = 1.2 + rnd() * 1.6
      spots.push({ p: V(bx + Math.cos(a) * r * 1.3, 0, bz + 0.4 + Math.abs(Math.sin(a)) * r * 0.9), h: 0.06 + rnd() * 0.22 })
    }
    return { film: mergeGeos(film), tulle: mergeGeos(tulle), branch: br.geo, spots }
  }, [W, H, zb, st.roomDepth, bz])
  const bed = useMemo(() => {
    // кована спинка: вертикальні прути, верхня дуга, завитки
    const parts: THREE.BufferGeometry[] = []
    const rod = (a: THREE.Vector3, b: THREE.Vector3, r = 0.012) => {
      const d = b.clone().sub(a)
      const g = new THREE.CylinderGeometry(r, r, d.length(), 6)
      g.applyQuaternion(qAlong(d))
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
      parts.push(g)
    }
    const L = 1.95
    const Wd = 0.95
    for (const sx of [-1, 1]) {
      const x = (sx * L) / 2
      const hgt = sx < 0 ? 1.0 : 0.7
      for (const sz of [-1, 1]) rod(V(x, -0.35, (sz * Wd) / 2), V(x, hgt, (sz * Wd) / 2), 0.02)
      for (let k = 1; k < 8; k++) {
        const z = -Wd / 2 + (k / 8) * Wd
        rod(V(x, 0.05, z), V(x, hgt * (0.75 + 0.2 * Math.sin((k / 8) * Math.PI)), z), 0.008)
      }
      const arc = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => V(x, hgt * (0.8 + 0.2 * Math.sin((i / 8) * Math.PI)), -Wd / 2 + (i / 8) * Wd)))
      parts.push(new THREE.TubeGeometry(arc, 24, 0.014, 6))
      for (const z of [-0.25, 0, 0.25]) {
        const t = new THREE.TorusGeometry(0.08, 0.007, 5, 20)
        t.rotateY(Math.PI / 2)
        t.translate(x, hgt * 0.55, z)
        parts.push(t)
      }
      rod(V(x, 0.05, -Wd / 2), V(x, 0.05, Wd / 2))
    }
    for (const sz of [-1, 1]) rod(V(-L / 2, 0.05, (sz * Wd) / 2), V(L / 2, 0.05, (sz * Wd) / 2), 0.016)
    return mergeGeos(parts)
  }, [])
  const links = useMemo(() => {
    const items: THREE.Matrix4[] = []
    for (const [dx, dz] of [
      [-0.95, -0.47],
      [-0.95, 0.47],
      [0.95, -0.47],
      [0.95, 0.47],
    ]) {
      const p = V(bx + dx, by + 0.1, bz + dz)
      const q = V(bx + dx * 1.1, H, bz + dz * 1.2)
      const d = q.clone().sub(p)
      const n = Math.round(d.length() / 0.05)
      for (let i = 0; i < n; i++) items.push(m4(p.clone().addScaledVector(d, (i + 0.5) / n), qAlong(d).multiply(qEuler(0, (i % 2) * (Math.PI / 2), 0))))
    }
    return items
  }, [H, bz])
  const link = useMemo(() => {
    const g = new THREE.TorusGeometry(0.02, 0.006, 6, 12)
    g.scale(1, 1.6, 1)
    g.rotateY(Math.PI / 2)
    return g
  }, [])
  const mats = useMemo(
    () => ({
      film: new THREE.MeshPhysicalMaterial({ color: '#08080a', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide }),
      tulle: sheerMat('#cfcfcf', 0.3),
      branch: new THREE.MeshStandardMaterial({ color: '#141210', roughness: 0.85 }),
      iron: new THREE.MeshStandardMaterial({ color: '#2b2a28', roughness: 0.5, metalness: 0.7 }),
      chain: new THREE.MeshStandardMaterial({ color: '#b9bcc0', roughness: 0.3, metalness: 1 }),
      bedding: new THREE.MeshStandardMaterial({ color: '#0d0d0e', roughness: 0.8 }),
      mirror: new THREE.MeshStandardMaterial({ color: '#c8cacc', roughness: 0.04, metalness: 1 }),
      rim: new THREE.MeshStandardMaterial({ color: '#8a857c', roughness: 0.5, metalness: 0.4 }),
    }),
    [],
  )
  useDispose(useMemo(() => [data.film, data.tulle, data.branch, bed, link, ...Object.values(mats)], [data, bed, link, mats]))
  return (
    <group>
      <mesh geometry={data.film} material={mats.film} receiveShadow />
      <mesh geometry={data.tulle} material={mats.tulle} />
      <mesh geometry={data.branch} material={mats.branch} castShadow receiveShadow />
      {/* підвісне ліжко */}
      <group position={[bx, by, bz]} rotation-z={0.05}>
        <mesh geometry={bed} material={mats.iron} castShadow />
        <mesh position-y={0.12} material={mats.bedding} castShadow receiveShadow>
          <boxGeometry args={[1.9, 0.14, 0.92]} />
        </mesh>
        <mesh position={[-0.7, 0.24, 0]} scale={[0.22, 0.08, 0.38]} material={mats.bedding} castShadow>
          <sphereGeometry args={[1, 16, 10]} />
        </mesh>
      </group>
      <Instances geo={link} mat={mats.chain} items={links} />
      {/* овальне дзеркало на підлозі */}
      <group position={[bx - 0.4, 0.012, bz + 1.7]} rotation-x={-Math.PI / 2} scale={[1, 0.62, 1]}>
        <mesh material={mats.mirror}>
          <circleGeometry args={[0.42, 40]} />
        </mesh>
        <mesh material={mats.rim}>
          <torusGeometry args={[0.44, 0.035, 8, 48]} />
        </mesh>
      </group>
      <Candles spots={data.spots} />
      <pointLight position={[bx, 0.35, bz + 1.6]} color="#ffae5a" intensity={14} decay={2} />
      <pointLight position={[bx - 1.9, 1.4, bz]} color="#ffae5a" intensity={8} decay={2} />
    </group>
  )
}

// ───────────────────────── 10. кам'яна готична зала

function GothicHall({ st, zb }: { st: Studio; zb: number }) {
  const W = st.roomWidth
  const H = st.roomHeight
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const colX = W / 2 - 1.6
    const zs = [zb + 1.6, zb + 4.2, zb + 6.8]
    for (const sx of [-1, 1])
      for (const z of zs) {
        // пучкова колона: центральний стовп + 4 тонші, база й капітель
        const c = new THREE.CylinderGeometry(0.28, 0.3, H - 2.2, 16)
        c.translate(sx * colX, (H - 2.2) / 2, z)
        parts.push(c)
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + Math.PI / 4
          const t = new THREE.CylinderGeometry(0.09, 0.09, H - 2.2, 8)
          t.translate(sx * colX + Math.cos(a) * 0.3, (H - 2.2) / 2, z + Math.sin(a) * 0.3)
          parts.push(t)
        }
        const base = new THREE.BoxGeometry(0.95, 0.35, 0.95)
        base.translate(sx * colX, 0.175, z)
        parts.push(base)
        const cap = new THREE.CylinderGeometry(0.5, 0.36, 0.3, 16)
        cap.translate(sx * colX, H - 2.2 + 0.15, z)
        parts.push(cap)
      }
    // стрілчасті арки між колонами (вздовж зали) і через залу
    const archBand = (r: number, y: number, x: number, z: number, along: 'x' | 'z', maxH = 99) => {
      const outer = new THREE.Shape(pointedShape(r + 0.05).getPoints(40))
      outer.holes.push(new THREE.Path(pointedShape(r - 0.25).getPoints(40).map((p) => new THREE.Vector2(p.x, p.y + 0.001))))
      const g = new THREE.ExtrudeGeometry(outer, { depth: 0.5, bevelEnabled: false, curveSegments: 24 })
      g.translate(0, 0, -0.25)
      // нижчий за рівносторонній — щоб вершина не вийшла за стелю
      const k = Math.min(1, maxH / (r * Math.sqrt(3)))
      g.scale(1, k, 1)
      if (along === 'z') g.rotateY(Math.PI / 2)
      g.translate(x, y, z)
      parts.push(g)
    }
    for (const sx of [-1, 1]) for (let i = 0; i < zs.length - 1; i++) archBand((zs[i + 1] - zs[i]) / 2 - 0.2, H - 1.9, sx * colX, (zs[i] + zs[i + 1]) / 2, 'z', 1.75)
    for (const z of zs) archBand(colX - 0.2, H - 1.9, 0, z, 'x', 1.75)
    return mergeGeos(parts)
  }, [W, H, zb])
  const stone = useMemo(() => {
    const t = concreteTexture().clone()
    t.repeat.set(2, 3)
    t.needsUpdate = true
    return new THREE.MeshStandardMaterial({ color: '#8c867c', map: t, roughness: 0.92 })
  }, [])
  useDispose(useMemo(() => [geo, stone, stone.map!], [geo, stone]))
  // ковані канделябри з п'ятьма свічками
  const stands = useMemo(() => {
    const out: { x: number; z: number }[] = [
      { x: -2.2, z: zb + 3.2 },
      { x: 2.2, z: zb + 3.2 },
      { x: -1.4, z: zb + 5.6 },
      { x: 1.4, z: zb + 5.6 },
    ]
    const spots: { p: THREE.Vector3; h: number }[] = []
    for (const s of out) for (let k = 0; k < 5; k++) spots.push({ p: V(s.x + (k - 2) * 0.12, 1.75 - Math.abs(k - 2) * 0.06, s.z), h: 0.18 })
    const rnd = rng(4)
    for (let i = 0; i < 40; i++) spots.push({ p: V((rnd() - 0.5) * 5, 0, zb + 0.6 + rnd() * 1.4), h: 0.08 + rnd() * 0.3 })
    return { out, spots }
  }, [zb])
  return (
    <group>
      <PlasterWalls st={st} zb={zb} hex="#6e695f" />
      <mesh geometry={geo} material={stone} castShadow receiveShadow />
      {(st.windows ?? []).map((w, i) => (w.kind === 'door' ? null : <PointedTop key={i} st={st} w={w} />))}
      {stands.out.map((s, i) => (
        <group key={i} position={[s.x, 0, s.z]}>
          <mesh position-y={0.85} material={darkMetal} castShadow>
            <cylinderGeometry args={[0.02, 0.03, 1.7, 8]} />
          </mesh>
          <mesh position-y={0.03} material={darkMetal}>
            <cylinderGeometry args={[0.18, 0.22, 0.06, 12]} />
          </mesh>
          <mesh position-y={1.72} rotation-z={Math.PI / 2} material={darkMetal}>
            <cylinderGeometry args={[0.012, 0.012, 0.52, 6]} />
          </mesh>
        </group>
      ))}
      <Candles spots={stands.spots} />
      <pointLight position={[0, 1.9, zb + 4.4]} color="#ffae5a" intensity={20} decay={2} />
    </group>
  )
}

// ───────────────────────── 11. старе кладовище (надворі)

function Cemetery() {
  const data = useMemo(() => {
    const rnd = rng(13)
    const stone: THREE.BufferGeometry[] = []
    const dark: THREE.BufferGeometry[] = []
    const box = (arr: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) => {
      const g = new THREE.BoxGeometry(w, h, d)
      g.rotateY(ry)
      g.translate(x, y, z)
      arr.push(g)
    }
    // хрести на постаментах
    const cross = (x: number, z: number, s: number, ry: number) => {
      box(stone, 0.9 * s, 0.7 * s, 0.6 * s, x, 0.35 * s, z, ry)
      box(stone, 0.6 * s, 0.25 * s, 0.42 * s, x, 0.82 * s, z, ry)
      box(stone, 0.2 * s, 1.9 * s, 0.2 * s, x, 0.95 * s + 0.95 * s, z, ry)
      box(stone, 0.95 * s, 0.18 * s, 0.2 * s, x, 2.35 * s, z, ry)
    }
    cross(-3.2, -4.2, 1.1, 0.05)
    cross(-1.0, -5.6, 1.25, -0.04)
    cross(2.6, -4.6, 1.15, 0.08)
    cross(-5.2, -3.0, 0.9, 0.12)
    cross(0.9, -7.5, 1.0, 0)
    // низькі кам'яні огорожі родинних ділянок
    box(stone, 3.2, 0.55, 0.3, -2.4, 0.275, -3.4)
    box(stone, 2.8, 0.55, 0.3, 2.9, 0.275, -3.8)
    box(stone, 0.3, 0.55, 1.6, 4.3, 0.275, -4.6)
    // плита, на якій можна сидіти
    box(stone, 1.05, 0.42, 2.1, 0.9, 0.21, -1.4, 0.04)
    box(stone, 0.5, 0.02, 0.16, 0.85, 0.43, -1.5, 0.04)
    box(stone, 0.16, 0.02, 0.8, 0.85, 0.43, -1.5, 0.04)
    // темні гранітні надгробки з заокругленим верхом
    const slab = (x: number, z: number, w: number, h: number, ry: number, tilt: number) => {
      const sh = new THREE.Shape()
      sh.moveTo(-w / 2, 0)
      sh.lineTo(-w / 2, h - w / 2)
      sh.absarc(0, h - w / 2, w / 2, Math.PI, 0, true)
      sh.lineTo(w / 2, 0)
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 16 })
      g.translate(0, 0, -0.07)
      g.rotateX(tilt)
      g.rotateY(ry)
      g.translate(x, 0, z)
      dark.push(g)
    }
    slab(2.1, -1.9, 0.75, 1.05, -0.3, -0.04)
    slab(-2.3, -2.0, 0.6, 0.9, 0.25, 0.05)
    slab(3.4, -2.6, 0.55, 0.8, -0.2, 0.08)
    slab(-4.0, -1.6, 0.7, 1.1, 0.4, -0.06)
    box(dark, 0.9, 0.08, 1.4, 3.0, 0.04, -1.2, -0.2)
    // склеп на задньому плані
    box(stone, 3.0, 2.6, 2.4, 4.6, 1.3, -9.5, -0.2)
    box(stone, 3.3, 0.25, 2.7, 4.6, 2.72, -9.5, -0.2)
    box(dark, 0.9, 1.8, 0.05, 4.4, 0.9, -8.28, -0.2)
    // папороть і плющ
    const leaf: THREE.Matrix4[] = []
    const leafC: THREE.Color[] = []
    const fern = (x: number, z: number, s: number) => {
      const fr = 7 + Math.floor(rnd() * 4)
      for (let f = 0; f < fr; f++) {
        const a = (f / fr) * Math.PI * 2 + rnd() * 0.4
        const len = (0.6 + rnd() * 0.4) * s
        const lift = 0.7 + rnd() * 0.4
        for (let k = 1; k < 16; k++) {
          const t = k / 16
          const r = t * len
          const p = V(x + Math.cos(a) * r, Math.sin(t * Math.PI * 0.8) * lift * len * 0.7 + 0.02, z + Math.sin(a) * r)
          const size = (1 - t * 0.8) * s
          for (const side of [-1, 1]) {
            const sa = a + side * 1.3
            leaf.push(m4(p.clone().add(V(Math.cos(sa) * 0.05 * size, 0, Math.sin(sa) * 0.05 * size)), qEuler(-1.2 + t, -sa + Math.PI / 2, 0), V(size, size, size)))
            leafC.push(new THREE.Color(GREEN[Math.floor(rnd() * GREEN.length)]).multiplyScalar(0.9 + rnd() * 0.4))
          }
        }
      }
    }
    for (const [x, z, s] of [
      [-1.6, -1.8, 1.2],
      [-2.9, -1.0, 1.0],
      [-0.6, -3.0, 0.9],
      [1.8, -3.0, 1.1],
      [3.8, -3.6, 1.0],
      [-4.4, -2.6, 1.2],
      [-3.6, -4.9, 1.1],
      [0.2, -4.4, 1.0],
      [3.3, -5.4, 1.2],
      [-1.8, -6.2, 1.0],
    ] as const)
      fern(x, z, s)
    for (let i = 0; i < 2400; i++) {
      const x = (rnd() - 0.5) * 11
      const z = -0.6 - rnd() * 8
      if (Math.abs(x - 0.9) < 0.6 && Math.abs(z + 1.4) < 1.1) continue
      leaf.push(m4(V(x, 0.02 + rnd() * 0.08, z), qEuler(-Math.PI / 2 + (rnd() - 0.5) * 0.8, rnd() * 6, 0), V(0.9, 0.9, 0.9)))
      leafC.push(new THREE.Color(GREEN[Math.floor(rnd() * GREEN.length)]).multiplyScalar(0.5 + rnd() * 0.4))
    }
    return { stone: mergeGeos(stone), dark: mergeGeos(dark), leaf, leafC }
  }, [])
  const geos = useMemo(() => {
    const l = new THREE.CircleGeometry(0.035, 6)
    l.scale(0.55, 1.4, 1)
    return { leaf: l }
  }, [])
  const mats = useMemo(() => {
    const t = concreteTexture().clone()
    t.repeat.set(1.5, 1.5)
    t.needsUpdate = true
    return {
      stone: new THREE.MeshStandardMaterial({ color: '#9a978f', map: t, roughness: 0.95 }),
      dark: new THREE.MeshStandardMaterial({ color: '#1c1d1f', roughness: 0.35, metalness: 0.1 }),
      leaf: new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }),
    }
  }, [])
  useDispose(useMemo(() => [data.stone, data.dark, geos.leaf, mats.stone, mats.dark, mats.leaf, mats.stone.map!], [data, geos, mats]))
  return (
    <group>
      <mesh geometry={data.stone} material={mats.stone} castShadow receiveShadow />
      <mesh geometry={data.dark} material={mats.dark} castShadow receiveShadow />
      <Instances geo={geos.leaf} mat={mats.leaf} items={data.leaf} colors={data.leafC} castShadow />
    </group>
  )
}

export function LocationSet() {
  const st = useScene((s) => s.studio)
  if (st.outdoor) return st.set === 'cemetery' ? <Cemetery /> : null
  if (!st.set || st.cyc !== false || (st.plan?.length ?? 0) >= 3) return null
  const zb = roomCenterZ(st) - st.roomDepth / 2
  switch (st.set) {
    case 'lab':
      return <Lab st={st} zb={zb} />
    case 'skylight':
      return <Skylight st={st} zb={zb} />
    case 'hoop':
      return <Hoop zb={zb} />
    case 'rain':
      return <Rain st={st} zb={zb} />
    case 'parlor':
      return <Parlor st={st} zb={zb} />
    case 'overgrown':
      return <Overgrown st={st} zb={zb} />
    case 'classic':
      return <Classic st={st} zb={zb} />
    case 'tulle':
      return <Tulle st={st} zb={zb} />
    case 'gothic':
      return <Gothic st={st} zb={zb} />
    case 'gothic-hall':
      return <GothicHall st={st} zb={zb} />
    default:
      return null
  }
}
