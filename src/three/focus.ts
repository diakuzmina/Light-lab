import * as THREE from 'three'
import { useScene } from '../store/scene'
import { rig } from './editorObjects'

/** F — навести орбітальну камеру на вибраний обʼєкт, зберігаючи напрям погляду. */
export function focusSelected() {
  const r3f = rig.r3f
  const st = useScene.getState()
  const sel = st.selection
  if (!r3f || st.view !== 'orbit') return
  let p: [number, number, number] | null = null
  let radius = 1.5
  if (sel?.type === 'light') {
    const l = st.lights.find((x) => x.id === sel.id)
    if (l) p = l.position
  } else if (sel?.type === 'prop') {
    const x = st.props.find((q) => q.id === sel.id)
    if (x) {
      p = [x.position[0], Math.max(0.4, x.position[1]), x.position[2]]
      radius = 1.4
    }
  } else if (sel?.type === 'model' || sel?.type === 'joint') {
    const m = st.models.find((x) => x.id === sel.id)
    if (m) {
      p = [m.position[0], m.height * 0.55, m.position[2]]
      radius = 2.4
    }
  } else if (sel?.type === 'panel') {
    const x = st.panels.find((q) => q.id === sel.id)
    if (x) p = x.position
  } else if (sel?.type === 'camera') p = st.camera.position
  else {
    p = [0, 1.1, 0]
    radius = 9
  }
  if (!p) return
  const controls = r3f.controls as unknown as { target: THREE.Vector3; update: () => void } | null
  if (!controls) return
  const cam = r3f.camera
  const target = new THREE.Vector3(...p)
  const dir = cam.position.clone().sub(controls.target).normalize()
  controls.target.copy(target)
  cam.position.copy(target).addScaledVector(dir, radius * 2)
  controls.update()
}
