import * as THREE from 'three'

/**
 * Обʼєкти редактора (лінії наведення, контури, сама камера на штативі) не повинні
 * потрапляти в кадр видошукача. Позначаємо їх userData.editorOnly і ховаємо на час рендеру кадру.
 */
export const editorOnly = { userData: { editorOnly: true } }

export function hideEditorObjects(root: THREE.Object3D): () => void {
  const hidden: THREE.Object3D[] = []
  root.traverse((o) => {
    if (o.userData.editorOnly && o.visible) {
      o.visible = false
      hidden.push(o)
    }
  })
  overlayRoots.forEach((o) => {
    if (o.visible) {
      o.visible = false
      hidden.push(o)
    }
  })
  return () => hidden.forEach((o) => (o.visible = true))
}

/** Гізмо, які малюються поверх кадру після тональної компресії (без експозиції). */
export const overlayRoots = new Set<THREE.Object3D>()

/** Спільні посилання на камери для рендер-конвеєра й інструментів. */
export const rig = {
  physCamera: null as THREE.PerspectiveCamera | null,
}

/** Чи зараз курсор/перетягування на гізмо — щоб клік по гізмо не знімав виділення. */
export const gizmoState = { hot: false }
