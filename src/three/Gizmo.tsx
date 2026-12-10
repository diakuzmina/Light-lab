import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { useShallow } from 'zustand/react/shallow'
import { useScene, type SceneState, type Vec3 } from '../store/scene'
import { gizmoState, jointRegistry, overlayRoots, useEditor } from './editorObjects'
import { useTools } from '../store/tools'

type Pose = { position: Vec3; target?: Vec3; rotationY?: number; pitch?: number; yaw?: number; roll?: number; locked: boolean; key: string }
const NONE = {} as Record<string, never>

function selectedPose(s: SceneState): Pose | null {
  const sel = s.selection
  if (!sel) return null
  if (sel.type === 'light') {
    const l = s.lights.find((x) => x.id === sel.id)
    return l ? { position: l.position, target: l.target, locked: l.locked, key: l.id } : null
  }
  if (sel.type === 'model') {
    const m = s.models.find((x) => x.id === sel.id)
    return m ? { position: m.position, rotationY: m.rotationY, locked: m.locked, key: m.id } : null
  }
  if (sel.type === 'panel') {
    const p = s.panels.find((x) => x.id === sel.id)
    return p ? { position: p.position, pitch: p.pitch, yaw: p.yaw, roll: p.roll, locked: p.locked, key: p.id } : null
  }
  if (sel.type === 'prop') {
    const p = s.props.find((x) => x.id === sel.id)
    return p ? { position: p.position, pitch: p.pitch, yaw: p.yaw, roll: p.roll, locked: p.locked, key: p.id } : null
  }
  if (sel.type === 'camera') return { position: s.camera.position, target: s.camera.target, locked: s.camera.locked, key: 'camera' }
  return null
}

/**
 * Гізмо для вибраного обʼєкта через проксі-обʼєкт.
 * G — переміщення, R — обертання (прилад/камера повертаються, ціль іде за ними; модель — навколо вертикалі).
 * Alt під час переміщення — рух по колу навколо цілі на сталій відстані.
 */
