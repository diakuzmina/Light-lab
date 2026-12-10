import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useScene, type PropItem } from '../store/scene'
import { getProp, mirrorSpread, type MirrorConf } from '../data/props'
import { computeMirrors } from '../lib/mirrors'
import { editorOnly, hideEditorObjects } from './editorObjects'
import { M } from './lights/materials'

const DEG = Math.PI / 180

type Props = { prop: PropItem; selected: boolean; onSelect: (e: ThreeEvent<MouseEvent>) => void }

const glassMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, transmission: 1, thickness: 0.01, ior: 1.5, transparent: true, opacity: 1 })
const waterMat = new THREE.MeshPhysicalMaterial({ color: '#eef6ff', roughness: 0.02, transmission: 1, thickness: 0.06, ior: 1.33, transparent: true })
const stemMat = new THREE.MeshStandardMaterial({ color: '#3d5a2c', roughness: 0.8 })
const labelMat = new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.7 })

function useColorMat(hex: string, roughness = 0.6, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) {
  const m = useMemo(() => new THREE.MeshPhysicalMaterial({ color: hex, roughness, ...extra }), [hex, roughness]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => m.dispose(), [m])
  return m
}

export function Prop({ prop: p, selected, onSelect }: Props) {
  const view = useScene((s) => s.view)
  const d = getProp(p.type)
  const rot = useMemo(() => new THREE.Euler(p.pitch * DEG, p.yaw * DEG, p.roll * DEG, 'YXZ'), [p.pitch, p.yaw, p.roll])
  const showHelpers = selected && view !== 'camera'
  const isMirror = !!p.mirror
  return (
    <group visible={p.visible}>
      <group position={p.position} rotation={rot} onClick={onSelect} userData={{ drag: { type: 'prop', id: p.id } }}>
        {isMirror ? <Mirror p={p} /> : <PropBody p={p} />}
        {showHelpers && !isMirror && (
          <mesh rotation-x={-Math.PI / 2} position-y={0.004} {...editorOnly} renderOrder={10}>
            <ringGeometry args={[footprint(p.type), footprint(p.type) + 0.025, 48]} />
            <meshBasicMaterial color="#E2231A" transparent opacity={0.9} depthTest={false} />
          </mesh>
        )}
        {showHelpers && isMirror && <MirrorOutline m={p.mirror!} round={p.type === 'mirror-round'} />}
      </group>
      {(isMirror || p.type === 'glass-water') && <CausticSpot p={p} />}
      {d.mirror && <MirrorStand p={p} />}
    </group>
  )
}

function footprint(t: PropItem['type']) {
  return { chair: 0.36, paper: 1.5, stool: 0.25, barstool: 0.28, cube: 0.34, applebox: 0.32, stairs: 0.62, table: 0.72, flowers: 0.16, bottle: 0.08, 'glass-water': 0.07 }[t as string] ?? 0.3
}

/* ───────── Реквізит ───────── */

