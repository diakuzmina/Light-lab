import { useEffect, useRef, useState, type DragEvent } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree, type RootState, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, OrthographicCamera, PerformanceMonitor, PerspectiveCamera } from '@react-three/drei'
import { useScene, isLightActive, type Selection } from '../store/scene'
import type { PropType } from '../data/props'
import { aspectValue, verticalFov } from '../lib/optics'
import { Studio } from './Studio'
import { roomCenterX, roomCenterZ } from '../lib/room'
import { Mannequin } from './Mannequin'
import { GlbModel } from './glb'
import { Prop } from './Prop'
import { Fixture } from './lights/Fixture'
import { computeEmission } from '../lib/lightPhysics'
import { PhysicalCamera } from './PhysicalCamera'
import { Panel } from './Panel'
import { RenderPipeline } from './RenderPipeline'
import { PEOPLE } from '../data/people'
import { saveSceneShot, saveSchemeShot } from '../ui/capture'
import { DirectDrag } from './DirectDrag'
import { AimPick } from './AimPick'
import { Gizmo, JointGizmo, TouchTwist } from './Gizmo'
import { FRAME_FILL, MAX_SHADOW_LIGHTS, MOBILE, gizmoState, rig, useEditor } from './editorObjects'
import { MeterLayer } from '../ui/Assist'
import { GridOverlay, PipViewfinder } from '../ui/Viewfinder'
import { WORK_ON, useTools } from '../store/tools'
import { useUI } from '../store/ui'

export { FRAME_FILL }


function StateBridge() {
  const state = useThree()
  useEffect(() => {
    rig.r3f = state
    if (import.meta.env.DEV) (window as unknown as { __r3f: RootState | null }).__r3f = state
  }, [state])
  return null
}

function useSelectHandler(sel: Selection, locked?: boolean) {
  const select = useScene((s) => s.select)
  return (e: ThreeEvent<MouseEvent>) => {
    if (locked) return // заблоковане не перехоплює кліки
    e.stopPropagation()
    if (gizmoState.hot) return
    select(sel)
  }
}

function LightNode({ id, shadowAllowed }: { id: string; shadowAllowed: boolean }) {
  const light = useScene((s) => s.lights.find((l) => l.id === id)!)
  const selected = useScene((s) => s.selection?.type === 'light' && s.selection.id === id)
  const dragging = useEditor((s) => s.draggingId === id)
  const onSelect = useSelectHandler({ type: 'light', id }, light?.locked)
  if (!light) return null
  return <Fixture light={light} selected={selected} shadowAllowed={shadowAllowed} dragging={dragging} onSelect={onSelect} />
}

/** Хто отримує тіні: вибраний прилад першим, далі — найсильніші. */
function useShadowBudget() {
  return useScene((s) => {
    const sel = s.selection?.type === 'light' ? s.selection.id : null
    const ranked = s.lights
      .filter((l) => l.castShadow && isLightActive(l, s))
      .map((l) => ({ id: l.id, f: l.id === sel ? Infinity : computeEmission(l, s.camera).flux }))
      .sort((a, b) => b.f - a.f)
      .slice(0, MAX_SHADOW_LIGHTS)
      .map((x) => x.id)
    return ranked.join('|')
  })
}

function PanelNode({ id }: { id: string }) {
  const panel = useScene((s) => s.panels.find((p) => p.id === id)!)
  const selected = useScene((s) => s.selection?.type === 'panel' && s.selection.id === id)
  const dragging = useEditor((s) => s.draggingId === id)
  const onSelect = useSelectHandler({ type: 'panel', id }, panel?.locked)
  if (!panel) return null
  return <Panel panel={panel} selected={selected} dragging={dragging} onSelect={onSelect} />
}

function ModelNode({ id }: { id: string }) {
  const model = useScene((s) => s.models.find((m) => m.id === id)!)
  const selected = useScene((s) => s.selection?.type === 'model' && s.selection.id === id)
  const onSelect = useSelectHandler({ type: 'model', id }, model?.locked)
  if (!model) return null
  if (model.kind === 'glb') return <GlbModel model={model} selected={selected} onSelect={onSelect} />
  return <Mannequin model={model} selected={selected} onSelect={onSelect} />
}

function PropNode({ id }: { id: string }) {
  const prop = useScene((s) => s.props.find((p) => p.id === id)!)
  const selected = useScene((s) => s.selection?.type === 'prop' && s.selection.id === id)
  const onSelect = useSelectHandler({ type: 'prop', id }, prop?.locked)
  if (!prop) return null
  return <Prop prop={prop} selected={selected} onSelect={onSelect} />
}

