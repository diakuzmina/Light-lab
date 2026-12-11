import { useMemo } from 'react'
import * as THREE from 'three'
import type { StandConf, Vec3 } from '../../store/scene'
import { M } from './materials'

/** Геометрія стійки у світових координатах: де основа, де верх колони і як іде важіль до приладу. */
export function standLayout(head: Vec3, target: Vec3, stand: StandConf) {
  const hasArm = stand.type === 'cstand' || stand.type === 'boom'
  if (!hasArm) return { base: [head[0], 0, head[2]] as Vec3, top: [head[0], head[1] - 0.06, head[2]] as Vec3, yaw: 0 }
  // Напрям важеля в плані: автоматично — від стійки до приладу в бік цілі (колона позаду приладу)
  const auto = Math.atan2(target[0] - head[0], target[2] - head[2])
  const yaw = stand.armYaw == null ? auto : (stand.armYaw * Math.PI) / 180
  const el = (stand.armElev * Math.PI) / 180
  const L = stand.armLength
  const top: Vec3 = [head[0] - Math.sin(yaw) * Math.cos(el) * L, head[1] - Math.sin(el) * L, head[2] - Math.cos(yaw) * Math.cos(el) * L]
  return { base: [top[0], 0, top[2]] as Vec3, top, yaw }
}

export function Rod({ from, to, r, material = M.metal }: { from: Vec3; to: Vec3; r: number; material?: THREE.Material }) {
  const { pos, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const d = b.clone().sub(a)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())
    return { pos: a.add(b).multiplyScalar(0.5), quat: q, len: d.length() }
  }, [from, to])
  if (len < 1e-3) return null
  return (
    <mesh position={pos} quaternion={quat} material={material} castShadow>
      <cylinderGeometry args={[r, r, len, 10]} />
    </mesh>
  )
}

export function Legs({ collar, spread, rot = 0, sandbags }: { collar: number; spread: number; rot?: number; sandbags?: boolean }) {
  return (
    <>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6 + rot
        const foot: Vec3 = [Math.cos(a) * spread, 0.01, Math.sin(a) * spread]
        return (
          <group key={i}>
            <Rod from={[0, collar, 0]} to={foot} r={0.009} />
            {sandbags && i === 0 && (
              <mesh position={[Math.cos(a) * spread * 0.7, 0.05, Math.sin(a) * spread * 0.7]} rotation-y={-a} material={M.sand} castShadow>
                <boxGeometry args={[0.32, 0.09, 0.16]} />
              </mesh>
            )}
          </group>
        )
      })}
      <mesh position={[0, collar, 0]} material={M.plastic}>
        <cylinderGeometry args={[0.028, 0.028, 0.08, 12]} />
      </mesh>
    </>
  )
}

/** Телескопічна колона з 3 секцій */
export function Column({ from, height }: { from: number; height: number }) {
  const segs = [
    { r: 0.017, a: from, b: from + (height - from) * 0.45 },
    { r: 0.0135, a: from + (height - from) * 0.4, b: from + (height - from) * 0.78 },
    { r: 0.0105, a: from + (height - from) * 0.73, b: height },
  ]
  return (
    <>
      {segs.map((s, i) => (
        <group key={i}>
          <mesh position={[0, (s.a + s.b) / 2, 0]} material={M.metal} castShadow>
            <cylinderGeometry args={[s.r, s.r, Math.max(0.01, s.b - s.a), 12]} />
          </mesh>
          {i < 2 && (
            <mesh position={[0, s.b - 0.02, 0]} material={M.plastic}>
              <cylinderGeometry args={[s.r + 0.008, s.r + 0.008, 0.045, 12]} />
            </mesh>
          )}
        </group>
      ))}
    </>
  )
}