function PropBody({ p }: { p: PropItem }) {
  const mat = useColorMat(p.color, p.type === 'cube' || p.type === 'stairs' ? 0.85 : 0.55)
  const sh = { castShadow: true, receiveShadow: true }
  switch (p.type) {
    case 'chair':
      return (
        <group>
          <mesh position={[0, 0.43, 0]} material={mat} {...sh}>
            <boxGeometry args={[0.44, 0.04, 0.42]} />
          </mesh>
          {[-1, 1].map((x) =>
            [-1, 1].map((z) => (
              <mesh key={`${x}${z}`} position={[x * 0.19, 0.205, z * 0.18]} material={mat} {...sh}>
                <boxGeometry args={[0.035, 0.41, 0.035]} />
              </mesh>
            )),
          )}
          {[-1, 1].map((x) => (
            <mesh key={x} position={[x * 0.19, 0.67, -0.18]} material={mat} {...sh}>
              <boxGeometry args={[0.035, 0.44, 0.035]} />
            </mesh>
          ))}
          <mesh position={[0, 0.8, -0.185]} material={mat} {...sh}>
            <boxGeometry args={[0.42, 0.14, 0.025]} />
          </mesh>
        </group>
      )
    case 'stool':
      return (
        <group>
          <mesh position={[0, 0.43, 0]} material={mat} {...sh}>
            <cylinderGeometry args={[0.175, 0.175, 0.04, 40]} />
          </mesh>
          {[0, 1, 2, 3].map((i) => {
            const a = (i / 4) * Math.PI * 2 + Math.PI / 4
            return (
              <mesh key={i} position={[Math.cos(a) * 0.12, 0.205, Math.sin(a) * 0.12]} rotation={[Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12]} material={mat} {...sh}>
                <cylinderGeometry args={[0.014, 0.016, 0.42, 10]} />
              </mesh>
            )
          })}
        </group>
      )
    case 'barstool':
      return (
        <group>
          <mesh position={[0, 0.735, 0]} material={mat} {...sh}>
            <cylinderGeometry args={[0.18, 0.17, 0.05, 40]} />
          </mesh>
          <mesh position={[0, 0.36, 0]} material={M.chrome} {...sh}>
            <cylinderGeometry args={[0.025, 0.025, 0.7, 16]} />
          </mesh>
          <mesh position={[0, 0.3, 0]} rotation-x={Math.PI / 2} material={M.chrome} {...sh}>
            <torusGeometry args={[0.17, 0.01, 8, 40]} />
          </mesh>
          <mesh position={[0, 0.012, 0]} material={M.chrome} {...sh}>
            <cylinderGeometry args={[0.22, 0.23, 0.024, 40]} />
          </mesh>
        </group>
      )
    case 'cube':
      return (
        <mesh position={[0, 0.225, 0]} material={mat} {...sh}>
          <boxGeometry args={[0.45, 0.45, 0.45]} />
        </mesh>
      )
    case 'applebox':
      return (
        <group>
          <mesh position={[0, 0.1, 0]} material={mat} {...sh}>
            <boxGeometry args={[0.5, 0.2, 0.3]} />
          </mesh>
          {[-1, 1].map((x) => (
            <mesh key={x} position={[x * 0.251, 0.13, 0]} material={M.rubber}>
              <boxGeometry args={[0.002, 0.04, 0.12]} />
            </mesh>
          ))}
        </group>
      )
    case 'stairs':
      return (
        <group>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[0, (0.2 * (i + 1)) / 2, -0.375 + (0.75 - i * 0.25) / 2]} material={mat} {...sh}>
              <boxGeometry args={[0.9, 0.2 * (i + 1), 0.75 - i * 0.25]} />
            </mesh>
          ))}
        </group>
      )
    case 'paper':
      return <Paper mat={mat} />
    case 'table':
      return (
        <group>
          <mesh position={[0, 0.73, 0]} material={mat} {...sh}>
            <boxGeometry args={[1.2, 0.04, 0.7]} />
          </mesh>
          {[-1, 1].map((x) =>
            [-1, 1].map((z) => (
              <mesh key={`${x}${z}`} position={[x * 0.55, 0.355, z * 0.3]} material={M.metal} {...sh}>
                <boxGeometry args={[0.04, 0.71, 0.04]} />
              </mesh>
            )),
          )}
        </group>
      )
    case 'flowers':
      return <Flowers mat={mat} />
    case 'bottle':
      return <Bottle hex={p.color} />
    case 'glass-water':
      return <GlassWater />
    default:
      return null
  }
}

