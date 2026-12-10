import { WORK_ON, useTools } from '../store/tools'
import { requestCapture, type FrameData } from '../three/frameBus'
import { startShot, useShot } from '../three/shot/engine'
import { useScene, uid, snapshotSetup } from '../store/scene'
import { formatAperture, formatShutter, LENSES } from '../data/camera'
import { useUI } from '../store/ui'
import { requestSceneShot } from '../three/RenderPipeline'
import { downloadBlob, fileStem } from '../lib/export'
import { renderDiagram } from '../lib/diagram'

/** Знімок сцени з приладами (як у вʼюпорті): PNG-файл + копія в стрічці кадрів. */
export async function saveSceneShot() {
  const st = useScene.getState()
  if (st.view === 'camera') st.setView('orbit')
  // на знімку сцени прилади мають бути видно — робоче світло вмикаємо на мить, якщо вимкнене
  const tools = useTools.getState()
  const prevWork = tools.workLight
  if (prevWork === 0) tools.setWorkLight(WORK_ON)
  let url: string
  try {
    url = await requestSceneShot()
  } finally {
    if (prevWork === 0) useTools.getState().setWorkLight(0)
  }
  const blob = await (await fetch(url)).blob()
  downloadBlob(blob, `${fileStem((st.setupName || 'setup') + '-scene')}.png`)
  const img = new Image()
  img.src = url
  await img.decode()
  useScene.getState().addShot({ id: uid(), url, createdAt: Date.now(), meta: 'Знімок сцени', label: 'Сцена', kind: 'live', width: img.width, height: img.height, setup: snapshotSetup() })
  useUI.getState().say('Знімок сцени збережено у файл і в кадри')
}

/** Схема світла зверху (як план): PNG-файл + копія в стрічці кадрів. */
export async function saveSchemeShot() {
  const setup = snapshotSetup()
  const c = renderDiagram(setup)
  const url = c.toDataURL('image/png')
  const blob = await (await fetch(url)).blob()
  downloadBlob(blob, `${fileStem((setup.setupName || 'setup') + '-schema')}.png`)
  useScene.getState().addShot({ id: uid(), url, createdAt: Date.now(), meta: 'Схема світла', label: 'Схема', kind: 'live', width: c.width, height: c.height, setup })
  useUI.getState().say('Схему світла збережено у файл і в кадри')
}

/** Середня яскравість кадру 0…255 (вибірково, щоб швидко). */
function meanLevel(f: FrameData) {
  const p = f.pixels
  const step = Math.max(4, Math.floor(p.length / 4 / 20000) * 4)
  let s = 0
  let n = 0
  for (let i = 0; i < p.length; i += step) {
    s += p[i] + p[i + 1] + p[i + 2]
    n += 3
  }
  return n ? s / n : 0
}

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
/** Кадр: звичайний — миттєво з видошукача; точний — рахується як справжнє фото (відбите світло, мʼякі тіні). */
export async function takeShot(onFlash: () => void, exact = false) {
  if (busy) return
  busy = true
  shutterSound()
  onFlash()
  try {
    const mode = exact ? 'shot' : 'live'
    const meta = cameraMeta()
    const setup = snapshotSetup()
    if (mode === 'shot') {
      const frame = await startShot()
      if (!frame) return
      const samples = Math.floor(useShot.getState().samples)
      // Деякі відеокарти (зокрема на Mac) віддають з path tracer порожній буфер. Якщо фото чорне,
      // а звичайний кадр — ні, зберігаємо звичайний і кажемо про це.
      if (meanLevel(frame) < 1) {
        const live = await requestCapture(2048)
        if (meanLevel(live) >= 1) {
          const url = frameToCanvas(live).toDataURL('image/jpeg', 0.92)
          useScene.getState().addShot({ id: uid(), url, createdAt: Date.now(), meta, kind: 'live', width: live.width, height: live.height, setup })
          useUI.getState().say('Фотореалізм на цій відеокарті дав чорний кадр — збережено швидкий кадр')
          return
        }
        useUI.getState().say('Кадр майже чорний: світла замало для цієї експозиції. Відкрий діафрагму, підніми ISO або потужність')
      }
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