function CameraNode() {
  const selected = useScene((s) => s.selection?.type === 'camera')
  const onSelect = useSelectHandler({ type: 'camera' })
  return <PhysicalCamera selected={selected} onSelect={onSelect} />
}

function SceneContent() {
  const lightIds = useScene((s) => s.lights.map((l) => l.id).join('|'))
  const modelIds = useScene((s) => s.models.map((m) => m.id).join('|'))
  const panelIds = useScene((s) => s.panels.map((p) => p.id).join('|'))
  const propIds = useScene((s) => s.props.map((p) => p.id).join('|'))
  const shadowIds = useShadowBudget().split('|')
  return (
    <>
      <Studio />
      {modelIds.split('|').filter(Boolean).map((id) => (
        <ModelNode key={id} id={id} />
      ))}
      {lightIds.split('|').filter(Boolean).map((id) => (
        <LightNode key={id} id={id} shadowAllowed={shadowIds.includes(id)} />
      ))}
      {panelIds.split('|').filter(Boolean).map((id) => (
        <PanelNode key={id} id={id} />
      ))}
      {propIds.split('|').filter(Boolean).map((id) => (
        <PropNode key={id} id={id} />
      ))}
      <CameraNode />
    </>
  )
}

/** Вид «з камери»: редакторна камера повторює фізичну, кут підібрано так, щоб рамка кадру вмістилась. */
function CameraViewSync() {
  const ref = useRef<THREE.PerspectiveCamera>(null)
  const view = useScene((s) => s.view)
  const size = useThree((s) => s.size)
  useFrame(() => {
    const cam = ref.current
    const phys = rig.physCamera
    if (!cam || !phys || view !== 'camera') return
    const c = useScene.getState().camera
    phys.updateMatrixWorld()
    phys.getWorldPosition(cam.position)
    phys.getWorldQuaternion(cam.quaternion)
    const a = aspectValue(c.aspect)
    const vpA = size.width / size.height
    const frameH = vpA > a ? size.height * FRAME_FILL : (size.width * FRAME_FILL) / a
    const physFov = (verticalFov(c.sensorId, c.aspect, c.focal) * Math.PI) / 180
    const fov = 2 * Math.atan((Math.tan(physFov / 2) * size.height) / frameH)
    cam.fov = (fov * 180) / Math.PI
    cam.aspect = vpA
    cam.near = 0.05
    cam.far = 700
    cam.updateProjectionMatrix()
  }, -1)
  return <PerspectiveCamera ref={ref} makeDefault={view === 'camera'} />
}

function Cameras() {
  const view = useScene((s) => s.view)
  const roomW = useScene((s) => s.studio.roomWidth)
  const plan = useScene((s) => s.studio.plan)
  const roomD = useScene((s) => s.studio.roomDepth)
  const cycOn = useScene((s) => s.studio.cyc !== false)
  const size = useThree((s) => s.size)
  const zc = roomCenterZ({ roomDepth: roomD, cyc: cycOn, plan })
  const xc = roomCenterX({ plan })
  const topZoom = Math.min(size.width / roomW, size.height / roomD) * 0.92
  const panDrag = useTools((s) => s.panDrag)
  // «Зсув»: один палець / ліва кнопка рухає вид вбік; два пальці — завжди зсув + масштаб
  const touches = { ONE: panDrag ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
  const mouse = { LEFT: panDrag ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
  return (
    <>
      <PerspectiveCamera makeDefault={view === 'orbit'} position={[6.5, 3.6, 7.5]} fov={38} near={0.05} far={700} />
      <OrthographicCamera makeDefault={view === 'top'} position={[xc, 30, zc + 0.001]} zoom={topZoom} near={0.1} far={100} />
      <CameraViewSync />
      {view === 'orbit' && <OrbitControls key="orbit" makeDefault target={[0, 1.1, 0]} maxPolarAngle={Math.PI * 0.495} minDistance={0.6} maxDistance={30} enableDamping dampingFactor={0.12} touches={touches} mouseButtons={mouse} />}
      {view === 'top' && <OrbitControls key="top" makeDefault target={[xc, 0, zc]} enableRotate={false} screenSpacePanning touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }} mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }} />}
    </>
  )
}

/** Затемнення поза кадром + тонка рамка й сітка третин у виді з камери. */
function FrameMask() {
  const view = useScene((s) => s.view)
  const aspect = useScene((s) => s.camera.aspect)
  if (view !== 'camera') return null
  const a = aspectValue(aspect)
  return (
    <div className="frame-mask" style={{ ['--frame-a' as string]: a, ['--fill' as string]: FRAME_FILL }}>
      <div className="frame-rect">
        <GridOverlay />
        <span className="frame-label mono">{aspect}</span>
      </div>
    </div>
  )
}

