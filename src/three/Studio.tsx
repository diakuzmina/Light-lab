import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { MeshReflectorMaterial } from '@react-three/drei'
import { useScene } from '../store/scene'
import { computeBounce } from '../lib/bounce'
import { buildCycGeometry } from './cycGeometry'
import { concreteTexture, parquetTexture, woodTexture } from './textures'
import { LocationSet } from './sets'

import { CYC_Z_BACK, openingPlace, roomCenterZ, wallSeg } from '../lib/room'
import { kelvinToLinearRGB } from '../lib/color'
import { windowOpenShare, type StudioWindow } from '../store/scene'
import { Outdoor } from './Outdoor'
import { FeatureWall } from './featureWall'
export { CYC_Z_BACK }

function FloorSurface() {
  const floor = useScene((s) => s.studio.floor)
  const roomW = useScene((s) => s.studio.roomWidth)
  const roomD = useScene((s) => s.studio.roomDepth)
  const cycColor = useScene((s) => s.studio.cycColor)
  const cycOn = useScene((s) => s.studio.cyc !== false)

  const hasPlan = useScene((s) => (s.studio.plan?.length ?? 0) >= 3)
  const concrete = useMemo(() => {
    const t = concreteTexture().clone()
    if (hasPlan) t.repeat.set(1, 1)
    else t.repeat.set(roomW / 4, roomD / 4)
    t.needsUpdate = true
    return t
  }, [roomW, roomD, hasPlan])
  const wood = useMemo(() => {
    const t = woodTexture().clone()
    if (hasPlan) t.repeat.set(4 / 3, 4 / 3)
    else t.repeat.set(roomW / 3, roomD / 3)
    t.needsUpdate = true
    return t
  }, [roomW, roomD, hasPlan])

  const parquet = useMemo(() => {
    const t = parquetTexture().clone()
    if (hasPlan) t.repeat.set(1, 1)
    else t.repeat.set(roomW, roomD)
    t.needsUpdate = true
    return t
  }, [roomW, roomD, hasPlan])
  const plan = useScene((s) => s.studio.plan)
  const zCenter = roomCenterZ({ roomDepth: roomD, cyc: cycOn, plan })
  const shapeGeo = useMemo(() => {
    if (!plan || plan.length < 3) return null
    // ShapeGeometry лежить у площині XY; після повороту −90° навколо X: y → −z
    const g = new THREE.ShapeGeometry(new THREE.Shape(plan.map(([x, z]) => new THREE.Vector2(x, -z))))
    // UV тут у метрах: плитка текстури 4 × 4 м, як у прямокутної підлоги
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4)
    return g
  }, [plan])
  useEffect(() => () => shapeGeo?.dispose(), [shapeGeo])
  return (
    <mesh rotation-x={-Math.PI / 2} position={shapeGeo ? [0, 0, 0] : [0, 0, zCenter]} receiveShadow geometry={shapeGeo ?? undefined}>
      {!shapeGeo && <planeGeometry args={[roomW, roomD]} />}
      {floor === 'gloss' ? (
        <MeshReflectorMaterial
          color="#050505"
          roughness={0.15}
          metalness={0.2}
          mirror={0.85}
          resolution={1024}
          blur={[200, 80]}
          mixBlur={0.6}
          mixStrength={2.2}
          depthScale={0}
        />
      ) : floor === 'parquet' ? (
        <meshStandardMaterial map={parquet} roughness={0.45} />
      ) : floor === 'wood' ? (
        <meshStandardMaterial map={wood} roughness={0.6} />
      ) : floor === 'concrete' ? (
        <meshStandardMaterial map={concrete} roughness={0.85} />
      ) : (
        <meshStandardMaterial color={cycColor} roughness={0.95} />
      )}
    </mesh>
  )
}

function Cyclorama() {
  const st = useScene((s) => s.studio)
  const geom = useMemo(
    () =>
      buildCycGeometry({
        shape: st.cycShape,
        width: st.cycWidth,
        depth: st.cycDepth,
        height: st.cycHeight,
        radius: st.cycRadius,
        zBack: CYC_Z_BACK,
        // Плоску частину дає підлога приміщення (той самий колір у режимі «біла цикло»),
        // окрема площина циклорами давала б z-fighting.
        withFloor: false,
      }),
    [st.cycShape, st.cycWidth, st.cycDepth, st.cycHeight, st.cycRadius],
  )
  useEffect(() => () => geom.dispose(), [geom])
  const select = useScene((s) => s.select)
  return (
    <mesh
      geometry={geom}
      receiveShadow
      onClick={(e) => {
        e.stopPropagation()
        select({ type: 'studio' })
      }}
    >
      {/* Матова фарба циклорами: майже ламбертівська поверхня */}
      <meshStandardMaterial color={st.cycColor} roughness={0.95} metalness={0} />
    </mesh>
  )
}

