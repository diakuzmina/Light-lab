import { useEffect } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useScene, headHeightRange, type Vec3 } from '../store/scene'
import { useTools } from '../store/tools'
import { gizmoState, overlayRoots, useEditor } from './editorObjects'
import { overlapsNow, resolveMove } from '../lib/collide'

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

/** Межі висоти: для приладу — що дозволяє стійка, для решти — від підлоги до стелі. */
function heightRange(type: DragType, id: string): [number, number] {
  const s = useScene.getState()
  const room = s.studio.roomHeight
  if (type === 'light') {
    const l = s.lights.find((x) => x.id === id)
    if (l) return headHeightRange(l.stand, room)
  }
  return [0, room - 0.05]
}

function setPos(type: DragType, id: string, want: Vec3, ignore: Set<string>) {
  const s = useScene.getState()
  // не даємо пройти крізь модель, інші стійки, реквізит і стіни
  const pos = resolveMove(s, type, id, want, ignore)
  if (type === 'light') s.updateLight(id, { position: pos })
  else if (type === 'panel') s.updatePanel(id, { position: pos })
  else s.updateProp(id, { position: pos })
}

/**
 * Перетягування пальцем чи мишкою: натиснув на прилад, прапор, відбивач чи реквізит —
 * і тягнеш його по підлозі (висота не змінюється). У режимі «По колу» (або з Alt)
 * обʼєкт ходить навколо моделі на сталій відстані. Режим «Висота» (або Shift) піднімає й опускає
 * обʼєкт, не зсуваючи його по підлозі; Shift можна натиснути й відпустити посеред руху.
 * Короткий тап, як і раніше, лише вибирає.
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
      vertical: boolean
      range: [number, number]
      anchorY: number
      scale: number
      center: [number, number]
      radius: number
      startX: number
      startY: number
      moved: boolean
      ignore: Set<string>
    } | null = null

    const toNdc = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    }
    const planeHit = (e: PointerEvent) => {
      toNdc(e)
      ray.setFromCamera(ndc, camera)
      return ray.ray.intersectPlane(plane, hit)
    }
    const tmp = new THREE.Vector3()
    /** Скільки метрів по висоті дає один піксель руху пальця біля обʼєкта. */
    const metersPerPx = (x: number, y: number, z: number) => {
      const h = el.getBoundingClientRect().height || 1
      const cam = camera as THREE.PerspectiveCamera & THREE.OrthographicCamera
      if (cam.isOrthographicCamera) return (cam.top - cam.bottom) / cam.zoom / h
      const d = tmp.set(x, y, z).distanceTo(cam.position)
      return (2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / h
    }
    /** Перейти між рухом по підлозі та по висоті, зберігши поточне положення обʼєкта під пальцем. */
    const rebase = (e: PointerEvent, vertical: boolean) => {
      if (!drag) return
      const it = itemPos(drag.tag.type, drag.tag.id)
      if (!it) return
      const [x, y, z] = it.pos
      drag.vertical = vertical
      drag.y = y
      if (vertical) {
        // висота йде за вертикальним рухом пальця по екрану — однаково в будь-якому виді
        drag.anchorY = e.clientY
        drag.scale = metersPerPx(x, y, z)
        return
      } else {
        plane.set(new THREE.Vector3(0, 1, 0), -y)
        const [cx, cz] = drag.center
        drag.radius = Math.hypot(x - cx, z - cz)
      }
      if (planeHit(e)) drag.offset.set(x - hit.x, y - hit.y, z - hit.z)
    }

    const down = (e: PointerEvent) => {
      if (drag || e.button !== 0 || !e.isPrimary || gizmoState.hot || useTools.getState().meter || useTools.getState().aimPick) return
      toNdc(e)
      ray.setFromCamera(ndc, camera)
      const heightMode = useTools.getState().heightDrag || e.shiftKey
      // хендли гізмо (стрілки, кільця) мають пріоритет — крім режиму висоти,
      // де центр гізмо закриває сам прилад і має працювати як звичайне перетягування
      if (!heightMode) for (const root of overlayRoots) {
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
          vertical: false,
          range: heightRange(tag.type, tag.id),
          anchorY: 0,
          scale: 0,
          center: c,
          radius: Math.hypot(it.pos[0] - c[0], it.pos[2] - c[1]),
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
          ignore: overlapsNow(s, tag.type, tag.id),
        }
        // вимикаємо орбіту камери до того, як її обробник побачить цей pointerdown
        if (controls) controls.enabled = false
        el.setPointerCapture(e.pointerId)
        if (heightMode) {
          // гізмо не повинне підхопити цей самий дотик
          e.stopImmediatePropagation()
          rebase(e, true)
        }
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
      const snap = useScene.getState().snap
      const vertical = useTools.getState().heightDrag || e.shiftKey
      if (vertical !== drag.vertical) rebase(e, vertical)
      if (drag.vertical) {
        const it = itemPos(drag.tag.type, drag.tag.id)
        if (!it) return
        let y = drag.y + (drag.anchorY - e.clientY) * drag.scale
        if (snap) y = Math.round(y * 20) / 20
        y = THREE.MathUtils.clamp(y, drag.range[0], drag.range[1])
        setPos(drag.tag.type, drag.tag.id, [it.pos[0], y, it.pos[2]], drag.ignore)
        return
      }
      if (!planeHit(e)) return
      let x = hit.x + drag.offset.x
      let z = hit.z + drag.offset.z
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
      setPos(drag.tag.type, drag.tag.id, [x, drag.y, z], drag.ignore)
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
