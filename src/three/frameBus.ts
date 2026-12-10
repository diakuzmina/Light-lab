/** Канал «видошукач → UI»: готові sRGB-пікселі кадру для мінікадру та гістограми. */
export interface FrameData {
  width: number
  height: number
  pixels: Uint8ClampedArray // RGBA, рядки зверху вниз
  /** чистий кадр для гістограми, коли на pixels накладено зебру чи false color */
  clean?: Uint8ClampedArray
}

type Listener = (f: FrameData) => void
const listeners = new Set<Listener>()

export const frameBus = {
  subscribe(fn: Listener) {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },
  publish(f: FrameData) {
    listeners.forEach((fn) => fn(f))
  },
  get hasListeners() {
    return listeners.size > 0
  },
}

/** Запит на знімок у високій роздільній здатності; виконується в рендер-циклі. */
export type CaptureRequest = { longSide: number; resolve: (f: FrameData) => void }
export const captureQueue: CaptureRequest[] = []

export function requestCapture(longSide: number) {
  return new Promise<FrameData>((resolve) => captureQueue.push({ longSide, resolve }))
}
