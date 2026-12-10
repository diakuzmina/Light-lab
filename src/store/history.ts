import { useStore } from 'zustand'
import type { TemporalState } from 'zundo'
import type { StoreApi } from 'zustand'
import { useScene, type SceneState } from './scene'

type Tracked = Pick<SceneState, 'studio' | 'models' | 'camera' | 'lights'>

/** Історія змін сцени (zundo). Виділення, вид і UI не потрапляють в історію. */
export const history = (useScene as unknown as { temporal: StoreApi<TemporalState<Tracked>> }).temporal

export function useHistory() {
  const canUndo = useStore(history, (s) => s.pastStates.length > 0)
  const canRedo = useStore(history, (s) => s.futureStates.length > 0)
  return { canUndo, canRedo, undo: () => history.getState().undo(), redo: () => history.getState().redo() }
}
