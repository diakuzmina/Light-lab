import { useEffect, useLayoutEffect, useState } from 'react'
import { useUI, type MobileTab } from '../store/ui'
import { useScene } from '../store/scene'

const SEEN_KEY = 'dina-light-studio/tour-seen'

export function tourSeen() {
  try {
    return !!localStorage.getItem(SEEN_KEY)
  } catch {
    return true
  }
}

type Step = {
  title: string
  text: string
  /** Текст для телефона, якщо відрізняється. */
  mText?: string
  /** CSS-селектор цілі (ПК / телефон). Без цілі — картка по центру. */
  target?: string
  mTarget?: string
  /** Яку вкладку відкрити на телефоні перед кроком. */
  tab?: MobileTab | null
  /** Потрібен вибраний прилад (для інспектора). */
  needLight?: boolean
}

const STEPS: Step[] = [
  {
    title: 'Ласкаво просимо до студії',
    text: 'Тут ти ставиш світло навколо моделі й одразу бачиш результат у кадрі. Пройдімо коротко по головному — це хвилина.',
  },
  {
    title: 'Бібліотека приладів',
    text: 'Клікни прилад, модифікатор, відбивач чи фон — він зʼявиться на сцені й одразу буде вибраний.',
    target: '.library',
    mTarget: '.library',
    tab: 'library',
  },
  {
    title: 'Тягни просто в сцені',
    text: 'Хапай прилад, відбивач чи предмет мишею й тягни по підлозі. Клік — вибрати. ЛКМ по порожньому — обертати камеру, ПКМ — зсунути, колесо — наблизити.',
    mText: 'Тягни прилад чи відбивач пальцем — він їде по підлозі. Тап — вибрати. Одним пальцем по порожньому — обертати, двома — зсунути й наблизити.',
    target: '.viewport-area',
    mTarget: '.viewport-area',
    tab: null,
  },
  {
    title: 'Види й режими',
    text: '«Зверху» — схема як на плані, «З камери» — що бачить фотограф. «По колу» (Alt) — тягнеш прилад навколо моделі на тій самій відстані, «Висота» (Shift) — піднімаєш чи опускаєш.',
    target: '.vp-toolbar',
    mTarget: '.vp-toolbar',
    tab: null,
  },
  {
    title: 'Точні параметри',
    text: 'У параметрах вибраного приладу: відстань, кут навколо моделі, висота, потужність і модифікатор. Кнопка «На обличчя» розверне світло на модель.',
    target: '.pane-inspector',
    mTarget: '.pane-inspector',
    tab: 'inspector',
    needLight: true,
  },
  {
    title: 'Видошукач і експонометр',
    text: 'Тут живий кадр з камери. Увімкни експонометр (M) і клікни по обличчю — побачиш f-число та співвідношення key:fill.',
    target: '.pane-viewfinder',
    mTarget: '.pane-viewfinder',
    tab: 'viewfinder',
  },
  {
    title: 'Пресети й збереження',
    text: '«Пресети» — 15 класичних схем з поясненнями. «Сетапи» і «Зберегти» — твої схеми, «Обладнання» — що є в студії, значок «Поділитись» — посилання на сцену, «Експорт» — кадр, схема світла й lighting sheet.',
    mText: 'У меню ☰ — пресети (15 класичних схем), збережені сетапи, експорт кадру й схеми, мова і цей тур.',
    target: '.header-menu',
    mTarget: '[data-tour="menu"]',
    tab: null,
  },
  {
    title: 'Зроби кадр',
    text: 'Кнопка або Space — і кадр з видошукача миттєво зʼявляється в «Кадрах» внизу. «Точний кадр» поруч рахує як справжнє фото: відбите світло, мʼякі тіні, відблиски. K — знімок самої сцени з приладами. Тур можна повторити кнопкою «?» вгорі.',
    mText: 'Кнопка вгорі — і кадр зʼявляється в «Кадрах». Тур можна повторити в меню ☰ → «Як користуватись».',
    target: '[data-tour="shot"]',
    mTarget: '[data-tour="shot"]',
    tab: null,
  },
]

const PAD = 6
const CH = 250

/** Прямокутник елемента; для display: contents — обʼєднання дітей. */
function rectOf(el: Element | null): DOMRect | null {
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width > 0) return r
  const kids = [...el.children].map((c) => c.getBoundingClientRect()).filter((k) => k.width > 0 && k.height > 0)
  if (!kids.length) return null
  const x0 = Math.min(...kids.map((k) => k.left))
  const y0 = Math.min(...kids.map((k) => k.top))
  const x1 = Math.max(...kids.map((k) => k.right))
  const y1 = Math.max(...kids.map((k) => k.bottom))
  return new DOMRect(x0, y0, x1 - x0, y1 - y0)
}

