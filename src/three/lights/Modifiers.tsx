import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Modifier } from '../../data/fixtures'
import type { ModOptions } from '../../store/scene'
import { M } from './materials'
import { useScene } from '../../store/scene'
import { exposureScale } from '../../lib/optics'
import { fresnelTexture, honeycombTexture } from './masks'

/** Насадки, у які прилад світить «назад» (парасоля на відбиття, параболічний рефлектор). */
export function isReversed(mod: Modifier) {
  return mod.kind === 'para' || (mod.kind === 'umbrella' && !mod.id.includes('through'))
}

/** Положення приладу всередині реверсної насадки (фокусування стрижнем). */
export function reversedHeadZ(mod: Modifier, o: ModOptions) {
  return -mod.depth * (0.2 + 0.45 * (mod.focusable ? 1 - o.focus : 0.5))
}

function frustumRect(w: number, h: number, back: number, depth: number) {
  const b = back / 2
  const v = [
    [-b, -b, 0], [b, -b, 0], [b, b, 0], [-b, b, 0],
    [-w / 2, -h / 2, depth], [w / 2, -h / 2, depth], [w / 2, h / 2, depth], [-w / 2, h / 2, depth],
  ]
  const quads = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
  const pos: number[] = []
  for (const q of quads) {
    const [a, bb, c, d] = q.map((i) => v[i])
    pos.push(...a, ...bb, ...c, ...a, ...c, ...d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/** Чаша обертання: профіль від r0 (глибина 0) до R (глибина depth); +Z — відкрита сторона. */
function bowl(r0: number, R: number, depth: number, curve: number, segs = 48) {
  const pts: THREE.Vector2[] = []
  const n = 16
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const r = r0 + (R - r0) * Math.pow(t, curve)
    pts.push(new THREE.Vector2(r, t * depth))
  }
  const g = new THREE.LatheGeometry(pts, segs)
  g.rotateX(Math.PI / 2) // вісь лейзу Y → Z
  return g
}

function useDisposable<T extends { dispose: () => void }>(make: () => T, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const v = useMemo(make, deps)
  useEffect(() => () => v.dispose(), [v])
  return v
}

/** Дуже яскраву панель під сотами у вʼюпорті приглушуємо, інакше соти «тонуть» у світінні. Фото бачить справжню яскравість (userData.hdr). */
function capColor(c: THREE.Color, exposure: number) {
  // після експозиції панель має бути ~0.85 — світла, але соти поверх неї видно
  const lim = 0.85 / Math.max(exposure, 1e-9)
  const m = Math.max(c.r, c.g, c.b)
  return m > lim ? c.clone().multiplyScalar(lim / m) : c
}

function Face({ color, children, z = 0, opacity = 1, cap = false }: { color: THREE.Color; children: React.ReactNode; z?: number; opacity?: number; cap?: boolean }) {
  const exposure = useScene((st) => exposureScale(st.camera.aperture, st.camera.shutter, st.camera.iso))
  const shown = useMemo(() => (cap ? capColor(color, exposure) : color), [cap, color, exposure])
  return (
    <mesh position={[0, 0, z]} userData={cap ? { hdr: color } : {}}>
      {children}
      <meshBasicMaterial color={shown} toneMapped={false} side={THREE.DoubleSide} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  )
}

/** Комірка сот у сцені ~5.5 см (у справжніх 1–3 см, але так їх видно і здалеку). */
const CELL = 0.055
function GridOverlay({ w, h, z, round }: { w: number; h: number; z: number; round?: boolean }) {
  const tex = useMemo(() => {
    const t = honeycombTexture().clone()
    t.repeat.set(w / (CELL * 3), h / (CELL * Math.sqrt(3)))
    t.needsUpdate = true
    return t
  }, [w, h])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[0, 0, z]}>
      {round ? <circleGeometry args={[w / 2, 48]} /> : <planeGeometry args={[w, h]} />}
      <meshBasicMaterial map={tex} transparent depthWrite={false} side={THREE.DoubleSide} color="#000" />
    </mesh>
  )
}

type P = { mod: Modifier; o: ModOptions; faceColor: THREE.Color }

