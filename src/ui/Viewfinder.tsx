import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { frameBus, type FrameData } from '../three/frameBus'
import { useScene } from '../store/scene'
import { formatAperture, formatShutter } from '../data/camera'
import { Icon } from './controls'
import { AssistBar } from './Assist'
import { useTools } from '../store/tools'
import { useUI } from '../store/ui'

/** RGB-гістограма + яскравість. Малюється на canvas із кадру видошукача. */
function drawHistogram(canvas: HTMLCanvasElement, f: FrameData) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = window.devicePixelRatio || 1
  const W = Math.round(canvas.clientWidth * dpr)
  const H = Math.round(canvas.clientHeight * dpr)
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  const r = new Uint32Array(256)
  const g = new Uint32Array(256)
  const b = new Uint32Array(256)
  const l = new Uint32Array(256)
  const px = f.clean ?? f.pixels
  const step = 4 * 2 // кожен 2-й піксель
  for (let i = 0; i < px.length; i += step) {
    r[px[i]]++
    g[px[i + 1]]++
    b[px[i + 2]]++
    l[Math.round(px[i] * 0.2126 + px[i + 1] * 0.7152 + px[i + 2] * 0.0722)]++
  }
  let max = 1
  for (let i = 1; i < 255; i++) max = Math.max(max, r[i], g[i], b[i], l[i])
  ctx.clearRect(0, 0, W, H)
  // сітка зон
  ctx.strokeStyle = 'rgba(239,232,218,0.08)'
  ctx.lineWidth = 1
  for (let k = 1; k < 4; k++) {
    const x = Math.round((W * k) / 4) + 0.5
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
  }
  const plot = (arr: Uint32Array, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, H)
    for (let i = 0; i < 256; i++) {
      const v = Math.min(1, Math.sqrt(arr[i] / max))
      ctx.lineTo((i / 255) * W, H - v * (H - 2))
    }
    ctx.lineTo(W, H)
    ctx.closePath()
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'lighter'
  plot(r, 'rgba(226,60,50,0.55)')
  plot(g, 'rgba(70,190,90,0.5)')
  plot(b, 'rgba(70,120,230,0.55)')
  ctx.globalCompositeOperation = 'source-over'
  ctx.strokeStyle = 'rgba(239,232,218,0.85)'
  ctx.beginPath()
  for (let i = 0; i < 256; i++) {
    const v = Math.min(1, Math.sqrt(l[i] / max))
    const x = (i / 255) * W
    const y = H - v * (H - 2)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  // індикатори кліпінгу
  const total = px.length / step
  if ((r[255] + g[255] + b[255]) / total > 0.004) {
    ctx.fillStyle = '#E2231A'
    ctx.fillRect(W - 4 * dpr, 0, 4 * dpr, H)
  }
  if (l[0] / total > 0.01) {
    ctx.fillStyle = 'rgba(70,120,230,0.9)'
    ctx.fillRect(0, 0, 4 * dpr, H)
  }
}

export function GridOverlay() {
  const grid = useTools((s) => s.grid)
  if (grid === 'none') return null
  return <div className={grid === 'golden' ? 'frame-golden' : 'frame-thirds'} />
}

function FrameView() {
  const img = useRef<HTMLCanvasElement>(null)
  const hist = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let n = 0
    return frameBus.subscribe((f) => {
      const c = img.current
      if (!c) return
      if (c.width !== f.width || c.height !== f.height) {
        c.width = f.width
        c.height = f.height
      }
      c.getContext('2d')!.putImageData(new ImageData(f.pixels as unknown as Uint8ClampedArray<ArrayBuffer>, f.width, f.height), 0, 0)
      if (hist.current && n++ % 2 === 0) drawHistogram(hist.current, f)
    })
  }, [])
  return (
    <>
      <div className="vf-frame">
        <span className="vf-img-wrap">
          <canvas ref={img} className="vf-img" />
          <GridOverlay />
        </span>
      </div>
      <canvas ref={hist} className="histogram" />
    </>
  )
}

