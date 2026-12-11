import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useScene } from '../store/scene'
import { aspectValue, exposureScale } from '../lib/optics'
import { whiteBalanceGain } from '../lib/color'
import { createDevelopPass, createHdrTarget, hdrType, createLdrTarget, type AssistParams, type HazeParams, type PrismParams } from './develop'
import { computeBounce } from '../lib/bounce'
import { shotFrame } from './shot/engine'
import { outdoorWorkLight } from './outdoor/scenery'
import { useTools } from '../store/tools'
import { captureQueue, frameBus, type FrameData } from './frameBus'
import { FRAME_FILL, MOBILE, frameGate, hideEditorObjects, overlayRoots, rig, useEditor } from './editorObjects'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/** Знімок вʼюпорта (сцена з приладами) — забираємо пікселі в тому ж кадрі, до гізмо. */
let sceneShotResolve: ((url: string) => void) | null = null
export function requestSceneShot(): Promise<string> {
  return new Promise((res) => (sceneShotResolve = res))
}

const VF_WIDTH = MOBILE ? 360 : 480
const VF_WIDTH_EXPANDED = 960

function readFrame(gl: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget): FrameData {
  const w = rt.width
  const h = rt.height
  const raw = new Uint8Array(w * h * 4)
  gl.readRenderTargetPixels(rt, 0, 0, w, h, raw)
  // WebGL читає знизу вгору — перевертаємо
  const out = new Uint8ClampedArray(w * h * 4)
  const row = w * 4
  for (let y = 0; y < h; y++) out.set(raw.subarray((h - 1 - y) * row, (h - y) * row), y * row)
  return { width: w, height: h, pixels: out }
}

function worldVisible(o: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}

/** Чи є в сцені щось, що рухається само (тоді малюємо кожен кадр). */
function sceneAnimated(st: ReturnType<typeof useScene.getState>) {
  return (
    st.props.some((p) => p.visible && (p.type === 'fan' || p.type === 'chiffon' || p.type === 'glass-water' || !!p.mirror?.animate)) ||
    st.lights.some((l) => l.visible && (l.effect !== 'none' || !!l.gobo?.spin)) ||
    (!!st.studio.outdoor && (st.studio.weather === 'rain' || st.studio.weather === 'snow')) ||
    (!st.studio.outdoor && st.studio.set === 'rain')
  )
}

/** До 4 найсильніших спотів сцени — для променів у haze. */
function collectSpots(scene: THREE.Scene) {
  const out: THREE.SpotLight[] = []
  scene.traverse((o) => {
    const l = o as THREE.SpotLight
    if (l.isSpotLight && l.intensity > 0 && worldVisible(l)) out.push(l)
  })
  return out.sort((a, b) => b.intensity * (b.castShadow ? 1.5 : 1) - a.intensity * (a.castShadow ? 1.5 : 1)).slice(0, 4)
}

/**
 * Власний рендер-цикл (priority 1 вимикає автоматичний рендер R3F):
 * 1) сцена → HDR-таргет  2) проявка на екран  3) гізмо поверх
 * 4) кожен 2-й кадр — сцена з фізичної камери → видошукач і гістограма
 * 5) запити на знімок у високій роздільній здатності
 */
