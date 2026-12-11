import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useScene } from '../store/scene'
import { computeBounce } from '../lib/bounce'
import { skyState, type GroundId, type SceneryId, type SkyState } from '../lib/sky'
import { makeSkyTexture } from './outdoor/skyTex'
import { buildScenery, groundGeometry, groundTexture, patchMaterial, type Part } from './outdoor/scenery'

// Phones: a 4096² shadow map costs too much memory and fill rate.
const SHADOW_RES = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 2048 : 4096

const SKY_R = 600
/** Яскравість диска сонця, кд/м²: освітленість / тілесний кут диска (обмежено, щоб не переповнити буфер). */
const SUN_DISC_L = (lux: number) => Math.min(60000, lux / (Math.PI * 0.0075 * 0.0075))

/** Небо: сфера з HDR-текстурою (градієнт, сяйво сонця, хмари). Яскравість — справжня, кд/м². */
function SkyDome({ s, tex }: { s: SkyState; tex: THREE.DataTexture }) {
  const geom = useMemo(() => new THREE.SphereGeometry(SKY_R, 64, 32), [])
  useEffect(() => () => geom.dispose(), [geom])
  // для точного кадру небо — рівномірне світіння середньої яскравості
  const avg = useMemo(() => new THREE.Color(...s.zenith).lerp(new THREE.Color(...s.horizon), 0.5).multiplyScalar(s.skyL), [s])
  return (
    <mesh geometry={geom} userData={{ hdr: avg, sky: true }} renderOrder={-1}>
      <meshBasicMaterial map={tex} side={THREE.BackSide} toneMapped={false} fog={false} depthWrite={false} />
    </mesh>
  )
}

/** Відбиття неба (PMREM) — для скла, мокрого асфальту й води. */
function useSkyEnv(tex: THREE.DataTexture) {
  const gl = useThree((t) => t.gl)
  const [env, setEnv] = useState<THREE.WebGLRenderTarget | null>(null)
  // рендер-таргет — в ефекті: StrictMode інакше знищив би його між двома монтуваннями
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const sc = new THREE.Scene()
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, toneMapped: false }))
    sc.add(dome)
    const rt = pm.fromScene(sc, 0, 0.1, 50)
    dome.geometry.dispose()
    ;(dome.material as THREE.Material).dispose()
    pm.dispose()
    setEnv(rt)
    return () => rt.dispose()
  }, [gl, tex])
  return env?.texture ?? null
}

/** Сонце: спрямоване світло (освітленість у лк) з тінями навколо площадки. */
function Sun({ s }: { s: SkyState }) {
  const ref = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  const on = s.sunLux > 1 && s.elev > 0
  const p: [number, number, number] = [s.dir[0] * 60, s.dir[1] * 60, s.dir[2] * 60]
  const color = useMemo(() => new THREE.Color(...s.sunColor), [s])
  useEffect(() => {
    if (ref.current) ref.current.target = target
  }, [target])
  if (!on) return null
  return (
    <>
      <primitive object={target} position={[0, 0, 0]} />
      <directionalLight
        ref={ref}
        position={p}
        color={color}
        intensity={s.sunLux}
        castShadow
        shadow-mapSize={[SHADOW_RES, SHADOW_RES]}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-near={5}
        shadow-camera-far={120}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        userData={{ meter: 'sun', shotIntensity: s.sunLux, shotRadius: 0.25 }}
      />
      {/* диск сонця (лише у видошукачі: у точному кадрі світить саме джерело) */}
      {s.weather.direct > 0.5 && (
        <mesh position={[s.dir[0] * (SKY_R - 10), s.dir[1] * (SKY_R - 10), s.dir[2] * (SKY_R - 10)]} userData={{ editorOnly: true }}>
          <sphereGeometry args={[SKY_R * 0.0075, 16, 8]} />
          <meshBasicMaterial color={color.clone().multiplyScalar(SUN_DISC_L(s.sunLux))} toneMapped={false} fog={false} />
        </mesh>
      )}
    </>
  )
}

/** Розсіяне світло неба + відбите від землі. */
function SkyAmbient({ s }: { s: SkyState }) {
  const factor = useScene((st) => computeBounce(st).ambientFactor)
  const sky = useMemo(() => new THREE.Color(...s.zenith).lerp(new THREE.Color(...s.horizon), 0.5), [s])
  const groundE = (s.sunLux * Math.max(0, Math.sin((s.elev * Math.PI) / 180)) + s.skyLux) * s.groundAlbedo
  const ground = useMemo(() => new THREE.Color(...s.ground).multiplyScalar(groundE / Math.max(1, s.skyLux) / Math.max(0.05, Math.max(...s.ground))), [s, groundE])
  return <hemisphereLight args={[sky, ground, s.skyLux * factor]} />
}

function Ground({ s, ground, env }: { s: SkyState; ground: GroundId; env: THREE.Texture | null }) {
  const geom = useMemo(() => groundGeometry(ground), [ground])
  useEffect(() => () => geom.dispose(), [geom])
  const wet = !!s.weather.wet
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      map: groundTexture(ground),
      // мокра поверхня темніша й дзеркальніша
      color: new THREE.Color(wet ? 0.62 : 1, wet ? 0.62 : 1, wet ? 0.64 : 1),
      roughness: wet ? (ground === 'grass' ? 0.6 : 0.14) : ground === 'snow' ? 0.8 : 0.95,
      envMap: env,
    })
    return patchMaterial(m, { macro: ground === 'grass' ? 0.4 : ground === 'snow' ? 0.05 : ground === 'concrete' ? 0.1 : 0.22, specOnly: true })
  }, [ground, wet, env])
  useEffect(() => () => mat.dispose(), [mat])
  const select = useScene((st) => st.select)
  return <mesh geometry={geom} material={mat} receiveShadow onClick={(e) => (e.stopPropagation(), select({ type: 'studio' }))} />
}

