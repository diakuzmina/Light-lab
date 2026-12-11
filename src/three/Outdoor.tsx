import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useScene } from '../store/scene'
import { computeBounce } from '../lib/bounce'
import { skyState, type SkyState } from '../lib/sky'
import { concreteTexture } from './textures'

const SKY_R = 50

/** Небо: півсфера з градієнтом зеніт → горизонт і сяйвом навколо сонця. Яскравість — справжня, кд/м². */
function SkyDome({ s }: { s: SkyState }) {
  const geom = useMemo(() => {
    const g = new THREE.SphereGeometry(SKY_R, 64, 32)
    const pos = g.attributes.position
    const col = new Float32Array(pos.count * 3)
    const sun = new THREE.Vector3(...s.dir)
    const v = new THREE.Vector3()
    const clear = s.weather.direct > 0.5
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize()
      const t = v.y
      let c: [number, number, number]
      let L: number
      if (t >= 0) {
        const k = Math.pow(t, 0.45)
        c = [s.horizon[0] + (s.zenith[0] - s.horizon[0]) * k, s.horizon[1] + (s.zenith[1] - s.horizon[1]) * k, s.horizon[2] + (s.zenith[2] - s.horizon[2]) * k]
        // ясне небо темніше в зеніті, хмарне — навпаки (закон Муна–Спенсер)
        L = s.skyL * (clear ? 1.6 - 0.9 * k : (1 + 2 * t) / 2.2)
        if (clear) {
          const cosA = Math.max(0, v.dot(sun))
          const glow = Math.pow(cosA, 24) * 6 + Math.pow(cosA, 4) * 0.6
          c = [c[0] + s.sunColor[0] * glow, c[1] + s.sunColor[1] * glow, c[2] + s.sunColor[2] * glow]
        }
      } else {
        c = s.horizon
        L = s.skyL * 0.35
      }
      col[i * 3] = c[0] * L
      col[i * 3 + 1] = c[1] * L
      col[i * 3 + 2] = c[2] * L
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return g
  }, [s])
  useEffect(() => () => geom.dispose(), [geom])
  const avg = useMemo(() => new THREE.Color(...s.zenith).lerp(new THREE.Color(...s.horizon), 0.5).multiplyScalar(s.skyL), [s])
  return (
    <mesh geometry={geom} userData={{ hdr: avg, sky: true }} renderOrder={-1}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} toneMapped={false} fog={false} depthWrite={false} />
    </mesh>
  )
}

/** Сонце: спрямоване світло (освітленість у лк) з тінями навколо площадки. */
function Sun({ s }: { s: SkyState }) {
  const ref = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  const on = s.sunLux > 1 && s.elev > 0
  const p: [number, number, number] = [s.dir[0] * 40, s.dir[1] * 40, s.dir[2] * 40]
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
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={10}
        shadow-camera-far={80}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        userData={{ meter: 'sun', shotIntensity: s.sunLux, shotRadius: 0.25 }}
      />
      {/* диск сонця (лише у видошукачі: у точному кадрі світить саме джерело) */}
      {s.weather.direct > 0.5 && (
        <mesh position={[s.dir[0] * (SKY_R - 2), s.dir[1] * (SKY_R - 2), s.dir[2] * (SKY_R - 2)]} userData={{ editorOnly: true }}>
          <sphereGeometry args={[0.9, 16, 8]} />
          <meshBasicMaterial color={color.clone().multiplyScalar(s.sunLux / 20)} toneMapped={false} fog={false} />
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

function Ground({ s }: { s: SkyState }) {
  const tex = useMemo(() => {
    const t = concreteTexture().clone()
    t.repeat.set(40, 40)
    t.needsUpdate = true
    return t
  }, [])
  const color = useMemo(() => {
    const c = new THREE.Color(...s.ground)
    // текстура бетону світла: компенсуємо, щоб альбедо відповідало типу поверхні
    return c.convertLinearToSRGB().multiplyScalar(s.weather.wet ? 0.6 : 1)
  }, [s])
  const select = useScene((st) => st.select)
  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow onClick={(e) => (e.stopPropagation(), select({ type: 'studio' }))}>
      <planeGeometry args={[110, 110]} />
      <meshStandardMaterial map={tex} color={color} roughness={s.weather.wet ? 0.18 : 0.95} metalness={s.weather.wet ? 0.15 : 0} />
    </mesh>
  )
}

/** Проста обстановка: дерева парку або будинки міста — дають тіні, фон і відбите світло. */
function Scenery({ kind, snow }: { kind: string; snow: boolean }) {
  const items = useMemo(() => {
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const out: { x: number; z: number; s: number; h: number }[] = []
    const n = kind === 'park' ? 26 : kind === 'city' ? 14 : 0
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.3
      const r = (kind === 'park' ? 9 : 16) + rnd() * (kind === 'park' ? 16 : 14)
      out.push({ x: Math.sin(a) * r, z: Math.cos(a) * r - 3, s: 0.7 + rnd() * 0.8, h: 8 + rnd() * 22 })
    }
    // не закривати камеру (вона з боку +z)
    return out.filter((t) => !(t.z > 2 && Math.abs(t.x) < 6))
  }, [kind])
  if (kind === 'park')
    return (
      <group>
        {items.map((t, i) => (
          <group key={i} position={[t.x, 0, t.z]} scale={t.s}>
            <mesh position={[0, 1.6, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.16, 0.24, 3.2, 8]} />
              <meshStandardMaterial color="#4a3b2c" roughness={0.95} />
            </mesh>
            <mesh position={[0, 4.6, 0]} castShadow receiveShadow>
              <icosahedronGeometry args={[2.1, 1]} />
              <meshStandardMaterial color={snow ? '#dfe4e6' : '#3d5a2a'} roughness={0.95} flatShading />
            </mesh>
          </group>
        ))}
      </group>
    )
  if (kind === 'city')
    return (
      <group>
        {items.map((t, i) => (
          <mesh key={i} position={[t.x, t.h / 2, t.z]} rotation-y={Math.atan2(t.x, t.z)} castShadow receiveShadow>
            <boxGeometry args={[7 * t.s, t.h, 6]} />
            <meshStandardMaterial color={['#9a948b', '#7d7a76', '#b7a995', '#6b6f75'][i % 4]} roughness={0.9} />
          </mesh>
        ))}
      </group>
    )
  return null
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
    if (s.weather.fog <= 0) return
    const c = new THREE.Color(...s.horizon).multiplyScalar(s.skyL * 0.9)
    scene.fog = new THREE.FogExp2(c, s.weather.fog)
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
  const ground = useScene((st) => st.studio.ground)
  const scenery = useScene((st) => st.studio.scenery ?? 'park')
  const s = useMemo(() => skyState({ sunTime, sunAz, weather, ground }), [sunTime, sunAz, weather, ground])
  return (
    <group>
      <SkyDome s={s} />
      <Sun s={s} />
      <SkyAmbient s={s} />
      <Ground s={s} />
      <Scenery kind={scenery} snow={s.weather.id === 'snow'} />
      {s.weather.precip && <Precip kind={s.weather.precip} />}
      <Fog s={s} />
    </group>
  )
}
