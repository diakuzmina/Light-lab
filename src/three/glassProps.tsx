/**
 * Скляний реквізит: подіум, на якому стоїть модель (знімати знизу крізь скло),
 * і ширма з рифленого скла, крізь яку знімають.
 * Ребра ширми — справжня геометрія (півциліндри), тож у фоторежимі кожне ребро працює як лінза.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { M } from './lights/materials'

function useDisposable<T extends { dispose: () => void }>(make: () => T, deps: unknown[]) {
  const v = useMemo(make, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => v.dispose(), [v])
  return v
}

const STAGE = { w: 1.2, d: 1.2, h: 0.8, t: 0.012 }

/** Загартоване скло на двох козлах: середина відкрита, під нею можна лягти з камерою. */
export function GlassStage({ hex }: { hex: string }) {
  const glass = useDisposable(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.02,
        transmission: 1,
        thickness: STAGE.t,
        ior: 1.52,
        attenuationColor: new THREE.Color('#7fc9ad'),
        attenuationDistance: 0.35,
        specularIntensity: 1,
      }),
    [hex],
  )
  const { w, d, h, t } = STAGE
  const legs: [number, number][] = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [sx, sz] as [number, number]))
  return (
    <group>
      <mesh position-y={h + t / 2} material={glass}>
        <boxGeometry args={[w, t, d]} />
      </mesh>
      {/* гумові накладки під склом */}
      {[-1, 1].map((sx) => (
        <mesh key={'pad' + sx} position={[(sx * (w - 0.12)) / 2, h - 0.004, 0]} material={M.rubber}>
          <boxGeometry args={[0.06, 0.008, d - 0.1]} />
        </mesh>
      ))}
      {/* два козли під краями */}
      {[-1, 1].map((sx) => (
        <group key={sx} position-x={(sx * (w - 0.12)) / 2}>
          <mesh position-y={h - 0.03} material={M.metal} castShadow receiveShadow>
            <boxGeometry args={[0.05, 0.05, d - 0.06]} />
          </mesh>
          {legs
            .filter(([lx]) => lx === 1)
            .map(([, sz]) => (
              <group key={sz} position={[0, (h - 0.05) / 2, (sz * (d - 0.2)) / 2]}>
                {[-1, 1].map((k) => (
                  <mesh key={k} position-x={k * 0.07} rotation-z={k * 0.17} material={M.metal} castShadow>
                    <boxGeometry args={[0.035, h - 0.04, 0.035]} />
                  </mesh>
                ))}
                <mesh position-y={-0.15} material={M.metal}>
                  <boxGeometry args={[0.2, 0.025, 0.025]} />
                </mesh>
              </group>
            ))}
        </group>
      ))}
    </group>
  )
}

const REEDED = { w: 1.0, h: 1.8, y0: 0.1, rib: 0.015, t: 0.008 }

/** Лист рифленого скла: спереду ряд півциліндрів уздовж Y, ззаду площина. Локально x — ширина, y — висота, z — товщина. */
function reededGeometry() {
  const { w, h, rib, t } = REEDED
  const nRib = Math.round(w / rib)
  const per = 10
  const cols = nRib * per + 1
  const r = rib / 2
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  // лицьова рифлена поверхня
  for (let i = 0; i < cols; i++) {
    const x = -w / 2 + (i / (cols - 1)) * w
    const k = Math.min(nRib - 1, Math.floor((x + w / 2) / rib))
    const xc = -w / 2 + (k + 0.5) * rib
    const dx = Math.max(-r * 0.999, Math.min(r * 0.999, x - xc))
    const z = t / 2 + Math.sqrt(r * r - dx * dx) * 0.8
    const n = new THREE.Vector3(dx / r, 0, Math.sqrt(1 - (dx / r) ** 2)).normalize()
    for (const y of [0, h]) {
      pos.push(x, y, z)
      nor.push(n.x, 0, n.z)
    }
  }
  for (let i = 0; i < cols - 1; i++) {
    const a = i * 2
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  // тильна площина
  const b = pos.length / 3
  pos.push(-w / 2, 0, -t / 2, w / 2, 0, -t / 2, -w / 2, h, -t / 2, w / 2, h, -t / 2)
  for (let i = 0; i < 4; i++) nor.push(0, 0, -1)
  idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2))
  g.setIndex(idx)
  return g
}

/** Ширма з рифленого скла в тонкій чорній рамі на двох ніжках. Лицьовий бік (+Z) дивиться на камеру. */
export function ReededGlass({ hex }: { hex: string }) {
  const geo = useDisposable(reededGeometry, [])
  const glass = useDisposable(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.05,
        transmission: 1,
        // у вʼюпорті заломлення імітується зсувом, тож «товщина» тут більша за справжню
        thickness: 0.09,
        ior: 1.5,
        side: THREE.DoubleSide,
        specularIntensity: 1,
      }),
    [hex],
  )
  const { w, h, y0 } = REEDED
  const f = 0.022
  return (
    <group>
      <mesh geometry={geo} position-y={y0} material={glass} />
      {/* рама */}
      {[
        [0, y0 - f / 2, w + 2 * f, f],
        [0, y0 + h + f / 2, w + 2 * f, f],
      ].map(([x, y, sx, sy], i) => (
        <mesh key={'h' + i} position={[x, y, 0]} material={M.metal} castShadow>
          <boxGeometry args={[sx, sy, 0.03]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={'v' + s} position={[s * (w / 2 + f / 2), y0 + h / 2, 0]} material={M.metal} castShadow>
          <boxGeometry args={[f, h + 2 * f, 0.03]} />
        </mesh>
      ))}
      {/* ніжки */}
      {[-1, 1].map((s) => (
        <mesh key={'f' + s} position={[s * (w / 2 - 0.05), 0.015, 0]} material={M.metal} castShadow receiveShadow>
          <boxGeometry args={[0.05, 0.03, 0.45]} />
        </mesh>
      ))}
    </group>
  )
}
