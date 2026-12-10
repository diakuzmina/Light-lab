import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { FIXTURES, MODIFIERS, type Fixture } from '../data/fixtures'
import { PANELS } from '../data/panels'
import { useKit, activeKit, sceneUsage, shortages, type KitItems } from '../store/kit'
import { useScene } from '../store/scene'
import { useUI } from '../store/ui'
import { kitLink, deliverLink } from '../lib/share'
import { saveCurrent } from '../lib/setups'
import { Icon } from './controls'

type Row = { key: string; name: string; meta: string }

const fixMeta = (f: Fixture) => (f.energy ? `${f.energy} Дж` : `${f.watts} Вт`) + (f.category === 'impulse' ? ' · імпульс' : ' · постійне')

const SECTIONS: { id: string; title: string; rows: Row[] }[] = [
  { id: 'f', title: 'Прилади', rows: FIXTURES.map((f) => ({ key: 'f:' + f.id, name: f.name, meta: fixMeta(f) })) },
  {
    id: 'm',
    title: 'Насадки',
    rows: MODIFIERS.filter((m) => m.kind !== 'bare').map((m) => ({ key: 'm:' + m.id, name: m.name, meta: m.w ? `${Math.round(m.w * 100)}${m.h && m.h !== m.w ? '×' + Math.round(m.h * 100) : ''} см` : '' })),
  },
  { id: 'p', title: 'Прапори, відбивачі, рами', rows: PANELS.map((p) => ({ key: 'p:' + p.id, name: p.name, meta: '' })) },
]

const sum = (items: KitItems, prefix: string) => Object.entries(items).reduce((n, [k, v]) => (k.startsWith(prefix) ? n + v : n), 0)

