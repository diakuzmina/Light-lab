import * as THREE from 'three'
import type { HeadType } from '../../data/fixtures'
import { M } from './materials'

/**
 * Корпуси приладів. Локальна система: +Z — напрям світла, байонет/фронт у z ≈ 0, корпус позаду.
 * faceColor — HDR-колір світної частини (фізична яскравість, помножена на колір).
 */
type P = { type: HeadType; faceColor: THREE.Color; length?: number; showBulb: boolean; size?: [number, number] }

function Emissive({ color, children, ...rest }: { color: THREE.Color; children: React.ReactNode } & Record<string, unknown>) {
  return (
    <mesh {...rest}>
      {children}
      <meshBasicMaterial color={color} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

function Fins({ r, from, n }: { r: number; from: number; n: number }) {
  return (
    <>
      {Array.from({ length: n }).map((_, i) => (
        <mesh key={i} position={[0, 0, from + i * 0.02]} rotation-x={Math.PI / 2} material={M.plastic}>
          <cylinderGeometry args={[r, r, 0.007, 32]} />
        </mesh>
      ))}
    </>
  )
}

function Yoke({ w, h }: { w: number; h: number }) {
  return (
    <group>
      <mesh position={[0, -h / 2 - 0.03, 0]} material={M.metal}>
        <boxGeometry args={[w + 0.04, 0.015, 0.03]} />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[(k * (w + 0.04)) / 2, -h / 4 - 0.015, 0]} material={M.metal}>
          <boxGeometry args={[0.012, h / 2 + 0.03, 0.03]} />
        </mesh>
      ))}
      <mesh position={[0, -h / 2 - 0.06, 0]} material={M.plastic}>
        <cylinderGeometry args={[0.015, 0.015, 0.06, 12]} />
      </mesh>
    </group>
  )
}

/** Лампа-спалах + пілотна лампа на фронті байонета */
function FlashTube({ color, show }: { color: THREE.Color; show: boolean }) {
  if (!show) return null
  return (
    <group position={[0, 0, 0.025]}>
      <mesh rotation-x={Math.PI / 2} material={M.chrome}>
        <cylinderGeometry args={[0.012, 0.012, 0.05, 12]} />
      </mesh>
      <Emissive color={color} position={[0, 0, 0.03]}>
        <torusGeometry args={[0.022, 0.004, 8, 24]} />
      </Emissive>
    </group>
  )
}