export function RenderPipeline() {
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const develop = useMemo(() => createDevelopPass(), [])
  const mainRT = useMemo(() => (hdrType(gl), createHdrTarget(1, 1)), [gl])
  const vf = useRef<{ hdr: THREE.WebGLRenderTarget; ldr: THREE.WebGLRenderTarget } | null>(null)
  const frame = useRef(0)
  /** «робоче світло» — рівне розсіяне освітлення студії, лише для вигляду зверху/орбіти */
  const workEnv = useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const tex = pm.fromScene(room, 0.04).texture
    room.dispose()
    pm.dispose()
    return tex
  }, [gl])
  useEffect(() => () => workEnv.dispose(), [workEnv])

  // Економія на телефоні: поки нічого не змінюється, перемальовуємо рідко.
  const idle = useRef({ dirty: 30, n: 0, cam: new THREE.Matrix4(), proj: new THREE.Matrix4() })
  useEffect(() => {
    if (!MOBILE) return
    const bump = () => (idle.current.dirty = 12)
    const el = gl.domElement
    const evs = ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'touchmove', 'touchend'] as const
    evs.forEach((e) => el.addEventListener(e, bump, { passive: true }))
    window.addEventListener('resize', bump)
    const u1 = useScene.subscribe(bump)
    const u2 = useTools.subscribe(bump)
    const u3 = useEditor.subscribe(bump)
    return () => {
      evs.forEach((e) => el.removeEventListener(e, bump))
      window.removeEventListener('resize', bump)
      u1()
      u2()
      u3()
    }
  }, [gl])

  useEffect(() => {
    mainRT.setSize(Math.floor(size.width * dpr), Math.floor(size.height * dpr))
  }, [size, dpr, mainRT])

  useEffect(
    () => () => {
      develop.dispose()
      mainRT.dispose()
      vf.current?.hdr.dispose()
      vf.current?.ldr.dispose()
    },
    [develop, mainRT],
  )

  useFrame(({ scene, camera }) => {
    // режим Shot: GPU віддаємо path tracing, вʼюпорт тримає останній кадр
    if (shotFrame(gl, scene)) return
    const st = useScene.getState()
    if (MOBILE) {
      const id = idle.current
      id.n++
      const camMoved = !id.cam.equals(camera.matrixWorld) || !id.proj.equals(camera.projectionMatrix)
      if (camMoved) {
        id.cam.copy(camera.matrixWorld)
        id.proj.copy(camera.projectionMatrix)
        id.dirty = Math.max(id.dirty, 6)
      }
      const busy = id.dirty > 0 || sceneAnimated(st) || captureQueue.length > 0 || !!sceneShotResolve
      // у спокої — приблизно 5 кадрів на секунду (на випадок текстур, що довантажились)
      if (!busy && id.n % 12 !== 0) {
        frameGate.drew = false
        return
      }
      if (id.dirty > 0) id.dirty--
    }
    frameGate.drew = true
    const c = st.camera
    const exposure = exposureScale(c.aperture, c.shutter, c.iso)
    const wb = whiteBalanceGain(c.wbK)
    const hazeOn = st.studio.haze > 0.001
    const spots = hazeOn ? collectSpots(scene) : []
    const veil = hazeOn ? computeBounce(st).veilE : 0
    const haze = (cam: THREE.Camera, rt: THREE.WebGLRenderTarget): HazeParams | undefined =>
      hazeOn ? { sigma: 0.2 * st.studio.haze * st.studio.haze, veil, spots, camera: cam, depth: rt.depthTexture } : undefined

    const prism = c.prism?.enabled ? c.prism : undefined
    let mainPrism: PrismParams | undefined
    let frameRect: [number, number, number, number] = [0, 0, 1, 1]
    if (st.view === 'camera') {
      const a = aspectValue(c.aspect)
      const vpA = size.width / size.height
      const fh = vpA > a ? FRAME_FILL : (FRAME_FILL * vpA) / a
      const fw = (fh * a) / vpA
      frameRect = [(1 - fw) / 2, (1 - fh) / 2, fw, fh]
      if (prism) mainPrism = { ...prism, frame: frameRect }
    }
    // зебра / false color: лише у виді з камери й у видошукачі, ніколи в знімках
    const am = useTools.getState().assist
    const assistMode = am === 'zebra' ? 1 : am === 'false' ? 2 : 0
    const mainAssist: AssistParams | undefined = assistMode && st.view === 'camera' ? { mode: assistMode, frame: frameRect } : undefined
    const vfAssist: AssistParams | undefined = assistMode ? { mode: assistMode } : undefined

    // 1–2. Основний вʼюпорт
    gl.shadowMap.autoUpdate = true
    const restoreOverlay: THREE.Object3D[] = []
    overlayRoots.forEach((o) => {
      if (o.parent && o.visible) {
        o.visible = false
        restoreOverlay.push(o)
      }
    })
    const restoreEditor = st.view === 'camera' ? hideEditorObjects(scene) : null
    // Робоче світло: у виді для розстановки (не з камери) прилади й стійки видно навіть у темній схемі.
    // На кадр, видошукач і експонометр не впливає.
    const work = st.view !== 'camera' ? useTools.getState().workLight : 0
    const prevEnv = scene.environment
    const prevEnvI = scene.environmentIntensity
    if (work > 0) {
      scene.environment = workEnv
      scene.environmentIntensity = (work * 0.5) / Math.max(exposure, 1e-9)
      if (st.studio.outdoor) outdoorWorkLight(true)
    }
    gl.setRenderTarget(mainRT)
    gl.clear()
    gl.render(scene, camera)
    if (work > 0) {
      scene.environment = prevEnv
      scene.environmentIntensity = prevEnvI
      if (st.studio.outdoor) outdoorWorkLight(false)
    }
    restoreEditor?.()
    restoreOverlay.forEach((o) => (o.visible = true))
    develop.render(gl, mainRT.texture, null, exposure, wb, haze(camera, mainRT), mainPrism, mainAssist)
    if (sceneShotResolve) {
      const done = sceneShotResolve
      sceneShotResolve = null
      done(gl.domElement.toDataURL('image/png'))
    }

    // 3. Гізмо — поверх, без експозиції
    if (overlayRoots.size && st.view !== 'camera') {
      gl.autoClear = false
      gl.clearDepth()
      overlayRoots.forEach((o) => o.visible && gl.render(o, camera))
      gl.autoClear = true
    }

    const phys = rig.physCamera
    if (!phys) return
    frame.current++

    // 4. Видошукач
    const wantVf = frameBus.hasListeners && frame.current % (MOBILE ? 3 : 2) === 0
    if (wantVf || captureQueue.length) {
      gl.shadowMap.autoUpdate = false // тіні від приладів не залежать від камери
      const restore = hideEditorObjects(scene)
      const a = aspectValue(c.aspect)

      if (wantVf) {
        const baseW = st.viewfinderExpanded ? VF_WIDTH_EXPANDED : VF_WIDTH
        const w = a >= 1 ? baseW : Math.round(baseW * a * 0.8)
        const h = Math.round(w / a)
        if (!vf.current || vf.current.hdr.width !== w || vf.current.hdr.height !== h) {
          vf.current?.hdr.dispose()
          vf.current?.ldr.dispose()
          vf.current = { hdr: createHdrTarget(w, h), ldr: createLdrTarget(w, h) }
        }
        gl.setRenderTarget(vf.current.hdr)
        gl.clear()
        gl.render(scene, phys)
        develop.render(gl, vf.current.hdr.texture, vf.current.ldr, exposure, wb, haze(phys, vf.current.hdr), prism)
        const f = readFrame(gl, vf.current.ldr)
        if (vfAssist) {
          // показ — з підказками, гістограма — з чистого кадру
          develop.render(gl, vf.current.hdr.texture, vf.current.ldr, exposure, wb, haze(phys, vf.current.hdr), prism, vfAssist)
          f.clean = f.pixels
          f.pixels = readFrame(gl, vf.current.ldr).pixels
        }
        frameBus.publish(f)
      }

      // 5. Знімок
      while (captureQueue.length) {
        const req = captureQueue.shift()!
        const w = a >= 1 ? req.longSide : Math.round(req.longSide * a)
        const h = a >= 1 ? Math.round(req.longSide / a) : req.longSide
        const hdr = createHdrTarget(w, h, 8)
        const ldr = createLdrTarget(w, h)
        gl.setRenderTarget(hdr)
        gl.clear()
        gl.render(scene, phys)
        develop.render(gl, hdr.texture, ldr, exposure, wb, haze(phys, hdr), prism)
        req.resolve(readFrame(gl, ldr))
        hdr.dispose()
        ldr.dispose()
      }

      restore()
      gl.setRenderTarget(null)
      gl.shadowMap.autoUpdate = true
    }
  }, 1)

  return null
}
