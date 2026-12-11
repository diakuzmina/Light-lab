import { pathTracedSheet, type SheetInfo } from '../sheetMaterial'
import * as THREE from 'three'
import { create } from 'zustand'
import type { WebGLPathTracer as PT } from 'three-gpu-pathtracer'
import { useScene } from '../../store/scene'
import { aspectValue, exposureScale } from '../../lib/optics'
import { whiteBalanceGain } from '../../lib/color'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { createDevelopPass, createLdrTarget } from '../develop'
import { hideEditorObjects, rig } from '../editorObjects'
import type { FrameData } from '../frameBus'
import { pathTracedTranslucent, type TransInfo } from '../translucency'
import { roomCenterZ } from '../../lib/room'

/**
 * Режим Shot: фотореалістичний кадр через path tracing (three-gpu-pathtracer, WebGL).
 *
 * Сцена та сама, що в Live, але перед побудовою BVH її тимчасово «перебудовуємо» під фізичний рендер:
 * - віртуальні джерела Live (відбивачі як RectAreaLight, каустичні й тіньові споти) вимикаємо —
 *   path tracer рахує відбиття, пропускання і каустики сам;
 * - площинні прилади отримують повний потік (у Live частину несе тіньовий спот);
 * - світні поверхні насадок стають емісивними, але не «бачаться» дифузними променями (castShadow = false),
 *   щоб не подвоювати світло площинного джерела, яке лежить за ними;
 * - маска гобо/шторок стає фізичною пластиною перед маленьким джерелом спота — як у справжньому профільному прожекторі;
 * - тканина скріму — матеріал з розсіяним пропусканням; haze — обʼємний туман у межах приміщення;
 * - стіни приміщення злегка світяться розсіяним світлом студії (те, що в Live дає навколишнє світло).
 * Після побудови BVH і текстур матеріалів усе повертаємо назад — Live не змінюється.
 */

export type ShotStatus = 'idle' | 'building' | 'tracing' | 'finishing' | 'error'

export const useShot = create<{
  status: ShotStatus
  samples: number
  target: number
  startedAt: number
  width: number
  height: number
  error: string | null
}>(() => ({ status: 'idle', samples: 0, target: 0, startedAt: 0, width: 0, height: 0, error: null }))

type PreviewListener = (f: FrameData) => void
const previewListeners = new Set<PreviewListener>()
export function onShotPreview(fn: PreviewListener) {
  previewListeners.add(fn)
  return () => {
    previewListeners.delete(fn)
  }
}

let resolveDone: ((f: FrameData | null) => void) | null = null
let stopRequested = false
let cancelRequested = false

/** Розпочати кадр. Повертає готові пікселі (або null, якщо скасовано). */
export function startShot(): Promise<FrameData | null> {
  if (useShot.getState().status !== 'idle') return Promise.resolve(null)
  const st = useScene.getState()
  const a = aspectValue(st.camera.aspect)
  const L = st.shotSettings.longSide
  const width = a >= 1 ? L : Math.round(L * a)
  const height = a >= 1 ? Math.round(L / a) : L
  stopRequested = false
  cancelRequested = false
  useShot.setState({ status: 'building', samples: 0, target: st.shotSettings.samples, startedAt: performance.now(), width, height, error: null })
  return new Promise((res) => (resolveDone = res))
}
/** «Досить, зберегти» */
export function stopShot() {
  stopRequested = true
}
export function cancelShot() {
  cancelRequested = true
}

/* ───────── Підготовка сцени ───────── */

const DEG = Math.PI / 180

