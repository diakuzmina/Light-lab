import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useScene, type Shot } from '../store/scene'
import { useUI } from '../store/ui'
import { Icon, Segmented } from './controls'
import { copyCanvas, loadImage, makeCanvas, shotTitle } from '../lib/export'

async function copyShot(shot: Shot) {
  const ok = await copyCanvas(
    loadImage(shot.url).then((img) => {
      const c = makeCanvas(img.naturalWidth, img.naturalHeight)
      c.getContext('2d')!.drawImage(img, 0, 0)
      return c
    }),
  )
  useUI.getState().say(ok ? 'Кадр скопійовано в буфер обміну' : 'Браузер не дозволив копіювати зображення')
}

function kindTag(s: Shot) {
  return s.label === 'Сцена' ? 'СЦЕНА' : s.label === 'Схема' ? 'СХЕМА' : s.kind === 'shot' ? 'ФОТО' : 'ШВИДКИЙ'
}

export function Gallery() {
  const gallery = useScene((s) => s.gallery)
  const [open, setOpen] = useState<string | null>(null)
  const [pickedRaw, setPicked] = useState<string[]>([])
  // видалені кадри випадають з вибору
  const picked = pickedRaw.filter((id) => gallery.some((g) => g.id === id))
  const [compare, setCompare] = useState<[string, string] | null>(null)
  const setGalleryModal = useUI((s) => s.setGalleryModal)

  useEffect(() => {
    setGalleryModal(Boolean(open || compare))
    return () => setGalleryModal(false)
  }, [open, compare, setGalleryModal])

  const shot = gallery.find((g) => g.id === open)
  const pick = (id: string) =>
    setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-2))

  const cmpA = compare && gallery.find((g) => g.id === compare[0])
  const cmpB = compare && gallery.find((g) => g.id === compare[1])

  return (
    <section className="gallery">
      <div className="gallery-head">
        <div className="label">
          <span className="fr">FR.∞</span> — КАДРИ
        </div>
        <div className="mono" style={{ fontSize: 22, letterSpacing: '0.04em' }}>
          {String(gallery.length).padStart(2, '0')}
          <span style={{ color: 'var(--text-3)', fontSize: 11 }}> кадрів</span>
        </div>
        <button
          className={'btn small' + (picked.length === 2 ? ' primary' : '')}
          disabled={picked.length !== 2}
          onClick={() => picked.length === 2 && setCompare([picked[1], picked[0]])}
          title="Познач два кадри кружечком у куті"
        >
          Порівняти {picked.length ? `${picked.length}/2` : ''}
        </button>
      </div>
      <div className="film">
        {gallery.length === 0 && <div className="film-empty">Тут зʼявляться кадри. Натисни «Зробити кадр» або Space.</div>}
        {gallery.map((g) => (
          <div key={g.id} className={'film-item' + (picked.includes(g.id) ? ' picked' : '')} title={g.meta}>
            <button className="film-open" onClick={() => setOpen(g.id)}>
              <img src={g.url} alt="" />
            </button>
            <span className="num">{shotTitle(g, gallery)}</span>
            {g.kind === 'shot' && <span className="kind">PT</span>}
            <button className="pick" onClick={() => pick(g.id)} title="Обрати для порівняння">
              {picked.includes(g.id) ? picked.indexOf(g.id) + 1 : ''}
            </button>
          </div>
        ))}
      </div>
      {shot && (
        <Lightbox
          shot={shot}
          gallery={gallery}
          onNav={(id) => setOpen(id)}
          onClose={() => setOpen(null)}
          onCompare={(other) => {
            setOpen(null)
            setCompare([other, shot.id])
          }}
        />
      )}
      {cmpA && cmpB && <CompareView a={cmpA} b={cmpB} gallery={gallery} onSwap={() => setCompare([cmpB.id, cmpA.id])} onClose={() => setCompare(null)} />}
    </section>
  )
}

function LabelInput({ shot }: { shot: Shot }) {
  const updateShot = useScene((s) => s.updateShot)
  return (
    <input
      className="text-input label-input"
      value={shot.label ?? ''}
      placeholder="Підпис кадру…"
      maxLength={60}
      onChange={(e) => updateShot(shot.id, { label: e.target.value })}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur()
        e.stopPropagation()
      }}
    />
  )
}

