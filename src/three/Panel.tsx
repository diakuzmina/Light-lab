import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Html } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useScene, panelLabel, type PanelItem, type Vec3 } from '../store/scene'
import { getPanel, SURFACES, type SurfaceId } from '../data/panels'
import { computeBounce } from '../lib/bounce'
import { coneSolidAngle } from '../lib/lightPhysics'
import { editorOnly } from './editorObjects'
import { CStandBase, Column, Legs, Rod } from './lights/Stands'
import { M } from './lights/materials'

const DEG = Math.PI / 180

const surfaceMats = new Map<string, THREE.Material>()
function surfaceMaterial(id: SurfaceId) {
  const hit = surfaceMats.get(id)
  if (hit) return hit
  const s = SURFACES[id]
  let m: THREE.Material
  if (s.spec > 0) {
    // срібло/золото: зімʼята металізована тканина
    m = new THREE.MeshStandardMaterial({ color: s.hex, metalness: 0.9, roughness: id === 'sunfire' ? 0.42 : 0.32 })
  } else {
    m = new THREE.MeshStandardMaterial({ color: s.hex, roughness: id === 'black' ? 0.97 : 0.9 })
  }
  surfaceMats.set(id, m)
  return m
}

type Props = { panel: PanelItem; selected: boolean; dragging: boolean; onSelect: (e: ThreeEvent<MouseEvent>) => void }