export function Head({ type, faceColor, length = 1, showBulb, size = [0.3, 0.3] }: P) {
  switch (type) {
    case 'mono':
    case 'battery':
      return (
        <group>
          <mesh position={[0, 0, -0.16]} rotation-x={Math.PI / 2} material={type === 'battery' ? M.plasticLight : M.plastic} castShadow>
            <cylinderGeometry args={[0.07, 0.065, 0.28, 32]} />
          </mesh>
          <mesh position={[0, 0, -0.305]} material={M.metal}>
            <boxGeometry args={[0.11, 0.11, 0.012]} />
          </mesh>
          <mesh position={[0, 0.015, -0.312]} rotation-y={Math.PI} material={M.screen}>
            <planeGeometry args={[0.07, 0.035]} />
          </mesh>
          <mesh position={[0, 0.095, -0.17]} material={M.rubber}>
            <boxGeometry args={[0.025, 0.03, 0.2]} />
          </mesh>
          {type === 'battery' && (
            <mesh position={[0, -0.1, -0.18]} material={M.plastic}>
              <boxGeometry args={[0.1, 0.06, 0.16]} />
            </mesh>
          )}
          <mesh position={[0, 0, -0.01]} rotation-x={Math.PI / 2} material={M.metal}>
            <cylinderGeometry args={[0.075, 0.075, 0.025, 32]} />
          </mesh>
          <mesh position={[0, -0.1, -0.12]} material={M.metal}>
            <boxGeometry args={[0.03, 0.08, 0.06]} />
          </mesh>
          <FlashTube color={faceColor} show={showBulb} />
        </group>
      )
    case 'pack':
      return (
        <group>
          <mesh position={[0, 0, -0.1]} rotation-x={Math.PI / 2} material={M.metal} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 0.18, 32]} />
          </mesh>
          <mesh position={[0, 0, -0.01]} rotation-x={Math.PI / 2} material={M.metal}>
            <cylinderGeometry args={[0.072, 0.072, 0.02, 32]} />
          </mesh>
          <mesh position={[0, -0.09, -0.08]} material={M.metal}>
            <boxGeometry args={[0.03, 0.08, 0.05]} />
          </mesh>
          <FlashTube color={faceColor} show={showBulb} />
        </group>
      )
    case 'cob':
      return (
        <group>
          <group position={[0, 0, -0.15]}>
            <mesh rotation-x={Math.PI / 2} material={M.metal} castShadow>
              <cylinderGeometry args={[0.09, 0.09, 0.22, 32]} />
            </mesh>
            <Fins r={0.1} from={-0.1} n={9} />
            <mesh position={[0, 0.065, -0.111]} rotation-y={Math.PI} material={M.screenBlue}>
              <planeGeometry args={[0.06, 0.025]} />
            </mesh>
          </group>
          <mesh position={[0, 0, -0.02]} rotation-x={Math.PI / 2} material={M.metal}>
            <cylinderGeometry args={[0.075, 0.075, 0.03, 32]} />
          </mesh>
          <mesh position={[0, -0.11, -0.12]} material={M.metal}>
            <boxGeometry args={[0.03, 0.06, 0.08]} />
          </mesh>
          {showBulb && (
            <Emissive color={faceColor} position={[0, 0, 0.002]}>
              <circleGeometry args={[0.025, 24]} />
            </Emissive>
          )}
        </group>
      )
    case 'speedlight':
      return (
        <group>
          <mesh position={[0, -0.075, -0.03]} material={M.plastic} castShadow>
            <boxGeometry args={[0.072, 0.11, 0.055]} />
          </mesh>
          <mesh position={[0, -0.015, -0.035]} material={M.plastic}>
            <boxGeometry args={[0.08, 0.05, 0.075]} />
          </mesh>
          <Emissive color={faceColor} position={[0, -0.015, 0.0035]}>
            <planeGeometry args={[0.07, 0.04]} />
          </Emissive>
          <mesh position={[0, -0.13, -0.03]} material={M.metal}>
            <boxGeometry args={[0.05, 0.02, 0.04]} />
          </mesh>
        </group>
      )
    case 'ringflash':
    case 'ringlamp': {
      const R = type === 'ringlamp' ? 0.23 : 0.14
      return (
        <group>
          <mesh material={M.plastic} castShadow>
            <torusGeometry args={[R, type === 'ringlamp' ? 0.018 : 0.035, 16, 64]} />
          </mesh>
          <Emissive color={faceColor} position={[0, 0, 0.022]}>
            <ringGeometry args={[R - 0.016, R + 0.016, 64]} />
          </Emissive>
          <mesh position={[0, -R - 0.04, -0.01]} material={M.metal}>
            <boxGeometry args={[0.03, 0.08, 0.03]} />
          </mesh>
          {type === 'ringlamp' && (
            <mesh position={[0, 0, 0]} material={M.plastic}>
              <boxGeometry args={[0.08, 0.15, 0.01]} />
            </mesh>
          )}
        </group>
      )
    }
    case 'panel': {
      const [pw, ph] = size
      const fw = pw + 0.03
      const fh = ph + 0.03
      return (
        <group>
          <mesh position={[0, 0, -0.025]} material={M.plastic} castShadow>
            <boxGeometry args={[fw, fh, pw < 0.2 ? 0.02 : 0.04]} />
          </mesh>
          <Emissive color={faceColor} position={[0, 0, -0.004]}>
            <planeGeometry args={[pw, ph]} />
          </Emissive>
          <mesh position={[0, 0, -0.048]} rotation-y={Math.PI} material={M.screenBlue}>
            <planeGeometry args={[Math.min(0.06, pw * 0.5), 0.03]} />
          </mesh>
          {pw >= 0.2 && <Yoke w={fw} h={fh} />}
        </group>
      )
    }
    case 'tube':
    case 'neon': {
      const isNeon = type === 'neon'
      return (
        <group>
          <Emissive color={faceColor}>
            {isNeon ? <boxGeometry args={[0.012, length, 0.012]} /> : <cylinderGeometry args={[0.016, 0.016, length, 20]} />}
          </Emissive>
          {[-1, 1].map((k) => (
            <mesh key={k} position={[0, (k * length) / 2, 0]} material={M.plastic}>
              {isNeon ? <boxGeometry args={[0.02, 0.02, 0.02]} /> : <cylinderGeometry args={[0.02, 0.02, 0.04, 16]} />}
            </mesh>
          ))}
          {isNeon && (
            <mesh position={[0, 0, -0.012]} material={M.plastic}>
              <boxGeometry args={[0.03, length, 0.012]} />
            </mesh>
          )}
        </group>
      )
    }
    case 'fresnel':
    case 'hmi': {
      const s = type === 'hmi' ? 1.35 : 1
      return (
        <group scale={s}>
          <mesh position={[0, 0, -0.16]} material={M.metal} castShadow>
            <boxGeometry args={[0.23, 0.23, 0.3]} />
          </mesh>
          {Array.from({ length: 5 }).map((_, i) => (
            <mesh key={i} position={[0, 0.118, -0.27 + i * 0.05]} material={M.plastic}>
              <boxGeometry args={[0.2, 0.012, 0.02]} />
            </mesh>
          ))}
          <mesh position={[0, 0, -0.005]} rotation-x={Math.PI / 2} material={M.metal}>
            <cylinderGeometry args={[0.105, 0.105, 0.03, 32]} />
          </mesh>
          <mesh position={[0.13, -0.05, -0.15]} material={M.plastic}>
            <cylinderGeometry args={[0.012, 0.012, 0.04, 12]} />
          </mesh>
          <Yoke w={0.23} h={0.23} />
        </group>
      )
    }
    case 'wand':
      // ручний ліхтар: сріблястий циліндр-акумулятор з вентиляційними прорізами, кнопка, «башмак» знизу
      return (
        <group>
          <mesh position={[0, 0, -0.13]} rotation-x={Math.PI / 2} material={M.chrome} castShadow>
            <cylinderGeometry args={[0.033, 0.033, 0.24, 32]} />
          </mesh>
          <mesh position={[0, 0, -0.252]} rotation-x={Math.PI / 2} material={M.alu}>
            <cylinderGeometry args={[0.031, 0.033, 0.006, 32]} />
          </mesh>
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2
            return [-0.05, -0.085].map((z) => (
              <mesh key={i + ':' + z} position={[Math.cos(a) * 0.0335, Math.sin(a) * 0.0335, z]} rotation-z={a} material={M.rubber}>
                <boxGeometry args={[0.002, 0.006, 0.022]} />
              </mesh>
            ))
          })}
          <mesh position={[0.026, 0.02, -0.13]} rotation-x={Math.PI / 2} material={M.screenBlue}>
            <cylinderGeometry args={[0.007, 0.007, 0.006, 16]} />
          </mesh>
          <mesh position={[0, -0.045, -0.03]} material={M.plastic}>
            <boxGeometry args={[0.025, 0.024, 0.04]} />
          </mesh>
          <mesh position={[0, -0.06, -0.03]} material={M.metal}>
            <boxGeometry args={[0.03, 0.008, 0.034]} />
          </mesh>
          <mesh position={[0, -0.075, -0.03]} material={M.metal}>
            <sphereGeometry args={[0.012, 16, 12]} />
          </mesh>
          <mesh position={[0, 0, -0.005]} rotation-x={Math.PI / 2} material={M.rubber}>
            <cylinderGeometry args={[0.04, 0.034, 0.012, 32]} />
          </mesh>
          {showBulb && (
            <Emissive color={faceColor} position={[0, 0, 0.002]}>
              <circleGeometry args={[0.03, 24]} />
            </Emissive>
          )}
        </group>
      )
    case 'bulb':
      return (
        <group>
          <Emissive color={faceColor}>
            <sphereGeometry args={[0.03, 24, 16]} />
          </Emissive>
          <mesh position={[0, 0.04, 0]} material={M.plasticLight}>
            <cylinderGeometry args={[0.014, 0.012, 0.03, 12]} />
          </mesh>
        </group>
      )
  }
}