function Room() {
  const st = useScene((s) => s.studio)
  const zCenter = roomCenterZ(st)
  // Грані BoxGeometry: +x, −x, +y (стеля), −y (підлога — не малюємо, її дає FloorSurface), +z, −z
  const materials = useMemo(() => {
    const wall = new THREE.MeshStandardMaterial({ color: st.wallColor, roughness: 0.9, side: THREE.BackSide })
    const ceil = new THREE.MeshStandardMaterial({ color: st.ceilingColor, roughness: 0.95, side: THREE.BackSide })
    const none = new THREE.MeshBasicMaterial({ visible: false })
    return [wall, wall, ceil, none, wall, wall]
  }, [st.wallColor, st.ceilingColor])
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  if (st.plan && st.plan.length >= 3) return <PlanRoom />
  return (
    <mesh position={[0, st.roomHeight / 2, zCenter]} material={materials} userData={{ room: true }}>
      {/* BackSide — зовні камера бачить приміщення як «ляльковий будиночок» */}
      <boxGeometry args={[st.roomWidth, st.roomHeight, st.roomDepth]} />
    </mesh>
  )
}

/** Кімната довільної форми: окрема стіна на кожен відрізок плану (дивиться всередину) і стеля за контуром. */
function PlanRoom() {
  const st = useScene((s) => s.studio)
  const poly = st.plan!
  const H = st.roomHeight
  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: st.wallColor, roughness: 0.9 }), [st.wallColor])
  const ceilMat = useMemo(() => new THREE.MeshStandardMaterial({ color: st.ceilingColor, roughness: 0.95 }), [st.ceilingColor])
  useEffect(() => () => (wallMat.dispose(), ceilMat.dispose()), [wallMat, ceilMat])
  const ceilGeo = useMemo(() => new THREE.ShapeGeometry(new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, z)))), [poly])
  useEffect(() => () => ceilGeo.dispose(), [ceilGeo])
  const walls = poly.map((_, i) => wallSeg(poly, i))
  return (
    <group>
      {walls.map((w, i) => (
        <mesh key={i} position={[(w.a[0] + w.b[0]) / 2, H / 2, (w.a[1] + w.b[1]) / 2]} rotation-y={Math.atan2(w.inward[0], w.inward[1])} material={wallMat} userData={{ room: true }} receiveShadow>
          <planeGeometry args={[w.len, H]} />
        </mesh>
      ))}
      {/* стеля дивиться вниз */}
      <mesh geometry={ceilGeo} position-y={H} rotation-x={Math.PI / 2} material={ceilMat} userData={{ room: true }} />
    </group>
  )
}

/**
 * Навколишнє світло. Ambient у three.js у фізичному режимі — це освітленість (лк).
 * Відтінок береться з кольорів стін/стелі, бо саме вони відбивають розсіяне світло.
 */
function Ambient() {
  // чорні панелі поруч із моделлю «зʼїдають» частину розсіяного світла
  // закриті блекаутом вікна прибирають і денне розсіяне світло кімнати
  const lux = useScene((s) => {
    const open = windowOpenShare(s.studio.windows)
    return s.studio.ambientLux * computeBounce(s).ambientFactor * (open === null ? 1 : 0.08 + 0.92 * open)
  })
  const wall = useScene((s) => s.studio.wallColor)
  const ceil = useScene((s) => s.studio.ceilingColor)
  const sky = useMemo(() => new THREE.Color(ceil).lerp(new THREE.Color('#ffffff'), 0.65), [ceil])
  const ground = useMemo(() => new THREE.Color(wall).lerp(new THREE.Color('#ffffff'), 0.4), [wall])
  return <hemisphereLight args={[sky, ground, lux]} />
}

