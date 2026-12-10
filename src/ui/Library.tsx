import { Fragment, useState, type ReactNode } from 'react'
import { useScene, CYC_COLORS, type FloorType } from '../store/scene'
import { FIXTURES, MODIFIERS, STANDS, getFixture, isCompatible, type Fixture, type ModKind } from '../data/fixtures'

type Item = {
  id: string
  name: string
  meta: string
  icon: ReactNode
  drag?: string
  action?: () => void
  stage?: number
  note?: string
  active?: boolean
  group?: string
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
  stand: svg(<path d="M20 6v22M20 28l-9 8M20 28l9 8M20 28v8M14 6h12" />),
  octa: svg(<path d="M15 6h10l7 7v10l-7 7H15l-7-7V13z" />),
  strip: svg(<rect x="15" y="4" width="10" height="32" />),
  dish: svg(<><path d="M5 14c3 10 27 10 30 0" /><circle cx="20" cy="17" r="3" /></>),
  umbrella: svg(<><path d="M4 22a16 12 0 0 1 32 0" /><path d="M20 10v26" /></>),
  reflector: svg(<path d="M12 14l-6-6v24l6-6M12 14h4v12h-4" />),
  snoot: svg(<rect x="8" y="16" width="26" height="8" />),
  doors: svg(<><rect x="14" y="14" width="12" height="12" /><path d="M14 14L8 8M26 14l6-6M14 26l-6 6M26 26l6 6" /></>),
  optical: svg(<><rect x="6" y="14" width="12" height="12" /><path d="M18 17h14v6H18" /></>),
  lantern: svg(<><circle cx="20" cy="22" r="12" /><path d="M20 4v6M9 18h22M9 26h22" /></>),
  bulb: svg(<><circle cx="20" cy="22" r="7" /><path d="M20 4v11" /></>),
  speed: svg(<><rect x="15" y="16" width="10" height="16" /><rect x="13" y="8" width="14" height="8" /></>),
  hmi: svg(<><rect x="8" y="12" width="20" height="16" /><circle cx="28" cy="20" r="6" /></>),
}

const FIXTURE_ICON: Partial<Record<Fixture['head'], ReactNode>> = {
  mono: ICONS.mono,
  pack: ICONS.mono,
  battery: ICONS.mono,
  speedlight: ICONS.speed,
  ringflash: ICONS.ring,
  ringlamp: ICONS.ring,
  cob: ICONS.mono,
  panel: ICONS.panel,
  tube: ICONS.tube,
  neon: ICONS.tube,
  fresnel: ICONS.fresnel,
  hmi: ICONS.hmi,
  bulb: ICONS.bulb,
}

const MOD_ICON: Partial<Record<ModKind, ReactNode>> = {
  softbox: ICONS.softbox,
  octa: ICONS.octa,
  strip: ICONS.strip,
  beauty: ICONS.dish,
  umbrella: ICONS.umbrella,
  para: ICONS.umbrella,
  reflector: ICONS.reflector,
  snoot: ICONS.snoot,
  barndoors: ICONS.doors,
  fresnel: ICONS.fresnel,
  optical: ICONS.optical,
  lantern: ICONS.lantern,
  tubediff: ICONS.tube,
  paneldiff: ICONS.panel,
  bare: ICONS.generic,
}

function fixtureMeta(f: Fixture) {
  const cct = Array.isArray(f.cct) ? `${f.cct[0]}–${f.cct[1]}K` : `${f.cct}K`
  return [f.energy ? `${f.energy} Дж` : `${f.watts} Вт`, f.rgb ? 'RGB' : cct, f.mount === 'bowens' ? 'Bowens' : ''].filter(Boolean).join(' · ')
}

function modGroup(k: ModKind) {
  if (k === 'softbox' || k === 'octa' || k === 'strip') return 'Софтбокси'
  if (k === 'beauty') return 'Тарілки'
  if (k === 'umbrella' || k === 'para') return 'Парасолі й параболи'
  if (k === 'reflector' || k === 'snoot' || k === 'barndoors' || k === 'fresnel' || k === 'optical') return 'Жорстке світло'
  return 'Інше'
}