function Lightbox({ shot, gallery, onNav, onClose, onCompare }: { shot: Shot; gallery: Shot[]; onNav: (id: string) => void; onClose: () => void; onCompare: (otherId: string) => void }) {
  const removeShot = useScene((s) => s.removeShot)
  const openExport = useUI((s) => s.openExport)
  const i = gallery.indexOf(shot)
  const older = gallery[i + 1]
  const newer = gallery[i - 1]

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft' && older) onNav(older.id)
      else if (e.key === 'ArrowRight' && newer) onNav(newer.id)
      else if (e.key === 'Delete') {
        removeShot(shot.id)
        onClose()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [shot, older, newer, onNav, onClose, removeShot])

  return createPortal(
    <div className="lightbox" onClick={onClose}>
      <div className="lightbox-bar" onClick={(e) => e.stopPropagation()}>
        <div className="lightbox-title">
          <span className="label">
            <span className="fr">{shotTitle({ ...shot, label: '' }, gallery)}</span> — {kindTag(shot)}
            {shot.width ? ` · ${shot.width}×${shot.height}` : ''}
          </span>
          <LabelInput shot={shot} />
        </div>
        <div className="header-group">
          <button className="btn" onClick={() => copyShot(shot)} title="Копіювати в буфер обміну">
            {Icon.copy} Копіювати
          </button>
          <button className="btn" onClick={() => openExport(shot.id)}>
            {Icon.download} Експорт
          </button>
          <button className="btn" disabled={!older} onClick={() => older && onCompare(older.id)} title="Порівняти з попереднім кадром">
            До / після
          </button>
          <button
            className="btn"
            onClick={() => {
              removeShot(shot.id)
              onClose()
            }}
          >
            {Icon.trash} Видалити
          </button>
          <button className="btn icon" onClick={onClose} title="Закрити (Esc)">
            {Icon.close}
          </button>
        </div>
      </div>
      <div className="lightbox-stage">
        <button className="nav prev" disabled={!older} onClick={(e) => (e.stopPropagation(), older && onNav(older.id))}>
          ‹
        </button>
        <img src={shot.url} alt="" onClick={(e) => e.stopPropagation()} />
        <button className="nav next" disabled={!newer} onClick={(e) => (e.stopPropagation(), newer && onNav(newer.id))}>
          ›
        </button>
      </div>
      <div className="lightbox-meta mono">{shot.meta}</div>
    </div>,
    document.body,
  )
}

function CompareView({ a, b, gallery, onSwap, onClose }: { a: Shot; b: Shot; gallery: Shot[]; onSwap: () => void; onClose: () => void }) {
  const [mode, setMode] = useState<'side' | 'slider'>('side')
  const [split, setSplit] = useState(0.5)
  const stage = useRef<HTMLDivElement>(null)
  const drag = useRef(false)

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  const move = (clientX: number) => {
    const r = stage.current?.querySelector('.cmp-layer')?.getBoundingClientRect()
    if (r) setSplit(Math.min(1, Math.max(0, (clientX - r.left) / r.width)))
  }

  const cap = (s: Shot, tag: string) => (
    <div className="cmp-cap">
      <span className="fr">{tag}</span> {shotTitle({ ...s, label: '' }, gallery)} · {kindTag(s)}
      <LabelInput shot={s} />
      <div className="mono dim">{s.meta}</div>
    </div>
  )

  return createPortal(
    <div className="lightbox compare">
      <div className="lightbox-bar">
        <div className="label">
          <span className="fr">FR.CMP</span> — ПОРІВНЯННЯ
        </div>
        <div className="header-group">
          <Segmented
            value={mode}
            options={[
              { id: 'side', label: 'Поруч' },
              { id: 'slider', label: 'До / після' },
            ]}
            onChange={setMode}
          />
          <button className="btn" onClick={onSwap} title="Поміняти місцями">
            ⇄
          </button>
          <button className="btn icon" onClick={onClose} title="Закрити (Esc)">
            {Icon.close}
          </button>
        </div>
      </div>
      {mode === 'side' ? (
        <div className="cmp-side">
          <figure>
            <img src={a.url} alt="" />
            {cap(a, 'A')}
          </figure>
          <figure>
            <img src={b.url} alt="" />
            {cap(b, 'B')}
          </figure>
        </div>
      ) : (
        <div className="cmp-slider-wrap">
          <div
            className="cmp-slider"
            ref={stage}
            onPointerDown={(e) => {
              drag.current = true
              ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
              move(e.clientX)
            }}
            onPointerMove={(e) => drag.current && move(e.clientX)}
            onPointerUp={() => (drag.current = false)}
          >
            <div className="cmp-layer" style={{ aspectRatio: `${a.width ?? 4} / ${a.height ?? 5}` }}>
              <img src={b.url} alt="" draggable={false} />
              <div className="cmp-top" style={{ clipPath: `inset(0 ${(1 - split) * 100}% 0 0)` }}>
                <img src={a.url} alt="" draggable={false} />
              </div>
              <div className="cmp-handle" style={{ left: `${split * 100}%` }}>
                <span>‹ ›</span>
              </div>
              <span className="cmp-tag left">ДО · {shotTitle(a, gallery)}</span>
              <span className="cmp-tag right">ПІСЛЯ · {shotTitle(b, gallery)}</span>
            </div>
          </div>
          <div className="cmp-metas">
            {cap(a, 'ДО')}
            {cap(b, 'ПІСЛЯ')}
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