/** Паперовий фон 2.72 м: рулон на перекладині, полотно з плавним викотом на підлогу. */
function Paper({ mat }: { mat: THREE.Material }) {
  const geo = useMemo(() => {
    const W = 2.72
    const H = 2.7
    const R = 0.45
    const ahead = 1.4
    // профіль у площині YZ: вертикаль → дуга → підлога
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector2(0, H - (i / 8) * (H - R)))
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * (Math.PI / 2)
      pts.push(new THREE.Vector2(R - Math.cos(a) * R, R - Math.sin(a) * R))
    }
    for (let i = 1; i <= 4; i++) pts.push(new THREE.Vector2(R + (i / 4) * (ahead - R), 0.002))
    const pos: number[] = []
    const idx: number[] = []
    const nx = 2
    pts.forEach((p) => {
      for (let j = 0; j < nx; j++) pos.push(-W / 2 + (j / (nx - 1)) * W, p.y + 0.002, p.x)
    })
    for (let i = 0; i < pts.length - 1; i++) {
      const a = i * nx
      const b = (i + 1) * nx
      idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  const paperMat = useMemo(() => {
    const m = (mat as THREE.MeshPhysicalMaterial).clone()
    m.roughness = 0.95
    m.side = THREE.DoubleSide
    return m
  }, [mat])
  useEffect(() => () => paperMat.dispose(), [paperMat])
  return (
    <group>
      <mesh geometry={geo} material={paperMat} receiveShadow castShadow />
      <mesh position={[0, 2.75, -0.05]} rotation-z={Math.PI / 2} material={paperMat} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 2.72, 24]} />
      </mesh>
      <mesh position={[0, 2.75, -0.05]} rotation-z={Math.PI / 2} material={M.metal}>
        <cylinderGeometry args={[0.015, 0.015, 3.0, 8]} />
      </mesh>
      {[-1.5, 1.5].map((x) => (
        <group key={x} position={[x, 0, -0.05]}>
          <mesh position-y={1.38} material={M.metal} castShadow>
            <cylinderGeometry args={[0.014, 0.016, 2.76, 8]} />
          </mesh>
          {[0, 1, 2].map((i) => {
            const a = (i / 3) * Math.PI * 2
            return (
              <mesh key={i} position={[Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.2]} rotation={[0, -a, Math.PI / 2 - 0.15]} material={M.metal}>
                <cylinderGeometry args={[0.01, 0.01, 0.42, 6]} />
              </mesh>
            )
          })}
        </group>
      ))}
    </group>
  )
}

function lathe(points: [number, number][], seg = 40) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg)
}

function Flowers({ mat }: { mat: THREE.Material }) {
  const vase = useMemo(() => lathe([[0, 0], [0.06, 0], [0.085, 0.08], [0.08, 0.18], [0.05, 0.27], [0.055, 0.3], [0.045, 0.3]]), [])
  const stems = useMemo(() => {
    const out: { p: THREE.Vector3; r: THREE.Euler; len: number; c: string; s: number }[] = []
    const cols = ['#e8e2d6', '#d4485a', '#f2c6c9', '#ead37a', '#ffffff', '#c6304a', '#f5eedf']
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      const tilt = 0.12 + (i % 3) * 0.08
      const len = 0.32 + ((i * 37) % 10) / 60
      out.push({ p: new THREE.Vector3(0, 0.28, 0), r: new THREE.Euler(Math.cos(a) * tilt, 0, Math.sin(a) * tilt), len, c: cols[i % cols.length], s: 0.04 + (i % 4) * 0.008 })
    }
    return out
  }, [])
  return (
    <group>
      <mesh geometry={vase} material={mat} castShadow receiveShadow />
      {stems.map((s, i) => (
        <group key={i} position={s.p} rotation={s.r}>
          <mesh position-y={s.len / 2} material={stemMat} castShadow>
            <cylinderGeometry args={[0.004, 0.005, s.len, 6]} />
          </mesh>
          <mesh position-y={s.len} castShadow>
            <icosahedronGeometry args={[s.s, 1]} />
            <meshStandardMaterial color={s.c} roughness={0.75} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Bottle({ hex }: { hex: string }) {
  const geo = useMemo(() => lathe([[0, 0.002], [0.036, 0], [0.038, 0.01], [0.038, 0.2], [0.034, 0.225], [0.016, 0.26], [0.014, 0.31], [0.016, 0.315], [0, 0.315]], 48), [])
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.05, transmission: 0.92, thickness: 0.006, ior: 1.52, attenuationColor: new THREE.Color(hex), attenuationDistance: 0.05 }), [hex])
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <group>
      <mesh geometry={geo} material={mat} castShadow />
      <mesh position-y={0.12} material={labelMat}>
        <cylinderGeometry args={[0.0385, 0.0385, 0.08, 48, 1, true]} />
      </mesh>
    </group>
  )
}

function GlassWater() {
  return (
    <group>
      <mesh position-y={0.06} material={glassMat} castShadow>
        <cylinderGeometry args={[0.038, 0.033, 0.12, 40, 1, true]} />
      </mesh>
      <mesh position-y={0.004} material={glassMat} castShadow>
        <cylinderGeometry args={[0.033, 0.033, 0.008, 40]} />
      </mesh>
      <mesh position-y={0.045} material={waterMat}>
        <cylinderGeometry args={[0.035, 0.032, 0.074, 40]} />
      </mesh>
    </group>
  )
}