function useItems(tab: string): Item[] {
  const st = useScene()
  const setFloor = (f: FloorType) => () => st.updateStudio({ floor: f })
  switch (tab) {
    case 'light':
      return FIXTURES.map((f) => ({
        id: f.id,
        name: f.name,
        meta: fixtureMeta(f),
        icon: FIXTURE_ICON[f.head] ?? ICONS.mono,
        drag: 'fixture:' + f.id,
        action: () => st.addLight(f.id),
        group: f.category === 'impulse' ? 'Імпульсні' : 'Постійні',
      }))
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
    case 'modifiers': {
      const sel = st.selection?.type === 'light' ? st.lights.find((l) => l.id === (st.selection as { id: string }).id) : undefined
      const order = ['Софтбокси', 'Тарілки', 'Парасолі й параболи', 'Жорстке світло', 'Інше']
      const list = MODIFIERS.filter((m) => m.kind !== 'bare' || sel)
        .slice()
        .sort((a, b) => order.indexOf(modGroup(a.kind)) - order.indexOf(modGroup(b.kind)))
      return list.map((m) => {
        const ok = sel ? isCompatible(sel.fixtureId, m.id) : true
        return {
          id: m.id,
          name: m.name,
          meta: m.w ? `${Math.round(m.w * 100)}${m.h !== m.w && m.h ? '×' + Math.round(m.h * 100) : ''} см · ${m.beam}° · −${Math.log2(1 / m.transmission).toFixed(1)} ст.` : m.name,
          icon: MOD_ICON[m.kind] ?? ICONS.generic,
          action: sel && ok ? () => st.setModifier(sel.id, m.id) : undefined,
          note: !sel ? 'Вибери прилад у сцені' : !ok ? `Не підходить до «${getFixture(sel.fixtureId).short}»` : sel.modifierId === m.id ? 'Встановлено' : undefined,
          active: sel?.modifierId === m.id,
          group: modGroup(m.kind),
        }
      })
    }
    case 'filters':
      return [{ id: 'f', name: 'CTO / CTB / ND / гелі / дифузія', meta: 'Етап 3', icon: ICONS.generic, stage: 3 }]
    case 'gobo':
      return [{ id: 'g', name: 'Вікно, жалюзі, листя, вода, свій PNG', meta: 'Етап 3', icon: ICONS.generic, stage: 3 }]
    case 'flags':
      return [{ id: 'fl', name: 'Прапори, відбивачі 5-в-1, V-flat, скрім', meta: 'Етап 3', icon: ICONS.generic, stage: 3 }]
    case 'stands': {
      const sel = st.selection?.type === 'light' ? st.lights.find((l) => l.id === (st.selection as { id: string }).id) : undefined
      return STANDS.map((sd) => ({
        id: sd.id,
        name: sd.name,
        meta: `${sd.min.toFixed(2)}–${sd.max.toFixed(1)} м${sd.arm ? ` · важіль до ${sd.arm.max} м` : ''}`,
        icon: ICONS.stand,
        action: sel ? () => st.updateLightStand(sel.id, { type: sd.id }) : undefined,
        note: !sel ? 'Вибери прилад у сцені' : sel.stand.type === sd.id ? 'Встановлено' : undefined,
        active: sel?.stand.type === sd.id,
      }))
    }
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
        {items.map((it, i) => (
          <Fragment key={it.id}>
          {it.group && it.group !== items[i - 1]?.group && <div className="lib-group label">{it.group}</div>}
          <button
            className={'card' + (it.stage || (!it.action && !it.drag) ? ' disabled' : '') + (it.active ? ' active' : '')}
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
              {it.note && <div className="card-note">{it.note}</div>}
            </span>
          </button>
          </Fragment>
        ))}
      </div>
      <div className="lib-foot">{tab === 'modifiers' || tab === 'stands' ? 'Клік — встановити на вибраний прилад.' : 'Перетягни картку у вʼюпорт або клікни, щоб додати.'}</div>
    </aside>
  )
}
