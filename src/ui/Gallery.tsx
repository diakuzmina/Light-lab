import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useScene } from '../store/scene'
import { Icon } from './controls'

export function Gallery() {
  const gallery = useScene((s) => s.gallery)
  const removeShot = useScene((s) => s.removeShot)
  const [open, setOpen] = useState<string | null>(null)
  const shot = gallery.find((g) => g.id === open)
  const idx = (id: string) => gallery.length - gallery.findIndex((g) => g.id === id)

  return (
    <section className="gallery">
      <div className="gallery-head">
        <div className="label">
          <span className="fr">FR.∞</span> — ПЛІВКА
        </div>
        <div className="mono" style={{ fontSize: 22, letterSpacing: '0.04em' }}>
          {String(gallery.length).padStart(2, '0')}
          <span style={{ color: 'var(--text-3)', fontSize: 11 }}> кадрів</span>
        </div>
      </div>
      <div className="film">
        {gallery.length === 0 && <div className="film-empty">Тут зʼявляться кадри. Натисни «Зробити кадр» або Space.</div>}
        {gallery.map((g) => (
          <button key={g.id} className="film-item" onClick={() => setOpen(g.id)} title={g.meta}>
            <img src={g.url} alt="" />
            <span className="num">#{String(idx(g.id)).padStart(2, '0')}</span>
          </button>
        ))}
      </div>
      {shot &&
        createPortal(
          <div className="lightbox" onClick={() => setOpen(null)}>
            <div className="lightbox-bar" onClick={(e) => e.stopPropagation()}>
              <div className="label">
                <span className="fr">#{String(idx(shot.id)).padStart(2, '0')}</span> — {shot.meta}
              </div>
              <div className="header-group">
                <a className="btn" href={shot.url} download={`dina-visuelle-light-studio-${idx(shot.id)}.jpg`}>
                  {Icon.download} JPG
                </a>
                <button
                  className="btn"
                  onClick={() => {
                    removeShot(shot.id)
                    setOpen(null)
                  }}
                >
                  {Icon.trash} Видалити
                </button>
                <button className="btn icon" onClick={() => setOpen(null)}>
                  {Icon.close}
                </button>
              </div>
            </div>
            <img src={shot.url} alt="" onClick={(e) => e.stopPropagation()} />
            <div className="note" style={{ textAlign: 'center' }}>
              Live-кадр (растр). Фотореальний path tracing, порівняння й експорт у різних розмірах — Етап 5.
            </div>
          </div>,
          document.body,
        )}
    </section>
  )
}