/* ───────── Дзеркала ───────── */

const envTargets = new Set<THREE.WebGLCubeRenderTarget>()

/** Висота точки поверхні над площиною дзеркала (м). */
function surfaceZ(m: MirrorConf, x: number, y: number, t: number) {
  const u = x / (m.w / 2)
  const v = y / (m.h / 2)
  let z = m.bend * 0.12 * m.w * (1 - u * u)
  if (m.wave > 0) z += m.wave * 0.035 * Math.sin(m.waveFreq * Math.PI * u + t * 1.3) * Math.cos(m.waveFreq * 0.6 * Math.PI * v + t * 0.7)
  if (m.crumple > 0) {
    const c =
      Math.sin(17.3 * x + 3.1 * y + t * 0.5) * 0.5 +
      Math.sin(-11.7 * x + 23.4 * y + 1.7 - t * 0.4) * 0.35 +
      Math.sin(31.1 * x - 19.3 * y + 4.2 + t * 0.3) * 0.25 +
      Math.sin(53 * x + 47 * y + 0.6) * 0.12
    z += m.crumple * 0.014 * c
  }
  return z
}

function Mirror({ p }: { p: PropItem }) {
  const m = p.mirror!
  const round = p.type === 'mirror-round'
  const flat = m.bend === 0 && m.wave === 0 && m.crumple === 0
  const geo = useMemo(() => {
    const g = round ? new THREE.CircleGeometry(m.w / 2, 72) : new THREE.PlaneGeometry(m.w, m.h, flat ? 1 : 64, flat ? 1 : 44)
    if (round && !flat) {
      g.dispose()
      return new THREE.RingGeometry(0.0005, m.w / 2, 72, 24)
    }
    return g
  }, [m.w, m.h, round, flat])
  useEffect(() => () => geo.dispose(), [geo])
  const base = useMemo(() => Float32Array.from((geo.attributes.position as THREE.BufferAttribute).array), [geo])

  const env = useMemo(() => {
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    envTargets.add(rt)
    return rt
  }, [])
  const cubeCam = useMemo(() => new THREE.CubeCamera(0.03, 60, env), [env])
  useEffect(
    () => () => {
      envTargets.delete(env)
      env.dispose()
    },
    [env],
  )
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f2f3f5', metalness: 1, roughness: 0.02, envMap: env.texture, side: THREE.FrontSide }), [env])
  useEffect(() => () => mat.dispose(), [mat])
  mat.roughness = 0.015 + m.crumple * 0.12 + (p.type === 'liquid' ? 0.03 : 0)
  mat.envMapIntensity = m.reflect

  const mesh = useRef<THREE.Mesh>(null)
  const t = useRef(0)
  const frame = useRef(Math.floor(Math.random() * 3))

  const deform = (time: number) => {
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) pos.setZ(i, surfaceZ(m, base[i * 3], base[i * 3 + 1], time))
    pos.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
  useLayoutEffect(() => {
    if (!flat) deform(t.current)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(({ gl, scene }, dt) => {
    if (!flat && m.animate) {
      t.current += Math.min(dt, 0.05)
      deform(t.current)
    }
    // віддзеркалення: кубічна карта з центру дзеркала, раз на 3 кадри
    frame.current++
    if (frame.current % 3 !== 0 || !mesh.current || !mesh.current.visible) return
    const o = mesh.current
    o.getWorldPosition(cubeCam.position)
    const nrm = new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld)
    cubeCam.position.addScaledVector(nrm, 0.02)
    const restore = hideEditorObjects(scene)
    o.visible = false
    const auto = gl.shadowMap.autoUpdate
    gl.shadowMap.autoUpdate = false
    cubeCam.update(gl, scene)
    gl.shadowMap.autoUpdate = auto
    o.visible = true
    restore()
  })

  return (
    <group>
      <mesh ref={mesh} geometry={geo} material={mat} receiveShadow castShadow />
      {/* тильний бік */}
      <mesh position-z={-0.004} rotation-y={Math.PI} material={M.plastic}>
        {round ? <circleGeometry args={[m.w / 2, 48]} /> : <planeGeometry args={[m.w, m.h]} />}
      </mesh>
      {p.type !== 'liquid' &&
        (round ? (
          <mesh material={M.metal}>
            <torusGeometry args={[m.w / 2, 0.008, 8, 72]} />
          </mesh>
        ) : (
          <MirrorFrame w={m.w} h={m.h} />
        ))}
    </group>
  )
}

function MirrorFrame({ w, h }: { w: number; h: number }) {
  const t = 0.016
  return (
    <>
      {[
        [0, h / 2, w + t, t],
        [0, -h / 2, w + t, t],
        [w / 2, 0, t, h],
        [-w / 2, 0, t, h],
      ].map(([x, y, a, b], i) => (
        <mesh key={i} position={[x, y, -0.002]} material={M.metal}>
          <boxGeometry args={[a, b, 0.012]} />
        </mesh>
      ))}
    </>
  )
}

function MirrorOutline({ m, round }: { m: MirrorConf; round: boolean }) {
  const geom = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const n = round ? 64 : 4
    const ring: THREE.Vector3[] = []
    if (round) for (let i = 0; i < n; i++) ring.push(new THREE.Vector3(Math.cos((i / n) * Math.PI * 2) * (m.w / 2 + 0.03), Math.sin((i / n) * Math.PI * 2) * (m.w / 2 + 0.03), 0))
    else
      ring.push(
        new THREE.Vector3(-m.w / 2 - 0.03, -m.h / 2 - 0.03, 0),
        new THREE.Vector3(m.w / 2 + 0.03, -m.h / 2 - 0.03, 0),
        new THREE.Vector3(m.w / 2 + 0.03, m.h / 2 + 0.03, 0),
        new THREE.Vector3(-m.w / 2 - 0.03, m.h / 2 + 0.03, 0),
      )
    for (let i = 0; i < ring.length; i++) pts.push(ring[i], ring[(i + 1) % ring.length])
    // нормаль
    pts.push(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0.35))
    return new THREE.BufferGeometry().setFromPoints(pts)
  }, [m.w, m.h, round])
  useEffect(() => () => geom.dispose(), [geom])
  return (
    <lineSegments geometry={geom} {...editorOnly} renderOrder={10}>
      <lineBasicMaterial color="#E2231A" depthTest={false} transparent />
    </lineSegments>
  )
}

