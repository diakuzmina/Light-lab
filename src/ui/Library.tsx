import { useState, type ReactNode } from 'react'
import { useScene, CYC_COLORS, type FloorType } from '../store/scene'

type Item = {
  id: string
  name: string
  meta: string
  icon: ReactNode
  drag?: string
  action?: () => void
  stage?: number
}

const svg = (d: ReactNode) => <svg viewBox="0 0 40 40">{d}</svg>

const ICONS = {
  softbox: svg(
    <>
      <path d="M8 8h24v24H8z" />
      <path d="M8 8l8 8h8l8-8M8 32l8-8h8l8 8M16 16v8M24 16v8" />
    </>,
  ),
  mono: svg(
    <>
      <rect x="10" y="14" width="18" height="12" />
      <path d="M28 16l6-3v14l-6-3" />
    </>,
  ),
  tube: svg(<rect x="17" y="5" width="6" height="30" rx="3" />),
  panel: svg(
    <>
      <rect x="7" y="10" width="26" height="20" />
      <path d="M7 15h26M7 20h26M7 25h26" />
    </>,
  ),
  fresnel: svg(
    <>
      <circle cx="20" cy="20" r="11" />
      <circle cx="20" cy="20" r="7" />
      <circle cx="20" cy="20" r="3" />
    </>,
  ),
  ring: svg(
    <>
      <circle cx="20" cy="20" r="12" />
      <circle cx="20" cy="20" r="7" />
    </>,
  ),
  female: svg(
    <>
      <circle cx="20" cy="8" r="3.5" />
      <path d="M15 14h10l2 9-4 1v12M17 24v12M15 14l-2 9 4 1" />
    </>,
  ),
  male: svg(
    <>
      <circle cx="20" cy="8" r="3.5" />
      <path d="M14 14h12l1 11h-3v11M16 25v11M14 14l-1 11h3" />
    </>,
  ),
  cyc: svg(<path d="M5 32h18a12 12 0 0 0 12-12V6" />),
  cycU: svg(<path d="M5 6v14a12 12 0 0 0 12 12h6a12 12 0 0 0 12-12V6" />),
  floor: svg(<path d="M4 30l10-12h22L26 30z" />),
  generic: svg(<rect x="10" y="10" width="20" height="20" />),
}

