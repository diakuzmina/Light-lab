import { useMemo } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import type { ModelItem } from '../store/scene'

/**
 * Процедурний манекен. Модель будується в зрості 1.70 м і масштабується.
 * Кожен суглоб — окрема група (name="joint:*"), щоб пізніше керувати позами.
 */

type Props = {
  model: ModelItem
  selected: boolean
  onSelect: (e: ThreeEvent<MouseEvent>) => void
}

function Limb({ length, r1, r2, material }: { length: number; r1: number; r2: number; material: THREE.Material }) {
  return (
    <group>
      <mesh position={[0, -length / 2, 0]} material={material} castShadow receiveShadow>
        <cylinderGeometry args={[r1, r2, length, 24, 1, true]} />
      </mesh>
      <mesh material={material} castShadow receiveShadow>
        <sphereGeometry args={[r1, 24, 16]} />
      </mesh>
      <mesh position={[0, -length, 0]} material={material} castShadow receiveShadow>
        <sphereGeometry args={[r2, 24, 16]} />
      </mesh>
    </group>
  )
}

function torsoGeometry(female: boolean) {
  // Профіль торса (радіус, висота) від тазу до основи шиї
  const prof: [number, number][] = female
    ? [
        [0.02, 0.86],
        [0.135, 0.88],
        [0.175, 0.95],
        [0.17, 1.0],
        [0.128, 1.09],
        [0.142, 1.18],
        [0.165, 1.26],
        [0.16, 1.32],
        [0.17, 1.39],
        [0.12, 1.445],
        [0.055, 1.47],
      ]
    : [
        [0.02, 0.86],
        [0.14, 0.88],
        [0.165, 0.95],
        [0.16, 1.0],
        [0.15, 1.1],
        [0.17, 1.2],
        [0.185, 1.29],
        [0.19, 1.36],
        [0.2, 1.42],
        [0.13, 1.47],
        [0.06, 1.495],
      ]
  const pts = prof.map(([r, y]) => new THREE.Vector2(r, y))
  const g = new THREE.LatheGeometry(pts, 48)
  // шов лейзу — на спині; scale() коректно перераховує нормалі
  g.rotateY(Math.PI)
  g.scale(1, 1, female ? 0.66 : 0.6)
  return g
}

function headGeometry() {
  // Яйцеподібна голова: ширша зверху, звужена до підборіддя
  const pts: THREE.Vector2[] = []
  const n = 32
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = -Math.PI / 2 + t * Math.PI
    const y = Math.sin(a) * 0.125
    const k = y < 0 ? 0.78 + 0.22 * (1 + y / 0.125) : 1
    pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * 0.092 * k), y))
  }
  const g = new THREE.LatheGeometry(pts, 48)
  g.rotateY(Math.PI)
  g.scale(1, 1, 1.13)
  return g
}

export function Mannequin({ model, selected, onSelect }: Props) {
  const female = model.variant === 'female'
  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: model.skinColor,
        roughness: 0.48,
        metalness: 0,
        sheen: 0.35,
        sheenRoughness: 0.6,
        sheenColor: new THREE.Color('#ffffff'),
        clearcoat: 0.08,
        clearcoatRoughness: 0.5,
      }),
    [model.skinColor],
  )
  const torso = useMemo(() => torsoGeometry(female), [female])
  const head = useMemo(() => headGeometry(), [])
  const s = model.height / 1.7
  const sh = female ? 0.175 : 0.205
  const hipX = female ? 0.092 : 0.088

  return (
    <group
      position={model.position}
      rotation-y={(model.rotationY * Math.PI) / 180}
      scale={s}
      visible={model.visible}
      onClick={onSelect}
      name="mannequin"
    >
      <group name="joint:pelvis">
        <mesh geometry={torso} material={material} castShadow receiveShadow />
        {/* шия і голова */}
        <group name="joint:neck" position={[0, 1.46, 0]}>
          <mesh position={[0, 0.05, 0.005]} material={material} castShadow>
            <cylinderGeometry args={[0.046, 0.054, 0.11, 24]} />
          </mesh>
          <group name="joint:head" position={[0, 0.115, 0.012]}>
            <mesh geometry={head} material={material} castShadow receiveShadow />
            {/* ніс — щоб світло малювало форму обличчя */}
            <mesh position={[0, -0.012, 0.106]} rotation-x={Math.PI / 2 - 0.35} scale={[0.75, 1, 1]} material={material} castShadow>
              <coneGeometry args={[0.017, 0.05, 20]} />
            </mesh>
            {[-1, 1].map((k) => (
              <mesh key={k} position={[k * 0.09, -0.005, 0.0]} scale={[0.35, 1, 0.7]} material={material}>
                <sphereGeometry args={[0.03, 16, 12]} />
              </mesh>
            ))}
          </group>
        </group>

        {/* руки */}
        {[-1, 1].map((k) => (
          <group key={k} name={k < 0 ? 'joint:shoulder.R' : 'joint:shoulder.L'} position={[k * sh, 1.395, 0]} rotation-z={k * 0.13}>
            <Limb length={0.28} r1={female ? 0.048 : 0.058} r2={female ? 0.036 : 0.044} material={material} />
            <group name="joint:elbow" position={[0, -0.28, 0]} rotation-x={-0.18}>
              <Limb length={0.245} r1={female ? 0.035 : 0.043} r2={female ? 0.026 : 0.031} material={material} />
              <group name="joint:wrist" position={[0, -0.245, 0]}>
                <mesh position={[0, -0.075, 0.005]} scale={[0.55, 1, 1]} material={material} castShadow>
                  <capsuleGeometry args={[0.035, 0.08, 6, 16]} />
                </mesh>
              </group>
            </group>
          </group>
        ))}

        {/* ноги */}
        {[-1, 1].map((k) => (
          <group key={k} name={k < 0 ? 'joint:hip.R' : 'joint:hip.L'} position={[k * hipX, 0.9, 0]} rotation-z={k * 0.02}>
            <Limb length={0.43} r1={female ? 0.082 : 0.08} r2={0.05} material={material} />
            <group name="joint:knee" position={[0, -0.43, 0]}>
              <Limb length={0.41} r1={0.05} r2={0.033} material={material} />
              <group name="joint:ankle" position={[0, -0.41, 0]}>
                <mesh position={[0, -0.028, 0.06]} rotation-x={Math.PI / 2} scale={[0.8, 1, 0.55]} material={material} castShadow receiveShadow>
                  <capsuleGeometry args={[0.042, 0.15, 6, 16]} />
                </mesh>
              </group>
            </group>
          </group>
        ))}
      </group>
      {selected && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, 0]}>
          <ringGeometry args={[0.36, 0.38, 64]} />
          <meshBasicMaterial color="#E2231A" toneMapped={false} />
        </mesh>
      )}
    </group>
  )
}
