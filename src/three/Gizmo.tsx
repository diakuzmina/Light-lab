import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { useScene, type Vec3 } from '../store/scene'
import { gizmoState, overlayRoots } from './editorObjects'

/**
 * Гізмо переміщення для вибраного обʼєкта. Працює через проксі-обʼєкт:
 * тягнемо проксі — пишемо нову позицію в стан (прилад і камера лишаються наведеними на ціль).
 */
export function Gizmo({ snap }: { snap: boolean }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null
  const selection = useScene((s) => s.selection)
  const view = useScene((s) => s.view)
  const position = useScene((s): Vec3 | null => {
    const sel = s.selection
    if (!sel) return null
    if (sel.type === 'light') return s.lights.find((l) => l.id === sel.id)?.position ?? null
    if (sel.type === 'model') return s.models.find((m) => m.id === sel.id)?.position ?? null
    if (sel.type === 'camera') return s.camera.position
    return null
  })

  const proxy = useMemo(() => new THREE.Object3D(), [])
  const tc = useMemo(() => new TransformControls(camera, gl.domElement), [camera, gl])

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
    }
    const up = () => {
      timer = window.setTimeout(() => (gizmoState.hot = false), 50)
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
      const sel = useScene.getState().selection
      if (!sel) return
      const p = proxy.position
      const st = useScene.getState()
      if (sel.type === 'light') st.updateLight(sel.id, { position: [p.x, Math.max(0.4, p.y), p.z] })
      if (sel.type === 'camera') st.updateCamera({ position: [p.x, Math.max(0.3, p.y), p.z] })
      if (sel.type === 'model') st.updateModel(sel.id, { position: [p.x, 0, p.z] })
    }
    tc.addEventListener('objectChange', onChange)
    return () => tc.removeEventListener('objectChange', onChange)
  }, [tc, proxy])

  useEffect(() => {
    const active = position && view !== 'camera'
    if (!active) {
      tc.detach()
      tc.getHelper().visible = false
      return
    }
    if (!tc.dragging) proxy.position.set(...position)
    proxy.updateMatrixWorld()
    if (tc.object !== proxy) tc.attach(proxy)
    tc.getHelper().visible = true
    // модель ходить лише по підлозі
    tc.showY = selection?.type !== 'model'
  }, [position, view, selection, tc, proxy])

  return <primitive object={proxy} />
}