export function KitDialog() {
  const close = () => useUI.getState().setKitOpen(false)
  const say = useUI((s) => s.say)
  const { kits, activeId, onlyMine, setActive, setOnlyMine, addKit, renameKit, removeKit, setQty } = useKit()
  const kit = activeKit({ kits, activeId })
  const lights = useScene((s) => s.lights)
  const panels = useScene((s) => s.panels)
  const usage = useMemo(() => sceneUsage(lights, panels), [lights, panels])
  const missing = kit ? shortages(kit, usage) : []
  const [q, setQ] = useState('')
  const [mineOnly, setMineOnly] = useState(false)

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const fromScene = () => {
    if (!Object.keys(usage).length) return say('У сцені ще немає приладів чи прапорів')
    addKit('Зі сцени: ' + (useScene.getState().setupName || 'сетап'), usage)
    say('Профіль створено з поточної сцени')
  }

  const ql = q.trim().toLowerCase()

  return createPortal(
    <div className="modal-back" onMouseDown={close}>
      <div className="modal kit" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <div className="label">
              <span className="fr">FR.KIT</span> — ОБЛАДНАННЯ
            </div>
            <div className="modal-title">Моє обладнання</div>
          </div>
          <button className="btn icon" onClick={close} title="Закрити (Esc)">
            {Icon.close}
          </button>
        </div>

        <div className="kit-bar">
          <div className="kit-tabs">
            {kits.map((k) => (
              <button key={k.id} className={'chip' + (k.id === activeId ? ' active' : '')} onClick={() => setActive(k.id)}>
                {k.name}
              </button>
            ))}
            <button className="chip" onClick={() => addKit(kits.length ? `Профіль ${kits.length + 1}` : 'Моя студія')}>
              + Новий
            </button>
            <button className="chip" onClick={fromScene} title="Новий профіль рівно з того, що стоїть у сцені">
              + Зі сцени
            </button>
          </div>
          {kit && (
            <div className="kit-row">
              <input className="kit-name" value={kit.name} onChange={(e) => renameKit(kit.id, e.target.value)} onKeyDown={(e) => e.stopPropagation()} aria-label="Назва профілю" />
              <label className="kit-check">
                <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
                Бібліотека: лише моє
              </label>
              <button className="btn" onClick={async () => deliverLink(await kitLink({ name: kit.name, items: kit.items }), kit.name, 'Посилання на профіль скопійовано')} title="Надіслати асистенту чи студії">
                Поділитись
              </button>
              <button
                className="btn ghost"
                onClick={() => {
                  if (window.confirm(`Видалити профіль «${kit.name}»?`)) removeKit(kit.id)
                }}
              >
                Видалити
              </button>
            </div>
          )}
        </div>

        {!kit ? (
          <div className="kit-empty">
            <p>
              Опиши, що реально є у твоїй студії або в студії, яку орендуєш: скільки моноблоків, які софтбокси, відбивачі, прапори. Тоді бібліотека
              покаже лише наявне, а сцена попередить, якщо для схеми чогось бракує.
            </p>
            <div className="kit-empty-actions">
              <button className="btn primary" onClick={() => addKit('Моя студія')}>
                Створити профіль
              </button>
              <button className="btn" onClick={fromScene}>
                Зі сцени
              </button>
            </div>
          </div>
        ) : (
          <div className="kit-body">
            <div className="kit-side">
              <div className="kit-sum">
                <div>
                  <b>{sum(kit.items, 'f:')}</b> прил.
                </div>
                <div>
                  <b>{sum(kit.items, 'm:')}</b> насад.
                </div>
                <div>
                  <b>{sum(kit.items, 'p:')}</b> прап./відб.
                </div>
              </div>
              <div className="label">Поточна сцена</div>
              {!Object.keys(usage).length ? (
                <p className="note">Сцена порожня.</p>
              ) : missing.length ? (
                <ul className="kit-missing">
                  {missing.map((m) => (
                    <li key={m.key}>
                      <span>{m.name}</span>
                      <span className="mono">
                        {m.have}/{m.need}
                      </span>
                      <button className="btn ghost tiny" onClick={() => setQty(kit.id, m.key, m.need)} title="Додати в профіль">
                        +
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="note ok">Усе для цієї схеми є ✓</p>
              )}
              <input className="search" placeholder="Пошук…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
              <label className="kit-check">
                <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
                Показати лише наявне
              </label>
            </div>
            <div className="kit-list">
              {SECTIONS.map((sec) => {
                const rows = sec.rows.filter((r) => (!ql || r.name.toLowerCase().includes(ql)) && (!mineOnly || kit.items[r.key]))
                if (!rows.length) return null
                return (
                  <section key={sec.id}>
                    <div className="lib-group label">{sec.title}</div>
                    {rows.map((r) => {
                      const n = kit.items[r.key] ?? 0
                      const need = usage[r.key] ?? 0
                      return (
                        <div key={r.key} className={'kit-item' + (n ? ' has' : '') + (need > n ? ' short' : '')}>
                          <span className="kit-item-name">
                            {r.name}
                            {r.meta && <span className="mono"> · {r.meta}</span>}
                            {need > 0 && <span className="kit-need"> у сцені: {need}</span>}
                          </span>
                          <span className="stepper">
                            <button onClick={() => setQty(kit.id, r.key, n - 1)} disabled={!n} aria-label="Менше">
                              −
                            </button>
                            <span className="mono">{n}</span>
                            <button onClick={() => setQty(kit.id, r.key, n + 1)} aria-label="Більше">
                              +
                            </button>
                          </span>
                        </div>
                      )
                    })}
                  </section>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

/** Підтвердження сетапу, що прийшов за посиланням. */
export function IncomingDialog() {
  const doc = useUI((s) => s.incoming)
  const kit = useKit((s) => activeKit(s))
  if (!doc) return null
  const usage = sceneUsage((doc.lights ?? []) as { fixtureId: string; modifierId: string }[], doc.panels ?? [])
  const missing = kit ? shortages(kit, usage) : []
  const close = () => useUI.getState().setIncoming(null)
  const open = async () => {
    const st = useScene.getState()
    if (st.lights.length || st.panels.length) await saveCurrent()
    st.loadSetup(doc)
    close()
    const glb = (doc.models ?? []).some((m) => m.kind === 'glb')
    useUI.getState().say(glb ? 'Сетап відкрито. Моделі .glb треба завантажити заново' : `Відкрито «${doc.setupName}»`)
  }
  return createPortal(
    <div className="modal-back" onMouseDown={close}>
      <div className="modal incoming" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <div className="label">
              <span className="fr">FR.LINK</span> — СЕТАП ЗА ПОСИЛАННЯМ
            </div>
            <div className="modal-title">{doc.setupName || 'Сетап'}</div>
          </div>
          <button className="btn icon" onClick={close} title="Закрити (Esc)">
            {Icon.close}
          </button>
        </div>
        <div className="incoming-body">
          <p className="mono">
            {(doc.lights ?? []).length} прил. · {(doc.panels ?? []).length} прапорів/відбивачів · {(doc.models ?? []).length} мод.
          </p>
          {kit &&
            (missing.length ? (
              <>
                <div className="label">Бракує в «{kit.name}»</div>
                <ul className="kit-missing">
                  {missing.map((m) => (
                    <li key={m.key}>
                      <span>{m.name}</span>
                      <span className="mono">
                        {m.have}/{m.need}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="note ok">Усе обладнання є в «{kit.name}» ✓</p>
            ))}
          <p className="note">Твоя поточна сцена збережеться в «Сетапах», тож її можна буде повернути.</p>
          <div className="incoming-actions">
            <button className="btn primary" onClick={open} autoFocus>
              Відкрити сетап
            </button>
            <button className="btn ghost" onClick={close}>
              Скасувати
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
