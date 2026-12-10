import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { useScene, isLightActive, type LightItem } from '../../store/scene'
import { getFixture, getModifier } from '../../data/fixtures'
import { computeEmission, illuminanceOnAxis } from '../../lib/lightPhysics'
import { editorOnly } from '../editorObjects'
import { Head } from './Heads'
import { ModifierMesh, isReversed, reversedHeadZ } from './Modifiers'
import { StandMesh } from './Stands'
import { doorCut, makeMaskTexture } from './masks'

RectAreaLightUniformsLib.init()

const OFF_LUMINANCE = 40

type Props = {
  light: LightItem
  selected: boolean
  shadowAllowed: boolean
  dragging: boolean
  onSelect: (e: ThreeEvent<MouseEvent>) => void
}

export function Fixture({ light: l, selected, shadowAllowed, dragging, onSelect }: Props) {
  const camera = useScene((s) => s.camera)
  const active = useScene((s) => isLightActive(l, s))
  const roomHeight = useScene((s) => s.studio.roomHeight)
  const view = useScene((s) => s.view)
  const fx = getFixture(l.fixtureId)
  const mod = getModifier(l.modifierId)
  const em = useMemo(() => computeEmission(l, camera), [l, camera])

  const head = useRef<THREE.Group>(null)
  const rect = useRef<THREE.RectAreaLight>(null)
  const spot = useRef<THREE.SpotLight>(null)
  const point = useRef<THREE.PointLight>(null)
  const cone = useRef<THREE.LineSegments>(null)

  const pos = useMemo(() => new THREE.Vector3(...l.position), [l.position])
  const target = useMemo(() => new THREE.Vector3(...l.target), [l.target])
  const dir = useMemo(() => target.clone().sub(pos).normalize(), [pos, target])
  const reversed = isReversed(mod)
  const facePos = useMemo(() => pos.clone().addScaledVector(dir, em.emitOffset), [pos, dir, em.emitOffset])
  const dist = facePos.distanceTo(target)
  const isBulb = fx.head === 'bulb'
  const headQuat = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.copy(pos)
    o.lookAt(target)
    return o.quaternion.clone()
  }, [pos, target])

  const color = useMemo(() => new THREE.Color(...em.color), [em.color])
  const faceColor = useMemo(() => color.clone().multiplyScalar(active ? Math.max(em.faceL, OFF_LUMINANCE) : OFF_LUMINANCE), [color, em.faceL, active])

  // Маска шторок / ножів (верх, низ, ліво, право — як дивитися вздовж променя).
  const maskKey = em.masked ? (mod.kind === 'optical' ? l.mod.blades : l.mod.doors).join(',') + mod.kind + l.mod.edge : ''
  const mask = useMemo(() => {
    if (!em.masked) return null
    const c = mod.kind === 'optical' ? l.mod.blades : l.mod.doors.map(doorCut)
    const tex = makeMaskTexture([c[0], c[1], c[2], c[3]], mod.kind === 'optical' ? (1 - l.mod.edge) * 0.6 : 0.6)
    return tex
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maskKey])
  useEffect(() => () => mask?.dispose(), [mask])
  if (mask) {
    mask.center.set(0.5, 0.5)
    mask.rotation = (-l.roll * Math.PI) / 180
  }

  useLayoutEffect(() => {
    if (head.current && !isBulb) head.current.lookAt(target)
    if (spot.current) {
      spot.current.target.position.copy(target)
      spot.current.target.updateMatrixWorld()
    }
    if (cone.current) {
      // контур променя: зовнішній кут і зона «пера» (penumbra)
      const outer = Math.min(em.beamDeg, 150) / 2
      const inner = outer * (1 - Math.min(0.9, em.spotPenumbra * 0.6))
      const pts: THREE.Vector3[] = []
      const ring = (deg: number, n: number) => {
        const r = Math.tan((deg * Math.PI) / 180) * dist
        const out: THREE.Vector3[] = []
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2
          out.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, dist))
        }
        return out
      }
      const o = ring(outer, 48)
      const inn = ring(inner, 48)
      for (let i = 0; i < o.length; i++) pts.push(o[i], o[(i + 1) % o.length])
      for (let i = 0; i < inn.length; i += 2) pts.push(inn[i], inn[(i + 1) % inn.length])
      for (let k = 0; k < 4; k++) pts.push(new THREE.Vector3(0, 0, 0), o[k * 12])
      ;(cone.current.geometry as THREE.BufferGeometry).setFromPoints(pts)
    }
  }, [target, pos, facePos, dist, em.beamDeg, em.spotPenumbra, isBulb, selected, view])

  // Ефекти RGB-приладів: модуляція інтенсивності/кольору в кожному кадрі
  const baseFace = useRef(new WeakMap<THREE.Material, THREE.Color>())
  useEffect(() => {
    baseFace.current = new WeakMap()
  }, [faceColor, l.effect])
  useFrame(({ clock }) => {
    if (l.effect === 'none' || !active) return
    const t = clock.elapsedTime
    let f = 1
    let tint: THREE.Color | null = null
    if (l.effect === 'pulse') f = 0.55 + 0.45 * Math.sin(t * Math.PI * 1.6)
    if (l.effect === 'fire') f = 0.7 + 0.18 * Math.sin(t * 13.1) + 0.12 * Math.sin(t * 27.7 + 1.3) * Math.sin(t * 3.1)
    if (l.effect === 'police') tint = Math.floor(t * 3) % 2 ? new THREE.Color(1.6, 0.05, 0.05) : new THREE.Color(0.05, 0.15, 2.4)
    if (l.effect === 'lightning') f = Math.sin(t * 9) > 0.97 || Math.sin(t * 2.3 + 1) > 0.995 ? 2.5 : 0.04
    if (rect.current) rect.current.intensity = em.areaL * f
    if (spot.current) spot.current.intensity = em.spotI * f
    if (point.current) point.current.intensity = em.pointI * f
    const lightColor = tint ?? color
    rect.current?.color.copy(lightColor)
    spot.current?.color.copy(lightColor)
    point.current?.color.copy(lightColor)
    head.current?.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined
      if (!m || !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial || m.toneMapped !== false) return
      let base = baseFace.current.get(m)
      if (!base) {
        base = m.color.clone()
        baseFace.current.set(m, base)
      }
      m.color.copy(base).multiplyScalar(f)
      if (tint) m.color.multiply(tint)
    })
  })

  const castsShadow = active && l.castShadow && shadowAllowed
  const lit = active ? 1 : 0
  const showHelpers = selected && view !== 'camera'

  // Положення приладу в «реверсних» насадках (світить у парасолю)
  const headZ = reversed ? reversedHeadZ(mod, l.mod) : 0

  return (
    <group visible={l.visible}>
      <group onClick={onSelect}>
        <StandMesh head={l.position} target={l.target} stand={l.stand} roomHeight={roomHeight} />
      </group>
      <group ref={head} position={l.position} onClick={onSelect}>
        <group rotation-z={(l.roll * Math.PI) / 180}>
          <group position-z={headZ} rotation-y={reversed ? Math.PI : 0}>
            <Head type={fx.head} faceColor={faceColor} length={fx.length} showBulb={mod.kind === 'bare' || reversed} />
          </group>
          <ModifierMesh mod={mod} o={l.mod} faceColor={faceColor} />
          {(mod.kind === 'tubediff' || mod.kind === 'paneldiff') && (
            <mesh position={[0, 0, mod.kind === 'paneldiff' ? 0.005 : 0]}>
              {mod.kind === 'paneldiff' ? <planeGeometry args={[0.32, 0.32]} /> : <cylinderGeometry args={[0.04, 0.04, fx.length ?? 1, 20, 1, true]} />}
              <meshBasicMaterial color={faceColor} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          )}
          {em.mode === 'area' && (
            <rectAreaLight
              ref={rect}
              position={[0, 0, em.emitOffset]}
              rotation-y={Math.PI}
              width={em.areaW}
              height={em.areaH}
              color={color}
              intensity={em.areaL * lit}
            />
          )}
        </group>
      </group>
      {em.spotI > 0 && (
        <spotLight
          ref={spot}
          position={facePos}
          color={color}
          intensity={em.spotI * lit}
          angle={Math.min(Math.PI / 2 - 0.01, em.spotHalf)}
          penumbra={em.spotPenumbra}
          decay={2}
          distance={0}
          map={mask}
          castShadow={castsShadow || (!!mask && active)}
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.025}
          shadow-radius={em.shadowRadius}
          shadow-camera-near={0.15}
          shadow-camera-far={25}
        />
      )}
      {em.pointI > 0 && (
        <pointLight
          ref={point}
          position={facePos}
          color={color}
          intensity={em.pointI * lit}
          decay={2}
          distance={0}
          castShadow={castsShadow}
          shadow-mapSize={[512, 512]}
          shadow-bias={-0.002}
          shadow-radius={em.shadowRadius}
          shadow-camera-near={0.1}
          shadow-camera-far={20}
        />
      )}
      {showHelpers && !isBulb && (
        <group position={facePos} quaternion={headQuat} {...editorOnly}>
          <lineSegments ref={cone} {...editorOnly}>
            <bufferGeometry />
            <lineBasicMaterial color="#E2231A" transparent opacity={0.75} toneMapped={false} />
          </lineSegments>
        </group>
      )}
      {(showHelpers || dragging) && view !== 'camera' && (
        <DistanceLabel l={l} facePos={facePos} dist={dist} lux={active ? illuminanceOnAxis(em, dist) : 0} shutter={camera.shutter} iso={camera.iso} />
      )}
    </group>
  )
}

function DistanceLabel({ l, facePos, dist, lux, shutter, iso }: { l: LightItem; facePos: THREE.Vector3; dist: number; lux: number; shutter: number; iso: number }) {
  // інцидентний вимір на осі: діафрагма для «правильної» експозиції
  const N = Math.sqrt((lux * shutter * iso) / 250)
  const dx = l.position[0] - l.target[0]
  const dz = l.position[2] - l.target[2]
  const az = Math.round((Math.atan2(dx, dz) * 180) / Math.PI)
  const tilt = Math.round((Math.atan2(l.position[1] - l.target[1], Math.hypot(dx, dz)) * 180) / Math.PI)
  return (
    <Html position={[facePos.x, facePos.y + 0.35, facePos.z]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      <div className="dist-label mono">
        <b>{dist.toFixed(2)} м</b> · {az}° · ↓{tilt}°{lux > 0 ? ` · f/${N.toFixed(1)}` : ''}
      </div>
    </Html>
  )
}
