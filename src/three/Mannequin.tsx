import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useScene, type ModelItem } from '../store/scene'
import type { JointId } from '../data/poses'
import { editorOnly, gizmoState, jointRegistry, rig } from './editorObjects'

/**
 * Процедурний шарнірний манекен. Будується в зрості 1.70 м і масштабується.
 * Ієрархія суглобів: таз → корпус → шия → голова; корпус → плечі → лікті → кисті; таз → стегна → коліна → стопи.
 * Кути суглобів беруться з пози моделі (локальні Ейлери, °).
 */

type Props = {
  model: ModelItem
  selected: boolean
  onSelect: (e: ThreeEvent<MouseEvent>) => void
}

const DEG = Math.PI / 180
const PELVIS_Y = 0.92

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

function torsoProfile(female: boolean): [number, number][] {
  // радіус, висота: від тазу до основи шиї
  return female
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
}

function radiusAt(prof: [number, number][], y: number) {
  for (let i = 1; i < prof.length; i++) {
    const [r0, y0] = prof[i - 1]
    const [r1, y1] = prof[i]
    if (y >= y0 && y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return prof[prof.length - 1][0]
}

/** Частина торса між y0 і y1, зміщена так, щоб pivot був у (0, 0, 0). */
function torsoPart(female: boolean, y0: number, y1: number, pivot: number, capBottom: boolean, capTop: boolean) {
  const prof = torsoProfile(female)
  const pts: THREE.Vector2[] = []
  if (capBottom && prof[0][1] < y0) pts.push(new THREE.Vector2(0.001, y0))
  pts.push(new THREE.Vector2(radiusAt(prof, y0), y0))
  for (const [r, y] of prof) if (y > y0 && y < y1) pts.push(new THREE.Vector2(r, y))
  pts.push(new THREE.Vector2(radiusAt(prof, y1), y1))
  if (capTop) pts.push(new THREE.Vector2(0.001, y1))
  const g = new THREE.LatheGeometry(pts, 48)
  g.rotateY(Math.PI) // шов — на спині
  g.translate(0, -pivot, 0)
  g.scale(1, 1, female ? 0.66 : 0.6)
  return g
}

function headGeometry() {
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

const handleMat = new THREE.MeshBasicMaterial({ color: '#efe8da', toneMapped: false, depthTest: false, transparent: true, opacity: 0.85 })
const handleMatActive = new THREE.MeshBasicMaterial({ color: '#E2231A', toneMapped: false, depthTest: false })
const _v = new THREE.Vector3()

export function Mannequin({ model, selected, onSelect }: Props) {
  const female = model.variant === 'female'
  const pose = model.pose
  const view = useScene((s) => s.view)
  const selJoint = useScene((s) => (s.selection?.type === 'joint' && s.selection.id === model.id ? s.selection.joint : null))
  const select = useScene((s) => s.select)
  const showHandles = (selected || !!selJoint) && view !== 'camera' && !model.locked

  const skin = useMemo(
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
  const cloth = useMemo(() => new THREE.MeshPhysicalMaterial({ color: model.clothColor, roughness: 0.86, sheen: 0.5, sheenRoughness: 0.8 }), [model.clothColor])
  const eye = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(model.skinColor).multiplyScalar(0.45), roughness: 0.25 }), [model.skinColor])
  useEffect(
    () => () => {
      skin.dispose()
      cloth.dispose()
      eye.dispose()
    },
    [skin, cloth, eye],
  )
  const bodyMat = model.outfit === 'body' ? cloth : skin
  const topMat = model.outfit !== 'none' ? cloth : skin

  const pelvisG = useMemo(() => torsoPart(female, 0.86, 1.03, PELVIS_Y, false, true), [female])
  const chestG = useMemo(() => torsoPart(female, 0.97, female ? 1.47 : 1.495, 1.0, true, false), [female])
  const head = useMemo(() => headGeometry(), [])
  // масштаб «запікаємо» в геометрію: path tracer коректно бере лише масштаб обʼєктів, не вкладених мешів
  const waistG = useMemo(() => new THREE.SphereGeometry(female ? 0.15 : 0.16, 32, 16).scale(1, 0.55, female ? 0.66 : 0.6), [female])
  useEffect(() => () => waistG.dispose(), [waistG])
  useEffect(
    () => () => {
      pelvisG.dispose()
      chestG.dispose()
      head.dispose()
    },
    [pelvisG, chestG, head],
  )

  const s = model.height / 1.7
  const sh = female ? 0.175 : 0.205
  const hipX = female ? 0.092 : 0.088

  // реєстр суглобів для гізмо-кісточок
  const reg = useRef<Partial<Record<JointId, THREE.Object3D>>>({})
  useEffect(() => {
    jointRegistry.set(model.id, reg.current)
    return () => {
      jointRegistry.delete(model.id)
    }
  }, [model.id])
  const J = (id: JointId) => ({
    ref: (o: THREE.Object3D | null) => {
      if (o) reg.current[id] = o
    },
    rotation: new THREE.Euler(pose[id][0] * DEG, pose[id][1] * DEG, pose[id][2] * DEG),
    name: 'joint:' + id,
  })

  // погляд у камеру: голова повертається до обʼєктива (з обмеженнями шиї)
  useFrame(() => {
    const h = reg.current.head
    const neck = reg.current.neck
    if (!h || !neck) return
    if (model.gaze !== 'camera' || !rig.physCamera) {
      h.rotation.set(pose.head[0] * DEG, pose.head[1] * DEG, pose.head[2] * DEG)
      return
    }
    rig.physCamera.getWorldPosition(_v)
    neck.worldToLocal(_v)
    _v.sub(h.position)
    const yaw = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -75 * DEG, 75 * DEG)
    const pitch = THREE.MathUtils.clamp(-Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -40 * DEG, 45 * DEG)
    h.rotation.set(pitch, yaw, pose.head[2] * DEG)
  })

  const handle = (id: JointId) =>
    showHandles ? (
      <mesh
        {...editorOnly}
        renderOrder={10}
        material={selJoint === id ? handleMatActive : handleMat}
        onClick={(e) => {
          e.stopPropagation()
          if (gizmoState.hot) return
          select({ type: 'joint', id: model.id, joint: id })
        }}
      >
        <sphereGeometry args={[id === 'pelvis' || id === 'spine' ? 0.032 : 0.024, 12, 8]} />
      </mesh>
    ) : null

  return (
    <group position={model.position} rotation-y={(model.rotationY * Math.PI) / 180} scale={s} visible={model.visible} onClick={onSelect} name="mannequin">
      <group position={[0, PELVIS_Y - model.hipDrop, 0]} {...J('pelvis')}>
        <mesh geometry={pelvisG} material={bodyMat} castShadow receiveShadow />
        {handle('pelvis')}
        {/* корпус */}
        <group position={[0, 1.0 - PELVIS_Y, 0]} {...J('spine')}>
          <mesh geometry={chestG} material={topMat} castShadow receiveShadow />
          <mesh geometry={waistG} material={topMat} castShadow />
          {handle('spine')}
          <group position={[0, 0.46, 0]} {...J('neck')}>
            <mesh position={[0, 0.05, 0.005]} material={skin} castShadow>
              <cylinderGeometry args={[0.046, 0.054, 0.11, 24]} />
            </mesh>
            {handle('neck')}
            <group position={[0, 0.115, 0.012]} {...J('head')}>
              <mesh geometry={head} material={skin} castShadow receiveShadow />
              {/* ніс і очні западини — щоб світло малювало форму обличчя й було видно погляд */}
              <mesh position={[0, -0.012, 0.106]} rotation-x={Math.PI / 2 - 0.35} scale={[0.75, 1, 1]} material={skin} castShadow>
                <coneGeometry args={[0.017, 0.05, 20]} />
              </mesh>
              {[-1, 1].map((k) => (
                <group key={k}>
                  <mesh position={[k * 0.09, -0.005, 0.0]} scale={[0.35, 1, 0.7]} material={skin}>
                    <sphereGeometry args={[0.03, 16, 12]} />
                  </mesh>
                  <mesh position={[k * 0.036, 0.022, 0.092]} scale={[1.2, 0.7, 0.5]} material={eye}>
                    <sphereGeometry args={[0.014, 16, 10]} />
                  </mesh>
                </group>
              ))}
              {handle('head')}
            </group>
          </group>
          {/* руки */}
          {([1, -1] as const).map((k) => {
            const side = k > 0 ? 'L' : 'R'
            return (
              <group key={k} position={[k * sh, 0.395, 0]} {...J(`shoulder${side}` as JointId)}>
                <Limb length={0.28} r1={female ? 0.048 : 0.058} r2={female ? 0.036 : 0.044} material={topMat} />
                {handle(`shoulder${side}` as JointId)}
                <group position={[0, -0.28, 0]} {...J(`elbow${side}` as JointId)}>
                  <Limb length={0.245} r1={female ? 0.035 : 0.043} r2={female ? 0.026 : 0.031} material={skin} />
                  {handle(`elbow${side}` as JointId)}
                  <group position={[0, -0.245, 0]} {...J(`wrist${side}` as JointId)}>
                    <mesh position={[0, -0.075, 0.005]} scale={[0.55, 1, 1]} material={skin} castShadow>
                      <capsuleGeometry args={[0.035, 0.08, 6, 16]} />
                    </mesh>
                    {handle(`wrist${side}` as JointId)}
                  </group>
                </group>
              </group>
            )
          })}
        </group>
        {/* ноги */}
        {([1, -1] as const).map((k) => {
          const side = k > 0 ? 'L' : 'R'
          return (
            <group key={k} position={[k * hipX, -0.02, 0]} {...J(`hip${side}` as JointId)}>
              <Limb length={0.43} r1={female ? 0.082 : 0.08} r2={0.05} material={bodyMat} />
              {handle(`hip${side}` as JointId)}
              <group position={[0, -0.43, 0]} {...J(`knee${side}` as JointId)}>
                <Limb length={0.41} r1={0.05} r2={0.033} material={bodyMat} />
                {handle(`knee${side}` as JointId)}
                <group position={[0, -0.41, 0]} {...J(`ankle${side}` as JointId)}>
                  <mesh position={[0, -0.028, 0.06]} rotation-x={Math.PI / 2} scale={[0.8, 1, 0.55]} material={skin} castShadow receiveShadow>
                    <capsuleGeometry args={[0.042, 0.15, 6, 16]} />
                  </mesh>
                  {handle(`ankle${side}` as JointId)}
                </group>
              </group>
            </group>
          )
        })}
      </group>
      {selected && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, 0]} {...editorOnly}>
          <ringGeometry args={[0.36, 0.38, 64]} />
          <meshBasicMaterial color="#E2231A" toneMapped={false} />
        </mesh>
      )}
    </group>
  )
}
