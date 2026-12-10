import { requestCapture, type FrameData } from '../three/frameBus'
import { startShot, useShot } from '../three/shot/engine'
import { useScene, uid, snapshotSetup } from '../store/scene'
import { formatAperture, formatShutter, LENSES } from '../data/camera'

/** Короткий синтезований звук затвора (WebAudio) — без аудіофайлів. */
function shutterSound() {
  try {
    const ctx = new AudioContext()
    const dur = 0.09
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) {
      const t = i / ctx.sampleRate
      const env = t < 0.004 ? 1 : Math.exp(-t * 70) + (t > 0.045 && t < 0.05 ? 0.6 : 0)
      d[i] = (Math.random() * 2 - 1) * env * 0.5
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 2400
    f.Q.value = 0.7
    src.connect(f).connect(ctx.destination)
    src.start()
    src.onended = () => ctx.close()
  } catch {
    /* браузер без аудіо */
  }
}

let busy = false

export function frameToCanvas(frame: FrameData) {
  const canvas = document.createElement('canvas')
  canvas.width = frame.width
  canvas.height = frame.height
  canvas.getContext('2d')!.putImageData(new ImageData(frame.pixels as unknown as Uint8ClampedArray<ArrayBuffer>, frame.width, frame.height), 0, 0)
  return canvas
}

export function cameraMeta() {
  const c = useScene.getState().camera
  const lens = LENSES.find((l) => l.id === c.lensId)
  return `${Math.round(c.focal)} мм · ${formatAperture(c.aperture)} · ${formatShutter(c.shutter)} · ISO ${c.iso} · ${c.wbK} K · ${lens?.name ?? ''}`
}

/**
 * «Зробити кадр»: у режимі Live — растровий рендер з фізичної камери,
 * у режимі Shot — path tracing з прогресом (див. three/shot/engine).
 */
export async function takeShot(onFlash: () => void) {
  if (busy) return
  busy = true
  shutterSound()
  onFlash()
  try {
    const mode = useScene.getState().renderMode
    const meta = cameraMeta()
    const setup = snapshotSetup()
    if (mode === 'shot') {
      const frame = await startShot()
      if (!frame) return
      const samples = Math.floor(useShot.getState().samples)
      const url = frameToCanvas(frame).toDataURL('image/jpeg', 0.94)
      useScene.getState().addShot({ id: uid(), url, createdAt: Date.now(), meta, kind: 'shot', samples, width: frame.width, height: frame.height, setup })
    } else {
      const frame = await requestCapture(2048)
      const url = frameToCanvas(frame).toDataURL('image/jpeg', 0.92)
      useScene.getState().addShot({ id: uid(), url, createdAt: Date.now(), meta, kind: 'live', width: frame.width, height: frame.height, setup })
    }
  } finally {
    busy = false
  }
}
