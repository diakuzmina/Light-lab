import { requestCapture } from '../three/frameBus'
import { useScene, uid } from '../store/scene'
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

/**
 * Live-кадр: растровий рендер з фізичної камери у високій роздільній здатності.
 * Фотореалістичний path tracing підключається в Етапі 5.
 */
export async function takeLiveShot(onFlash: () => void) {
  if (busy) return
  busy = true
  shutterSound()
  onFlash()
  try {
    const frame = await requestCapture(2048)
    const canvas = document.createElement('canvas')
    canvas.width = frame.width
    canvas.height = frame.height
    const ctx = canvas.getContext('2d')!
    ctx.putImageData(new ImageData(frame.pixels as unknown as Uint8ClampedArray<ArrayBuffer>, frame.width, frame.height), 0, 0)
    const url = canvas.toDataURL('image/jpeg', 0.92)
    const c = useScene.getState().camera
    const lens = LENSES.find((l) => l.id === c.lensId)
    const meta = `${Math.round(c.focal)} мм · ${formatAperture(c.aperture)} · ${formatShutter(c.shutter)} · ISO ${c.iso} · ${lens?.name ?? ''}`
    useScene.getState().addShot({ id: uid(), url, createdAt: Date.now(), meta })
  } finally {
    busy = false
  }
}