/** Обстановка: парк, вулиця, поле чи пляж. Вікна й ліхтарі світять у справжніх кд/м² — помітні в сутінках. */
function Scenery({ kind, ground, snow, s, env }: { kind: SceneryId; ground: GroundId; snow: boolean; s: SkyState; env: THREE.Texture | null }) {
  const parts = useMemo<Part[]>(() => buildScenery(kind, ground, snow), [kind, ground, snow])
  useEffect(
    () => () =>
      parts.forEach((p) => {
        p.geom.dispose()
        p.mat.dispose()
      }),
    [parts],
  )
  const dusk = s.skyLux < 2500
  useEffect(() => {
    for (const p of parts) {
      const m = p.mat as THREE.MeshStandardMaterial
      if (m.isMeshStandardMaterial && p.emissiveRole !== 'lamp') {
        m.envMap = env
        m.needsUpdate = true
      }
      if (p.emissiveRole === 'window') m.emissiveIntensity = 28
      if (p.emissiveRole === 'lamp') (p.mat as THREE.MeshBasicMaterial).color.set('#fff0d4').multiplyScalar(dusk ? 2500 : 0.15)
    }
  }, [parts, env, dusk])
  return (
    <group userData={{ scenery: true }}>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geom} material={p.mat} castShadow={!!p.castShadow} receiveShadow={!!p.receiveShadow} frustumCulled={false} />
      ))}
    </group>
  )
}

/** Дощ або сніг (лише у видошукачі). */
function Precip({ kind }: { kind: 'rain' | 'snow' }) {
  const N = kind === 'rain' ? 2500 : 1800
  const ref = useRef<THREE.Points>(null)
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const p = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      p[i * 3] = (Math.random() - 0.5) * 16
      p[i * 3 + 1] = Math.random() * 8
      p[i * 3 + 2] = (Math.random() - 0.5) * 16
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [N])
  useEffect(() => () => geom.dispose(), [geom])
  useFrame((_, dt) => {
    const a = geom.attributes.position as THREE.BufferAttribute
    const v = kind === 'rain' ? 9 : 0.9
    for (let i = 0; i < N; i++) {
      let y = a.getY(i) - v * dt
      if (y < 0) y += 8
      a.setY(i, y)
      if (kind === 'snow') a.setX(i, a.getX(i) + Math.sin(y * 2 + i) * dt * 0.2)
    }
    a.needsUpdate = true
  })
  const skyL = useScene((st) => skyState(st.studio).skyL)
  return (
    <points ref={ref} geometry={geom} userData={{ editorOnly: true }}>
      <pointsMaterial color={new THREE.Color(1, 1, 1).multiplyScalar(skyL * (kind === 'rain' ? 0.5 : 1.1))} size={kind === 'rain' ? 0.02 : 0.035} transparent opacity={kind === 'rain' ? 0.5 : 0.9} toneMapped={false} depthWrite={false} />
    </points>
  )
}

/** Туман / серпанок з кольором неба біля горизонту. */
function Fog({ s }: { s: SkyState }) {
  const scene = useThree((t) => t.scene)
  useEffect(() => {
    // легкий повітряний серпанок є завжди: далечінь тоне в кольорі горизонту, як на справжньому фото
    const c = new THREE.Color(...s.horizon).multiplyScalar(s.skyL * 0.95)
    scene.fog = new THREE.FogExp2(c, Math.max(s.weather.fog, 0.0035))
    return () => {
      scene.fog = null
    }
  }, [scene, s])
  return null
}

export function Outdoor() {
  const sunTime = useScene((st) => st.studio.sunTime)
  const sunAz = useScene((st) => st.studio.sunAz)
  const weather = useScene((st) => st.studio.weather)
  const groundSel = useScene((st) => st.studio.ground)
  const scenery = useScene((st) => st.studio.scenery ?? 'park')
  const s = useMemo(() => skyState({ sunTime, sunAz, weather, ground: groundSel }), [sunTime, sunAz, weather, groundSel])
  const tex = useMemo(() => makeSkyTexture(s), [s])
  useEffect(() => () => tex.dispose(), [tex])
  const env = useSkyEnv(tex)
  // зимова обстановка (ялини) — і в снігопад, і просто на сніговій землі
  const snow = s.weather.id === 'snow' || groundSel === 'snow'
  const ground: GroundId = s.weather.id === 'snow' ? 'snow' : (groundSel ?? 'grass')
  return (
    <group>
      <SkyDome s={s} tex={tex} />
      <Sun s={s} />
      <SkyAmbient s={s} />
      <Ground s={s} ground={ground} env={env} />
      <Scenery kind={scenery} ground={ground} snow={snow} s={s} env={env} />
      {s.weather.precip && <Precip kind={s.weather.precip} />}
      <Fog s={s} />
    </group>
  )
}