export function ModifierMesh({ mod, o, faceColor }: P) {
  const shellRect = useDisposable(() => frustumRect(mod.w || 0.1, mod.h || 0.1, 0.19, Math.max(0.01, mod.depth - 0.01)), [mod.id])
  const shellOcta = useDisposable(() => {
    // широкий край (дифузор) — спереди, +z; вузький (кільце кріплення) — біля спалаху
    const g = new THREE.CylinderGeometry((mod.w || 0.1) / 2 / Math.cos(Math.PI / 8), 0.11, Math.max(0.01, mod.depth - 0.01), 8, 1, true)
    g.rotateY(Math.PI / 8)
    g.rotateX(Math.PI / 2)
    g.translate(0, 0, (mod.depth - 0.01) / 2)
    return g
  }, [mod.id])
  const dish = useDisposable(() => bowl(0.06, (mod.w || 0.2) / 2, mod.depth, mod.kind === 'reflector' ? 1 : 0.55), [mod.id])
  const canopy = useDisposable(() => bowl(0.012, (mod.w || 1) / 2, mod.depth, 0.5, 16), [mod.id])

  const gridOn = !!o.grid && !!mod.grids?.includes(o.grid)

  switch (mod.kind) {
    case 'bare':
    case 'tubediff':
    case 'paneldiff':
      return null

    case 'softbox':
    case 'strip':
    case 'octa': {
      const octa = mod.kind === 'octa'
      const shell = octa ? shellOcta : shellRect
      const d = mod.depth
      return (
        <group>
          <mesh geometry={shell} material={M.fabric} castShadow />
          <mesh geometry={shell} material={M.silverIn} scale={0.99} />
          {/* внутрішній дифузор — видно, коли зовнішній знятий */}
          {o.innerDiff && !o.outerDiff && (
            <Face cap={gridOn} color={faceColor} z={d * 0.55}>
              {octa ? <circleGeometry args={[mod.w * 0.3, 8]} /> : <planeGeometry args={[mod.w * 0.6, mod.h * 0.6]} />}
            </Face>
          )}
          {o.outerDiff ? (
            <Face cap={gridOn} color={faceColor} z={d - 0.012}>
              {octa ? <circleGeometry args={[mod.w / 2 / Math.cos(Math.PI / 8), 8, Math.PI / 8]} /> : <planeGeometry args={[mod.w, mod.h]} />}
            </Face>
          ) : !o.innerDiff ? (
            <Face cap={gridOn} color={faceColor} z={0.03}>
              <circleGeometry args={[0.03, 16]} />
            </Face>
          ) : null}
          {gridOn && <GridOverlay w={mod.w} h={mod.h} z={d + 0.005} round={octa} />}
          {o.skirt && (
            <mesh position={[0, 0, d + 0.1]} material={M.fabric}>
              {octa ? <cylinderGeometry args={[mod.w / 2 + 0.02, mod.w / 2 + 0.02, 0.2, 8, 1, true]} /> : <boxGeometry args={[mod.w + 0.02, mod.h + 0.02, 0.2]} />}
            </mesh>
          )}
        </group>
      )
    }

    case 'beauty': {
      const inner = mod.surface === 'silver' ? M.silverIn : M.whiteIn
      return (
        <group>
          <mesh geometry={dish} material={M.metal} castShadow />
          <mesh geometry={dish} material={inner} scale={0.985} />
          {o.deflector && (
            <mesh position={[0, 0, 0.07]} material={mod.surface === 'silver' ? M.chrome : M.plasticLight}>
              <cylinderGeometry args={[0.065, 0.065, 0.006, 32]} />
            </mesh>
          )}
          {/* світло, відбите чашею */}
          <Face cap={gridOn} color={faceColor.clone().multiplyScalar(o.sock ? 1 : 0.55)} z={mod.depth - 0.01} opacity={o.sock ? 1 : 0.9}>
            <ringGeometry args={[o.deflector && !o.sock ? 0.07 : 0, mod.w / 2 - 0.005, 48]} />
          </Face>
          {gridOn && <GridOverlay w={mod.w} h={mod.w} z={mod.depth + 0.004} round />}
        </group>
      )
    }

    case 'umbrella':
    case 'para': {
      const reversed = isReversed(mod)
      const inner = mod.surface === 'gold' ? M.goldIn : mod.surface === 'silver' ? M.silverIn : M.whiteIn
      const ribs = mod.kind === 'para' || mod.focusable ? 16 : 8
      return (
        <group>
          {reversed ? (
            // купол позаду, відкритий бік — до моделі
            <group position={[0, 0, -mod.depth + 0.02]}>
              <mesh geometry={canopy} material={M.fabric} castShadow />
              <mesh geometry={canopy} material={inner} scale={0.99} />
              <Face cap={gridOn} color={faceColor.clone().multiplyScalar(0.6)} z={mod.depth - 0.005} opacity={0.85}>
                <circleGeometry args={[mod.w / 2 - 0.01, 48]} />
              </Face>
              {gridOn && <GridOverlay w={mod.w - 0.02} h={mod.w - 0.02} z={mod.depth - 0.001} round />}
              {Array.from({ length: ribs }).map((_, i) => {
                const a = (i / ribs) * Math.PI * 2
                return (
                  <mesh key={i} position={[Math.cos(a) * (mod.w / 4), Math.sin(a) * (mod.w / 4), mod.depth * 0.55]} rotation-z={a} material={M.metal}>
                    <boxGeometry args={[mod.w / 2, 0.006, 0.006]} />
                  </mesh>
                )
              })}
            </group>
          ) : (
            // на просвіт: купол опуклістю до моделі
            <group position={[0, 0, mod.depth]} rotation-y={Math.PI}>
              <mesh geometry={canopy}>
                <meshBasicMaterial color={faceColor} toneMapped={false} side={THREE.DoubleSide} />
              </mesh>
            </group>
          )}
          {/* стрижень */}
          <mesh position={[0, 0, reversed ? -mod.depth / 2 : mod.depth / 2]} rotation-x={Math.PI / 2} material={M.chrome}>
            <cylinderGeometry args={[0.004, 0.004, mod.depth + 0.25, 8]} />
          </mesh>
        </group>
      )
    }

    case 'reflector':
    case 'barndoors': {
      const doors = mod.kind === 'barndoors' || (o.doors.some((d) => d > 0) && mod.options?.includes('doors'))
      return (
        <group>
          <mesh geometry={dish} material={M.metal} castShadow />
          <mesh geometry={dish} material={M.silverIn} scale={0.98} />
          <Face cap={gridOn} color={faceColor.clone().multiplyScalar(0.25)} z={mod.depth - 0.01} opacity={0.9}>
            <circleGeometry args={[mod.w / 2 - 0.004, 32]} />
          </Face>
          {gridOn && <GridOverlay w={mod.w} h={mod.w} z={mod.depth + 0.003} round />}
          {doors && <BarnDoors size={mod.w + 0.04} z={mod.depth} doors={o.doors} />}
        </group>
      )
    }

    case 'snoot':
      return (
        <group>
          <mesh position={[0, 0, mod.depth / 2]} rotation-x={Math.PI / 2} material={M.metal} castShadow>
            <cylinderGeometry args={[mod.w / 2, mod.id === 'snoot-cone' ? 0.09 : mod.w / 2 + 0.005, mod.depth, 32, 1, true]} />
          </mesh>
          <mesh position={[0, 0, 0.01]} rotation-x={Math.PI / 2} material={M.metal}>
            <cylinderGeometry args={[0.09, 0.09, 0.02, 32]} />
          </mesh>
          <Face cap={gridOn} color={faceColor.clone().multiplyScalar(0.4)} z={mod.depth - 0.005}>
            <circleGeometry args={[mod.w / 2 - 0.003, 24]} />
          </Face>
          {gridOn && <GridOverlay w={mod.w} h={mod.w} z={mod.depth + 0.002} round />}
        </group>
      )

    case 'fresnel':
      return (
        <group>
          <mesh position={[0, 0, 0.06 + (1 - o.zoom) * 0.06]} rotation-x={Math.PI / 2} material={M.metal} castShadow>
            <cylinderGeometry args={[0.1, 0.1, 0.12, 32, 1, true]} />
          </mesh>
          <mesh position={[0, 0, 0.16]}>
            <circleGeometry args={[0.088, 48]} />
            <meshBasicMaterial map={fresnelTexture()} color={faceColor.clone().multiplyScalar(0.3)} toneMapped={false} />
          </mesh>
          {o.doors.some((d) => d > 0) && <BarnDoors size={0.24} z={0.17} doors={o.doors} />}
        </group>
      )

    case 'optical':
      return <Projector mod={mod} faceColor={faceColor} gridOn={gridOn} />

    case 'lantern': {
      const r = mod.w / 2
      return (
        <group position={[0, 0, mod.depth / 2 + 0.12]}>
          <mesh>
            <sphereGeometry args={[r, 32, 20]} />
            <meshBasicMaterial color={faceColor} toneMapped={false} />
          </mesh>
          {[-0.6, -0.3, 0, 0.3, 0.6].map((y) => (
            <mesh key={y} position={[0, y * r, 0]} rotation-x={Math.PI / 2} material={M.plasticLight}>
              <torusGeometry args={[r * Math.sqrt(1 - y * y) + 0.002, 0.002, 6, 48]} />
            </mesh>
          ))}
          {o.skirt && (
            <mesh material={M.fabric}>
              <sphereGeometry args={[r + 0.01, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.45]} />
            </mesh>
          )}
          <mesh position={[0, 0, -r - 0.06]} rotation-x={Math.PI / 2} material={M.metal}>
            <cylinderGeometry args={[0.02, 0.02, 0.12, 12]} />
          </mesh>
        </group>
      )
    }
  }
}

