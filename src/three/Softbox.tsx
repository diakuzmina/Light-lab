import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import type { LightItem } from '../store/scene'
import { softboxLuminance } from '../lib/lightPhysics'
import { kelvinToLinearRGB } from '../lib/color'
import { editorOnly } from './editorObjects'

RectAreaLightUniformsLib.init()

/** Глибина софтбокса від байонета до фронтального дифузора, м. */
export const SOFTBOX_DEPTH = 0.45
/** Частка світла, яку несе тіньовий спот (RectAreaLight у three.js не відкидає тіней). */
const SHADOW_SHARE = 0.35

const metal = new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.38, metalness: 0.85 })
const blackFabric = new THREE.MeshStandardMaterial({ color: '#0d0d0e', roughness: 0.92, side: THREE.DoubleSide })
const silverInside = new THREE.MeshStandardMaterial({ color: '#c9c9c9', roughness: 0.35, metalness: 0.9, side: THREE.BackSide })
const plastic = new THREE.MeshStandardMaterial({ color: '#25262a', roughness: 0.55 })
const screenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#6fd0ff').multiplyScalar(30) })

/** Зрізана піраміда софтбокса: задній квадрат (спідрінг) → фронт W×H. +Z — до фронту. */
function frustumGeometry(w: number, h: number, back: number, depth: number) {
  const b = back / 2
  const fw = w / 2
  const fh = h / 2
  const v = [
    [-b, -b, 0], [b, -b, 0], [b, b, 0], [-b, b, 0],
    [-fw, -fh, depth], [fw, -fh, depth], [fw, fh, depth], [-fw, fh, depth],
  ]
  const quads = [
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ]
  const pos: number[] = []
  for (const q of quads) {
    const [a, bb, c, d] = q.map((i) => v[i])
    pos.push(...a, ...bb, ...c, ...a, ...c, ...d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

function Stand({ height }: { height: number }) {
  // Світлова стійка на повітряній подушці: 3 ноги, 3 секції труби.
  const collar = 0.55
  const legR = 0.62
  const sections = [
    { r: 0.017, from: collar - 0.05, to: Math.min(height, collar + 0.95) },
    { r: 0.0135, from: Math.min(height, collar + 0.85), to: Math.min(height, collar + 1.8) },
    { r: 0.0105, from: Math.min(height, collar + 1.7), to: height },
  ].filter((s) => s.to > s.from)
  return (
    <group>
      {sections.map((s, i) => (
        <mesh key={i} position={[0, (s.from + s.to) / 2, 0]} material={metal} castShadow>
          <cylinderGeometry args={[s.r, s.r, s.to - s.from, 12]} />
        </mesh>
      ))}
      {sections.slice(0, -1).map((s, i) => (
        <mesh key={'k' + i} position={[0, s.to - 0.03, 0]} material={plastic}>
          <cylinderGeometry args={[s.r + 0.008, s.r + 0.008, 0.05, 12]} />
        </mesh>
      ))}
      <mesh position={[0, collar, 0]} material={plastic}>
        <cylinderGeometry args={[0.03, 0.03, 0.08, 12]} />
      </mesh>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6
        const dx = Math.cos(a) * legR
        const dz = Math.sin(a) * legR
        const len = Math.hypot(legR, collar)
        const tilt = Math.atan2(legR, collar)
        return (
          <group key={i} position={[dx / 2, collar / 2, dz / 2]} rotation-y={-a + Math.PI / 2}>
            <mesh rotation-x={-tilt} material={metal} castShadow>
              <cylinderGeometry args={[0.009, 0.009, len, 8]} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

export function Softbox({ light, selected, onSelect }: { light: LightItem; selected: boolean; onSelect: (e: ThreeEvent<MouseEvent>) => void }) {
  const head = useRef<THREE.Group>(null)
  const rect = useRef<THREE.RectAreaLight>(null)
  const spot = useRef<THREE.SpotLight>(null)
  const aimLine = useRef<THREE.Line>(null)

  const pos = useMemo(() => new THREE.Vector3(...light.position), [light.position])
  const target = useMemo(() => new THREE.Vector3(...light.target), [light.target])
  const dir = useMemo(() => target.clone().sub(pos).normalize(), [pos, target])
  const facePos = useMemo(() => pos.clone().addScaledVector(dir, SOFTBOX_DEPTH), [pos, dir])
  const dist = facePos.distanceTo(target)

  const L = light.enabled ? softboxLuminance(light) : 0
  const color = useMemo(() => new THREE.Color(...kelvinToLinearRGB(light.cct)), [light.cct])
  const faceColor = useMemo(() => color.clone().multiplyScalar(Math.max(L, 0.02)), [color, L])
  const frustum = useMemo(() => frustumGeometry(light.boxW, light.boxH, 0.2, SOFTBOX_DEPTH - 0.02), [light.boxW, light.boxH])
  useEffect(() => () => frustum.dispose(), [frustum])

  // Освітленість на осі від прямокутного джерела, щоб тіньовий спот ніс свою частку світла.
  const A = light.boxW * light.boxH
  const E = (L * A) / (dist * dist + A / Math.PI)
  const spotCandela = SHADOW_SHARE * E * dist * dist

  useLayoutEffect(() => {
    head.current?.lookAt(target)
    if (spot.current) {
      spot.current.target.position.copy(target)
      spot.current.target.updateMatrixWorld()
    }
    if (aimLine.current) {
      const g = aimLine.current.geometry as THREE.BufferGeometry
      g.setFromPoints([facePos, target])
      aimLine.current.computeLineDistances()
    }
  }, [target, pos, facePos])

  // Розмір джерела → мʼякість тіні (радіус PCF у текселях карти тіней)
  const shadowRadius = 4 + Math.max(light.boxW, light.boxH) * 9

  return (
    <group visible={light.visible}>
      <group position={[light.position[0], 0, light.position[2]]} onClick={onSelect}>
        <Stand height={Math.max(0.3, light.position[1] - 0.06)} />
      </group>
      <group ref={head} position={light.position} onClick={onSelect}>
        {/* Тримач-вилка */}
        <mesh position={[0, -0.05, 0]} material={plastic}>
          <boxGeometry args={[0.05, 0.08, 0.05]} />
        </mesh>
        {/* COB корпус з радіатором */}
        <group position={[0, 0, -0.16]}>
          <mesh rotation-x={Math.PI / 2} material={metal} castShadow>
            <cylinderGeometry args={[0.1, 0.1, 0.24, 32]} />
          </mesh>
          {Array.from({ length: 10 }).map((_, i) => (
            <mesh key={i} position={[0, 0, -0.1 + i * 0.022]} rotation-x={Math.PI / 2} material={plastic}>
              <cylinderGeometry args={[0.108, 0.108, 0.008, 32]} />
            </mesh>
          ))}
          <mesh position={[0, 0.07, -0.121]} material={screenMat}>
            <planeGeometry args={[0.07, 0.03]} />
          </mesh>
          <mesh position={[0, -0.12, 0.02]} material={plastic}>
            <boxGeometry args={[0.03, 0.08, 0.12]} />
          </mesh>
        </group>
        {/* Bowens-байонет / спідрінг */}
        <mesh position={[0, 0, -0.02]} rotation-x={Math.PI / 2} material={metal}>
          <cylinderGeometry args={[0.13, 0.13, 0.04, 32]} />
        </mesh>
        {/* Корпус софтбокса: чорна тканина зовні, срібло всередині */}
        <group position={[0, 0, 0]}>
          <mesh geometry={frustum} material={blackFabric} castShadow />
          <mesh geometry={frustum} material={silverInside} scale={0.995} />
        </group>
        {/* Фронтальний дифузор — світиться з фізичною яскравістю */}
        <mesh position={[0, 0, SOFTBOX_DEPTH - 0.015]}>
          <planeGeometry args={[light.boxW, light.boxH]} />
          <meshBasicMaterial color={faceColor} side={THREE.DoubleSide} />
        </mesh>
        <rectAreaLight
          ref={rect}
          position={[0, 0, SOFTBOX_DEPTH]}
          rotation-y={Math.PI}
          width={light.boxW}
          height={light.boxH}
          color={color}
          intensity={L * (light.castShadow ? 1 - SHADOW_SHARE : 1)}
        />
      </group>
      {light.castShadow && light.enabled && (
        <spotLight
          ref={spot}
          position={facePos}
          color={color}
          intensity={spotCandela}
          angle={1.1}
          penumbra={1}
          decay={2}
          distance={0}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.025}
          shadow-radius={shadowRadius}
          shadow-camera-near={0.2}
          shadow-camera-far={20}
        />
      )}
      {selected && (
        <line ref={aimLine as never} {...editorOnly}>
          <bufferGeometry />
          <lineDashedMaterial color="#E2231A" dashSize={0.06} gapSize={0.05} toneMapped={false} />
        </line>
      )}
    </group>
  )
}
