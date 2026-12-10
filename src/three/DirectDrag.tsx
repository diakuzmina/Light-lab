import { useEffect } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useScene, type Vec3 } from '../store/scene'
import { useTools } from '../store/tools'
import { gizmoState, overlayRoots, useEditor } from './editorObjects'

type DragType = 'light' | 'panel' | 'prop'
interface DragTag {
  type: DragType
  id: string
}

/** Пошук мітки перетягування вгору по ієрархії (її ставлять групи приладу, панелі, реквізиту). */
function tagOf(o: THREE.Object3D | null): DragTag | null {
  for (let x = o; x; x = x.parent) {
    const d = x.userData?.drag as DragTag | undefined
    if (d) return d
  }
  return null
}

function itemPos(type: DragType, id: string): { pos: Vec3; locked: boolean } | null {
  const s = useScene.getState()
  const it = type === 'light' ? s.lights.find((x) => x.id === id) : type === 'panel' ? s.panels.find((x) => x.id === id) : s.props.find((x) => x.id === id)
  return it ? { pos: it.position, locked: it.locked } : null
}

function setPos(type: DragType, id: string, pos: Vec3) {
  const s = useScene.getState()
  if (type === 'light') s.updateLight(id, { position: pos })
  else if (type === 'panel') s.updatePanel(id, { position: pos })
  else s.updateProp(id, { position: pos })
}

/**
 * Перетягування пальцем чи мишкою: натиснув на прилад, прапор, відбивач чи реквізит —
 * і тягнеш його по підлозі (висота не змінюється). У режимі «По колу» (або з Alt)
 * обʼєкт ходить навколо моделі на сталій відстані. Короткий тап, як і раніше, лише вибирає.
 */
export function DirectDrag() {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null

  useEffect(() => {
    const el = gl.domElement
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const plane = new THREE.Plane()
    const hit = new THREE.Vector3()
    let drag: {
      tag: DragTag
      pointer: number
      y: number
      offset: THREE.Vector3
      center: [number, number]
      radius: number
      startX: number
      startY: number
      moved: boolean
    } | null = null

    const toNdc = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    }
    const floorHit = (e: PointerEvent) => {
      toNdc(e)
      ray.setFromCamera(ndc, camera)
      return ray.ray.intersectPlane(plane, hit)
    }

    const down = (e: PointerEvent) => {
      if (drag || e.button !== 0 || !e.isPrimary || gizmoState.hot || useTools.getState().meter) return
      toNdc(e)
      ray.setFromCamera(ndc, camera)
      // хендли гізмо (стрілки, кільця) мають пріоритет
      for (const root of overlayRoots) {
        if (!root.visible) continue
        if (ray.intersectObject(root, true).some((h) => /^(X|Y|Z|XY|YZ|XZ|XYZ|XYZE|E)$/.test(h.object.name))) return
      }
      const hits = ray.intersectObjects(scene.children, true)
      for (const h of hits) {
        if (!h.object.visible) continue
        const tag = tagOf(h.object)
        if (!tag) {
          // перший видимий обʼєкт без мітки (модель, стіна) — тягнути нічого
          if ((h.object as THREE.Mesh).isMesh && !h.object.userData.editorOnly) return
          continue
        }
        const it = itemPos(tag.type, tag.id)
        if (!it || it.locked) return
        const s = useScene.getState()
        const model = s.models.find((m) => m.visible) ?? s.models[0]
        const c: [number, number] = model ? [model.position[0], model.position[2]] : [0, 0]
        plane.set(new THREE.Vector3(0, 1, 0), -h.point.y)
        drag = {
          tag,
          pointer: e.pointerId,
          y: it.pos[1],
          offset: new THREE.Vector3(it.pos[0] - h.point.x, 0, it.pos[2] - h.point.z),
          center: c,
          radius: Math.hypot(it.pos[0] - c[0], it.pos[2] - c[1]),
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
        }
        // вимикаємо орбіту камери до того, як її обробник побачить цей pointerdown
        if (controls) controls.enabled = false
        el.setPointerCapture(e.pointerId)
        return
      }
    }

    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointer) return
      if (!drag.moved) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 5) return
        drag.moved = true
        gizmoState.hot = true
        // спершу позначка «тягнемо», щоб телефонна панель не перемикалась посеред руху
        useEditor.getState().setDragging(drag.tag.id)
        useScene.getState().select({ type: drag.tag.type, id: drag.tag.id } as never)
      }
      if (!floorHit(e)) return
      let x = hit.x + drag.offset.x
      let z = hit.z + drag.offset.z
      const snap = useScene.getState().snap
      if (useTools.getState().orbitDrag || e.altKey) {
        const [cx, cz] = drag.center
        let a = Math.atan2(x - cx, z - cz)
        if (snap) a = THREE.MathUtils.degToRad(Math.round(THREE.MathUtils.radToDeg(a) / 5) * 5)
        x = cx + Math.sin(a) * drag.radius
        z = cz + Math.cos(a) * drag.radius
      } else if (snap) {
        x = Math.round(x * 10) / 10
        z = Math.round(z * 10) / 10
      }
      setPos(drag.tag.type, drag.tag.id, [x, drag.y, z])
    }

    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointer) return
      const wasMoved = drag.moved
      drag = null
      if (controls) controls.enabled = true
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
      useEditor.getState().setDragging(null)
      // коротка затримка, щоб «клік повз» після перетягування не зняв виділення
      if (wasMoved) window.setTimeout(() => (gizmoState.hot = false), 60)
    }

    el.addEventListener('pointerdown', down, { capture: true })
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down, { capture: true })
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
  }, [gl, camera, scene, controls])

  return null
}