/** Стійка під дзеркало: С-стенд до центру. */
function MirrorStand({ p }: { p: PropItem }) {
  const y = p.position[1]
  if (y < 0.25) return null
  return (
    <group position={[p.position[0], 0, p.position[2]]}>
      <mesh position-y={(y - 0.05) / 2} material={M.metal} castShadow>
        <cylinderGeometry args={[0.012, 0.014, y - 0.05, 10]} />
      </mesh>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * 0.16, 0.02, Math.sin(a) * 0.16]} rotation={[0, -a, Math.PI / 2 - 0.12]} material={M.metal} castShadow>
            <cylinderGeometry args={[0.01, 0.01, 0.34, 8]} />
          </mesh>
        )
      })}
    </group>
  )
}

/* ───────── Відбиті каустики ───────── */

/**
 * Карта для спота: для плаского дзеркала — пляма його форми, для деформованого —
 * сітка каустик (класична формула «хвилястої води»), анімована, якщо плівка рухається.
 */
function drawCaustic(ctx: CanvasRenderingContext2D, size: number, m: MirrorConf, round: boolean, t: number, glass: boolean) {
  const img = ctx.createImageData(size, size)
  const spread = mirrorSpread(m)
  const scale = glass ? 2.2 : 1.2 + m.crumple * 2.5 + m.wave * 1.2
  const caustic = spread > 0.02 || glass
  let sum = 0
  let cnt = 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size - 0.5
      const v = (y + 0.5) / size - 0.5
      const r = Math.hypot(u, v) * 2
      // форма: коло для круглого/склянки, прямокутник — інакше; краї мʼякші з розкидом
      const soft = 0.06 + spread * 0.5
      let mask: number
      if (round || glass) mask = THREE.MathUtils.smoothstep(1 - r, 0, soft)
      else {
        const ex = 1 - Math.abs(u) * 2
        const ey = 1 - Math.abs(v) * 2 * (m.w / m.h > 1 ? m.w / m.h : 1) * 0.9
        mask = THREE.MathUtils.smoothstep(Math.min(ex, ey), 0, soft) * THREE.MathUtils.smoothstep(1 - r, 0, 0.3)
      }
      let val = mask
      if (caustic && mask > 0) {
        let px = (u * scale * 6.283) % 6.283 - 250
        let py = (v * scale * 6.283) % 6.283 - 250
        let ix = px
        let iy = py
        let c = 1
        const inten = 0.005
        for (let n = 0; n < 4; n++) {
          const tt = t * (1 - 3.5 / (n + 1)) + n * 1.3
          const nx = px + Math.cos(tt - ix) + Math.sin(tt + iy)
          const ny = py + Math.sin(tt - iy) + Math.cos(tt + ix)
          ix = nx
          iy = ny
          c += 1 / Math.hypot(px / (Math.sin(ix + tt) / inten), py / (Math.cos(iy + tt) / inten))
        }
        c /= 4
        c = 1.17 - Math.pow(c, 1.4)
        const k = Math.min(1, Math.pow(Math.abs(c), 6) * 1.6)
        const mix = glass ? 0.9 : Math.min(1, spread * 1.6)
        val = mask * (1 - mix + mix * (0.08 + k))
        px = 0
        py = 0
      }
      const b = Math.min(255, Math.round(val * 255))
      const i = (y * size + x) * 4
      img.data[i] = img.data[i + 1] = img.data[i + 2] = b
      img.data[i + 3] = 255
      if (r < 1) {
        sum += val
        cnt++
      }
    }
  }
  ctx.putImageData(img, 0, 0)
  return cnt ? sum / cnt : 1
}