function invertedMask(map: THREE.Texture): THREE.Texture | null {
  const img = map.image as HTMLCanvasElement | HTMLImageElement | undefined
  if (!img || !('width' in img) || !img.width) return null
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const ctx = c.getContext('2d')!
  ctx.drawImage(img as CanvasImageSource, 0, 0)
  const d = ctx.getImageData(0, 0, c.width, c.height)
  for (let i = 0; i < d.data.length; i += 4) {
    // маска: біле — світло. alphaMap: біле — непрозоро, тому інвертуємо
    const v = 255 - d.data[i + 1]
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v
    d.data[i + 3] = 255
  }
  ctx.putImageData(d, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.flipY = map.flipY
  t.colorSpace = THREE.NoColorSpace
  return t
}

function prepareScene(scene: THREE.Scene) {
  const undo: (() => void)[] = []
  undo.push(hideEditorObjects(scene))
  const st = useScene.getState()
  const added: THREE.Object3D[] = []
  const disposables: { dispose: () => void }[] = []
  const swapped = new Map<THREE.Material, THREE.Material>()

  // обʼєкти лише для точного кадру (фізичні соти перед світною поверхнею)
  scene.traverse((o) => {
    if (o.userData.shotOnly && !o.visible) {
      o.visible = true
      undo.push(() => (o.visible = false))
    }
  })
  const lights: THREE.Light[] = []
  const meshes: THREE.Mesh[] = []
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight) lights.push(o as THREE.Light)
    else if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh)
  })

  for (const l of lights) {
    const ud = l.userData
    if (ud.virtual || (l as THREE.HemisphereLight).isHemisphereLight || (l as THREE.AmbientLight).isAmbientLight) {
      if (l.visible) {
        l.visible = false
        undo.push(() => (l.visible = true))
      }
      continue
    }
    if (typeof ud.shotIntensity === 'number') {
      const prev = l.intensity
      l.intensity = ud.shotIntensity
      undo.push(() => (l.intensity = prev))
    }
    const spot = l as THREE.SpotLight & { radius?: number }
    if (spot.isSpotLight) {
      const prevR = spot.radius
      spot.radius = typeof ud.shotRadius === 'number' ? ud.shotRadius : 0.02
      undo.push(() => (spot.radius = prevR))
      if (Array.isArray(ud.shotPos)) {
        // соти: світний диск просто перед фронтом (вершина плями в редакторі — за корпусом)
        const prevP = spot.position.clone()
        const prevA = spot.angle
        const prevPen = spot.penumbra
        spot.position.fromArray(ud.shotPos as number[])
        if (typeof ud.shotAngle === 'number') spot.angle = ud.shotAngle
        if (typeof ud.shotPenumbra === 'number') spot.penumbra = ud.shotPenumbra
        spot.updateMatrixWorld()
        undo.push(() => {
          spot.position.copy(prevP)
          spot.angle = prevA
          spot.penumbra = prevPen
          spot.updateMatrixWorld()
        })
      }
      // гобо й шторки: фізична пластина перед джерелом
      if (spot.map && spot.intensity > 0 && !ud.noPlate) {
        const tex = invertedMask(spot.map)
        if (tex) {
          spot.updateMatrixWorld()
          spot.target.updateMatrixWorld()
          const p = new THREE.Vector3().setFromMatrixPosition(spot.matrixWorld)
          const t = new THREE.Vector3().setFromMatrixPosition(spot.target.matrixWorld)
          const dir = t.clone().sub(p).normalize()
          const d0 = 0.05
          const size = 2 * d0 * Math.tan(Math.min(1.4, spot.angle)) * 1.02
          const plate = new THREE.Mesh(
            new THREE.PlaneGeometry(size, size),
            new THREE.MeshStandardMaterial({ color: '#000000', roughness: 1, alphaMap: tex, alphaTest: 0.5, side: THREE.DoubleSide }),
          )
          plate.position.copy(p).addScaledVector(dir, d0)
          plate.up.copy(spot.shadow.camera.up)
          plate.lookAt(p) // площина дивиться на джерело, як карта спота з тіньової камери
          plate.updateMatrixWorld()
          scene.add(plate)
          added.push(plate)
          disposables.push(plate.geometry, plate.material as THREE.Material, tex)
        }
      }
    }
  }

  const swapMat = (m: THREE.Material, mesh: THREE.Mesh): THREE.Material => {
    const hit = swapped.get(m)
    if (hit) return hit
    let out: THREE.Material = m
    const basic = m as THREE.MeshBasicMaterial
    if (basic.isMeshBasicMaterial && basic.toneMapped === false) {
      // світна поверхня насадки: видно камері й у відбиттях, але не «світить» удруге
      const em = new THREE.MeshStandardMaterial({ color: '#000000', emissive: ((mesh.userData.hdr as THREE.Color | undefined) ?? basic.color).clone(), emissiveIntensity: 1, side: basic.side, transparent: basic.transparent, opacity: basic.opacity })
      ;(em as unknown as { castShadow: boolean }).castShadow = false
      out = em
    } else if (typeof mesh.userData.scrim === 'number') {
      out = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 1, transmission: Math.min(0.95, mesh.userData.scrim + 0.1), thickness: 0.002, side: THREE.DoubleSide })
    } else if (m.userData.sheet) {
      out = pathTracedSheet(m as THREE.MeshStandardMaterial, m.userData.sheet as SheetInfo)
    } else if (m.userData.trans) {
      out = pathTracedTranslucent(m, m.userData.trans as TransInfo)
    } else if (mesh.userData.room) {
      const std = m as THREE.MeshStandardMaterial
      if (std.isMeshStandardMaterial) {
        const c = std.clone()
        // розсіяне світло студії: стіни з яскравістю L = E/π
        const L = (st.studio.ambientLux * 0.8) / Math.PI
        c.emissive = std.color.clone().lerp(new THREE.Color('#ffffff'), 0.5).multiplyScalar(L)
        c.emissiveIntensity = 1
        out = c
      }
    }
    if (out !== m) {
      swapped.set(m, out)
      disposables.push(out)
    }
    return out
  }

  for (const mesh of meshes) {
    if (!mesh.visible) continue
    // групи граней (кришки циліндрів, грані бокса) при одному матеріалі зсувають індекси матеріалів у path tracer
    const g = mesh.geometry
    if (!Array.isArray(mesh.material) && g.groups.length) {
      const groups = g.groups
      g.groups = []
      undo.push(() => (g.groups = groups))
    }
    const prev = mesh.material
    // Масив матеріалів ламає path tracer: він нумерує матеріали «один на меш», а масив додає кілька —
    // і всі наступні меші (порядок за uuid, тобто випадковий) отримують чужі матеріали.
    // Тому лишаємо один матеріал — той, що вкриває найбільшу частину геометрії.
    let base = prev
    if (Array.isArray(prev)) {
      let best = 0
      let bestCount = -1
      for (const gr of g.groups) {
        if (gr.count > bestCount && prev[gr.materialIndex ?? 0]) {
          best = gr.materialIndex ?? 0
          bestCount = gr.count
        }
      }
      base = prev[best] ?? prev[0]
      if (g.groups.length) {
        const groups = g.groups
        g.groups = []
        undo.push(() => (g.groups = groups))
      }
    }
    const next = swapMat(base as THREE.Material, mesh)
    if (next !== prev) {
      mesh.material = next
      undo.push(() => (mesh.material = prev))
    }
  }

  const haze = st.studio.haze

  const prevBg = scene.background
  scene.background = new THREE.Color(0, 0, 0)
  undo.push(() => (scene.background = prevBg))

  return {
    addFog(Fog: new (p: object) => THREE.Material) {
      if (haze <= 0.001) return
      const s = st.studio
      const box = new THREE.Mesh(new THREE.BoxGeometry(s.roomWidth - 0.1, s.roomHeight - 0.1, s.roomDepth - 0.1), new Fog({ color: '#ffffff', density: 0.2 * haze * haze, scatterAnisotropy: 0.55 }))
      box.position.set(0, s.roomHeight / 2, roomCenterZ(s))
      box.updateMatrixWorld()
      scene.add(box)
      added.push(box)
      disposables.push(box.geometry, box.material as THREE.Material)
    },
    restore() {
      for (let i = undo.length - 1; i >= 0; i--) undo[i]()
      added.forEach((o) => scene.remove(o))
    },
    dispose() {
      disposables.forEach((d) => d.dispose())
    },
  }
}


