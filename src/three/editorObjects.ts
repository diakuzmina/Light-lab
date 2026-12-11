import { create } from 'zustand'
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
  /** стан R3F (камера вʼюпорта, контроли) — для фокусування та drag&drop */
  r3f: null as import('@react-three/fiber').RootState | null,
}

/** Чи зараз курсор/перетягування на гізмо — щоб клік по гізмо не знімав виділення. */
export const gizmoState = { hot: false }

/** Стан редактора, що не йде в історію та localStorage. */
export const useEditor = create<{ draggingId: string | null; setDragging: (id: string | null) => void }>((set) => ({
  draggingId: null,
  setDragging: (draggingId) => set({ draggingId }),
}))

/** Телефон чи планшет: економний режим вʼюпорта. */
export const MOBILE = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

/** У Live тіні рахуються лише для кількох найсильніших приладів (решта — без тіней, з підказкою). */
export const MAX_SHADOW_LIGHTS = MOBILE ? 2 : 4
/** Роздільність карти тіней спота у Live. */
export const SHADOW_RES = MOBILE ? 512 : 1024

/**
 * Чи малювали сцену в останньому кадрі. На телефоні, поки нічого не змінюється,
 * вʼюпорт оновлюється рідко — дорогі побічні рендери (дзеркала) теж чекають.
 */
export const frameGate = { drew: true }

/** Суглоби моделей у сцені (для гізмо-кісточок): modelId → суглоб → Object3D. */
export const jointRegistry = new Map<string, Partial<Record<import('../data/poses').JointId, THREE.Object3D>>>()

/** Частка вʼюпорта, яку займає рамка кадру у виді з камери. */
export const FRAME_FILL = 0.9