function CausticSpot({ p }: { p: PropItem }) {
  const em = useScene((s) => computeMirrors(s)[p.id])
  const glass = p.type === 'glass-water'
  const m = p.mirror ?? { w: 0.08, h: 0.1, bend: 0, wave: 0.15, waveFreq: 2, crumple: 0.1, reflect: 0.75, animate: true }
  const round = p.type === 'mirror-round'
  const size = 96
  const canvas = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = size
    return c
  }, [])
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.NoColorSpace
    return t
  }, [canvas])
  useEffect(() => () => tex.dispose(), [tex])
  const mean = useRef(0.5)
  const time = useRef(0)
  const ref = useRef<THREE.SpotLight>(null)
  const animated = glass || (m.animate && mirrorSpread(m) > 0.02)
  const k = useRef(0)

  useLayoutEffect(() => {
    mean.current = drawCaustic(canvas.getContext('2d')!, size, m, round, time.current, glass)
    tex.needsUpdate = true
  }, [m, round, glass, canvas, tex]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const l = ref.current
    if (!l || !em) return
    const c = new THREE.Vector3(...p.position)
    if (glass) c.y += 0.07
    // дзеркальне зображення приладу за поверхнею; ближня площина тіні — за дзеркалом, щоб воно не затіняло власний пучок
    c.addScaledVector(new THREE.Vector3(...em.dir), glass ? 0.06 : -em.back)
    l.position.copy(c)
    l.target.position.copy(c).add(new THREE.Vector3(...em.dir))
    l.target.updateMatrixWorld()
    l.shadow.camera.near = glass ? 0.04 : em.back + 0.15
    l.shadow.camera.updateProjectionMatrix()
  }, [em, p.position, glass])

  useFrame((_, dt) => {
    if (!animated || !ref.current) return
    time.current += Math.min(dt, 0.05) * 0.6
    if (++k.current % 4) return
    mean.current = drawCaustic(canvas.getContext('2d')!, size, m, round, time.current, glass)
    tex.needsUpdate = true
  })

  if (!em || em.I <= 0.01) return null
  // енергія зберігається: карта пропускає mean частку, тому силу ділимо на неї
  const I = em.I / Math.max(0.15, mean.current)
  return (
    <spotLight
      ref={ref}
      color={new THREE.Color(...em.color)}
      intensity={I}
      userData={{ virtual: true, meter: p.id }}
      angle={Math.min(1.35, em.half)}
      penumbra={0.15}
      decay={2}
      distance={0}
      map={tex}
      castShadow
      shadow-mapSize={[512, 512]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.03}
      shadow-camera-near={glass ? 0.04 : em.back + 0.15}
      shadow-camera-far={20}
    />
  )
}

/** Для тестів: скільки кубічних карт зараз рендериться. */
export function mirrorEnvCount() {
  return envTargets.size
}