/* ───────── Сесія ───────── */

function fireflyMaterial(w: number, h: number) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, px: { value: new THREE.Vector2(1 / w, 1 / h) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform vec2 px; varying vec2 vUv;
      float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
      void main(){
        vec4 c = texture2D(map, vUv);
        vec3 sum = vec3(0.0); vec3 top = vec3(0.0); float m1 = 0.0; float m2 = 0.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          if (x == 0 && y == 0) continue;
          vec3 n = texture2D(map, vUv + vec2(float(x), float(y)) * px).rgb;
          float l = lum(n);
          sum += n;
          if (l > m1) { m2 = m1; m1 = l; top = n; } else if (l > m2) m2 = l;
        }
        // поодинокий або парний яскравий піксель: світліший за всіх сусідів, крім хіба одного
        vec3 rest = (sum - top) / 7.0;
        float L = lum(c.rgb);
        if (L > m2 + 0.04 && L > lum(rest) * 1.15 + 0.03) c.rgb = rest;
        gl_FragColor = c;
      }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })
}

interface Session {
  pt: PT
  cam: THREE.PerspectiveCamera
  ldr: THREE.WebGLRenderTarget
  develop: ReturnType<typeof createDevelopPass>
  /** шумоприбирач: розумне розмиття зі збереженням країв, слабшає з кожним проходом */
  den: { quad: FullScreenQuad; mat: THREE.ShaderMaterial & { uniforms: Record<string, THREE.IUniform> }; rt: THREE.WebGLRenderTarget; fire: FullScreenQuad; fireMat: THREE.ShaderMaterial; rt2: THREE.WebGLRenderTarget }
  dispose: () => void
  lastPreview: number
  /** GPU-фенс останньої порції — нову шлемо лише коли відеокарта закінчила попередню */
  fence: WebGLSync | null
  sentAt: number
  /** скільки плиток за раз (адаптивно) */
  batch: number
}