export function Panel({ panel: p, selected, dragging, onSelect }: Props) {
  const d = getPanel(p.typeId)
  const em = useScene((s) => computeBounce(s).panels[p.id])
  const view = useScene((s) => s.view)
  const isScrim = d.kind === 'scrim'
  const rot = useMemo(() => new THREE.Euler(p.pitch * DEG, p.yaw * DEG, p.roll * DEG, 'YXZ'), [p.pitch, p.yaw, p.roll])
  const normal = useMemo(() => new THREE.Vector3(0, 0, 1).applyEuler(rot), [rot])
  const front = surfaceMaterial(p.surface)
  const back = d.flip ? surfaceMaterial(p.surface === 'black' ? 'white' : 'black') : d.back ? surfaceMaterial(d.back) : isScrim ? null : surfaceMaterial('black')

  // Тканина скріму світиться пропущеним світлом (яскравість L у кд/м²)
  const scrimMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: SURFACES[p.surface].hex, roughness: 1, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }),
    [p.surface],
  )
  useEffect(() => () => scrimMat.dispose(), [scrimMat])
  const glowL = isScrim && em?.area ? em.area.L * (em.area.w * em.area.h) / (d.w * d.h) : 0
  scrimMat.emissive.setRGB(...((em?.area?.color ?? [1, 1, 1]) as [number, number, number])).multiplyScalar(glowL)

  const area = em?.area
  const share = em?.shadowShare ?? 0
  const areaL = area ? area.L * (1 - share) : 0
  const areaColor = useMemo(() => new THREE.Color(...(area?.color ?? [1, 1, 1])), [area?.color])
  const shadowI = area && share > 0 ? (share * Math.PI * area.L * area.w * area.h) / coneSolidAngle(120) : 0

  const spec = em?.spot
  const specRef = useRef<THREE.SpotLight>(null)
  const shRef = useRef<THREE.SpotLight>(null)
  const center = useMemo(() => new THREE.Vector3(...p.position), [p.position])
  useLayoutEffect(() => {
    if (specRef.current && spec) {
      specRef.current.target.position.copy(center).add(new THREE.Vector3(...spec.dir))
      specRef.current.target.updateMatrixWorld()
    }
    if (shRef.current) {
      shRef.current.target.position.copy(center).addScaledVector(normal, 2)
      shRef.current.target.updateMatrixWorld()
    }
  }, [spec, center, normal, shadowI])

  const showHelpers = (selected || dragging) && view !== 'camera'
  const thick = d.kind === 'neg' || d.mount === 'floor' ? 0.05 : d.mount === 'rolling' ? 0.03 : 0.012

  return (
    <group visible={p.visible}>
      <group position={p.position} rotation={rot} onClick={onSelect} userData={{ drag: { type: 'panel', id: p.id } }}>
        {/* Полотно */}
        {isScrim ? (
          <mesh material={scrimMat} castShadow userData={{ scrim: SURFACES[p.surface].transmit ?? 0.5 }}>
            <planeGeometry args={[d.w, d.h]} />
          </mesh>
        ) : d.shape === 'disc' ? (
          <>
            <mesh position-z={0.003} material={front} castShadow receiveShadow>
              <circleGeometry args={[d.w / 2, 48]} />
            </mesh>
            <mesh position-z={-0.003} rotation-y={Math.PI} material={back ?? M.fabric} castShadow receiveShadow>
              <circleGeometry args={[d.w / 2, 48]} />
            </mesh>
          </>
        ) : (
          <>
            <mesh position-z={thick / 2} material={front} castShadow receiveShadow>
              <planeGeometry args={[d.w, d.h]} />
            </mesh>
            <mesh position-z={-thick / 2} rotation-y={Math.PI} material={back ?? M.fabric} castShadow receiveShadow>
              <planeGeometry args={[d.w, d.h]} />
            </mesh>
          </>
        )}
        {/* Рама / обідок */}
        {d.shape === 'disc' ? (
          <mesh material={M.rubber}>
            <torusGeometry args={[d.w / 2, 0.006, 6, 64]} />
          </mesh>
        ) : (
          <Frame w={d.w} h={d.h} t={d.mount === 'floor' ? thick : 0.018} material={d.mount === 'floor' ? (back ?? M.fabric) : M.metal} />
        )}
        {d.mount === 'rolling' && <RollingBase w={d.w} h={d.h} y={p.position[1]} />}
        {/* Друга половина V-flat — щоб стояв сам */}
        {d.mount === 'floor' && (
          // друга стулка йде від лівого краю вперед; внутрішній бік (−Z стулки) — робоча поверхня
          <group position={[-d.w / 2, 0, -thick / 2]} rotation-y={-Math.PI / 2}>
            <mesh position={[d.w / 2, 0, 0]} material={[M.fabric, M.fabric, M.fabric, M.fabric, back ?? M.fabric, front]} castShadow receiveShadow>
              <boxGeometry args={[d.w, d.h, thick]} />
            </mesh>
          </group>
        )}
        {/* Нове джерело: дифузна частина (RectAreaLight світить у свій −Z) */}
        {area && areaL > 0.01 && (
          <rectAreaLight position-z={0.02} rotation-y={Math.PI} width={area.w} height={area.h} color={areaColor} intensity={areaL} userData={{ virtual: true, meter: p.id }} />
        )}
        {showHelpers && <SelectionOutline w={d.w} h={d.h} disc={d.shape === 'disc'} />}
      </group>

      {spec && spec.I > 0.01 && (
        <spotLight
          ref={specRef}
          position={p.position}
          color={new THREE.Color(...spec.color)}
          intensity={spec.I}
          userData={{ virtual: true, meter: p.id }}
          angle={Math.min(1.4, spec.half * 1.3)}
          penumbra={0.75}
          decay={2}
          distance={0}
        />
      )}
      {shadowI > 0.01 && (
        <spotLight
          ref={shRef}
          position={[p.position[0] + normal.x * 0.05, p.position[1] + normal.y * 0.05, p.position[2] + normal.z * 0.05]}
          color={areaColor}
          intensity={shadowI}
          userData={{ virtual: true, meter: p.id }}
          angle={Math.PI / 3}
          penumbra={1}
          decay={2}
          distance={0}
          castShadow
          shadow-mapSize={[512, 512]}
          shadow-radius={18}
          shadow-bias={-0.0005}
          shadow-normalBias={0.03}
          shadow-camera-near={0.1}
          shadow-camera-far={20}
        />
      )}

      <PanelStand p={p} />

      {showHelpers && (
        <Html position={[p.position[0], p.position[1] + d.h / 2 + 0.25, p.position[2]]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="dist-label mono">
            <b>{panelLabel(p)}</b> · {SURFACES[p.surface].name.toLowerCase()}
            {em ? ` · ${Math.round(em.incomingLux).toLocaleString('uk')} лк` : ''}
          </div>
        </Html>
      )}
    </group>
  )
}

function Frame({ w, h, t, material }: { w: number; h: number; t: number; material: THREE.Material }) {
  return (
    <>
      <mesh position={[0, h / 2, 0]} material={material}>
        <boxGeometry args={[w + t, t, t]} />
      </mesh>
      <mesh position={[0, -h / 2, 0]} material={material}>
        <boxGeometry args={[w + t, t, t]} />
      </mesh>
      <mesh position={[w / 2, 0, 0]} material={material}>
        <boxGeometry args={[t, h, t]} />
      </mesh>
      <mesh position={[-w / 2, 0, 0]} material={material}>
        <boxGeometry args={[t, h, t]} />
      </mesh>
    </>
  )
}

