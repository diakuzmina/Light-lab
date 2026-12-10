/**
 * Експорт кадрів: розміри з обрізанням «cover», вотермарка, буфер обміну, мінімальний PDF.
 */

import type { Shot } from '../store/scene'

export const BRAND = 'DINA VISUELLE Light Studio'

export interface ExportSize {
  id: string
  label: string
  w: number
  h: number
}

export const EXPORT_SIZES: ExportSize[] = [
  { id: 'orig', label: 'Оригінал', w: 0, h: 0 },
  { id: 'ig', label: '1080 × 1350 · Instagram', w: 1080, h: 1350 },
  { id: 'fhd', label: '1920 × 1080 · Full HD', w: 1920, h: 1080 },
  { id: '4k', label: '3840 × 2160 · 4K', w: 3840, h: 2160 },
  { id: '6k', label: '6000 × 4000 · 24 Мп', w: 6000, h: 4000 },
]

export type ImageFormat = 'png' | 'jpg'

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = () => rej(new Error('Не вдалося завантажити зображення'))
    img.src = url
  })
}

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

/** Вотермарка: червона крапка + моно-капс, у правому нижньому куті. */
export function drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const s = Math.max(10, Math.min(w, h) * 0.018)
  const pad = s * 1.6
  ctx.save()
  ctx.font = `${s}px 'JetBrains Mono', ui-monospace, monospace`
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'right'
  const text = BRAND.toUpperCase()
  ctx.letterSpacing = `${s * 0.18}px`
  ctx.shadowColor = 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = s * 0.6
  ctx.fillStyle = 'rgba(239,232,218,0.82)'
  ctx.fillText(text, w - pad, h - pad)
  const tw = ctx.measureText(text).width
  ctx.fillStyle = '#e2231a'
  ctx.beginPath()
  ctx.arc(w - pad - tw - s * 0.9, h - pad - s * 0.36, s * 0.32, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** Кадр у потрібному розмірі: масштаб «cover» з центрованим обрізанням. */
export async function renderSized(url: string, size: ExportSize, watermark: boolean) {
  const img = await loadImage(url)
  const w = size.w || img.naturalWidth
  const h = size.h || img.naturalHeight
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d')!
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const dw = img.naturalWidth * k
  const dh = img.naturalHeight * k
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
  if (watermark) drawWatermark(ctx, w, h)
  return c
}

export function canvasBlob(c: HTMLCanvasElement, format: ImageFormat = 'png', quality = 0.94): Promise<Blob> {
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('Не вдалося закодувати зображення'))), format === 'png' ? 'image/png' : 'image/jpeg', quality),
  )
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

export async function downloadCanvas(c: HTMLCanvasElement, name: string, format: ImageFormat) {
  downloadBlob(await canvasBlob(c, format), `${name}.${format}`)
}

/** Копіювання в буфер обміну (PNG). Повертає false, якщо браузер не дозволив. */
export async function copyCanvas(c: HTMLCanvasElement | Promise<HTMLCanvasElement>) {
  try {
    if (!('ClipboardItem' in window) || !navigator.clipboard?.write) return false
    const blob = Promise.resolve(c).then((cv) => canvasBlob(cv, 'png'))
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    return true
  } catch {
    return false
  }
}

export function fileStem(label: string) {
  const base = label
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return `dina-visuelle-${base || 'frame'}`
}

/** Однобічний PDF з одним JPEG на всю сторінку (DCTDecode) — без сторонніх бібліотек. */
export async function canvasToPdf(c: HTMLCanvasElement, pageWidthPt = 842): Promise<Blob> {
  const jpeg = new Uint8Array(await (await canvasBlob(c, 'jpg', 0.92)).arrayBuffer())
  const W = pageWidthPt
  const H = Math.round((pageWidthPt * c.height) / c.width)
  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let len = 0
  const push = (p: string | Uint8Array) => {
    const b = typeof p === 'string' ? enc.encode(p) : p
    parts.push(b)
    len += b.length
  }
  const obj = (n: number, body: string | (() => void)) => {
    offsets[n] = len
    push(`${n} 0 obj\n`)
    if (typeof body === 'string') push(body)
    else body()
    push('\nendobj\n')
  }
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`)
  obj(4, () => {
    push(`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`)
    push(jpeg)
    push('\nendstream')
  })
  const content = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
  obj(6, `<< /Title (${BRAND} - Lighting sheet) /Producer (${BRAND}) >>`)
  const xref = len
  push(`xref\n0 7\n0000000000 65535 f \n`)
  for (let i = 1; i <= 6; i++) push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`)
  push(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return new Blob(parts as BlobPart[], { type: 'application/pdf' })
}

/** «#03 · ключ зліва» — номер кадру за порядком зйомки + підпис. */
export function shotTitle(shot: Shot, gallery: Shot[]) {
  const i = gallery.findIndex((g) => g.id === shot.id)
  const n = gallery.length - i
  return `#${String(n).padStart(2, '0')}${shot.label ? ' · ' + shot.label : ''}`
}