let session: Session | null = null
let building = false

function readTarget(gl: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget): FrameData {
  const w = rt.width
  const h = rt.height
  const raw = new Uint8Array(w * h * 4)
  gl.readRenderTargetPixels(rt, 0, 0, w, h, raw)
  const out = new Uint8ClampedArray(w * h * 4)
  const row = w * 4
  for (let y = 0; y < h; y++) out.set(raw.subarray((h - 1 - y) * row, (h - y) * row), y * row)
  return { width: w, height: h, pixels: out }
}

function develop(gl: THREE.WebGLRenderer, s: Session): FrameData {
  const st = useScene.getState()
  const c = st.camera
  s.develop.render(gl, s.pt.target.texture, s.ldr, exposureScale(c.aperture, c.shutter, c.iso), whiteBalanceGain(c.wbK), undefined, c.prism?.enabled ? c.prism : undefined)
  // сила шумоприбирача: сильна на початку, зникає ближче до ~1000 проходів
  const k = Math.max(0, 1 - Math.sqrt(s.pt.samples / 1000))
  let out = s.ldr
  if (k > 0.05) {
    // спершу «світлячки»: поодинокий яскравий піксель → середнє сусідів
    s.den.fireMat.uniforms.map.value = s.ldr.texture
    gl.setRenderTarget(s.den.rt2)
    s.den.fire.render(gl)
    const u = s.den.mat.uniforms
    u.map.value = s.den.rt2.texture
    u.sigma.value = 1.2 + 3.8 * k
    u.kSigma.value = 1.5
    u.threshold.value = 0.04 + 0.14 * k
    gl.setRenderTarget(s.den.rt)
    s.den.quad.render(gl)
    out = s.den.rt
  }
  const f = readTarget(gl, out)
  gl.setRenderTarget(null)
  return f
}

function finish(result: FrameData | null) {
  const done = resolveDone
  resolveDone = null
  session?.dispose()
  session = null
  useShot.setState({ status: 'idle' })
  done?.(result)
}

async function build(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
  building = true
  try {
    const mod = await import('three-gpu-pathtracer')
    if (cancelRequested) return finish(null)
    const st = useScene.getState()
    const { width, height } = useShot.getState()
    const phys = rig.physCamera
    if (!phys) throw new Error('Немає камери кадру')

    // камера з глибиною різкості
    phys.updateMatrixWorld()
    const cam = new mod.PhysicalCamera(phys.fov, width / height, 0.05, 80)
    phys.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale)
    cam.scale.set(1, 1, 1)
    cam.updateMatrixWorld()
    const c = st.camera
    const focusDist = new THREE.Vector3(...c.target).distanceTo(new THREE.Vector3(...c.position))
    cam.focusDistance = focusDist
    // bokehSize — діаметр вхідної зіниці в мм: f / N (фізичний фокус обʼєктива)
    cam.fStop = cam.getFocalLength() / (c.focal / c.aperture)
    cam.apertureBlades = 7
    cam.apertureRotation = 12 * DEG
    cam.updateProjectionMatrix()

    const pt = new mod.WebGLPathTracer(gl)
    pt.renderToCanvas = false
    pt.synchronizeRenderSize = false
    pt.renderDelay = 0
    pt.minSamples = 0
    pt.fadeDuration = 0
    pt.bounces = st.shotSettings.bounces
    pt.transmissiveBounces = 6
    pt.filterGlossyFactor = 0.4
    pt.multipleImportanceSampling = true
    // дрібні плитки: кожна порція роботи для GPU коротка, і драйвер не скидає відеокарту по тайм-ауту
    const tiles = Math.max(2, Math.ceil(Math.sqrt((width * height) / 250000)))
    pt.tiles.set(tiles, tiles)
    ;(pt as unknown as { _pathTracer: { setSize: (w: number, h: number) => void } })._pathTracer.setSize(width, height)

    const prep = prepareScene(scene)
    prep.addFog(mod.FogVolumeMaterial as unknown as new (p: object) => THREE.Material)
    try {
      pt.setScene(scene, cam)
    } finally {
      prep.restore()
    }
    const ldr = createLdrTarget(width, height)
    const dev = createDevelopPass()
    const denMat = new mod.DenoiseMaterial() as unknown as Session['den']['mat']
    denMat.toneMapped = false
    const fireMat = fireflyMaterial(width, height)
    const den = { mat: denMat, quad: new FullScreenQuad(denMat), rt: createLdrTarget(width, height), fire: new FullScreenQuad(fireMat), fireMat, rt2: createLdrTarget(width, height) }
    session = {
      pt,
      cam,
      ldr,
      develop: dev,
      den,
      lastPreview: 0,
      fence: null,
      sentAt: 0,
      batch: 1,
      dispose() {
        const ctx = gl.getContext() as WebGL2RenderingContext
        if (this.fence) ctx.deleteSync(this.fence)
        pt.dispose()
        ldr.dispose()
        dev.dispose()
        den.rt.dispose()
        den.rt2.dispose()
        den.fire.dispose()
        fireMat.dispose()
        den.quad.dispose()
        denMat.dispose()
        prep.dispose()
      },
    }
    gl.setRenderTarget(null)
    useShot.setState({ status: 'tracing' })
  } catch (e) {
    console.error(e)
    useShot.setState({ status: 'error', error: (e as Error).message })
    window.setTimeout(() => finish(null), 2500)
  } finally {
    building = false
  }
}

