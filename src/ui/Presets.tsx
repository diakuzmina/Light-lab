import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PRESETS, getPreset, type Preset } from '../data/presets'
import { snapshotSetup, useScene, type SetupSnapshot } from '../store/scene'
import { useUI } from '../store/ui'
import { useTools } from '../store/tools'
import { drawDiagram } from '../lib/diagram'
import { autoExposure } from '../lib/meter'
import { ISOS, LENSES, lensApertures } from '../data/camera'
import { rig } from '../three/editorObjects'
import { Icon } from './controls'

/** Мініатюра-схема пресету, побудованого для поточної моделі й камери. */
function presetThumb(p: Preset, base: SetupSnapshot) {
  const r = p.build({ model: base.models.find((m) => m.visible) ?? base.models[0], camera: base.camera })
  const setup: SetupSnapshot = {
    ...base,
    lights: r.lights,
    panels: r.panels,
    props: [],
    studio: { ...base.studio, ...r.studio },
  }
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 440
  drawDiagram(c.getContext('2d')!, { x: 0, y: 0, w: 640, h: 440 }, setup, { compact: true })
  return c.toDataURL('image/jpeg', 0.82)
}

/** Застосувати пресет і підібрати експозицію за експонометром. */
export function applyPreset(id: string) {
  const st = useScene.getState()
  st.applyPreset(id)
  const p = getPreset(id)
  if (p?.autoExpose === false) return
  autoExposeSoon()
}

/** Підібрати експозицію за експонометром, щойно three.js оновить сцену. */
export function autoExposeSoon() {
  // дати сцені оновитись (нові прилади в three.js), тоді виміряти
  let tries = 0
  const run = () => {
    const scene = rig.r3f?.scene
    if (!scene && tries++ < 20) return void setTimeout(run, 100)
    if (!scene) return
    const s = useScene.getState()
    const lens = LENSES.find((l) => l.id === s.camera.lensId)
    const ap = lensApertures(lens, s.camera.focal).filter((a) => a <= 22)
    const res = autoExposure(scene, s, ap, ISOS, ap[0] ?? 1.4)
    if (res) s.updateCamera(res)
  }
  setTimeout(run, 350)
}

export function PresetsDialog() {
  const close = useUI((s) => s.closePresets)
  const lang = useTools((s) => s.lang)
  const [hover, setHover] = useState<string | null>(null)
  // на сенсорному екрані наведення немає: перший тап показує пояснення, другий — застосовує
  const touch = useMemo(() => window.matchMedia('(hover: none)').matches, [])
  const before = useRef<string | null>(null)
  const apply = (id: string) => {
    const p = PRESETS.find((x) => x.id === id)!
    applyPreset(id)
    useUI.getState().say(`Пресет «${p.name[lang]}»`)
    close()
  }
  const thumbs = useMemo(() => {
    const base = snapshotSetup()
    return Object.fromEntries(PRESETS.map((p) => [p.id, presetThumb(p, base)]))
  }, [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [close])

  const active = PRESETS.find((p) => p.id === hover)

  return createPortal(
    <div className="modal-back" onMouseDown={close}>
      <div className="modal presets" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <div className="label">
              <span className="fr">FR.PR</span> — ПРЕСЕТИ СВІТЛА
            </div>
            <div className="modal-title">Схеми одним кліком</div>
          </div>
          <div className="header-group">
            <span className="note" style={{ maxWidth: 360, textAlign: 'right' }}>
              Прилади, прапори й відбивачі замінюються, модель і камера лишаються. Експозиція підбирається за експонометром. Ctrl+Z — повернути.
            </span>
            <button className="btn icon" onClick={close} title="Закрити (Esc)">
              {Icon.close}
            </button>
          </div>
        </div>
        <div className="preset-grid">
          {PRESETS.map((p, i) => (
            <button
              key={p.id}
              className={'preset-card' + (hover === p.id ? ' hover' : '')}
              onMouseEnter={() => setHover(p.id)}
              onFocus={() => setHover(p.id)}
              onPointerDown={() => (before.current = hover)}
              onClick={() => {
                if (touch && before.current !== p.id) return setHover(p.id)
                apply(p.id)
              }}
            >
              <img src={thumbs[p.id]} alt="" />
              <span className="preset-num mono">{String(i + 1).padStart(2, '0')}</span>
              <span className="preset-name">{p.name[lang]}</span>
              <span className="preset-tag mono">{p.tag[lang]}</span>
            </button>
          ))}
        </div>
        <div className="preset-desc">
          {active ? (
            <>
              <span className="label">
                <span className="fr">{active.name[lang]}</span>
              </span>
              <p>{active.desc[lang]}</p>
              {touch && (
                <button className="btn primary" onClick={() => apply(active.id)}>
                  Застосувати
                </button>
              )}
            </>
          ) : (
            <p className="dim">{touch ? 'Торкнися схеми, щоб прочитати пояснення; ще раз — застосувати.' : 'Наведи на схему, щоб прочитати, як вона працює.'}</p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