export function Viewport() {
  const select = useScene((s) => s.select)
  const snap = useScene((s) => s.snap)
  const setSnap = useScene((s) => s.setSnap)
  const gizmoMode = useScene((s) => s.gizmoMode)
  const setGizmoMode = useScene((s) => s.setGizmoMode)
  const view = useScene((s) => s.view)
  const setView = useScene((s) => s.setView)
  const wrap = useRef<HTMLDivElement>(null)
  const meter = useTools((s) => s.meter)
  const setMeter = useTools((s) => s.setMeter)
  const workLight = useTools((s) => s.workLight)
  const setWorkLight = useTools((s) => s.setWorkLight)
  const orbitDrag = useTools((s) => s.orbitDrag)
  const setOrbitDrag = useTools((s) => s.setOrbitDrag)
  const heightDrag = useTools((s) => s.heightDrag)
  const setHeightDrag = useTools((s) => s.setHeightDrag)
  const panDrag = useTools((s) => s.panDrag)
  const setPanDrag = useTools((s) => s.setPanDrag)
  const aimPick = useTools((s) => s.aimPick)
  const setAimPick = useTools((s) => s.setAimPick)
  const canAim = useScene((s) => s.selection?.type === 'light' || s.selection?.type === 'panel' || s.selection?.type === 'camera')
  // Adaptive resolution: start at up to 1.5× device pixels, drop toward 1×
  // when the frame rate sags and climb back when there is headroom.
  // на телефоні екран і так щільний: 1× пікселя досить, а відеокарта слабша
  const maxDpr = Math.min(window.devicePixelRatio || 1, MOBILE ? 1.25 : 2)
  const minDpr = MOBILE ? 0.75 : 1
  const [dpr, setDpr] = useState(() => Math.min(maxDpr, MOBILE ? 1 : 1.5))
  // Nothing to look at behind full-screen dialogs: render only on demand.
  const covered = useUI((s) => s.startOpen || s.presetsOpen || s.setupsOpen)

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    const kind = e.dataTransfer.getData('application/x-light-studio')
    const r3f = rig.r3f
    if (!kind || !r3f || !wrap.current) return
    const rect = wrap.current.getBoundingClientRect()
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, r3f.camera)
    const hit = new THREE.Vector3()
    const ok = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)
    const p: [number, number, number] = ok ? [hit.x, 0, hit.z] : [1.5, 0, 1.5]
    const st = useScene.getState()
    if (kind.startsWith('fixture:')) st.addLight(kind.slice(8), p)
    if (kind === 'mannequin-f') st.addModel('female', p)
    if (kind === 'mannequin-m') st.addModel('male', p)
    if (kind.startsWith('panel:')) st.addPanel(kind.slice(6), p)
    if (kind.startsWith('person:')) {
      const person = PEOPLE.find((x) => x.id === kind.slice(7))
      if (person) st.addGlbModel('builtin:' + person.id, person.name, p, person.height)
    }
    if (kind.startsWith('prop:')) st.addProp(kind.slice(5) as PropType, p)
    if (kind.startsWith('pose:')) {
      const m = st.selection && (st.selection.type === 'model' || st.selection.type === 'joint') ? st.selection.id : st.models[0]?.id
      if (m) st.setPose(m, kind.slice(5))
    }
  }

  return (
    <div className={'viewport' + (meter ? ' metering' : '')} ref={wrap} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <Canvas
        shadows
        dpr={dpr}
        frameloop={covered ? 'demand' : 'always'}
        gl={{ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NoToneMapping
          gl.shadowMap.type = THREE.PCFShadowMap
        }}
        onPointerMissed={() => {
          if (!gizmoState.hot) select(null)
        }}
      >
        <PerformanceMonitor
          bounds={() => [40, 58]}
          flipflops={6}
          onDecline={() => setDpr((d) => Math.max(minDpr, +(d - 0.25).toFixed(2)))}
          onIncline={() => setDpr((d) => Math.min(maxDpr, +(d + 0.25).toFixed(2)))}
        />
        <StateBridge />
        <Cameras />
        <SceneContent />
        <Gizmo />
        <DirectDrag />
        <JointGizmo />
        <TouchTwist />
        <AimPick />
        <RenderPipeline />
      </Canvas>
      <FrameMask />
      <div className="vp-toolbar">
        {(
          [
            ['orbit', 'Орбіта', 'O'],
            ['top', 'Зверху', 'T'],
            ['camera', 'З камери', 'C'],
          ] as const
        ).map(([id, label, key]) => (
          <button key={id} className={'chip' + (view === id ? ' active' : '')} onClick={() => setView(id)} title={`${label} (${key})`}>
            {label}
            <span className="kbd">{key}</span>
          </button>
        ))}
        {view === 'orbit' && (
          <button className={'chip' + (panDrag ? ' active' : '')} onClick={() => setPanDrag(!panDrag)} title="Зсув виду: один палець (ліва кнопка миші) рухає сцену вліво-вправо й вгору-вниз замість обертання. Два пальці завжди зсувають і масштабують">
            ✥ Зсув
          </button>
        )}
        <span className="vp-sep" />
        <button className={'chip' + (gizmoMode === 'translate' ? ' active' : '')} onClick={() => setGizmoMode('translate')} title="Переміщення (G)">
          Рух<span className="kbd">G</span>
        </button>
        <button className={'chip' + (gizmoMode === 'rotate' ? ' active' : '')} onClick={() => setGizmoMode('rotate')} title="Обертання (R)">
          Поворот<span className="kbd">R</span>
        </button>
        <button
          className={'chip' + (orbitDrag ? ' active' : '')}
          data-tour="orbit"
          onClick={() => setOrbitDrag(!orbitDrag)}
          title="Перетягування по колу навколо моделі на тій самій відстані (на ПК — також утримуючи Alt)"
        >
          По колу<span className="kbd">Alt</span>
        </button>
        <button
          className={'chip' + (heightDrag ? ' active' : '')}
          onClick={() => setHeightDrag(!heightDrag)}
          title="Перетягування вгору-вниз змінює висоту обʼєкта (на ПК — також утримуючи Shift)"
        >
          Висота<span className="kbd">Shift</span>
        </button>
        {canAim && view !== 'camera' && (
          <button className={'chip' + (aimPick ? ' active' : '')} onClick={() => setAimPick(!aimPick)} title="Навести: торкнись будь-якої точки — фону, стіни, підлоги — і прилад світитиме туди (A)">
            Навести<span className="kbd">A</span>
          </button>
        )}
        <button className={'chip' + (snap ? ' active' : '')} onClick={() => setSnap(!snap)} title="Прилипання: сітка 10 см, кут 15°">
          10 см · 15°
        </button>
        <span className="vp-sep" />
        <button className={'chip' + (meter ? ' active' : '')} onClick={() => setMeter(!meter)} title="Експонометр: клік по поверхні — показ у f-stop (M)">
          Експонометр<span className="kbd">M</span>
        </button>
        <span className="vp-sep" />
        <button
          className={'chip' + (workLight > 0 ? ' active' : '')}
          onClick={() => setWorkLight(workLight === 0 ? WORK_ON : 0)}
          title="Робоче світло студії: прилади й стійки видно навіть у темній схемі. На кадр і видошукач не впливає (W)"
        >
          Робоче світло: {workLight > 0 ? 'увімк' : 'вимк'}<span className="kbd">W</span>
        </button>
        <button className="chip" onClick={() => saveSceneShot()} title="Зберегти картинку сцени з приладами, як її зараз видно у вʼюпорті (K)">
          Знімок сцени<span className="kbd">K</span>
        </button>
        <button className="chip" onClick={() => saveSchemeShot()} title="Зберегти схему світла зверху: прилади, відстані, потужності (J)">
          Схема світла<span className="kbd">J</span>
        </button>
      </div>
      <MeterLayer wrap={wrap} />
      <ViewHint />
      <PipViewfinder />
    </div>
  )
}

function ViewHint() {
  const view = useScene((s) => s.view)
  const hasSel = useScene((s) => !!s.selection)
  const aimPick = useTools((s) => s.aimPick)
  if (aimPick && view !== 'camera')
    return (
      <div className="vp-hint mono aim">
        Торкнись точки, куди світити: фон, стіна, підлога, модель.{' '}
        <button className="aim-cancel" onClick={() => useTools.getState().setAimPick(false)}>
          Скасувати
        </button>
      </div>
    )
  const text =
    view === 'camera'
      ? 'Вид через обʼєктив. Параметри камери — в інспекторі.'
      : hasSel
        ? 'Тягни обʼєкт або стрілки гізмо. Alt — по колу, Shift — висота. G — рух, R — поворот, F — фокус.'
        : 'Тягни прилад чи відбивач, щоб пересунути (Shift — висота). Клік — вибрати. ЛКМ по порожньому — обертати, ПКМ — зсунути, колесо — наблизити.'
  return <div className="vp-hint mono">{text}</div>
}