export function Tour() {
  const open = useUI((s) => s.tourOpen)
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const mobile = window.matchMedia('(max-width: 900px)').matches
  const step = STEPS[i]
  const sel = mobile ? step.mTarget : step.target

  useEffect(() => {
    if (open) setI(0)
  }, [open])

  // Підготувати інтерфейс під крок: вкладка на телефоні, вибраний прилад.
  useEffect(() => {
    if (!open) return
    if (mobile && step.tab !== undefined) useUI.getState().setMobileTab(step.tab)
    if (step.needLight) {
      const s = useScene.getState()
      if (s.selection?.type !== 'light' && s.lights[0]) s.select({ type: 'light', id: s.lights[0].id })
    }
  }, [open, i, mobile, step])

  // Стежити за положенням цілі (верстка може змінитися після перемикання вкладки).
  useLayoutEffect(() => {
    if (!open || !sel) {
      setRect(null)
      return
    }
    let raf = 0
    const tick = () => {
      const r = rectOf(document.querySelector(sel))
      setRect((prev) => {
        if (!r || r.width === 0) return null
        if (prev && prev.x === r.x && prev.y === r.y && prev.width === r.width && prev.height === r.height) return prev
        return r
      })
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [open, sel])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation()
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowRight' || e.key === 'Enter') next()
      else if (e.key === 'ArrowLeft') setI((v) => Math.max(0, v - 1))
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  if (!open) return null

  function finish() {
    try {
      localStorage.setItem(SEEN_KEY, '1')
    } catch {
      /* приватний режим */
    }
    useUI.getState().setTourOpen(false)
    if (mobile) useUI.getState().setMobileTab('viewfinder')
  }
  function next() {
    if (i >= STEPS.length - 1) finish()
    else setI(i + 1)
  }

  const vw = window.innerWidth
  const vh = window.innerHeight
  const CW = Math.min(340, vw - 24)
  // Розмістити картку поруч із ціллю: нижче, вище, праворуч чи ліворуч — де більше місця.
  let card: React.CSSProperties = { left: (vw - CW) / 2, top: vh / 2, transform: 'translateY(-50%)' }
  if (rect) {
    const below = vh - rect.bottom
    const above = rect.top
    const right = vw - rect.right
    const left = rect.left
    const clampX = (x: number) => Math.max(12, Math.min(vw - CW - 12, x))
    if (below >= CH) card = { left: clampX(rect.left + rect.width / 2 - CW / 2), top: rect.bottom + PAD + 12 }
    else if (above >= CH) card = { left: clampX(rect.left + rect.width / 2 - CW / 2), bottom: vh - rect.top + PAD + 12 }
    else if (right >= CW + 24) card = { left: rect.right + PAD + 12, top: Math.max(12, Math.min(vh - CH, rect.top)) }
    else if (left >= CW + 24) card = { left: rect.left - PAD - 12 - CW, top: Math.max(12, Math.min(vh - CH, rect.top)) }
    else card = { left: (vw - CW) / 2, bottom: 16 }
  }

  return (
    <div className="tour" role="dialog" aria-label="Тур по інтерфейсу">
      {rect ? (
        <div
          className="tour-hole"
          style={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
        />
      ) : (
        <div className="tour-dim" />
      )}
      <div className="tour-card" style={{ ...card, width: CW }}>
        <div className="label">
          <span className="fr">{String(i + 1).padStart(2, '0')}</span> / {String(STEPS.length).padStart(2, '0')} — ТУР
        </div>
        <h3 className="tour-title">{step.title}</h3>
        <p className="tour-text">{(mobile && step.mText) || step.text}</p>
        <div className="tour-dots">
          {STEPS.map((_, k) => (
            <span key={k} className={k === i ? 'on' : k < i ? 'done' : ''} />
          ))}
        </div>
        <div className="tour-actions">
          <button className="btn ghost" onClick={finish}>
            Пропустити
          </button>
          <div className="header-spacer" />
          {i > 0 && (
            <button className="btn ghost" onClick={() => setI(i - 1)}>
              Назад
            </button>
          )}
          <button className="btn primary" onClick={next}>
            {i === STEPS.length - 1 ? 'Почати' : 'Далі'}
          </button>
        </div>
      </div>
    </div>
  )
}