/** 4 стулки шторок: верх, низ, ліво, право. 0° — відкрита (продовжує площину), 90° — закрита. */
function BarnDoors({ size, z, doors }: { size: number; z: number; doors: [number, number, number, number] }) {
  const leaf = size * 0.75
  const h = size / 2
  // відкрита стулка дивиться вперед (+Z), закриваючись, повертається до центру променя
  const conf: { pos: [number, number, number]; rot: (d: number) => [number, number, number]; dims: [number, number, number] }[] = [
    { pos: [0, h, z], rot: (d) => [d, 0, 0], dims: [size, 0.004, leaf] },
    { pos: [0, -h, z], rot: (d) => [-d, 0, 0], dims: [size, 0.004, leaf] },
    // дивлячись уздовж променя (+Z, Y угору), +X — ліворуч
    { pos: [h, 0, z], rot: (d) => [0, -d, 0], dims: [0.004, size, leaf] },
    { pos: [-h, 0, z], rot: (d) => [0, d, 0], dims: [0.004, size, leaf] },
  ]
  return (
    <group>
      {conf.map((c, i) => {
        const [rx, ry] = c.rot((doors[i] * Math.PI) / 180)
        // стулка обертається навколо шарніра на краю
        return (
          <group key={i} position={c.pos} rotation={[rx, ry, 0]}>
            <mesh position={[0, 0, leaf / 2]} material={M.metal} castShadow>
              <boxGeometry args={c.dims} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/** Проєкційні насадки: профільна з ножами, оптичний снут, міні-проєктор, класичний оптичний спот. */
function Projector({ mod, faceColor, gridOn }: { mod: Modifier; faceColor: THREE.Color; gridOn: boolean }) {
  const d = mod.depth
  const face = faceColor.clone().multiplyScalar(0.2)
  const sh = { castShadow: true }
  if (mod.look === 'profile') {
    // корпус із гобо-слотом і ручками ножів, далі довгий тубус лінзи
    const r1 = 0.08
    const r2 = 0.07
    const body = d * 0.42
    return (
      <group>
        <mesh position-z={0.04} rotation-x={Math.PI / 2} material={M.metal} {...sh}>
          <cylinderGeometry args={[0.07, 0.085, 0.08, 32]} />
        </mesh>
        <mesh position-z={0.08 + body / 2} rotation-x={Math.PI / 2} material={M.metal} {...sh}>
          <cylinderGeometry args={[r1, r1, body, 32]} />
        </mesh>
        {/* ножі: Т-подібні ручки зверху, знизу, з боків */}
        {[0, 1, 2, 3].map((i) => {
          const a = (i * Math.PI) / 2
          return (
            <group key={i} position-z={0.08 + body * 0.55} rotation-z={a}>
              <mesh position-y={r1 + 0.035} material={M.metal}>
                <boxGeometry args={[0.006, 0.07, 0.012]} />
              </mesh>
              <mesh position-y={r1 + 0.07} material={M.rubber}>
                <boxGeometry args={[0.05, 0.012, 0.016]} />
              </mesh>
            </group>
          )
        })}
        {/* слот гобо */}
        <mesh position={[0, r1 + 0.01, 0.08 + body * 0.25]} material={M.chrome}>
          <boxGeometry args={[0.06, 0.02, 0.006]} />
        </mesh>
        <mesh position-z={0.08 + body + (d - 0.08 - body) / 2} rotation-x={Math.PI / 2} material={M.metal} {...sh}>
          <cylinderGeometry args={[r2, r2 * 0.95, d - 0.08 - body, 32]} />
        </mesh>
        <mesh position-z={d - 0.01} material={M.metal}>
          <torusGeometry args={[r2, 0.008, 8, 40]} />
        </mesh>
        <Face cap={gridOn} color={face} z={d + 0.001}>
          <circleGeometry args={[r2 - 0.006, 32]} />
        </Face>
      </group>
    )
  }
  if (mod.look === 'snoot') {
    // перфорований корпус-радіатор і вузький тубус з лінзою
    const body = d * 0.45
    return (
      <group>
        <mesh position-z={body / 2} rotation-x={Math.PI / 2} material={M.metal} {...sh}>
          <cylinderGeometry args={[0.085, 0.085, body, 32, 1, true]} />
        </mesh>
        {Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2
          return [0.3, 0.5, 0.7].map((t) => (
            <mesh key={i + '-' + t} position={[Math.cos(a) * 0.086, Math.sin(a) * 0.086, body * t]} rotation-z={a} material={M.rubber}>
              <boxGeometry args={[0.002, 0.012, body * 0.14]} />
            </mesh>
          ))
        })}
        <mesh position-z={body} material={M.metal}>
          <torusGeometry args={[0.085, 0.006, 8, 40]} />
        </mesh>
        <mesh position-z={body + (d - body) / 2} rotation-x={Math.PI / 2} material={M.metal} {...sh}>
          <cylinderGeometry args={[0.058, 0.058, d - body, 32]} />
        </mesh>
        <Face cap={gridOn} color={face} z={d + 0.001}>
          <circleGeometry args={[0.05, 32]} />
        </Face>
      </group>
    )
  }
  if (mod.look === 'wand') {
    // чорний тубус проєкційної лінзи з гумовою блендою і слотом під гобо
    return (
      <group>
        <mesh position-z={0.02} rotation-x={Math.PI / 2} material={M.metal} {...sh}>
          <cylinderGeometry args={[0.04, 0.036, 0.04, 32]} />
        </mesh>
        <mesh position={[0, 0.041, 0.02]} material={M.alu}>
          <boxGeometry args={[0.03, 0.006, 0.012]} />
        </mesh>
        <mesh position-z={0.04 + (d - 0.04) / 2} rotation-x={Math.PI / 2} material={M.rubber} {...sh}>
          <cylinderGeometry args={[0.052, 0.042, d - 0.04, 32, 1, true]} />
        </mesh>
        <mesh position-z={d} material={M.rubber}>
          <torusGeometry args={[0.052, 0.004, 8, 40]} />
        </mesh>
        <Face cap={gridOn} color={face} z={d - 0.02}>
          <circleGeometry args={[0.04, 32]} />
        </Face>
      </group>
    )
  }
  if (mod.look === 'mini') {
    // телескопічний тубус: широкий корпус, сріблясте кільце фокусу, вузька лінза
    return (
      <group>
        <mesh position-z={0.08} rotation-x={Math.PI / 2} material={M.metal} {...sh}>
          <cylinderGeometry args={[0.07, 0.075, 0.16, 32]} />
        </mesh>
        <mesh position-z={0.17} rotation-x={Math.PI / 2} material={M.chrome}>
          <cylinderGeometry args={[0.072, 0.072, 0.02, 32]} />
        </mesh>
        <mesh position-z={0.18 + (d - 0.18) / 2} rotation-x={Math.PI / 2} material={M.metal} {...sh}>
          <cylinderGeometry args={[0.042, 0.048, d - 0.18, 32]} />
        </mesh>
        <mesh position-z={d - 0.03} rotation-x={Math.PI / 2} material={M.chrome}>
          <cylinderGeometry args={[0.044, 0.044, 0.02, 32]} />
        </mesh>
        <Face cap={gridOn} color={face} z={d + 0.001}>
          <circleGeometry args={[0.036, 32]} />
        </Face>
      </group>
    )
  }
  return (
    <group>
      <mesh position={[0, 0, 0.1]} material={M.metal} castShadow>
        <boxGeometry args={[0.16, 0.16, 0.2]} />
      </mesh>
      <mesh position={[0, 0, 0.2 + (d - 0.2) / 2]} rotation-x={Math.PI / 2} material={M.metal} castShadow>
        <cylinderGeometry args={[0.055, 0.055, d - 0.2, 32]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[Math.cos((i * Math.PI) / 2) * 0.09, Math.sin((i * Math.PI) / 2) * 0.09, 0.12]} material={M.chrome}>
          <sphereGeometry args={[0.012, 12, 8]} />
        </mesh>
      ))}
      <Face cap={gridOn} color={face} z={d + 0.001}>
        <circleGeometry args={[0.045, 32]} />
      </Face>
    </group>
  )
}
