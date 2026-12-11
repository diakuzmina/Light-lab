import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { useScene } from '../store/scene'
import { aspectValue, verticalFov } from '../lib/optics'
import { editorOnly, rig } from './editorObjects'

const body = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.5, metalness: 0.2 })
const rubber = new THREE.MeshStandardMaterial({ color: '#0a0a0b', roughness: 0.95 })
const alu = new THREE.MeshStandardMaterial({ color: '#2a2b2f', roughness: 0.35, metalness: 0.8 })
const glass = new THREE.MeshPhysicalMaterial({ color: '#0b1020', roughness: 0.05, metalness: 0.1, clearcoat: 1 })
const red = new THREE.MeshBasicMaterial({ color: '#E2231A' })

function Tripod({ height }: { height: number }) {
  const legLen = (height - 0.1) / Math.cos(0.38)
  return (
    <group>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 2
        return (
          <group key={i} position={[0, height - 0.12, 0]} rotation-y={a}>
            <mesh position={[0, (-legLen * Math.cos(0.38)) / 2, (Math.sin(0.38) * legLen) / 2]} rotation-x={-0.38} material={alu} castShadow>
              <cylinderGeometry args={[0.012, 0.009, legLen, 8]} />
            </mesh>
          </group>
        )
      })}
      <mesh position={[0, height - 0.08, 0]} material={body}>
        <cylinderGeometry args={[0.04, 0.035, 0.1, 16]} />
      </mesh>
    </group>
  )
}

export function PhysicalCamera({ selected, onSelect }: { selected: boolean; onSelect: (e: ThreeEvent<MouseEvent>) => void }) {
  const cam = useScene((s) => s.camera)
  const head = useRef<THREE.Group>(null)
  const pcam = useRef<THREE.PerspectiveCamera>(null)
  const frustumLine = useRef<THREE.LineSegments>(null)

  const target = useMemo(() => new THREE.Vector3(...cam.target), [cam.target])
  const fov = verticalFov(cam.sensorId, cam.aspect, cam.focal)
  const aspect = aspectValue(cam.aspect)
  const lensLen = 0.05 + Math.min(0.2, cam.focal * 0.0011)

  useLayoutEffect(() => {
    head.current?.lookAt(target)
    if (pcam.current) {
      pcam.current.fov = fov
      pcam.current.aspect = aspect
      pcam.current.near = 0.05
      pcam.current.far = 700
      pcam.current.updateProjectionMatrix()
      rig.physCamera = pcam.current
    }
    // Контур піраміди кадру до відстані фокусування
    if (frustumLine.current) {
      const d = target.distanceTo(new THREE.Vector3(...cam.position))
      const h = Math.tan(((fov / 2) * Math.PI) / 180) * d
      const w = h * aspect
      const pts = [
        [0, 0, 0], [-w, -h, d], [0, 0, 0], [w, -h, d], [0, 0, 0], [w, h, d], [0, 0, 0], [-w, h, d],
        [-w, -h, d], [w, -h, d], [w, -h, d], [w, h, d], [w, h, d], [-w, h, d], [-w, h, d], [-w, -h, d],
      ].map((p) => new THREE.Vector3(...p))
      ;(frustumLine.current.geometry as THREE.BufferGeometry).setFromPoints(pts)
    }
  }, [target, fov, aspect, cam.position])

  return (
    <group>
      <group position={[cam.position[0], 0, cam.position[2]]} onClick={onSelect} visible={cam.visible} {...editorOnly}>
        <Tripod height={Math.max(0.4, cam.position[1] - 0.06)} />
      </group>
      <group ref={head} position={cam.position}>
        {/* камера як обʼєкт у сцені: у видошукачі її не видно */}
        <group onClick={onSelect} visible={cam.visible} {...editorOnly}>
          {/* +Z дивиться на ціль; корпус позаду, обʼєктив спереду */}
          <mesh position={[0, 0, -0.03]} material={body} castShadow>
            <boxGeometry args={[0.13, 0.075, 0.05]} />
          </mesh>
          <mesh position={[0.05, -0.004, 0.0]} material={rubber}>
            <boxGeometry args={[0.035, 0.07, 0.03]} />
          </mesh>
          <mesh position={[-0.035, 0.045, -0.035]} material={body}>
            <boxGeometry args={[0.04, 0.02, 0.035]} />
          </mesh>
          <mesh position={[0.03, 0.04, -0.03]} material={alu} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.009, 0.009, 0.01, 16]} />
          </mesh>
          <mesh position={[0, -0.002, lensLen / 2 + 0.0]} rotation-x={Math.PI / 2} material={rubber} castShadow>
            <cylinderGeometry args={[0.034, 0.03, lensLen, 32]} />
          </mesh>
          <mesh position={[0, -0.002, lensLen + 0.001]} rotation-x={Math.PI / 2} material={glass}>
            <cylinderGeometry args={[0.028, 0.028, 0.002, 32]} />
          </mesh>
          <mesh position={[0, -0.002, lensLen * 0.75]} rotation-x={Math.PI / 2} material={red}>
            <cylinderGeometry args={[0.0345, 0.0345, 0.003, 32]} />
          </mesh>
          {cam.prism?.enabled && (
            // трикутна призма в руці перед обʼєктивом, ребро повернуте за кутом
            <group position={[0, -0.002, lensLen + 0.03]} rotation-z={(cam.prism.angle * Math.PI) / 180}>
              <mesh position={[0, -0.034 + cam.prism.coverage * 0.03, 0]} rotation-y={Math.PI / 2} material={glass}>
                <cylinderGeometry args={[0.014, 0.014, 0.09, 3]} />
              </mesh>
            </group>
          )}
          {selected && (
            <lineSegments ref={frustumLine}>
              <bufferGeometry />
              <lineBasicMaterial color="#E2231A" transparent opacity={0.8} toneMapped={false} />
            </lineSegments>
          )}
        </group>
        {/* Справжня камера кадру: three.js камери дивляться в −Z, тож розвертаємо */}
        <perspectiveCamera ref={pcam} rotation-y={Math.PI} position={[0, 0, 0.02]} />
      </group>
    </group>
  )
}