function useItems(tab: string): Item[] {
  const st = useScene()
  const setFloor = (f: FloorType) => () => st.updateStudio({ floor: f })
  switch (tab) {
    case 'light':
      return [
        { id: 'softbox', name: 'COB 300 + софтбокс 90×90', meta: 'LED · 5600K · Bowens', icon: ICONS.softbox, drag: 'softbox', action: () => st.addLight() },
        { id: 'mono', name: 'Моноблок 200–1200 Дж', meta: 'Імпульс', icon: ICONS.mono, stage: 2 },
        { id: 'pack', name: 'Генератор + голова', meta: 'Імпульс', icon: ICONS.mono, stage: 2 },
        { id: 'speed', name: 'Спалах-спідлайт', meta: 'Імпульс', icon: ICONS.mono, stage: 2 },
        { id: 'cob', name: 'LED COB 60 / 300 / 600 Вт', meta: 'Постійне', icon: ICONS.mono, stage: 2 },
        { id: 'panel', name: 'LED-панель бі-колор', meta: 'Постійне', icon: ICONS.panel, stage: 2 },
        { id: 'tube', name: 'RGB-трубка 60 / 120 см', meta: 'Постійне · RGB', icon: ICONS.tube, stage: 2 },
        { id: 'fresnel', name: 'Френель 3200K / LED', meta: 'Постійне', icon: ICONS.fresnel, stage: 2 },
        { id: 'ring', name: 'Кільцева лампа / спалах', meta: 'Постійне / імпульс', icon: ICONS.ring, stage: 2 },
      ]
    case 'model':
      return [
        { id: 'mf', name: 'Манекен жіночий', meta: '1.70 м · нейтральний сірий', icon: ICONS.female, drag: 'mannequin-f', action: () => st.addModel('female') },
        { id: 'mm', name: 'Манекен чоловічий', meta: '1.82 м · нейтральний сірий', icon: ICONS.male, drag: 'mannequin-m', action: () => st.addModel('male') },
        { id: 'glb', name: 'Своя модель .glb', meta: 'Завантаження', icon: ICONS.generic, stage: 4 },
      ]
    case 'background':
      return [
        { id: 'cycL', name: 'Циклорама L', meta: 'Задня стіна + коуш', icon: ICONS.cyc, action: () => st.updateStudio({ cycShape: 'L' }) },
        { id: 'cycU', name: 'Циклорама U', meta: 'З бічними стінами', icon: ICONS.cycU, action: () => st.updateStudio({ cycShape: 'U' }) },
        ...CYC_COLORS.map((c) => ({
          id: 'c' + c.id,
          name: `Колір цикло: ${c.name}`,
          meta: c.hex.toUpperCase(),
          icon: (
            <svg viewBox="0 0 40 40">
              <rect x="8" y="8" width="24" height="24" style={{ fill: c.hex, stroke: 'rgba(239,232,218,.4)' }} />
            </svg>
          ),
          action: () => st.updateStudio({ cycColor: c.hex }),
        })),
        { id: 'fc', name: 'Підлога: біла цикло', meta: 'Безшовна', icon: ICONS.floor, action: setFloor('cyclo') },
        { id: 'fb', name: 'Підлога: бетон', meta: 'Матова', icon: ICONS.floor, action: setFloor('concrete') },
        { id: 'fw', name: 'Підлога: дерево', meta: 'Дошка', icon: ICONS.floor, action: setFloor('wood') },
        { id: 'fg', name: 'Підлога: глянцевий чорний', meta: 'З відбиттям', icon: ICONS.floor, action: setFloor('gloss') },
        { id: 'paper', name: 'Паперовий фон 2.72 м', meta: 'На стійці', icon: ICONS.generic, stage: 3 },
        { id: 'vflat', name: 'V-flat білий / чорний', meta: '1.2 × 2.4 м', icon: ICONS.generic, stage: 3 },
      ]
    case 'modifiers':
      return [{ id: 'm', name: 'Софтбокси, тарілки, парасолі, рефлектори, тубуси, шторки, оптичний спот', meta: 'Етап 2', icon: ICONS.softbox, stage: 2 }]
    case 'filters':
      return [{ id: 'f', name: 'CTO / CTB / ND / гелі / дифузія', meta: 'Етап 3', icon: ICONS.generic, stage: 3 }]
    case 'gobo':
      return [{ id: 'g', name: 'Вікно, жалюзі, листя, вода, свій PNG', meta: 'Етап 3', icon: ICONS.generic, stage: 3 }]
    case 'flags':
      return [{ id: 'fl', name: 'Прапори, відбивачі 5-в-1, V-flat, скрім', meta: 'Етап 3', icon: ICONS.generic, stage: 3 }]
    case 'stands':
      return [{ id: 'st', name: 'Стійки, С-стенд, журавель, стельова система', meta: 'Етап 2', icon: ICONS.generic, stage: 2 }]
    case 'props':
      return [{ id: 'pr', name: 'Стілець, куб, табурет, сходи, стіл', meta: 'Етап 4', icon: ICONS.generic, stage: 4 }]
    default:
      return []
  }
}

const TABS = [
  { id: 'light', label: 'Світло' },
  { id: 'modifiers', label: 'Насадки' },
  { id: 'filters', label: 'Фільтри' },
  { id: 'gobo', label: 'Гобо' },
  { id: 'flags', label: 'Прапори' },
  { id: 'stands', label: 'Стійки' },
  { id: 'model', label: 'Модель' },
  { id: 'props', label: 'Реквізит' },
  { id: 'background', label: 'Фон' },
]

export function Library() {
  const tab = useScene((s) => s.libraryTab)
  const setTab = useScene((s) => s.setLibraryTab)
  const [q, setQ] = useState('')
  const items = useItems(tab).filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase()))
  const tabIndex = TABS.findIndex((t) => t.id === tab) + 1
  return (
    <aside className="library">
      <div className="panel-head">
        <div className="label">
          <span className="fr">FR.{String(tabIndex).padStart(2, '0')}</span> — БІБЛІОТЕКА
        </div>
        <h2 className="panel-title">{TABS.find((t) => t.id === tab)?.label}</h2>
      </div>
      <div className="lib-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={'lib-tab' + (t.id === tab ? ' active' : '')} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <input className="search" placeholder="Пошук…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      <div className="lib-list">
        {items.map((it) => (
          <button
            key={it.id}
            className={'card' + (it.stage ? ' disabled' : '')}
            draggable={!!it.drag}
            onDragStart={(e) => {
              if (it.drag) e.dataTransfer.setData('application/x-light-studio', it.drag)
            }}
            onClick={() => !it.stage && it.action?.()}
            title={it.stage ? `Зʼявиться в Етапі ${it.stage}` : it.drag ? 'Клік — додати, або перетягни у сцену' : ''}
          >
            <span className="card-thumb">{it.icon}</span>
            <span>
              <div className="card-name">{it.name}</div>
              <div className="card-meta">{it.stage ? `Етап ${it.stage}` : it.meta}</div>
            </span>
          </button>
        ))}
      </div>
      <div className="lib-foot">Перетягни картку у вʼюпорт або клікни, щоб додати.</div>
    </aside>
  )
}