function SelectionOutline({ w, h, disc }: { w: number; h: number; disc: boolean }) {
  const geom = useMemo(() => {
    const ring: THREE.Vector3[] = []
    if (disc) {
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2
        ring.push(new THREE.Vector3(Math.cos(a) * (w / 2 + 0.03), Math.sin(a) * (h / 2 + 0.03), 0))
      }
    } else {
      const x = w / 2 + 0.03
      const y = h / 2 + 0.03
      ring.push(new THREE.Vector3(-x, -y, 0), new THREE.Vector3(x, -y, 0), new THREE.Vector3(x, y, 0), new THREE.Vector3(-x, y, 0))
    }
    const pts: THREE.Vector3[] = []
    ring.forEach((v, i) => pts.push(v, ring[(i + 1) % ring.length]))
    // стрілка нормалі — лицьовий бік
    pts.push(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0.45))
    return new THREE.BufferGeometry().setFromPoints(pts)
  }, [w, h, disc])
  useEffect(() => () => geom.dispose(), [geom])
  return (
    <lineSegments geometry={geom} {...editorOnly}>
      <lineBasicMaterial color="#E2231A" toneMapped={false} />
    </lineSegments>
  )
}

/** Кріплення: С-стенд з важелем, стійка, V-flat на підлозі, низька стійка, настільна підставка. */
function PanelStand({ p }: { p: PanelItem }) {
  const d = getPanel(p.typeId)
  const c = p.position
  const yaw = p.yaw * DEG
  // горизонтальні напрямки: «назад» (за панеллю) і «вбік»
  const bx = -Math.sin(yaw)
  const bz = -Math.cos(yaw)
  const sx = Math.cos(yaw)
  const sz = -Math.sin(yaw)
  switch (d.mount) {
    case 'floor':
    case 'rolling':
      return null
    case 'cstand': {
      const off = d.w / 2 + 0.45
      const base: Vec3 = [c[0] + sx * off + bx * 0.15, 0, c[2] + sz * off + bz * 0.15]
      const top: Vec3 = [base[0], c[1], base[2]]
      return (
        <group>
          <group position={base}>
            <CStandBase />
            <Column from={0.62} height={Math.max(0.7, c[1])} />
            <mesh position={[0, c[1], 0]} material={M.chrome}>
              <cylinderGeometry args={[0.035, 0.035, 0.05, 16]} />
            </mesh>
          </group>
          <Rod from={top} to={c} r={0.011} material={M.chrome} />
        </group>
      )
    }
    case 'stand':
    case 'low': {
      const base: Vec3 = [c[0] + bx * 0.06, 0, c[2] + bz * 0.06]
      const topY = d.shape === 'disc' ? c[1] : c[1] - d.h * 0.25
      return (
        <group position={base}>
          <Legs collar={d.mount === 'low' ? 0.25 : 0.5} spread={d.mount === 'low' ? 0.38 : 0.62} />
          <Column from={d.mount === 'low' ? 0.22 : 0.45} height={Math.max(0.3, topY)} />
        </group>
      )
    }
    case 'table':
      return <Rod from={[c[0] + bx * 0.08, 0, c[2] + bz * 0.08]} to={[c[0] + bx * 0.02, c[1], c[2] + bz * 0.02]} r={0.008} />
  }
}

/** Рама прапора на колесах: дві стійки до підлоги, поперечні ніжки на коліщатах (у локальних осях панелі). */
function RollingBase({ w, h, y }: { w: number; h: number; y: number }) {
  const bottom = -h / 2
  const floor = -y
  const post = Math.max(0.05, bottom - floor + 0.08)
  return (
    <group>
      {[-1, 1].map((sx) => (
        <group key={sx} position-x={sx * (w / 2 + 0.03)}>
          <mesh position-y={floor + 0.08 + post / 2} material={M.metal} castShadow>
            <boxGeometry args={[0.03, post, 0.03]} />
          </mesh>
          <mesh position-y={floor + 0.08} material={M.metal} castShadow>
            <boxGeometry args={[0.035, 0.035, 0.62]} />
          </mesh>
          {[-1, 1].map((sz) => (
            <group key={sz} position={[0, floor + 0.035, sz * 0.28]}>
              <mesh rotation-z={Math.PI / 2} material={M.rubber} castShadow>
                <cylinderGeometry args={[0.035, 0.035, 0.022, 16]} />
              </mesh>
              <mesh position-y={0.04} material={M.chrome}>
                <boxGeometry args={[0.03, 0.03, 0.02]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}
