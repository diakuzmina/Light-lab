import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useScene, type PropItem } from '../store/scene'
import { M } from './lights/materials'
import { makeSheet } from './sheetMaterial'
import { plasticNormalTex } from './setTextures'

const DEG = Math.PI / 180

/** Кольори «різнокольорового» шифону вздовж полотна. */
export const MULTI_STOPS = ['#ff5fa2', '#ff8a3d', '#ffd23f', '#3fd6c4', '#5b7cff', '#b05bff']
export const MULTI_CSS = `linear-gradient(90deg, ${MULTI_STOPS.join(', ')})`

/**
 * Вітер від вентиляторів у точці (світові осі): вектор напрямку × сила 0…1.5.
 * Вентилятор дме вздовж свого локального +Z; сила спадає з кутом і відстанню.
 */
export function windAt(pos: THREE.Vector3, props: PropItem[]): THREE.Vector3 {
  const out = new THREE.Vector3()
  for (const f of props) {
    if (f.type !== 'fan' || !f.visible) continue
    const fp = new THREE.Vector3(f.position[0], f.position[1] + FAN_H, f.position[2])
    const fwd = new THREE.Vector3(Math.sin(f.yaw * DEG), 0, Math.cos(f.yaw * DEG))
    const d = pos.clone().sub(fp)
    const dist = Math.max(0.3, d.length())
    const c = d.normalize().dot(fwd)
    if (c <= 0) continue
    const k = Math.pow(c, 3) * Math.min(1.5, 5 / (dist * dist + 2))
    out.addScaledVector(fwd, k)
  }
  return out
}

/* ───────── Вентилятор ───────── */

const FAN_R = 0.25
const FAN_H = 0.42

export function Fan({ p }: { p: PropItem }) {
  const blades = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (blades.current) blades.current.rotation.z -= dt * 22
  })
  const body = useMemo(() => new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide }), [p.color])
  const bladeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8d9096', roughness: 0.35, metalness: 0.7, side: THREE.DoubleSide }), [])
  useEffect(() => () => body.dispose(), [body])
  const bladeGeo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0.03, -0.02)
    s.bezierCurveTo(0.1, -0.08, 0.2, -0.06, 0.215, 0.0)
    s.bezierCurveTo(0.2, 0.06, 0.1, 0.06, 0.03, 0.02)
    return new THREE.ShapeGeometry(s, 12)
  }, [])
  const sh = { castShadow: true, receiveShadow: true }
  return (
    <group>
      <group position-y={FAN_H}>
        {/* обичайка барабана */}
        <mesh rotation-x={Math.PI / 2} material={body} {...sh}>
          <cylinderGeometry args={[FAN_R, FAN_R, 0.14, 48, 1, true]} />
        </mesh>
        {[0.07, -0.07].map((z) => (
          <mesh key={z} position-z={z} material={body}>
            <torusGeometry args={[FAN_R, 0.008, 6, 48]} />
          </mesh>
        ))}
        {/* решітки: кільця й промені */}
        {[0.072, -0.072].map((z) => (
          <group key={z} position-z={z}>
            {[0.06, 0.11, 0.16, 0.21].map((r) => (
              <mesh key={r} material={M.chrome}>
                <torusGeometry args={[r, 0.0022, 4, 40]} />
              </mesh>
            ))}
            {Array.from({ length: 16 }, (_, i) => (
              <mesh key={i} rotation-z={(i / 16) * Math.PI * 2} position={[Math.cos((i / 16) * Math.PI * 2) * FAN_R * 0.5, Math.sin((i / 16) * Math.PI * 2) * FAN_R * 0.5, 0]} material={M.chrome}>
                <boxGeometry args={[FAN_R, 0.003, 0.003]} />
              </mesh>
            ))}
            <mesh material={body}>
              <circleGeometry args={[0.04, 24]} />
            </mesh>
          </group>
        ))}
        {/* мотор позаду і лопаті */}
        <mesh position-z={-0.1} rotation-x={Math.PI / 2} material={body} {...sh}>
          <cylinderGeometry args={[0.06, 0.07, 0.1, 24]} />
        </mesh>
        <group ref={blades} position-z={0.01}>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} geometry={bladeGeo} rotation-z={(i / 5) * Math.PI * 2} material={bladeMat} rotation-y={0.25} />
          ))}
          <mesh rotation-x={Math.PI / 2} material={M.metal}>
            <cylinderGeometry args={[0.035, 0.035, 0.05, 20]} />
          </mesh>
        </group>
      </group>
      {/* U-подібна трубчаста рама */}
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <mesh position={[sx * (FAN_R + 0.03), FAN_H / 2 + 0.01, 0]} material={body} {...sh}>
            <cylinderGeometry args={[0.012, 0.012, FAN_H, 10]} />
          </mesh>
          <mesh position={[sx * (FAN_R + 0.015), FAN_H, 0]} rotation-z={Math.PI / 2} material={M.metal}>
            <cylinderGeometry args={[0.025, 0.025, 0.04, 16]} />
          </mesh>
          <mesh position={[sx * (FAN_R + 0.03), 0.012, 0]} rotation-x={Math.PI / 2} material={body} {...sh}>
            <cylinderGeometry args={[0.013, 0.013, 0.36, 10]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.012, -0.17]} rotation-z={Math.PI / 2} material={body} {...sh}>
        <cylinderGeometry args={[0.012, 0.012, 2 * (FAN_R + 0.03), 10]} />
      </mesh>
    </group>
  )
}