export function Gizmo() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null
  const selection = useScene((s) => s.selection)
  const view = useScene((s) => s.view)
  const mode = useScene((s) => s.gizmoMode)
  const snap = useScene((s) => s.snap)
  const pose = useScene(useShallow((s: SceneState) => selectedPose(s) ?? NONE))
  const hasPose = pose !== NONE && 'key' in pose

  const proxy = useMemo(() => new THREE.Object3D(), [])
  const tc = useMemo(() => new TransformControls(camera, gl.domElement), [camera, gl])
  const alt = useRef(false)
  const start = useRef<{ dist: number; flat: number; target?: Vec3; y?: number } | null>(null)

  useEffect(() => {
    const down = (e: KeyboardEvent) => (alt.current = e.altKey)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', down)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', down)
    }
  }, [])

  useEffect(() => {
    tc.setSize(0.85)
    const helper = tc.getHelper()
    overlayRoots.add(helper)
    return () => {
      overlayRoots.delete(helper)
      tc.detach()
      tc.dispose()
    }
  }, [tc])

  useEffect(() => {
    let timer = 0
    const down = () => {
      window.clearTimeout(timer)
      gizmoState.hot = true
      const s = useScene.getState()
      const p = selectedPose(s)
      if (p) {
        const t = p.target
        start.current = t
          ? { dist: Math.hypot(p.position[0] - t[0], p.position[1] - t[1], p.position[2] - t[2]), flat: Math.hypot(p.position[0] - t[0], p.position[2] - t[2]), target: t, y: p.position[1] }
          : { dist: 0, flat: 0 }
        useEditor.getState().setDragging(p.key)
      }
    }
    const up = () => {
      timer = window.setTimeout(() => (gizmoState.hot = false), 50)
      useEditor.getState().setDragging(null)
    }
    tc.addEventListener('mouseDown', down)
    tc.addEventListener('mouseUp', up)
    return () => {
      tc.removeEventListener('mouseDown', down)
      tc.removeEventListener('mouseUp', up)
    }
  }, [tc])

  useEffect(() => {
    tc.setTranslationSnap(snap ? 0.1 : null)
    tc.setRotationSnap(snap ? THREE.MathUtils.degToRad(15) : null)
  }, [tc, snap])

  useEffect(() => {
    const onDrag = (e: { value: unknown }) => {
      if (controls) controls.enabled = !e.value
    }
    tc.addEventListener('dragging-changed', onDrag as never)
    return () => tc.removeEventListener('dragging-changed', onDrag as never)
  }, [tc, controls])

  useEffect(() => {
    const onChange = () => {
      const st = useScene.getState()
      const sel = st.selection
      if (!sel) return
      const p = proxy.position
      const t = start.current?.target
      if (tc.mode === 'translate') {
        let next: Vec3 = [p.x, p.y, p.z]
        if ((alt.current || useTools.getState().orbitDrag) && t && start.current && sel.type !== 'model') {
          // по колу навколо цілі: зберігаємо горизонтальну відстань
          const dx = p.x - t[0]
          const dz = p.z - t[2]
          const len = Math.hypot(dx, dz) || 1
          next = [t[0] + (dx / len) * start.current.flat, start.current.y ?? p.y, t[2] + (dz / len) * start.current.flat]
          proxy.position.set(...next)
        }
        if (sel.type === 'light') st.updateLight(sel.id, { position: [next[0], Math.max(0.05, next[1]), next[2]] })
        if (sel.type === 'camera') st.updateCamera({ position: [next[0], Math.max(0.2, next[1]), next[2]] })
        if (sel.type === 'model') st.updateModel(sel.id, { position: [next[0], 0, next[2]] })
        if (sel.type === 'panel') st.updatePanel(sel.id, { position: next })
        if (sel.type === 'prop') st.updateProp(sel.id, { position: [next[0], Math.max(0, next[1]), next[2]] })
      } else {
        if (sel.type === 'prop') {
          const e = new THREE.Euler().setFromQuaternion(proxy.quaternion, 'YXZ')
          const r = (v: number) => Math.round(THREE.MathUtils.radToDeg(v) * 10) / 10
          const free = !!st.props.find((x) => x.id === sel.id)?.mirror
          st.updateProp(sel.id, free ? { pitch: r(e.x), yaw: r(e.y), roll: r(e.z) } : { yaw: r(e.y) })
          return
        }
        if (sel.type === 'panel') {
          const e = new THREE.Euler().setFromQuaternion(proxy.quaternion, 'YXZ')
          const r = (v: number) => Math.round(THREE.MathUtils.radToDeg(v) * 10) / 10
          st.updatePanel(sel.id, { pitch: r(e.x), yaw: r(e.y), roll: r(e.z) })
          return
        }
        if (sel.type === 'model') {
          const e = new THREE.Euler().setFromQuaternion(proxy.quaternion, 'YXZ')
          st.updateModel(sel.id, { rotationY: Math.round(THREE.MathUtils.radToDeg(e.y)) })
          return
        }
        const dist = start.current?.dist || 2
        const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(proxy.quaternion)
        const target: Vec3 = [p.x + fwd.x * dist, p.y + fwd.y * dist, p.z + fwd.z * dist]
        if (sel.type === 'light') st.updateLight(sel.id, { target, aimLock: false })
        if (sel.type === 'camera') st.updateCamera({ target })
      }
    }
    tc.addEventListener('objectChange', onChange)
    return () => tc.removeEventListener('objectChange', onChange)
  }, [tc, proxy])

  useEffect(() => {
    const p = hasPose ? (pose as Pose) : null
    const active = p && !p.locked && view !== 'camera'
    if (!active || !p) {
      tc.detach()
      tc.getHelper().visible = false
      return
    }
    if (!tc.dragging) {
      proxy.position.set(...p.position)
      if (p.target) proxy.lookAt(new THREE.Vector3(...p.target))
      else if (p.yaw != null) proxy.rotation.set(THREE.MathUtils.degToRad(p.pitch ?? 0), THREE.MathUtils.degToRad(p.yaw), THREE.MathUtils.degToRad(p.roll ?? 0), 'YXZ')
      else proxy.rotation.set(0, THREE.MathUtils.degToRad(p.rotationY ?? 0), 0)
    }
    proxy.updateMatrixWorld()
    if (tc.object !== proxy) tc.attach(proxy)
    tc.getHelper().visible = true
    tc.setMode(mode)
    tc.setSpace(mode === 'rotate' ? 'local' : 'world')
    const isModel = selection?.type === 'model'
    const freeRot = selection?.type === 'panel' || (selection?.type === 'prop' && useScene.getState().props.find((x) => x.id === selection.id)?.mirror)
    if (mode === 'translate') {
      tc.showX = true
      tc.showZ = true
      tc.showY = !isModel
    } else {
      tc.showY = true
      tc.showX = !isModel && (selection?.type !== 'prop' || !!freeRot)
      tc.showZ = !!freeRot
    }
  }, [pose, hasPose, view, selection, tc, proxy, mode])

  return <primitive object={proxy} />
}

