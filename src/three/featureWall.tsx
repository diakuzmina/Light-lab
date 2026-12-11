/**
 * Оздоблення задньої стіни приміщення: листовий алюміній із розмитим відбиттям,
 * металеві сітки на стійках, фарбована цегла, оксамитова завіса.
 */
import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useScene } from '../store/scene'
import { openingPlace, roomCenterZ } from '../lib/room'
import { brickTex, metalTex } from './setTextures'
import { mergeGeos } from './furniture'

export function FeatureWall() {
  const st = useScene((s) => s.studio)
  const kind = st.backWall
  if (!kind || kind === 'paint' || (st.plan?.length ?? 0) >= 3 || st.cyc !== false) return null
  const z = roomCenterZ(st) - st.roomDepth / 2
  const W = st.roomWidth
  const H = st.roomHeight
  if (kind === 'metal') return <MetalWall W={W} H={H} z={z} />
  if (kind === 'mesh') return <MeshWall W={W} H={H} z={z} />
  if (kind === 'brick') return <BrickWall W={W} H={H} z={z} hex={st.backWallColor ?? '#ece8e0'} />
  return <Curtain W={W} H={H} z={z} hex={st.backWallColor ?? '#5b1420'} />
}

type WallProps = { W: number; H: number; z: number }

/**
 * Відбиття для металу: спрощена копія кімнати (стіни, стеля, підлога, світні вікна) у фізичних
 * одиницях, згорнута в PMREM. Рахується раз на зміну кімнати — дешево і без артефактів.
 * У точному кадрі path tracer відбиває справжню сцену.
 */
function useRoomEnv(W: number, H: number, z: number) {
  const gl = useThree((t) => t.gl)
  const st = useScene((s) => s.studio)
  const [env, setEnv] = useState<THREE.WebGLRenderTarget | null>(null)
  // рендер-таргет створюється в ефекті: StrictMode інакше знищив би його між двома монтуваннями
  useEffect(() => {
    const sc = new THREE.Scene()
    const zc = roomCenterZ(st)
    const D = st.roomDepth
    // точка огляду — 2 м перед стіною на висоті 1.5 м
    const eye = new THREE.Vector3(0, 1.5, z + 2)
    // освітленість стін: розсіяне світло + денне світло з вікон (грубо, з урахуванням перевідбиттів)
    const winArea = (st.windows ?? []).filter((w) => w.kind !== 'door').reduce((a, w) => a + w.width * w.height * (1 - (w.blackout ?? 0)), 0)
    const surf = 2 * (W * D + W * H + D * H)
    const E = st.ambientLux + (2 * Math.PI * (st.daylight ?? 3000) * winArea) / surf
    const L = (E * 0.75) / Math.PI
    const lum = (hex: string, k = 1) => new THREE.Color(hex).multiplyScalar(Math.max(0.05, L * k))
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(W, H, D),
      [st.wallColor, st.wallColor, st.ceilingColor, '#8a8884', st.wallColor, st.wallColor].map(
        (c, i) => new THREE.MeshBasicMaterial({ color: lum(c, i === 3 ? 0.6 : 1), side: THREE.BackSide }),
      ),
    )
    box.position.set(0, H / 2, zc).sub(eye)
    sc.add(box)
    const sky = new THREE.Color(1, 1, 1).multiplyScalar(st.daylight ?? 3000)
    for (const w of st.windows ?? []) {
      if (w.kind === 'door') continue
      const o = openingPlace(st, w)
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w.width, w.height), new THREE.MeshBasicMaterial({ color: sky, side: THREE.DoubleSide }))
      m.position.set(o.c[0] + o.inward[0] * 0.05, w.sill + w.height / 2, o.c[1] + o.inward[1] * 0.05).sub(eye)
      m.rotation.y = Math.atan2(o.inward[0], o.inward[1])
      sc.add(m)
    }
    const pm = new THREE.PMREMGenerator(gl)
    const rt = pm.fromScene(sc, 0, 0.1, 60)
    pm.dispose()
    sc.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh) {
        mesh.geometry.dispose()
        ;(Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => m.dispose())
      }
    })
    setEnv(rt)
    return () => rt.dispose()
  }, [gl, st.roomWidth, st.roomDepth, st.roomHeight, st.wallColor, st.ceilingColor, st.ambientLux, st.daylight, st.windows, st.cyc, st.plan, W, H, z]) // eslint-disable-line react-hooks/exhaustive-deps
  return env?.texture ?? null
}