let watched: HTMLCanvasElement | null = null
function watchContext(gl: THREE.WebGLRenderer) {
  if (watched === gl.domElement) return
  watched = gl.domElement
  watched.addEventListener('webglcontextlost', () => {
    if (useShot.getState().status === 'idle') return
    session = null
    useShot.setState({ status: 'error', error: 'Відеокарта не впоралась із цим кадром. Онови сторінку й постав менший розмір кадру в налаштуваннях Shot.' })
    const done = resolveDone
    resolveDone = null
    window.setTimeout(() => {
      useShot.setState({ status: 'idle' })
      done?.(null)
    }, 6000)
  })
}

/** Викликається з рендер-циклу. true — кадр зайнятий path tracing, звичайний рендер пропускаємо. */
export function shotFrame(gl: THREE.WebGLRenderer, scene: THREE.Scene): boolean {
  const s = useShot.getState()
  if (s.status === 'idle') return false
  if (s.status === 'error') return true
  if (s.status === 'building') {
    if (!building && !session) {
      watchContext(gl)
      void build(gl, scene)
    }
    return true
  }
  if (!session) return true
  if (cancelRequested) {
    finish(null)
    return true
  }
  const pt = session.pt
  const ctx = gl.getContext() as WebGL2RenderingContext
  // Не накопичувати чергу на GPU: поки відеокарта не дорахувала попередню порцію — чекаємо.
  // (Час на CPU тут нічого не каже: виклики повертаються миттєво, а робота стоїть у черзі драйвера.)
  if (session.fence) {
    const r = ctx.clientWaitSync(session.fence, 0, 0)
    if (r === ctx.TIMEOUT_EXPIRED) return true
    ctx.deleteSync(session.fence)
    session.fence = null
    const took = performance.now() - session.sentAt
    if (took < 12) session.batch = Math.min(16, session.batch * 2)
    else if (took > 45) session.batch = Math.max(1, Math.floor(session.batch / 2))
  }
  for (let i = 0; i < session.batch && pt.samples < s.target; i++) pt.renderSample()
  gl.setRenderTarget(null)
  session.fence = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0)
  ctx.flush()
  session.sentAt = performance.now()
  const samples = pt.samples
  if (Math.floor(samples * 10) !== Math.floor(s.samples * 10)) useShot.setState({ samples })
  const now = performance.now()
  const done = samples >= s.target || stopRequested
  if (previewListeners.size && (now - session.lastPreview > 700 || done) && samples >= 1) {
    session.lastPreview = now
    const f = develop(gl, session)
    previewListeners.forEach((fn) => fn(f))
    if (done) {
      useShot.setState({ status: 'finishing' })
      finish(f)
    }
    return true
  }
  if (done) {
    useShot.setState({ status: 'finishing' })
    finish(develop(gl, session))
  }
  return true
}