/**
 * Гізмо-кісточка: обертання вибраного суглоба манекена.
 * Проксі повторює світову орієнтацію суглоба; після перетягування переводимо її в локальні кути.
 */
export function JointGizmo() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null
  const sel = useScene((s) => (s.selection?.type === 'joint' ? s.selection : null))
  const view = useScene((s) => s.view)
  const snap = useScene((s) => s.snap)
  const proxy = useMemo(() => new THREE.Object3D(), [])
  const tc = useMemo(() => new TransformControls(camera, gl.domElement), [camera, gl])

  useEffect(() => {
    tc.setSize(0.6)
    tc.setMode('rotate')
    tc.setSpace('local')
    const helper = tc.getHelper()
    overlayRoots.add(helper)
    return () => {
      overlayRoots.delete(helper)
      tc.detach()
      tc.dispose()
    }
  }, [tc])

  useEffect(() => {
    tc.setRotationSnap(snap ? THREE.MathUtils.degToRad(15) : null)
  }, [tc, snap])

  useEffect(() => {
    let timer = 0
    const down = () => {
      window.clearTimeout(timer)
      gizmoState.hot = true
    }
    const up = () => {
      timer = window.setTimeout(() => (gizmoState.hot = false), 50)
    }
    const drag = (e: { value: unknown }) => {
      if (controls) controls.enabled = !e.value
    }
    tc.addEventListener('mouseDown', down)
    tc.addEventListener('mouseUp', up)
    tc.addEventListener('dragging-changed', drag as never)
    return () => {
      tc.removeEventListener('mouseDown', down)
      tc.removeEventListener('mouseUp', up)
      tc.removeEventListener('dragging-changed', drag as never)
    }
  }, [tc, controls])

  useEffect(() => {
    const onChange = () => {
      const s = useScene.getState().selection
      if (s?.type !== 'joint') return
      const j = jointRegistry.get(s.id)?.[s.joint]
      if (!j || !j.parent) return
      j.parent.updateWorldMatrix(true, false)
      const parentQ = new THREE.Quaternion()
      j.parent.getWorldQuaternion(parentQ)
      const local = parentQ.invert().multiply(proxy.quaternion)
      const e = new THREE.Euler().setFromQuaternion(local, 'XYZ')
      const r = (v: number) => Math.round(THREE.MathUtils.radToDeg(v) * 10) / 10
      useScene.getState().updateJoint(s.id, s.joint, [r(e.x), r(e.y), r(e.z)])
    }
    tc.addEventListener('objectChange', onChange)
    return () => tc.removeEventListener('objectChange', onChange)
  }, [tc, proxy])

  useFrame(() => {
    const j = sel ? jointRegistry.get(sel.id)?.[sel.joint] : undefined
    if (!sel || !j || view === 'camera') {
      if (tc.object) tc.detach()
      tc.getHelper().visible = false
      return
    }
    if (!tc.dragging) {
      j.updateWorldMatrix(true, false)
      j.getWorldPosition(proxy.position)
      j.getWorldQuaternion(proxy.quaternion)
      proxy.updateMatrixWorld()
    }
    if (tc.object !== proxy) tc.attach(proxy)
    tc.getHelper().visible = true
  })

  return <primitive object={proxy} />
}