function MetalWall({ W, H, z }: WallProps) {
  const env = useRoomEnv(W, H, z)
  const mat = useMemo(() => {
    const { map, normal } = metalTex()
    const m = map.clone()
    const n = normal.clone()
    for (const t of [m, n]) {
      t.repeat.set(W / 2.5, H / 3)
      t.needsUpdate = true
    }
    return new THREE.MeshStandardMaterial({ color: '#d3d6da', map: m, normalMap: n, normalScale: new THREE.Vector2(0.45, 0.45), metalness: 1, roughness: 0.15, envMap: env, envMapIntensity: 1 })
  }, [W, H, env])
  useEffect(() => () => (mat.map?.dispose(), mat.normalMap?.dispose(), mat.dispose()), [mat])
  // шви між листами 1.25 × 1.5 м
  const seams = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    for (let x = -W / 2 + 1.25; x < W / 2 - 0.1; x += 1.25) parts.push(new THREE.BoxGeometry(0.004, H, 0.004).translate(x, H / 2, 0))
    for (let y = 1.5; y < H - 0.1; y += 1.5) parts.push(new THREE.BoxGeometry(W, 0.004, 0.004).translate(0, y, 0))
    return parts.length ? mergeGeos(parts) : null
  }, [W, H])
  useEffect(() => () => seams?.dispose(), [seams])
  return (
    <group position-z={z + 0.03}>
      <mesh position-y={H / 2} material={mat} receiveShadow>
        <planeGeometry args={[W, H]} />
      </mesh>
      {seams && (
        <mesh geometry={seams} position-z={0.002}>
          <meshStandardMaterial color="#55585d" metalness={0.6} roughness={0.5} />
        </mesh>
      )}
    </group>
  )
}

function MeshWall({ W, H, z }: WallProps) {
  const Hg = Math.min(H, 3.2)
  const geo = useMemo(() => {
    const step = 0.1
    const wire = 0.0035
    const parts: THREE.BufferGeometry[] = []
    for (let x = -W / 2 + step; x < W / 2; x += step) parts.push(new THREE.BoxGeometry(wire, Hg, wire).translate(x, Hg / 2, 0))
    for (let y = step; y < Hg; y += step) parts.push(new THREE.BoxGeometry(W, wire, wire).translate(0, y, 0.004))
    return mergeGeos(parts)
  }, [W, Hg])
  const posts = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    for (let x = -W / 2 + 1.2; x < W / 2 - 0.1; x += 1.2) parts.push(new THREE.BoxGeometry(0.05, H, 0.045).translate(x, H / 2, -0.01))
    return parts.length ? mergeGeos(parts) : null
  }, [W, H])
  useEffect(() => () => (geo.dispose(), posts?.dispose()), [geo, posts])
  return (
    <group position-z={z + 0.1}>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial color="#d2d4d6" metalness={0.75} roughness={0.35} />
      </mesh>
      {posts && (
        <mesh geometry={posts} castShadow receiveShadow>
          <meshStandardMaterial color="#b9bcc0" metalness={0.8} roughness={0.3} />
        </mesh>
      )}
    </group>
  )
}

function BrickWall({ W, H, z, hex }: WallProps & { hex: string }) {
  const tex = useMemo(() => {
    const { map, bump } = brickTex()
    const m = map.clone()
    const b = bump.clone()
    for (const t of [m, b]) {
      t.repeat.set(W / 2.08, H / 1.05)
      t.needsUpdate = true
    }
    return { m, b }
  }, [W, H])
  useEffect(() => () => (tex.m.dispose(), tex.b.dispose()), [tex])
  return (
    <mesh position={[0, H / 2, z + 0.02]} receiveShadow>
      <planeGeometry args={[W, H]} />
      <meshStandardMaterial color={hex} map={tex.m} bumpMap={tex.b} bumpScale={4} roughness={0.95} />
    </mesh>
  )
}

function Curtain({ W, H, z, hex }: WallProps & { hex: string }) {
  const geo = useMemo(() => {
    const nx = Math.round(W * 48)
    const g = new THREE.PlaneGeometry(W, H, nx, 8)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i) / H + 0.5
      // глибокі складки, що трохи «гуляють» по висоті
      const a = x * ((2 * Math.PI) / 0.3) + Math.sin(x * 1.7) * 1.5 + y * 0.6 * Math.sin(x * 0.9)
      p.setZ(i, 0.07 + Math.sin(a) * 0.06 + Math.sin(a * 0.5 + 1) * 0.02)
    }
    g.computeVertexNormals()
    return g
  }, [W, H])
  useEffect(() => () => geo.dispose(), [geo])
  const mat = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.8, sheen: 1, sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.4), sheenRoughness: 0.4 }),
    [hex],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return <mesh geometry={geo} material={mat} position={[0, H / 2, z]} castShadow receiveShadow />
}
