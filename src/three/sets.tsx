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
      <mesh position={[0, H / 2, zb + 0.01]} material={mat} receiveShadow userData={{ room: true }}>
        <planeGeometry args={[W, H]} />
      </mesh>
      <mesh position={[-W / 2 + 0.01, H / 2, zc]} rotation-y={Math.PI / 2} material={side} receiveShadow userData={{ room: true }}>
        <planeGeometry args={[D, H]} />
      </mesh>
      <mesh position={[W / 2 - 0.01, H / 2, zc]} rotation-y={-Math.PI / 2} material={side} receiveShadow userData={{ room: true }}>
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

const DRY = ['#7a4e2b', '#93633a', '#b0804e', '#5e3e22', '#8a5a2e', '#a0623a', '#6b5a33']
const GREEN = ['#2f4a22', '#3d5c2a', '#4b6b2f', '#243a1c', '#5b7a35', '#355a32']

function Overgrown({ st, zb }: { st: Studio; zb: number }) {
  const W = st.roomWidth
  const H = st.roomHeight
  const data = useMemo(() => {
    const rnd = rng(21)
    const leaves: THREE.Matrix4[] = []
    const leafC: THREE.Color[] = []
    const stems: THREE.BufferGeometry[] = []
    // сухі рослини, що звисають зі стелі
    for (let i = 0; i < 46; i++) {
      const x = (rnd() - 0.5) * (W - 3)
      const z = zb + 0.3 + rnd() * 2.6
      const len = 1.2 + rnd() * 2.6
      const sway = (rnd() - 0.5) * 0.5
      const pts = [V(x, H, z), V(x + sway * 0.3, H - len * 0.4, z + 0.05), V(x + sway, H - len, z + rnd() * 0.2)]
      const curve = new THREE.CatmullRomCurve3(pts)
      stems.push(new THREE.TubeGeometry(curve, 12, 0.004, 3))
      // гілочки з сухим листям і суцвіттями: густіше донизу
      const n = Math.round(len * 55)
      const tone = Math.floor(rnd() * DRY.length)
      for (let k = 0; k < n; k++) {
        const t = Math.pow(k / n, 0.8)
        const p = curve.getPoint(t)
        const sp = 0.03 + t * 0.09
        const s = 0.5 + rnd() * 0.8
        leaves.push(m4(p.add(V((rnd() - 0.5) * sp * 2, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * sp * 2)), qEuler(0.6 + rnd() * 1.2, rnd() * 6, (rnd() - 0.5) * 0.8), V(s, s, s)))
        const c = new THREE.Color(DRY[rnd() < 0.7 ? tone : Math.floor(rnd() * DRY.length)])
        leafC.push(c.multiplyScalar(0.7 + rnd() * 0.5))
      }
    }
    // грядка трав і папороті вздовж задньої стіни
    const blades: THREE.Matrix4[] = []
    const bladeC: THREE.Color[] = []
    for (let i = 0; i < 1300; i++) {
      const x = (rnd() - 0.5) * (W - 1)
      const z = zb + 0.15 + Math.pow(rnd(), 1.5) * 1.9
      const h = 0.3 + rnd() * 1.1 * (1 - (z - zb) / 2.4)
      blades.push(m4(V(x, 0, z), qEuler((rnd() - 0.5) * 0.6, rnd() * 6, (rnd() - 0.5) * 0.6), V(1, h, 1)))
      bladeC.push(new THREE.Color(rnd() < 0.25 ? DRY[Math.floor(rnd() * DRY.length)] : GREEN[Math.floor(rnd() * GREEN.length)]))
    }
    // великі листки (монстера) на коротких стеблах
    const big: THREE.Matrix4[] = []
    const bigC: THREE.Color[] = []
    for (let i = 0; i < 34; i++) {
      const x = (rnd() - 0.5) * (W - 2)
      const z = zb + 0.4 + rnd() * 1.6
      const y = 0.2 + rnd() * 0.7
      const s = 0.7 + rnd() * 0.8
      big.push(m4(V(x, y, z), qEuler(-0.6 - rnd() * 0.6, (rnd() - 0.5) * 1.5, (rnd() - 0.5) * 0.6), V(s, s, s)))
      bigC.push(new THREE.Color(GREEN[Math.floor(rnd() * GREEN.length)]))
    }
    // зелень на скляному столі
    const table = { x: 0.8, z: zb + 2.6, w: 2.8, d: 0.6, h: 0.75 }
    for (let i = 0; i < 260; i++) {
      const x = table.x + (rnd() - 0.5) * table.w
      const z = table.z + (rnd() - 0.5) * table.d
      blades.push(m4(V(x, table.h, z), qEuler((rnd() - 0.5) * 1.6, rnd() * 6, (rnd() - 0.5) * 1.6), V(1, 0.25 + rnd() * 0.5, 1)))
      bladeC.push(new THREE.Color(GREEN[Math.floor(rnd() * GREEN.length)]))
    }
    for (let i = 0; i < 10; i++) {
      const s = 0.6 + rnd() * 0.6
      big.push(m4(V(table.x + (rnd() - 0.5) * table.w, table.h + 0.1, table.z + (rnd() - 0.5) * table.d), qEuler(-0.9 - rnd() * 0.5, rnd() * 6, 0), V(s, s, s)))
      bigC.push(new THREE.Color(GREEN[Math.floor(rnd() * GREEN.length)]))
    }
    // мох на стіні
    const moss: THREE.Matrix4[] = []
    const mossC: THREE.Color[] = []
    for (let i = 0; i < 5200; i++) {
      const x = (rnd() - 0.5) * (W - 2)
      const y = Math.pow(rnd(), 0.6) * (H * 0.8)
      const cluster = Math.sin(x * 1.3) + Math.sin(y * 1.7 + 1) + Math.sin(x * 3.1 - y * 2.3) * 0.5 > 0.4
      if (!cluster) continue
      const s = 0.6 + rnd() * 1.0
      moss.push(m4(V(x, y, zb + 0.03), qEuler(0, 0, rnd() * 6), V(s, s, 1)))
      mossC.push(new THREE.Color(GREEN[Math.floor(rnd() * GREEN.length)]).multiplyScalar(0.3 + rnd() * 0.3))
    }
    return { leaves, leafC, stems: mergeGeos(stems), blades, bladeC, big, bigC, moss, mossC, table }
  }, [W, H, zb])
  const geos = useMemo(() => {
    const leaf = new THREE.CircleGeometry(0.022, 6)
    leaf.scale(0.7, 1.6, 1)
    const blade = new THREE.ConeGeometry(0.012, 1, 3, 1)
    blade.translate(0, 0.5, 0)
    const big = new THREE.CircleGeometry(0.16, 12)
    big.scale(1, 1.25, 1)
    const moss = new THREE.CircleGeometry(0.045, 6)
    return { leaf, blade, big, moss }
  }, [])
  const mats = useMemo(
    () => ({
      leaf: new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }),
      stem: new THREE.MeshStandardMaterial({ color: '#4a3622', roughness: 0.9 }),
      glass: new THREE.MeshStandardMaterial({ color: '#cfe0dc', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }),
      cap: new THREE.MeshStandardMaterial({ color: '#a3261b', roughness: 0.55 }),
      stalk: new THREE.MeshStandardMaterial({ color: '#e8dcc6', roughness: 0.8 }),
    }),
    [],
  )
  useDispose(useMemo(() => [data.stems, ...Object.values(geos), ...Object.values(mats)], [data, geos, mats]))
  const t = data.table
  return (
    <group>
      <ArchWindows st={st} />
      <Instances geo={geos.moss} mat={mats.leaf} items={data.moss} colors={data.mossC} />
      <mesh geometry={data.stems} material={mats.stem} />
      <Instances geo={geos.leaf} mat={mats.leaf} items={data.leaves} colors={data.leafC} castShadow />
      <Instances geo={geos.blade} mat={mats.leaf} items={data.blades} colors={data.bladeC} castShadow />
      <Instances geo={geos.big} mat={mats.leaf} items={data.big} colors={data.bigC} castShadow />
      {/* скляний стіл-вітрина */}
      <mesh position={[t.x, t.h / 2, t.z]} material={mats.glass}>
        <boxGeometry args={[t.w, t.h, t.d]} />
      </mesh>
      {/* мухомор */}
      <group position={[-1.1, 0, zb + 2.5]}>
        <mesh position-y={0.24} material={mats.stalk} castShadow>
          <cylinderGeometry args={[0.055, 0.085, 0.48, 16]} />
        </mesh>
        <mesh position-y={0.46} scale={[1, 0.55, 1]} material={mats.cap} castShadow>
          <sphereGeometry args={[0.3, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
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

export function LocationSet() {
  const st = useScene((s) => s.studio)
  if (!st.set || st.outdoor || st.cyc !== false || (st.plan?.length ?? 0) >= 3) return null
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
  }
}