function Meta() {
  const c = useScene((s) => s.camera)
  return (
    <div className="vf-meta">
      <span>
        <b>{Math.round(c.focal)}</b> мм
      </span>
      <span>
        <b>{formatAperture(c.aperture)}</b>
      </span>
      <span>
        <b>{formatShutter(c.shutter)}</b>
      </span>
      <span>
        ISO <b>{c.iso}</b>
      </span>
      <span>
        <b>{c.wbK}</b>K
      </span>
    </div>
  )
}

export function ViewfinderPanel() {
  const expanded = useScene((s) => s.viewfinderExpanded)
  const setExpanded = useScene((s) => s.setViewfinderExpanded)
  const select = useScene((s) => s.select)
  const [collapsed, setCollapsed] = useState(false)
  return (
    <div className="vf">
      <div className="vf-head">
        <button className="label" onClick={() => select({ type: 'camera' })} title="Налаштування камери">
          <span className="fr">VF</span> — ЧЕРЕЗ ВИДОШУКАЧ
        </button>
        <div className="header-group">
          <button className="btn icon ghost" style={{ width: 26, height: 26 }} onClick={() => setCollapsed(!collapsed)} title={collapsed ? 'Показати мінікадр' : 'Згорнути мінікадр'}>
            <span className="mono" style={{ fontSize: 14 }}>{collapsed ? '+' : '−'}</span>
          </button>
          <button className="btn icon ghost" style={{ width: 26, height: 26 }} onClick={() => setExpanded(true)} title="Розгорнути">
            {Icon.expand}
          </button>
        </div>
      </div>
      {!expanded && !collapsed && <FrameView />}
      <Meta />
      <AssistBar />
      {expanded &&
        createPortal(
          <div className="vf-overlay" onClick={() => setExpanded(false)}>
            <div className="vf-big" onClick={(e) => e.stopPropagation()}>
              <div className="vf-head">
                <span className="label">
                  <span className="fr">VF</span> — ЧЕРЕЗ ВИДОШУКАЧ
                </span>
                <button className="btn icon ghost" onClick={() => setExpanded(false)} title="Згорнути (Esc)">
                  {Icon.close}
                </button>
              </div>
              <FrameView />
              <Meta />
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}

/**
 * Мінівидошукач поверх вʼюпорта на телефоні: коли вкладка «Кадр» закрита,
 * а ти рухаєш модель чи прилад в орбіті — кадр з камери видно одразу.
 * Торк — більший / менший, × — сховати (кнопка «Кадр» повертає).
 */
export function PipViewfinder() {
  const tab = useUI((s) => s.mobileTab)
  const view = useScene((s) => s.view)
  const [big, setBig] = useState(false)
  const [hidden, setHidden] = useState(false)
  const img = useRef<HTMLCanvasElement>(null)
  const show = tab !== 'viewfinder' && view !== 'camera'
  useEffect(() => {
    if (!show || hidden) return
    return frameBus.subscribe((f) => {
      const c = img.current
      if (!c) return
      if (c.width !== f.width || c.height !== f.height) {
        c.width = f.width
        c.height = f.height
      }
      c.getContext('2d')!.putImageData(new ImageData(f.pixels as unknown as Uint8ClampedArray<ArrayBuffer>, f.width, f.height), 0, 0)
    })
  }, [show, hidden])
  if (!show) return null
  if (hidden)
    return (
      <button className="chip vf-pip-open" onClick={() => setHidden(false)} title="Показати кадр з камери">
        Кадр
      </button>
    )
  return (
    <div className={'vf-pip' + (big ? ' big' : '')} onClick={() => setBig(!big)} title="Кадр з камери: торкнись, щоб збільшити">
      <span className="vf-img-wrap">
        <canvas ref={img} className="vf-img" />
        <GridOverlay />
      </span>
      <button
        className="vf-pip-x"
        onClick={(e) => {
          e.stopPropagation()
          setHidden(true)
        }}
        aria-label="Сховати кадр"
      >
        ×
      </button>
    </div>
  )
}
