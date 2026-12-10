import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { MeshReflectorMaterial } from '@react-three/drei'
import { useScene } from '../store/scene'
import { computeBounce } from '../lib/bounce'
import { buildCycGeometry } from './cycGeometry'
import { concreteTexture, woodTexture } from './textures'

export const CYC_Z_BACK = -3

function FloorSurface() {
  const floor = useScene((s) => s.studio.floor)
  const roomW = useScene((s) => s.studio.roomWidth)
  const roomD = useScene((s) => s.studio.roomDepth)
  const cycColor = useScene((s) => s.studio.cycColor)

  const concrete = useMemo(() => {
    const t = concreteTexture().clone()
    t.repeat.set(roomW / 4, roomD / 4)
    t.needsUpdate = true
    return t
  }, [roomW, roomD])
  const wood = useMemo(() => {
    const t = woodTexture().clone()
    t.repeat.set(roomW / 3, roomD / 3)
    t.needsUpdate = true
    return t
  }, [roomW, roomD])

  const zCenter = CYC_Z_BACK + roomD / 2 - 1
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, zCenter]} receiveShadow>
      <planeGeometry args={[roomW, roomD]} />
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
  const zCenter = CYC_Z_BACK + st.roomDepth / 2 - 1
  // Грані BoxGeometry: +x, −x, +y (стеля), −y (підлога — не малюємо, її дає FloorSurface), +z, −z
  const materials = useMemo(() => {
    const wall = new THREE.MeshStandardMaterial({ color: st.wallColor, roughness: 0.9, side: THREE.BackSide })
    const ceil = new THREE.MeshStandardMaterial({ color: st.ceilingColor, roughness: 0.95, side: THREE.BackSide })
    const none = new THREE.MeshBasicMaterial({ visible: false })
    return [wall, wall, ceil, none, wall, wall]
  }, [st.wallColor, st.ceilingColor])
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  return (
    <mesh position={[0, st.roomHeight / 2, zCenter]} material={materials} userData={{ room: true }}>
      {/* BackSide — зовні камера бачить приміщення як «ляльковий будиночок» */}
      <boxGeometry args={[st.roomWidth, st.roomHeight, st.roomDepth]} />
    </mesh>
  )
}

/**
 * Навколишнє світло. Ambient у three.js у фізичному режимі — це освітленість (лк).
 * Відтінок береться з кольорів стін/стелі, бо саме вони відбивають розсіяне світло.
 */
function Ambient() {
  // чорні панелі поруч із моделлю «зʼїдають» частину розсіяного світла
  const lux = useScene((s) => s.studio.ambientLux * computeBounce(s).ambientFactor)
  const wall = useScene((s) => s.studio.wallColor)
  const ceil = useScene((s) => s.studio.ceilingColor)
  const sky = useMemo(() => new THREE.Color(ceil).lerp(new THREE.Color('#ffffff'), 0.65), [ceil])
  const ground = useMemo(() => new THREE.Color(wall).lerp(new THREE.Color('#ffffff'), 0.4), [wall])
  return <hemisphereLight args={[sky, ground, lux]} />
}

export function Studio() {
  return (
    <group>
      <Room />
      <FloorSurface />
      <Cyclorama />
      <Ambient />
    </group>
  )
}