export function StandMesh({ head, target, stand, roomHeight }: { head: Vec3; target: Vec3; stand: StandConf; roomHeight: number }) {
  const L = standLayout(head, target, stand)
  const [bx, , bz] = L.base
  const colH = Math.max(0.1, L.top[1])

  switch (stand.type) {
    case 'air20':
    case 'air28':
    case 'air38':
      return (
        <group position={[bx, 0, bz]}>
          <Legs collar={0.5} spread={stand.type === 'air38' ? 0.72 : 0.6} />
          <Column from={0.45} height={colH} />
        </group>
      )
    case 'floor':
      return (
        <group position={[bx, 0, bz]}>
          {[0, 1, 2].map((i) => {
            const a = (i / 3) * Math.PI * 2
            return <Rod key={i} from={[0, 0.03, 0]} to={[Math.cos(a) * 0.22, 0.01, Math.sin(a) * 0.22]} r={0.01} />
          })}
          <Rod from={[0, 0.02, 0]} to={[0, colH, 0]} r={0.014} />
        </group>
      )
    case 'cstand':
    case 'boom': {
      const isBoom = stand.type === 'boom'
      const back: Vec3 = isBoom
        ? [L.top[0] - (head[0] - L.top[0]) * 0.45, L.top[1] - (head[1] - L.top[1]) * 0.45, L.top[2] - (head[2] - L.top[2]) * 0.45]
        : L.top
      return (
        <group>
          <group position={[bx, 0, bz]}>
            {isBoom ? <Legs collar={0.55} spread={0.75} sandbags /> : <CStandBase />}
            <Column from={isBoom ? 0.5 : 0.62} height={colH} />
            {/* головка (grip head) */}
            <mesh position={[0, colH, 0]} material={M.chrome}>
              <cylinderGeometry args={[0.035, 0.035, 0.05, 16]} />
            </mesh>
          </group>
          <Rod from={isBoom ? back : L.top} to={head} r={isBoom ? 0.016 : 0.011} material={M.chrome} />
          {isBoom && (
            <mesh position={back} material={M.metal} castShadow>
              <cylinderGeometry args={[0.07, 0.07, 0.12, 16]} />
            </mesh>
          )}
        </group>
      )
    }
    case 'rail': {
      const ceil = roomHeight - 0.02
      const mid = (ceil + head[1]) / 2
      return (
        <group>
          {/* рейка вздовж X під стелею */}
          <mesh position={[0, ceil - 0.03, head[2]]} material={M.alu}>
            <boxGeometry args={[8, 0.05, 0.06]} />
          </mesh>
          <mesh position={[head[0], ceil - 0.08, head[2]]} material={M.metal}>
            <boxGeometry args={[0.18, 0.06, 0.12]} />
          </mesh>
          {/* пантограф — ромби */}
          <Rod from={[head[0] - 0.12, ceil - 0.1, head[2]]} to={[head[0] + 0.12, mid, head[2]]} r={0.008} />
          <Rod from={[head[0] + 0.12, ceil - 0.1, head[2]]} to={[head[0] - 0.12, mid, head[2]]} r={0.008} />
          <Rod from={[head[0] - 0.12, mid, head[2]]} to={[head[0] + 0.03, head[1] + 0.08, head[2]]} r={0.008} />
          <Rod from={[head[0] + 0.12, mid, head[2]]} to={[head[0] - 0.03, head[1] + 0.08, head[2]]} r={0.008} />
        </group>
      )
    }
    case 'cable':
      return <Rod from={[head[0], head[1] + 0.05, head[2]]} to={[head[0], roomHeight, head[2]]} r={0.003} material={M.rubber} />
    case 'clamp':
      return (
        <mesh position={[head[0], head[1] - 0.08, head[2]]} material={M.chrome}>
          <boxGeometry args={[0.05, 0.06, 0.04]} />
        </mesh>
      )
  }
}

/** Основа С-стенда: «черепаха» з трьох ніг різної висоти */
export function CStandBase() {
  return (
    <group>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.3
        const y = 0.05 + i * 0.09
        return (
          <group key={i}>
            <Rod from={[0, y, 0]} to={[Math.cos(a) * 0.48, y, Math.sin(a) * 0.48]} r={0.011} />
            <mesh position={[Math.cos(a) * 0.48, y / 2, Math.sin(a) * 0.48]} material={M.rubber}>
              <cylinderGeometry args={[0.013, 0.013, y, 8]} />
            </mesh>
          </group>
        )
      })}
      <mesh position={[0.25, 0.12, 0]} material={M.sand} castShadow>
        <boxGeometry args={[0.3, 0.09, 0.16]} />
      </mesh>
      {/* нижня труба основи: від ніжок до першої секції колони (з 0.62 м) */}
      <mesh position={[0, 0.34, 0]} material={M.metal} castShadow>
        <cylinderGeometry args={[0.019, 0.019, 0.64, 12]} />
      </mesh>
    </group>
  )
}