/* ───────── Шифон ───────── */

const CH_L = 2.4
const CH_W = 1.1
const CH_TOP = 2.05
const SX = 56
const SY = 16

export function Chiffon({ p }: { p: PropItem }) {
  const multi = p.color === 'multi'
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1, SX, SY)
    if (multi) {
      const cols = MULTI_STOPS.map((h) => new THREE.Color(h))
      const arr = new Float32Array((SX + 1) * (SY + 1) * 3)
      for (let j = 0; j <= SY; j++)
        for (let i = 0; i <= SX; i++) {
          const u = (i / SX) * (cols.length - 1)
          const k = Math.min(cols.length - 2, Math.floor(u))
          const c = cols[k].clone().lerp(cols[k + 1], u - k)
          c.toArray(arr, (j * (SX + 1) + i) * 3)
        }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    }
    return g
  }, [multi])
  useEffect(() => () => geo.dispose(), [geo])
  const mat = useMemo(
    () =>
      makeSheet(
        new THREE.MeshStandardMaterial({ color: multi ? '#ffffff' : p.color, vertexColors: multi, roughness: 0.75, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }),
        { transmit: 0.6, forward: 0.15 },
      ),
    [multi, p.color],
  )
  useEffect(() => () => mat.dispose(), [mat])

  const ref = useRef<THREE.Mesh>(null)
  const st = useRef({ wind: 0.15, hx: 1, hz: 0 })
  useFrame(({ clock }, dt) => {
    const m = ref.current
    if (!m) return
    const t = clock.elapsedTime
    // вітер у локальних осях полотна
    const world = new THREE.Vector3(p.position[0], p.position[1] + CH_TOP - 0.5, p.position[2])
    const wv = windAt(world, useScene.getState().props)
    const inv = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch * DEG, p.yaw * DEG, p.roll * DEG, 'YXZ')).invert()
    wv.applyQuaternion(inv)
    const strength = Math.min(1, Math.hypot(wv.x, wv.z))
    const s = st.current
    const a = 1 - Math.exp(-dt * 2)
    s.wind += (Math.max(0.12, strength) - s.wind) * a
    if (strength > 0.02) {
      const n = Math.hypot(wv.x, wv.z)
      s.hx += (wv.x / n - s.hx) * a
      s.hz += (wv.z / n - s.hz) * a
    }
    const hn = Math.hypot(s.hx, s.hz) || 1
    const hx = s.hx / hn
    const hz = s.hz / hn
    const w = s.wind
    // від звисання (вітру нема) до польоту майже горизонтально
    const th = -Math.PI / 2 + 0.2 + (Math.PI / 2 - 0.15) * Math.min(1, w)
    const ct = Math.cos(th)
    const sn = Math.sin(th)
    const amp = 0.05 + 0.22 * w
    const speed = 2 + 6 * w
    const pos = m.geometry.attributes.position as THREE.BufferAttribute
    for (let j = 0; j <= SY; j++) {
      const v = j / SY - 0.5
      for (let i = 0; i <= SX; i++) {
        const u = i / SX
        const sAl = u * CH_L
        const env = Math.pow(u, 0.8)
        const ripple = amp * env * Math.sin(sAl * 4.2 - t * speed + v * 2.4) + amp * 0.4 * env * Math.sin(sAl * 9 - t * speed * 1.7 + v * 5)
        // ширина трохи «гуляє» й збирається до кінця
        const wid = CH_W * v * (1 - 0.3 * u * (0.5 + 0.5 * Math.sin(t * speed * 0.6 + sAl * 2)))
        // гравітація прогинає полотно донизу
        const sag = -0.35 * u * u * (1 - Math.min(1, w)) - 0.15 * u * u
        const along = sAl
        const nrm = ripple
        const x = hx * (along * ct - nrm * sn) + -hz * wid
        const y = CH_TOP + along * sn + nrm * ct + sag
        const z = hz * (along * ct - nrm * sn) + hx * wid
        pos.setXYZ(j * (SX + 1) + i, x, Math.max(0.01, y), z)
      }
    }
    pos.needsUpdate = true
    m.geometry.computeVertexNormals()
    m.geometry.computeBoundingSphere()
  })
  return (
    <group>
      <mesh ref={ref} geometry={geo} material={mat} frustumCulled={false} />
      {/* тримач: тонкий важіль стійки під верхнім краєм */}
      <mesh position={[0, CH_TOP, 0]} rotation-x={Math.PI / 2} material={M.metal}>
        <cylinderGeometry args={[0.008, 0.008, CH_W + 0.1, 8]} />
      </mesh>
      <mesh position={[0, CH_TOP / 2, -CH_W / 2 - 0.05]} material={M.metal} castShadow>
        <cylinderGeometry args={[0.012, 0.012, CH_TOP, 8]} />
      </mesh>
      <mesh position={[0, 0.01, -CH_W / 2 - 0.05]} material={M.metal}>
        <cylinderGeometry args={[0.18, 0.18, 0.02, 20]} />
      </mesh>
    </group>
  )
}