/** Вікно: світна «шибка» з рамою на стіні + прямокутне джерело денного світла всередину кімнати. */
function Window({ w, idx }: { w: StudioWindow; idx: number }) {
  const st = useScene((s) => s.studio)
  const L = st.daylight ?? 3000
  const K = st.daylightK ?? 6000
  const y = w.sill + w.height / 2
  // позиція на стіні й поворот, щоб площина дивилась у кімнату (+z локально → у кімнату)
  const o = openingPlace(st, w)
  const place = { p: [o.c[0] + o.inward[0] * 0.01, y, o.c[1] + o.inward[1] * 0.01] as [number, number, number], ry: Math.atan2(o.inward[0], o.inward[1]) }
  const sky = useMemo(() => {
    const [r, g, b] = kelvinToLinearRGB(K)
    const m = Math.max(r, g, b)
    return new THREE.Color(r / m, g / m, b / m)
  }, [K])
  const glass = useMemo(() => sky.clone().multiplyScalar(L), [sky, L])
  const bar = 0.05
  // штори сходяться від країв до центру: відкрита щілина посередині
  const closed = Math.min(1, Math.max(0, w.blackout ?? 0))
  const openW = w.width * (1 - closed)
  const gapX = 0
  return (
    <group position={place.p} rotation-y={place.ry}>
      <mesh userData={{ window: idx }}>
        <planeGeometry args={[w.width, w.height]} />
        <meshBasicMaterial color={glass} toneMapped={false} />
      </mesh>
      {/* рама й імпости */}
      {[
        [0, w.height / 2, w.width + bar, bar],
        [0, -w.height / 2, w.width + bar, bar],
        [-w.width / 2, 0, bar, w.height],
        [w.width / 2, 0, bar, w.height],
        [0, 0, bar * 0.6, w.height],
        [0, w.height * 0.18, w.width, bar * 0.6],
      ].map(([x, yy, ww, hh], i) => (
        <mesh key={i} position={[x, yy, 0.01]}>
          <boxGeometry args={[ww, hh, 0.04]} />
          <meshStandardMaterial color="#e9e6df" roughness={0.6} />
        </mesh>
      ))}
      {openW > 0.01 && (
        <rectAreaLight position={[gapX, 0, 0.02]} rotation-y={Math.PI} width={openW} height={w.height} color={sky} intensity={L} userData={{ shotIntensity: L }} />
      )}
      {closed > 0 || w.blackout !== undefined ? <Blackout w={w.width} h={w.height} closed={closed} /> : null}
    </group>
  )
}

const blackoutMat = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.95, side: THREE.DoubleSide })

/** Блекаут-штори на карнизі: дві половини з м'якими складками; closed — частка закритої ширини. */
function Blackout({ w, h, closed }: { w: number; h: number; closed: number }) {
  const H = h + 0.35
  const half = (w / 2) * closed + 0.12 // штора трохи заходить за край прорізу
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, H, 40, 1)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5
      pos.setZ(i, 0.035 * Math.sin(u * Math.PI * 2 * 7) * (0.6 + 0.4 * (1 - closed)))
    }
    g.computeVertexNormals()
    return g
  }, [H, closed])
  useEffect(() => () => geo.dispose(), [geo])
  const zc = 0.12
  const y = 0.12
  return (
    <group>
      {[-1, 1].map((sx) => (
        <mesh
          key={sx}
          geometry={geo}
          material={blackoutMat}
          position={[sx * (w / 2 + 0.12 - half / 2), y, zc]}
          scale-x={half}
          castShadow
          receiveShadow
        />
      ))}
      <mesh position={[0, h / 2 + 0.3, zc]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.012, 0.012, w + 0.5, 8]} />
        <meshStandardMaterial color="#222" metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  )
}

/** Двері: полотно з рамою, світла не дають. */
function Door({ w }: { w: StudioWindow }) {
  const st = useScene((s) => s.studio)
  const o = openingPlace(st, w)
  const y = w.sill + w.height / 2
  const bar = 0.06
  return (
    <group position={[o.c[0] + o.inward[0] * 0.02, y, o.c[1] + o.inward[1] * 0.02]} rotation-y={Math.atan2(o.inward[0], o.inward[1])}>
      <mesh receiveShadow>
        <planeGeometry args={[w.width, w.height]} />
        <meshStandardMaterial color="#6b4f3a" roughness={0.7} />
      </mesh>
      {[
        [0, w.height / 2, w.width + bar * 2, bar],
        [-w.width / 2 - bar / 2, 0, bar, w.height],
        [w.width / 2 + bar / 2, 0, bar, w.height],
      ].map(([x, yy, ww, hh], i) => (
        <mesh key={i} position={[x, yy, 0.015]}>
          <boxGeometry args={[ww, hh, 0.04]} />
          <meshStandardMaterial color="#e9e6df" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[w.width * 0.38, 0, 0.03]}>
        <sphereGeometry args={[0.03, 12, 8]} />
        <meshStandardMaterial color="#c9b37a" metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

function Windows() {
  const windows = useScene((s) => s.studio.windows)
  if (!windows?.length) return null
  return (
    <>
      {windows.map((w, i) => (w.kind === 'door' ? <Door key={i} w={w} /> : <Window key={i} w={w} idx={i} />))}
    </>
  )
}

export function Studio() {
  const cycOn = useScene((s) => s.studio.cyc !== false)
  const outdoor = useScene((s) => !!s.studio.outdoor)
  if (outdoor)
    return (
      <>
        <Outdoor />
        <LocationSet />
      </>
    )
  return (
    <group>
      <Room />
      <FloorSurface />
      {cycOn && <Cyclorama />}
      <FeatureWall />
      <Windows />
      <LocationSet />
      <Ambient />
    </group>
  )
}
