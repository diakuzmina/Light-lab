/**
 * Lighting sheet: кадр + схема зверху + список обладнання + налаштування камери на одному аркуші.
 */
import type { SetupSnapshot, Shot } from '../store/scene'
import { getFixture } from '../data/fixtures'
import { getPanel, SURFACES } from '../data/panels'
import { BODY_PRESETS } from '../data/camera'
import { drawDiagram, MONO, SERIF, SANS, cameraLines, colorText, lightName, lightDistance, modifierText, powerText } from './diagram'
import { getLang } from '../i18n/translate'
import { loadImage, makeCanvas, BRAND } from './export'

const C = {
  bg: '#05070b',
  panel: '#0b0e14',
  text: '#efe8da',
  text2: 'rgba(239,232,218,0.62)',
  text3: 'rgba(239,232,218,0.36)',
  line: 'rgba(239,232,218,0.12)',
  accent: '#e2231a',
}

const f1 = (n: number) => n.toFixed(1).replace('.', ',')
const pad2 = (n: number) => String(n).padStart(2, '0')

export async function renderSheet(setup: SetupSnapshot, shot: Shot | null) {
  const W = 3300
  const M = 110 // поля
  const u = W / 190
  const lights = setup.lights.filter((l) => l.visible)
  const panels = setup.panels.filter((p) => p.visible)
  const rowH = u * 4.6
  const tableH = u * 8 + rowH * (lights.length + 1) + (panels.length ? u * 7 + rowH * Math.ceil(panels.length / 2) : 0)
  const heroH = 1500
  const H = Math.round(M + u * 16 + heroH + u * 6 + Math.max(tableH, u * 46) + u * 14 + M * 0.6)
  const c = makeCanvas(W, H)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, W, H)

  const text = (t: string, x: number, y: number, size: number, opts: { c?: string; font?: string; align?: CanvasTextAlign; ls?: number; base?: CanvasTextBaseline } = {}) => {
    ctx.font = `${size}px ${opts.font ?? MONO}`
    ctx.letterSpacing = `${opts.ls ?? size * 0.12}px`
    ctx.fillStyle = opts.c ?? C.text2
    ctx.textAlign = opts.align ?? 'left'
    ctx.textBaseline = opts.base ?? 'top'
    ctx.fillText(t, x, y)
  }
  const hline = (y: number, x0 = M, x1 = W - M, col = C.line) => {
    ctx.strokeStyle = col
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x0, y)
    ctx.lineTo(x1, y)
    ctx.stroke()
  }

  // ── шапка
  const date = new Date(shot?.createdAt ?? Date.now())
  text('LIGHTING SHEET', M, M, u * 1.7, { c: C.accent, ls: u * 0.5 })
  ctx.font = `italic ${u * 7}px ${SERIF}`
  ctx.letterSpacing = '0px'
  ctx.fillStyle = C.text
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(setup.setupName || 'Без назви', M, M + u * 3)
  text(BRAND.toUpperCase(), W - M, M, u * 1.5, { c: C.text3, align: 'right', ls: u * 0.4 })
  text(date.toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'uk-UA', { day: '2-digit', month: 'long', year: 'numeric' }), W - M, M + u * 3.4, u * 1.5, { c: C.text2, align: 'right' })
  if (shot) {
    const tag = shot.kind === 'shot' ? `PATH TRACING · ${shot.samples ?? '—'} SPP` : 'LIVE (РАСТР)'
    text(`${shot.label ? shot.label.toUpperCase() + ' · ' : ''}${tag}${shot.width ? ` · ${shot.width}×${shot.height}` : ''}`, W - M, M + u * 6.2, u * 1.35, { c: C.text3, align: 'right' })
  }
  const heroY = M + u * 16
  hline(heroY - u * 3)

  // ── кадр + схема
  const gap = u * 5
  let frameW = 0
  if (shot) {
    const img = await loadImage(shot.url)
    const k = Math.min((W - 2 * M) * 0.5 / img.naturalWidth, heroH / img.naturalHeight)
    frameW = img.naturalWidth * k
    const fh = img.naturalHeight * k
    ctx.drawImage(img, M, heroY + (heroH - fh) / 2, frameW, fh)
    ctx.strokeStyle = C.line
    ctx.lineWidth = 2
    ctx.strokeRect(M, heroY + (heroH - fh) / 2, frameW, fh)
  }
  const dx = shot ? M + frameW + gap : M
  ctx.fillStyle = C.panel
  ctx.fillRect(dx, heroY, W - M - dx, heroH)
  drawDiagram(ctx, { x: dx, y: heroY, w: W - M - dx, h: heroH }, setup, { legend: true })
  text('СХЕМА · ВИД ЗВЕРХУ', dx + u * 2, heroY + u * 2, u * 1.3, { c: C.text3, ls: u * 0.3 })

  // ── таблиця обладнання
  let y = heroY + heroH + u * 6
  const colsX = [0, 0.04, 0.2, 0.42, 0.55, 0.72, 0.8, 0.88].map((k) => M + k * (W - 2 * M) * 0.72)
  const tableR = M + (W - 2 * M) * 0.72
  text('FR.01 — ОБЛАДНАННЯ', M, y, u * 1.45, { c: C.accent, ls: u * 0.3 })
  y += u * 4
  const heads = ['№', 'ПРИЛАД', 'НАСАДКА', 'ПОТУЖНІСТЬ', 'КОЛІР / ФІЛЬТРИ', 'ДИСТ.', 'ВИСОТА', 'ГРУПА']
  heads.forEach((h, i) => text(h, colsX[i], y, u * 1.15, { c: C.text3, ls: u * 0.2 }))
  y += u * 2.6
  hline(y, M, tableR)
  const clip = (s: string, w: number, size: number) => {
    ctx.font = `${size}px ${MONO}`
    if (ctx.measureText(s).width <= w) return s
    let t = s
    while (t.length > 2 && ctx.measureText(t + '…').width > w) t = t.slice(0, -1)
    return t + '…'
  }
  lights.forEach((l) => {
    const n = setup.lights.indexOf(l) + 1
    const fx = getFixture(l.fixtureId)
    const yy = y + u * 1.2
    const on = l.enabled
    const sz = u * 1.35
    ctx.fillStyle = on ? C.accent : '#3a3d44'
    ctx.beginPath()
    ctx.arc(colsX[0] + u * 1.1, yy + sz * 0.5, u * 1.15, 0, Math.PI * 2)
    ctx.fill()
    text(pad2(n), colsX[0] + u * 1.1, yy + sz * 0.5, u * 1.1, { c: '#fff', align: 'center', base: 'middle', ls: 0 })
    const cells = [
      `${lightName(l)} — ${fx.name}`,
      modifierText(l),
      on ? powerText(l) : 'вимкнено',
      colorText(l),
      `${f1(lightDistance(setup, l))} м`,
      `${f1(l.position[1])} м`,
      `${l.group} · к${l.channel}`,
    ]
    cells.forEach((t, i) => {
      const w = (colsX[i + 2] ?? tableR) - colsX[i + 1] - u * 1.2
      text(clip(t, w, sz), colsX[i + 1], yy, sz, { c: i === 0 ? C.text : C.text2, ls: sz * 0.04 })
    })
    y += rowH
    hline(y, M, tableR)
  })
  if (!lights.length) {
    text('Приладів немає', colsX[1], y + u * 1.2, u * 1.35, { c: C.text3 })
    y += rowH
  }
  if (panels.length) {
    y += u * 3
    text('FR.02 — ПРАПОРИ, ВІДБИВАЧІ, ДИФУЗІЯ', M, y, u * 1.45, { c: C.accent, ls: u * 0.3 })
    y += u * 4
    const half = (tableR - M) / 2
    panels.forEach((p, i) => {
      const def = getPanel(p.typeId)
      const x = M + (i % 2) * half
      const yy = y + Math.floor(i / 2) * rowH
      text(clip(`${def.name} · ${SURFACES[p.surface].name} · h ${f1(p.position[1])} м`, half - u * 2, u * 1.35), x, yy, u * 1.35, { c: C.text2, ls: u * 0.05 })
    })
    y += Math.ceil(panels.length / 2) * rowH
  }

  // ── камера (права колонка)
  const cx = tableR + u * 6
  let cy = heroY + heroH + u * 6
  ctx.fillStyle = C.panel
  ctx.fillRect(cx - u * 2.5, cy - u * 2, W - M - cx + u * 2.5, u * 46)
  text('FR.03 — КАМЕРА', cx, cy, u * 1.45, { c: C.accent, ls: u * 0.3 })
  cy += u * 4.5
  const cl = cameraLines(setup)
  const body = BODY_PRESETS.find((b) => b.id === setup.camera.bodyId)
  const rows: [string, string][] = [
    ['КОРПУС', body?.name ?? setup.camera.bodyId],
    ['ОБʼЄКТИВ', cl.lens],
    ['ФОКУСНА', cl.focal],
    ['ЕКСПОЗИЦІЯ', cl.exposure],
    ['БАЛАНС БІЛОГО', cl.wb],
    ['ФОРМАТ', cl.aspect],
    ['ВИСОТА КАМЕРИ', cl.height],
    ['ДО МОДЕЛІ', cl.dist],
  ]
  for (const [k, v] of rows) {
    text(k, cx, cy, u * 1.1, { c: C.text3, ls: u * 0.2 })
    text(clip(v, W - M - cx, u * 1.8), cx, cy + u * 1.8, u * 1.8, { c: C.text, font: SANS, ls: 0 })
    cy += u * 5
  }

  // ── підвал
  const fy = H - M * 0.6 - u * 4
  hline(fy)
  text(`${BRAND.toUpperCase()} · СИМУЛЯЦІЯ СТУДІЙНОГО СВІТЛА`, M, fy + u * 1.6, u * 1.2, { c: C.text3, ls: u * 0.3 })
  ctx.fillStyle = C.accent
  ctx.beginPath()
  ctx.arc(W - M - u * 0.6, fy + u * 2.2, u * 0.6, 0, Math.PI * 2)
  ctx.fill()
  return c
}
