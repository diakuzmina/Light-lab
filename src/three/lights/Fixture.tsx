import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { useScene, isLightActive, type LightItem } from '../../store/scene'
import { getFixture, getModifier } from '../../data/fixtures'
import { computeEmission, illuminanceOnAxis } from '../../lib/lightPhysics'
import { SHADOW_RES, editorOnly } from '../editorObjects'
import { Head } from './Heads'
import { ModifierMesh, isReversed, reversedHeadZ } from './Modifiers'
import { StandMesh } from './Stands'
import { doorCut } from './masks'
import { computeBounce } from '../../lib/bounce'
import { goboCapable } from '../../data/gobos'
import { getFilter } from '../../data/filters'
import { cachedGobo, composeSpotMap, loadCustomGobo, spotMapTexture } from '../gobos'

RectAreaLightUniformsLib.init()

const OFF_LUMINANCE = 40

type Props = {
  light: LightItem
  selected: boolean
  shadowAllowed: boolean
  dragging: boolean
  onSelect: (e: ThreeEvent<MouseEvent>) => void
}

const GRID_FOCUS = 1.08

export function Fixture({ light: l, selected, shadowAllowed, dragging, onSelect }: Props) {
  const camera = useScene((s) => s.camera)
  const active = useScene((s) => isLightActive(l, s))
  const roomHeight = useScene((s) => s.studio.roomHeight)
  const view = useScene((s) => s.view)
  const fx = getFixture(l.fixtureId)
  const mod = getModifier(l.modifierId)
  const em = useMemo(() => computeEmission(l, camera), [l, camera])
  // частка випромінювача, яку не закривають прапори/панелі (для світла без тіньової карти)
  const vis = useScene((s) => computeBounce(s).vis[l.id] ?? 1)
  const customUrl = useScene((s) => (l.gobo?.id?.startsWith('custom:') ? s.customGobos.find((g) => 'custom:' + g.id === l.gobo.id)?.url : undefined))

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

  // Карта спота: гобо × шторки / ножі (верх, низ, ліво, право — як дивитися вздовж променя)
  const gobo = l.gobo
  const goboOn = !!gobo?.id && goboCapable(l.fixtureId, l.modifierId)
  const [goboReady, setGoboReady] = useState(0)
  useEffect(() => {
    if (!goboOn || !gobo.id?.startsWith('custom:') || !customUrl) return
    let alive = true
    loadCustomGobo(gobo.id.slice(7), customUrl).then(() => alive && setGoboReady((v) => v + 1)).catch(() => {})
    return () => {
      alive = false
    }
  }, [goboOn, gobo?.id, customUrl])
  const cuts = em.masked ? (mod.kind === 'optical' ? l.mod.blades : l.mod.doors.map(doorCut)) : null
  const edgeSoft = mod.kind === 'optical' ? 1 - l.mod.edge : 0.6
  const mapKey = [
    cuts?.join(','),
    edgeSoft.toFixed(2),
    goboOn ? [gobo.id, gobo.rotation, gobo.scale, gobo.focus, gobo.glass, em.filterSpread.toFixed(2), goboReady].join(',') : '',
  ].join('|')
  const mask = useMemo(() => {
    if (!cuts && !goboOn) return null
    const g = goboOn ? cachedGobo(gobo.id!) : null
    if (goboOn && !g) return null
    // розфокус гобо: власний фокус + різкість краю оптики + дифузійні фільтри
    const blur = goboOn ? Math.min(1, (1 - gobo.focus) * 0.9 + (mod.kind === 'optical' ? (1 - l.mod.edge) * 0.35 : 0.25) + em.filterSpread * 0.8) : 0
    const c = composeSpotMap({ gobo: g, rotation: gobo?.rotation ?? 0, scale: gobo?.scale ?? 1, blur, glass: goboOn && gobo.glass, cuts: cuts ? [cuts[0], cuts[1], cuts[2], cuts[3]] : null, cutSoftness: edgeSoft })
    const tex = spotMapTexture(c)
    if (!(goboOn && gobo.glass)) tex.colorSpace = THREE.NoColorSpace
    return tex
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapKey])
  useEffect(() => () => mask?.dispose(), [mask])

  // Соти на мʼякій насадці: кожна точка фронту світить лише в межах ±кут сот, тож пляма —
  // форма джерела з плато (крізь соти видно весь фронт) і рівним спадом до краю (не видно жодної точки).
  // Спот стоїть на фронті (корпус не підсвічується), профіль і яскравість розраховані на відстань до цілі.
  const g = em.grid
  const gd = Math.max(0.1, dist)
  const gridShape = useMemo(() => {
    if (!g) return null
    const t = gd * Math.tan(g.half)
    const ax = (s: number) => ({ ex: (s / 2 + t) / gd, px: Math.abs(s / 2 - t) / gd })
    const x = ax(g.w)
    const y = ax(g.h)
    const cone = Math.min(1.45, Math.atan((g.round ? Math.max(x.ex, y.ex) : Math.hypot(x.ex, y.ex)) * 1.02))
    // кадр карти ширший за конус (shadow.focus): поза кадром three світить без карти — інакше на межі конуса світлі дуги
    const tanM = Math.tan(cone * GRID_FOCUS)
    return { x, y, cone, tanM, round: g.round, key: [x.ex, x.px, y.ex, y.px].map((v) => v.toFixed(3)).join(',') + g.round }
  }, [g, gd])
  const gridMap = useMemo(() => {
    if (!gridShape) return null
    const N = 128
    const data = new Uint8Array(N * N * 4)
    const { x, y, tanM, round } = gridShape
    const ramp = (v: number, ex: number, px: number) => {
      const k = Math.min(1, Math.max(0, (ex - v) / Math.max(1e-4, ex - px)))
      return k * k * (3 - 2 * k)
    }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const X = ((2 * (i + 0.5)) / N - 1) * tanM
        const Y = ((2 * (j + 0.5)) / N - 1) * tanM
        const v = round ? ramp(Math.hypot(X, Y), x.ex, x.px) : ramp(Math.abs(X), x.ex, x.px) * ramp(Math.abs(Y), y.ex, y.px)
        const o = (j * N + i) * 4
        data[o] = data[o + 1] = data[o + 2] = Math.round(v * 255)
        data[o + 3] = 255
      }
    const tex = new THREE.DataTexture(data, N, N)
    tex.magFilter = tex.minFilter = THREE.LinearFilter
    tex.colorSpace = THREE.NoColorSpace
    tex.needsUpdate = true
    return tex
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridShape?.key])
  useEffect(() => () => gridMap?.dispose(), [gridMap])
  const spotMap = mask ?? gridMap
  const spotAngle = gridShape ? gridShape.cone : em.spotHalf
  // E = Φ/(Ω·(b+d)²) від віртуальної вершини b за фронтом → еквівалентна сила світла з фронту
  const spotI = g ? em.spotI * (gd / (g.apex + gd)) ** 2 : em.spotI

  // Поворот проєкції (roll приладу + анімоване обертання гобо) — через «верх» тіньової камери спота
  const spinRef = useRef(0)
  useFrame((_, dt) => {
    const sp = spot.current
    if (!sp) return
    if (goboOn && gobo.spin) spinRef.current += dt * gobo.spin
    const ang = ((l.roll + (goboOn ? spinRef.current : 0)) * Math.PI) / 180
    const base = Math.abs(dir.y) > 0.98 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0)
    sp.shadow.camera.up.copy(base.applyAxisAngle(dir, ang))
  })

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

  const castsShadow = active && l.castShadow && shadowAllowed
  const lit = active ? 1 : 0
  // спот із тіньовою картою сам «бачить» прапори; без неї — послаблюємо за видимістю
  const spotVis = castsShadow || spotMap ? 1 : vis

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
    if (rect.current) rect.current.intensity = em.areaL * f * vis
    if (spot.current) spot.current.intensity = spotI * f * spotVis
    if (point.current) point.current.intensity = em.pointI * f * spotVis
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

  const showHelpers = selected && view !== 'camera'

  // Видимий гель на жорстких насадках (у мʼяких гель стоїть на лампі всередині — світиться весь фронт)
  const gelSheet = useMemo(() => {
    const gels = (l.filters ?? []).map((f) => ({ f, d: getFilter(f.id) })).filter((x) => x.d.kind !== 'nd' && x.d.kind !== 'diff')
    if (!gels.length) return null
    const hard = mod.kind === 'reflector' || mod.kind === 'barndoors' || mod.kind === 'fresnel' || (mod.kind === 'bare' && (fx.head === 'fresnel' || fx.head === 'hmi'))
    if (!hard) return null
    const top = gels[gels.length - 1]
    const size = mod.kind === 'bare' ? 0.26 * (fx.headScale ?? 1) : mod.w + 0.03
    const z = mod.kind === 'bare' ? 0.2 * (fx.headScale ?? 1) : mod.depth + 0.01
    return { color: top.f.hex ?? top.d.hex, size, z }
  }, [l.filters, mod, fx])

  // Положення приладу в «реверсних» насадках (світить у парасолю)
  const headZ = reversed ? reversedHeadZ(mod, l.mod) : 0

  return (
    <group visible={l.visible}>
      <group onClick={onSelect} userData={{ drag: { type: 'light', id: l.id } }}>
        <StandMesh head={l.position} target={l.target} stand={l.stand} roomHeight={roomHeight} />
      </group>
      <group ref={head} position={l.position} onClick={onSelect} userData={{ drag: { type: 'light', id: l.id } }}>
        <group rotation-z={(l.roll * Math.PI) / 180}>
          <group position-z={headZ} rotation-y={reversed ? Math.PI : 0}>
            <group scale={fx.headScale ?? 1}>
              <Head type={fx.head} faceColor={faceColor} length={fx.length} showBulb={mod.kind === 'bare' || reversed} size={fx.panelSize} />
            </group>
          </group>
          <ModifierMesh mod={mod} o={l.mod} faceColor={faceColor} />
          {gelSheet && (
            // лист гелю в кліпсах на шторках / в рамці перед лінзою — видно колір і на вимкненому приладі
            <group position-z={gelSheet.z} userData={{ editorOnly: true }}>
              <mesh>
                <planeGeometry args={[gelSheet.size, gelSheet.size]} />
                <meshBasicMaterial color={gelSheet.color} transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
              </mesh>
              {[-1, 1].map((sx) => (
                <mesh key={sx} position={[(sx * gelSheet.size) / 2, gelSheet.size * 0.3, 0]}>
                  <boxGeometry args={[0.012, 0.03, 0.012]} />
                  <meshStandardMaterial color="#222" />
                </mesh>
              ))}
            </group>
          )}
          {(mod.kind === 'tubediff' || mod.kind === 'paneldiff') && (
            <mesh position={[0, 0, mod.kind === 'paneldiff' ? 0.005 : 0]}>
              {mod.kind === 'paneldiff' ? <planeGeometry args={[(fx.panelSize?.[0] ?? 0.3) + 0.02, (fx.panelSize?.[1] ?? 0.3) + 0.02]} /> : <cylinderGeometry args={[0.04, 0.04, fx.length ?? 1, 20, 1, true]} />}
              <meshBasicMaterial color={faceColor} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          )}
          {g && (
            <>
              <rectAreaLight
                position={[0, 0, em.emitOffset]}
                rotation-y={Math.PI}
                width={g.w}
                height={g.h}
                color={color}
                intensity={0}
                userData={{ shotIntensity: (spotI * lit) / (g.w * g.h) }}
              />
              <GridLattice w={g.w} h={g.h} half={g.half} z={em.emitOffset} />
            </>
          )}
          {em.mode === 'area' && (
            <rectAreaLight
              ref={rect}
              position={[0, 0, em.emitOffset]}
              rotation-y={Math.PI}
              width={em.areaW}
              height={em.areaH}
              color={color}
              intensity={em.areaL * lit * vis}
              userData={{ shotIntensity: em.areaLFull * lit, meter: l.id }}
            />
          )}
        </group>
      </group>
      {em.spotI > 0 && (
        <spotLight
          ref={spot}
          position={facePos}
          color={color}
          intensity={spotI * lit * spotVis}
          angle={Math.min(Math.PI / 2 - 0.01, spotAngle)}
          penumbra={gridMap && !mask ? 0.05 : em.spotPenumbra}
          decay={2}
          distance={0}
          map={spotMap}
          castShadow={castsShadow || (!!spotMap && active)}
          shadow-mapSize={[SHADOW_RES, SHADOW_RES]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.025}
          shadow-radius={em.shadowRadius}
          shadow-focus={gridMap && !mask ? GRID_FOCUS : 1}
          shadow-camera-near={0.15}
          shadow-camera-far={25}
          userData={
            em.mode === 'area'
              ? { haze: true, virtual: true, meterSkip: true }
              : g
                ? // у точному кадрі світить фронт крізь фізичні соти (GridLattice), спот лише для живого перегляду
                  { haze: true, virtual: true, meter: l.id }
                : { haze: true, meter: l.id, shotIntensity: em.spotI * lit, shotRadius: goboOn ? 0.004 + (1 - gobo.focus) * 0.02 : Math.max(0.01, em.sizeM / 2) }
          }
        />
      )}
      {em.pointI > 0 && (
        <pointLight
          ref={point}
          position={facePos}
          color={color}
          intensity={em.pointI * lit * spotVis}
          userData={{ shotIntensity: em.pointI * lit, meter: l.id }}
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

const latticeMat = new THREE.MeshStandardMaterial({ color: '#050505', roughness: 1, side: THREE.DoubleSide })

/**
 * Фізичні соти для точного кадру: решітка тонких чорних стінок перед світною поверхнею.
 * Комірка c і глибина t задають кут: tg(півкута) = c / t. В живому перегляді схована.
 */
function GridLattice({ w, h, half, z }: { w: number; h: number; half: number; z: number }) {
  const geo = useMemo(() => {
    const c = Math.max(0.025, Math.min(w, h) / 10, Math.max(w, h) / 40)
    const t = c / Math.tan(half)
    const parts: THREE.BufferGeometry[] = []
    const nx = Math.max(1, Math.round(w / c))
    const ny = Math.max(1, Math.round(h / c))
    for (let i = 0; i <= nx; i++) {
      const g = new THREE.PlaneGeometry(t, h)
      g.rotateY(Math.PI / 2)
      g.translate(-w / 2 + (i * w) / nx, 0, t / 2)
      parts.push(g)
    }
    for (let j = 0; j <= ny; j++) {
      const g = new THREE.PlaneGeometry(w, t)
      g.rotateX(Math.PI / 2)
      g.translate(0, -h / 2 + (j * h) / ny, t / 2)
      parts.push(g)
    }
    const merged = mergeGeometries(parts)
    parts.forEach((p) => p.dispose())
    return merged
  }, [w, h, half])
  useEffect(() => () => geo?.dispose(), [geo])
  if (!geo) return null
  return <mesh geometry={geo} material={latticeMat} position-z={z + 0.002} visible={false} userData={{ shotOnly: true }} />
}