/* ───────── Фон із поліетиленової плівки ───────── */

const PL_W = 3
const PL_H = 3
const PL_TOP = 3.05

export function PlasticBackdrop({ p }: { p: PropItem }) {
  const geo = useMemo(() => {
    const nx = 80
    const ny = 90
    const len = PL_H + 0.35 // з напуском на підлогу
    const g = new THREE.PlaneGeometry(PL_W, len, nx, ny)
    const pos = g.attributes.position as THREE.BufferAttribute
    const uv = g.attributes.uv as THREE.BufferAttribute
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const folds = Array.from({ length: 9 }, () => ({ k: 2 + rnd() * 9, ph: rnd() * 6.28, a: 0.015 + rnd() * 0.035, tilt: (rnd() - 0.5) * 0.8 }))
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const s = len / 2 - pos.getY(i) // від верху вниз
      let z = 0
      for (const f of folds) z += f.a * Math.sin(f.k * (x + f.tilt * s) + f.ph) * (0.4 + 0.6 * Math.min(1, s / 1.2))
      // натяг біля планки: складки збираються в «гармошку»
      z += 0.03 * Math.sin(x * 26) * Math.max(0, 1 - s / 0.5)
      let y = PL_TOP - s
      if (y < 0.02) {
        // напуск лягає на підлогу вперед
        z += 0.02 - y
        y = 0.02 + Math.abs(z) * 0.02
      }
      pos.setXYZ(i, x, y, z)
      uv.setXY(i, (x / PL_W + 0.5) * 7, (s / len) * 7 * (len / PL_W))
    }
    g.computeVertexNormals()
    g.userData.base = Float32Array.from(pos.array as Float32Array)
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])

  // вітер від вентилятора: плівка надувається й тріпоче, найсильніше внизу (вгорі тримає планка)
  const wst = useRef({ w: 0, dir: 1, still: true })
  useFrame(({ clock }, dt) => {
    const world = new THREE.Vector3(p.position[0], p.position[1] + 1.4, p.position[2])
    const wv = windAt(world, useScene.getState().props)
    wv.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw * DEG, 0)).invert())
    const st = wst.current
    const target = Math.min(1.3, wv.length())
    st.w += (target - st.w) * (1 - Math.exp(-dt * 1.5))
    if (Math.abs(wv.z) > 0.02) st.dir = Math.sign(wv.z)
    if (st.w < 0.004) {
      if (st.still) return
      st.still = true
    } else st.still = false
    const base = geo.userData.base as Float32Array
    const pos = geo.attributes.position as THREE.BufferAttribute
    const arr = pos.array as Float32Array
    const t = clock.elapsedTime
    const W = st.w
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3]
      const y = base[i * 3 + 1]
      const z = base[i * 3 + 2]
      const s = Math.max(0, (PL_TOP - y) / PL_TOP) // 0 біля планки … 1 на підлозі
      if (y <= 0.03) {
        arr[i * 3 + 2] = z
        continue
      }
      const k = Math.pow(s, 1.3) * (y < 0.25 ? y / 0.25 : 1)
      const billow = 0.5 * st.dir + 0.18 * Math.sin(x * 2.1 - t * 2.6 + s * 1.7) + 0.06 * Math.sin(x * 6.3 + t * 6.1 - s * 4)
      arr[i * 3 + 2] = z + W * k * billow
      arr[i * 3] = x + W * k * 0.05 * Math.sin(t * 3.3 + s * 3 + x)
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  })

  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color: p.color,
      roughness: 0.2,
      metalness: 0,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
      normalMap: plasticNormalTex(),
      normalScale: new THREE.Vector2(0.3, 0.3),
    })
    return makeSheet(m, { transmit: 0.4, forward: 1 })
  }, [p.color])
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <group>
      <mesh geometry={geo} material={mat} receiveShadow />
      {/* перекладина на двох стійках */}
      <mesh position={[0, PL_TOP + 0.02, 0]} rotation-z={Math.PI / 2} material={M.metal}>
        <cylinderGeometry args={[0.015, 0.015, PL_W + 0.3, 10]} />
      </mesh>
      {[-1, 1].map((sx) => (
        <group key={sx} position-x={sx * (PL_W / 2 + 0.12)}>
          <mesh position-y={(PL_TOP + 0.05) / 2} material={M.metal} castShadow>
            <cylinderGeometry args={[0.014, 0.014, PL_TOP + 0.05, 8]} />
          </mesh>
          {[0, 1, 2].map((k) => (
            <mesh key={k} position={[Math.cos((k / 3) * 6.28) * 0.25, 0.12, Math.sin((k / 3) * 6.28) * 0.25]} rotation={[Math.sin((k / 3) * 6.28) * 0.9, 0, -Math.cos((k / 3) * 6.28) * 0.9]} material={M.metal}>
              <cylinderGeometry args={[0.01, 0.01, 0.4, 6]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}
