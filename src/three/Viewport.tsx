import { useEffect, useRef, useState, type DragEvent } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree, type RootState, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import { useScene, type Selection } from '../store/scene'
import { aspectValue, verticalFov } from '../lib/optics'
import { Studio, CYC_Z_BACK } from './Studio'
import { Mannequin } from './Mannequin'
import { Softbox } from './Softbox'
import { PhysicalCamera } from './PhysicalCamera'
import { RenderPipeline } from './RenderPipeline'
import { Gizmo } from './Gizmo'
import { gizmoState, rig } from './editorObjects'

/** Частка вʼюпорта, яку займає рамка кадру у виді з камери. */
export const FRAME_FILL = 0.9

let r3fState: RootState | null = null

function StateBridge() {
  const state = useThree()
  useEffect(() => {
    r3fState = state
    if (import.meta.env.DEV) (window as unknown as { __r3f: RootState | null }).__r3f = state
  }, [state])
  return null
}

function useSelectHandler(sel: Selection) {
  const select = useScene((s) => s.select)
  return (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (gizmoState.hot) return
    select(sel)
  }
}

function LightNode({ id }: { id: string }) {
  const light = useScene((s) => s.lights.find((l) => l.id === id)!)
  const selected = useScene((s) => s.selection?.type === 'light' && s.selection.id === id)
  const onSelect = useSelectHandler({ type: 'light', id })
  if (!light) return null
  return <Softbox light={light} selected={selected} onSelect={onSelect} />
}

function ModelNode({ id }: { id: string }) {
  const model = useScene((s) => s.models.find((m) => m.id === id)!)
  const selected = useScene((s) => s.selection?.type === 'model' && s.selection.id === id)
  const onSelect = useSelectHandler({ type: 'model', id })
  if (!model) return null
  return <Mannequin model={model} selected={selected} onSelect={onSelect} />
}

function CameraNode() {
  const selected = useScene((s) => s.selection?.type === 'camera')
  const onSelect = useSelectHandler({ type: 'camera' })
  return <PhysicalCamera selected={selected} onSelect={onSelect} />
}

function SceneContent() {
  const lightIds = useScene((s) => s.lights.map((l) => l.id).join('|'))
  const modelIds = useScene((s) => s.models.map((m) => m.id).join('|'))
  return (
    <>
      <Studio />
      {modelIds.split('|').filter(Boolean).map((id) => (
        <ModelNode key={id} id={id} />
      ))}
      {lightIds.split('|').filter(Boolean).map((id) => (
        <LightNode key={id} id={id} />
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
    cam.far = 80
    cam.updateProjectionMatrix()
  }, -1)
  return <PerspectiveCamera ref={ref} makeDefault={view === 'camera'} />
}

function Cameras() {
  const view = useScene((s) => s.view)
  const roomW = useScene((s) => s.studio.roomWidth)
  const roomD = useScene((s) => s.studio.roomDepth)
  const size = useThree((s) => s.size)
  const zc = CYC_Z_BACK + roomD / 2 - 1
  const topZoom = Math.min(size.width / roomW, size.height / roomD) * 0.92
  return (
    <>
      <PerspectiveCamera makeDefault={view === 'orbit'} position={[6.5, 3.6, 7.5]} fov={38} near={0.05} far={120} />
      <OrthographicCamera makeDefault={view === 'top'} position={[0, 30, zc + 0.001]} zoom={topZoom} near={0.1} far={100} />
      <CameraViewSync />
      {view === 'orbit' && <OrbitControls key="orbit" makeDefault target={[0, 1.1, 0]} maxPolarAngle={Math.PI * 0.495} minDistance={0.6} maxDistance={30} enableDamping dampingFactor={0.12} />}
      {view === 'top' && <OrbitControls key="top" makeDefault target={[0, 0, zc]} enableRotate={false} screenSpacePanning />}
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
        <div className="frame-thirds" />
        <span className="frame-label mono">{aspect}</span>
      </div>
    </div>
  )
}

export function Viewport() {
  const select = useScene((s) => s.select)
  const [snap, setSnap] = useState(false)
  const view = useScene((s) => s.view)
  const setView = useScene((s) => s.setView)
  const wrap = useRef<HTMLDivElement>(null)

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    const kind = e.dataTransfer.getData('application/x-light-studio')
    if (!kind || !r3fState || !wrap.current) return
    const rect = wrap.current.getBoundingClientRect()
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, r3fState.camera)
    const hit = new THREE.Vector3()
    const ok = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)
    const p: [number, number, number] = ok ? [hit.x, 0, hit.z] : [1.5, 0, 1.5]
    const st = useScene.getState()
    if (kind === 'softbox') st.addLight(p)
    if (kind === 'mannequin-f') st.addModel('female', p)
    if (kind === 'mannequin-m') st.addModel('male', p)
  }

  return (
    <div className="viewport" ref={wrap} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NoToneMapping
          gl.shadowMap.type = THREE.PCFShadowMap
        }}
        onPointerMissed={() => {
          if (!gizmoState.hot) select(null)
        }}
      >
        <StateBridge />
        <Cameras />
        <SceneContent />
        <Gizmo snap={snap} />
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
        <span className="vp-sep" />
        <button className={'chip' + (snap ? ' active' : '')} onClick={() => setSnap(!snap)} title="Прилипання до сітки 10 см">
          Сітка 10 см
        </button>
      </div>
      <ViewHint />
    </div>
  )
}

function ViewHint() {
  const view = useScene((s) => s.view)
  const hasSel = useScene((s) => !!s.selection)
  const text =
    view === 'camera'
      ? 'Вид через обʼєктив. Параметри камери — в інспекторі.'
      : hasSel
        ? 'Тягни стрілки гізмо, щоб пересунути. Прилад лишається наведеним на ціль.'
        : 'Клік по обʼєкту — вибрати. ЛКМ — обертати, ПКМ — зсунути, колесо — наблизити.'
  return <div className="vp-hint mono">{text}</div>
}
