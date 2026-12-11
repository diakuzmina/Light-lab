import { useEffect } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useScene, panelFacing, type Vec3 } from '../store/scene'
import { useTools } from '../store/tools'
import { gizmoState } from './editorObjects'

/** Чи належить обʼєкт сцени вибраному елементу (по мітці перетягування). */
function ownedBy(o: THREE.Object3D, id: string) {
  for (let x: THREE.Object3D | null = o; x; x = x.parent) if ((x.userData?.drag as { id?: string } | undefined)?.id === id) return true
  return false
}

/**
 * Режим «Навести»: дотик чи клік по будь-якій поверхні (фон, стіна, підлога, модель)
 * повертає вибраний прилад туди. Для панелі — розвертає її до точки, для камери — переводить погляд.
 */
export function AimPick() {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)

  useEffect(() => {
    const el = gl.domElement
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    let swallow = false
    let downAt: [number, number] | null = null

    const down = (e: PointerEvent) => {
      if (!useTools.getState().aimPick || !e.isPrimary) return
      // гасимо дотик, щоб не крутилася камера і не мінявся вибір
      e.stopImmediatePropagation()
      e.preventDefault()
      swallow = true
      downAt = [e.clientX, e.clientY]
      gizmoState.hot = true
    }
    const up = (e: PointerEvent) => {
      if (!swallow) return
      e.stopImmediatePropagation()
      const start = downAt
      downAt = null
      window.setTimeout(() => {
        swallow = false
        gizmoState.hot = false
      }, 80)
      if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 12) return
      const st = useScene.getState()
      const sel = st.selection
      if (!sel || (sel.type !== 'light' && sel.type !== 'panel' && sel.type !== 'camera')) return
      const r = el.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      const own = sel.type === 'camera' ? '' : sel.id
      const hit = ray
        .intersectObjects(scene.children, true)
        .find((h) => h.object.visible && (h.object as THREE.Mesh).isMesh && !h.object.userData.editorOnly && !(own && ownedBy(h.object, own)))
      if (!hit) return
      const p: Vec3 = [hit.point.x, hit.point.y, hit.point.z]
      if (sel.type === 'light') st.updateLight(sel.id, { target: p, aimLock: false })
      else if (sel.type === 'camera') st.updateCamera({ target: p })
      else {
        const pa = st.panels.find((x) => x.id === sel.id)
        if (pa) st.updatePanel(sel.id, panelFacing(pa.position, p))
      }
      useTools.getState().setAimPick(false)
    }
    const click = (e: MouseEvent) => {
      if (swallow) e.stopImmediatePropagation()
    }
    el.addEventListener('pointerdown', down, { capture: true })
    el.addEventListener('pointerup', up, { capture: true })
    el.addEventListener('click', click, { capture: true })
    return () => {
      el.removeEventListener('pointerdown', down, { capture: true })
      el.removeEventListener('pointerup', up, { capture: true })
      el.removeEventListener('click', click, { capture: true })
    }
  }, [gl, camera, scene])

  // знятий вибір — виходимо з режиму
  useEffect(() => useScene.subscribe((s, prev) => {
    if (s.selection !== prev.selection && useTools.getState().aimPick) {
      const t = s.selection?.type
      if (t !== 'light' && t !== 'panel' && t !== 'camera') useTools.getState().setAimPick(false)
    }
  }), [])

  return null
}
