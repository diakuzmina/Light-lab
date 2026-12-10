import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cancelShot, onShotPreview, stopShot, useShot } from '../three/shot/engine'

function fmtTime(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Вікно path tracing: накопичення семплів, прогрес, «Досить, зберегти». */
export function ShotOverlay() {
  const status = useShot((s) => s.status)
  const samples = useShot((s) => s.samples)
  const target = useShot((s) => s.target)
  const startedAt = useShot((s) => s.startedAt)
  const w = useShot((s) => s.width)
  const h = useShot((s) => s.height)
  const error = useShot((s) => s.error)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [now, setNow] = useState(() => performance.now())
  const [hasPreview, setHasPreview] = useState(false)

  useEffect(() => {
    if (status === 'idle') return
    setHasPreview(false)
    const off = onShotPreview((f) => {
      const c = canvas.current
      if (!c) return
      c.width = f.width
      c.height = f.height
      c.getContext('2d')!.putImageData(new ImageData(f.pixels as unknown as Uint8ClampedArray<ArrayBuffer>, f.width, f.height), 0, 0)
      setHasPreview(true)
    })
    const t = window.setInterval(() => setNow(performance.now()), 250)
    return () => {
      off()
      window.clearInterval(t)
    }
  }, [status === 'idle']) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (status === 'idle') return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelShot()
      if (e.key === 'Enter') stopShot()
      e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [status])

  if (status === 'idle') return null
  const pct = target ? Math.min(1, samples / target) : 0
  const elapsed = now - startedAt
  const eta = pct > 0.02 ? (elapsed / pct) * (1 - pct) : 0
  return createPortal(
    <div className="shot-overlay">
      <div className="shot-card">
        <div className="shot-head">
          <div className="label">
            <span className="fr">SH</span> — PATH TRACING · {w}×{h}
          </div>
          <div className="mono shot-count">
            {Math.floor(samples)} <span>/ {target} семплів</span>
          </div>
        </div>
        <div className="shot-frame" style={{ aspectRatio: `${w} / ${h}` }}>
          <canvas ref={canvas} style={{ opacity: hasPreview ? 1 : 0 }} />
          {!hasPreview && (
            <div className="shot-wait mono">
              {status === 'error' ? `Помилка: ${error}` : status === 'building' ? 'Будую сцену для трасування…' : samples > 0 ? `Перший семпл · ${Math.round(samples * 100)}%` : 'Готую шейдери відеокарти…'}
            </div>
          )}
        </div>
        <div className="shot-progress">
          <div style={{ width: `${pct * 100}%` }} />
        </div>
        <div className="shot-foot">
          <span className="mono">
            {fmtTime(elapsed)}
            {eta > 0 && ` · ще ≈ ${fmtTime(eta)}`}
          </span>
          <span className="note">Відбиття, мʼякі тіні від площі джерел, світло крізь дифузію, глибина різкості.</span>
          <div className="header-group">
            <button className="btn ghost" onClick={cancelShot}>
              Скасувати
            </button>
            <button className="btn primary" disabled={samples < 1} onClick={stopShot}>
              Досить, зберегти
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
