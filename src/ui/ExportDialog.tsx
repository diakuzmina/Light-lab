import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { snapshotSetup, useScene } from '../store/scene'
import { useUI, type ExportTab } from '../store/ui'
import { Icon, Segmented, Toggle } from './controls'
import { EXPORT_SIZES, canvasToPdf, copyCanvas, downloadBlob, downloadCanvas, fileStem, renderSized, shotTitle, type ImageFormat } from '../lib/export'
import { renderDiagram } from '../lib/diagram'
import { renderSheet } from '../lib/sheet'

const TABS: { id: ExportTab; label: string }[] = [
  { id: 'frame', label: 'Кадр' },
  { id: 'diagram', label: 'Схема' },
  { id: 'sheet', label: 'Lighting sheet' },
]

export function ExportDialog() {
  const gallery = useScene((s) => s.gallery)
  const { exportShotId, exportTab, closeExport, say } = useUI()
  const [tab, setTab] = useState<ExportTab>(exportTab)
  const [shotId, setShotId] = useState<string | null>(exportShotId ?? gallery[0]?.id ?? null)
  const [sizeId, setSizeId] = useState('orig')
  const [format, setFormat] = useState<ImageFormat>('jpg')
  const [watermark, setWatermark] = useState(true)
  const [source, setSource] = useState<'shot' | 'scene'>('shot')
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const shot = gallery.find((g) => g.id === shotId) ?? null
  const size = EXPORT_SIZES.find((s) => s.id === sizeId)!

  // сетап для схеми/аркуша: збережений з кадром або поточна сцена
  const setup = useMemo(() => (source === 'shot' && shot?.setup ? shot.setup : snapshotSetup()), [source, shot])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeExport()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [closeExport])

  // превʼю
  useEffect(() => {
    let alive = true
    setPreview(null)
    const run = async () => {
      let c: HTMLCanvasElement | null = null
      if (tab === 'frame') {
        if (!shot) return
        c = await renderSized(shot.url, size.w ? { ...size, w: size.w / 4, h: size.h / 4 } : size, watermark)
      } else if (tab === 'diagram') c = renderDiagram(setup, 1200, 1000)
      else c = await renderSheet(setup, shot)
      if (alive && c) setPreview(c.toDataURL('image/jpeg', 0.85))
    }
    const t = window.setTimeout(run, 30)
    return () => {
      alive = false
      window.clearTimeout(t)
    }
  }, [tab, shot, size, watermark, setup])

  const stem = shot ? fileStem(`${setup.setupName}-${shotTitle(shot, gallery)}`) : fileStem(setup.setupName)

  const build = async (): Promise<HTMLCanvasElement | null> => {
    if (tab === 'frame') return shot ? renderSized(shot.url, size, watermark) : null
    if (tab === 'diagram') return renderDiagram(setup)
    return renderSheet(setup, shot)
  }

  const act = async (what: 'download' | 'copy' | 'pdf') => {
    setBusy(true)
    try {
      if (what === 'copy') {
        const ok = await copyCanvas(build() as Promise<HTMLCanvasElement>)
        say(ok ? 'Скопійовано в буфер обміну' : 'Браузер не дозволив копіювати зображення')
        return
      }
      const c = await build()
      if (!c) return
      if (what === 'pdf') {
        downloadBlob(await canvasToPdf(c), `${stem}-lighting-sheet.pdf`)
        say('PDF збережено')
      } else {
        const suffix = tab === 'frame' ? (size.w ? `-${size.w}x${size.h}` : '') : tab === 'diagram' ? '-schema' : '-lighting-sheet'
        await downloadCanvas(c, stem + suffix, tab === 'frame' ? format : 'png')
        say('Файл збережено')
      }
    } catch (err) {
      say(err instanceof Error ? err.message : 'Не вдалося експортувати')
    } finally {
      setBusy(false)
    }
  }

  const needsShot = tab === 'frame' && !shot

  return createPortal(
    <div className="modal-back" onMouseDown={closeExport}>
      <div className="modal export" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <div className="label">
              <span className="fr">FR.EX</span> — ЕКСПОРТ
            </div>
            <div className="modal-title">Кадр, схема, lighting sheet</div>
          </div>
          <button className="btn icon" onClick={closeExport} title="Закрити (Esc)">
            {Icon.close}
          </button>
        </div>
        <div className="export-body">
          <div className="export-preview">
            {needsShot ? (
              <div className="export-empty">Галерея порожня. Зроби кадр (Space), щоб експортувати його.</div>
            ) : preview ? (
              <img src={preview} alt="" />
            ) : (
              <div className="export-empty">Готую превʼю…</div>
            )}
          </div>
          <div className="export-side">
            <Segmented value={tab} options={TABS} onChange={setTab} full />
            {gallery.length > 0 && (
              <div className="field-block">
                <div className="label">Кадр</div>
                <div className="export-strip">
                  {gallery.map((g) => (
                    <button key={g.id} className={'film-item' + (g.id === shotId ? ' active' : '')} onClick={() => setShotId(g.id)} title={g.meta}>
                      <img src={g.url} alt="" />
                      <span className="num">{shotTitle(g, gallery)}</span>
                    </button>
                  ))}
                  {tab === 'sheet' && (
                    <button className={'film-item none' + (shotId === null ? ' active' : '')} onClick={() => setShotId(null)}>
                      без кадру
                    </button>
                  )}
                </div>
              </div>
            )}
            {tab === 'frame' && (
              <>
                <div className="field-block">
                  <div className="label">Розмір</div>
                  <div className="size-list">
                    {EXPORT_SIZES.map((s) => (
                      <button key={s.id} className={'size-item' + (s.id === sizeId ? ' active' : '')} onClick={() => setSizeId(s.id)}>
                        <span>{s.label}</span>
                        {s.id === 'orig' && shot?.width && <span className="dim">{`${shot.width} × ${shot.height}`}</span>}
                      </button>
                    ))}
                  </div>
                  <p className="note">Інший формат кадру обрізається по центру (cover). Для чистих 4K/6K знімай у Shot з довшою стороною 4000–6000 px.</p>
                </div>
                <div className="field-block">
                  <div className="label">Формат</div>
                  <Segmented value={format} options={[{ id: 'jpg', label: 'JPG' }, { id: 'png', label: 'PNG' }]} onChange={setFormat} full />
                </div>
                <Toggle label="Вотермарка «DINA VISUELLE Light Studio»" checked={watermark} onChange={setWatermark} />
              </>
            )}
            {tab !== 'frame' && (
              <div className="field-block">
                <div className="label">Сетап</div>
                <Segmented
                  value={source}
                  options={[
                    { id: 'shot', label: 'На момент кадру', disabled: !shot?.setup },
                    { id: 'scene', label: 'Поточна сцена' },
                  ]}
                  onChange={setSource}
                  full
                />
                <p className="note">
                  {tab === 'diagram'
                    ? 'Вид зверху: прилади з насадками в масштабі, потужність, відстань до обличчя моделі й висота, камера з кутом огляду.'
                    : 'Аркуш: кадр, схема, таблиця обладнання й налаштування камери. PNG для месенджерів, PDF для друку.'}
                </p>
              </div>
            )}
            <div className="export-actions">
              <button className="btn primary" disabled={busy || needsShot} onClick={() => act('download')}>
                {Icon.download} {tab === 'frame' ? format.toUpperCase() : 'PNG'}
              </button>
              {tab === 'sheet' && (
                <button className="btn" disabled={busy} onClick={() => act('pdf')}>
                  {Icon.download} PDF
                </button>
              )}
              <button className="btn" disabled={busy || needsShot} onClick={() => act('copy')} title="Копіювати в буфер обміну (PNG)">
                {Icon.copy} Копіювати
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
