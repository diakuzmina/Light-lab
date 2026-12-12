import { ROOMS, type RoomPreset } from '../data/rooms'
import { getGround, skyState } from '../lib/sky'
import { Fragment, useState, type ReactNode } from 'react'
import { useScene, CYC_COLORS, type FloorType } from '../store/scene'
import { FIXTURES, MODIFIERS, STANDS, getFixture, isCompatible, type Fixture, type ModKind } from '../data/fixtures'
import { FILTERS, FILTER_GROUPS, getFilter } from '../data/filters'
import { GOBOS, goboCapable } from '../data/gobos'
import { gelMount } from '../data/gelMount'
import { PANELS, PANEL_GROUPS, SURFACES, type PanelDef } from '../data/panels'
import { GoboThumb, GoboUpload } from './Gobo'
import { POSES } from '../data/poses'
import { CANVAS_ART, FUR_COLORS, LATEX_COLORS, MUSLIN_COLORS, PAPER_COLORS, PLASTIC_COLORS, PROPS, STAGE_TOP, getProp, type PropType } from '../data/props'
import { shrinkImage } from '../three/paintings'
import { saveAsset } from '../three/glb'
import { PEOPLE } from '../data/people'
import { useKit, activeKit } from '../store/kit'
import { useUI } from '../store/ui'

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

/** Локація надворі: небо кольором погоди, сонце на своїй висоті. */
function outdoorIcon(r: RoomPreset) {
  const st = r.studio
  const sky = skyState(st)
  const toHex = (c: [number, number, number], k = 1) => '#' + c.map((v) => Math.round(255 * Math.min(1, Math.pow(Math.max(0, v * k), 1 / 2.2))).toString(16).padStart(2, '0')).join('')
  const dim = Math.min(1, 0.35 + sky.skyLux / 12000)
  const sunY = 30 - Math.max(-4, sky.elev) * 0.35
  return (
    <svg viewBox="0 0 40 40">
      <rect x="4" y="6" width="32" height="24" style={{ fill: toHex(sky.zenith, dim), stroke: 'none' }} />
      <rect x="4" y="22" width="32" height="8" style={{ fill: toHex(sky.horizon, dim), opacity: 0.6, stroke: 'none' }} />
      {sky.weather.direct > 0.3 && sky.elev > -2 && <circle cx={10 + ((sky.az % 360) / 360) * 20} cy={sunY} r="2.6" style={{ fill: toHex(sky.sunColor), stroke: 'none' }} />}
      <rect x="4" y="30" width="32" height="6" style={{ fill: getGround(st.ground).hex, stroke: 'none' }} />
    </svg>
  )
}

/** План кімнати: стіни, вікна (блакитні), циклорама. */
function roomIcon(r: RoomPreset) {
  const st = r.studio
  const W = st.roomWidth ?? 14
  const D = st.roomDepth ?? 12
  const k = 28 / Math.max(W, D)
  const w = W * k
  const d = D * k
  const x0 = 20 - w / 2
  const y0 = 20 - d / 2
  return (
    <svg viewBox="0 0 40 40">
      <rect x={x0} y={y0} width={w} height={d} style={{ fill: st.wallColor ?? '#3a3a3a', fillOpacity: 0.35, stroke: 'rgba(239,232,218,.55)' }} />
      {st.cyc !== false && <path d={`M${20 - ((st.cycWidth ?? 8) * k) / 2} ${y0 + 2}h${(st.cycWidth ?? 8) * k}`} style={{ stroke: '#f2f1ee', strokeWidth: 2 }} />}
      {(st.windows ?? []).map((wn, i) => {
        const a = wn.pos * k
        const L = wn.width * k
        const [x1, y1, x2, y2] =
          wn.wall === 'left' ? [x0, 20 + a - L / 2, x0, 20 + a + L / 2]
          : wn.wall === 'right' ? [x0 + w, 20 + a - L / 2, x0 + w, 20 + a + L / 2]
          : wn.wall === 'back' ? [20 + a - L / 2, y0, 20 + a + L / 2, y0]
          : [20 + a - L / 2, y0 + d, 20 + a + L / 2, y0 + d]
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: '#9cc7ff', strokeWidth: 2.4 }} />
      })}
    </svg>
  )
}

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

const swatchIcon = (hex: string) => (
  <svg viewBox="0 0 40 40">
    <rect x="9" y="9" width="22" height="22" style={{ fill: hex, stroke: 'rgba(239,232,218,.35)' }} />
  </svg>
)

/** Фон певного кольору: квадратик-зразок, додається за моделлю. */
function backdropItem(type: PropType, kind: string, c: { hex: string; name: string }, meta: string): Item {
  return {
    id: `bd-${type}-${c.hex}`,
    name: `${kind}: ${c.name.toLowerCase()}`,
    meta,
    icon: (
      <svg viewBox="0 0 40 40">
        <path d="M8 6h24v20q0 6 6 8H2q6-2 6-8z" style={{ fill: c.hex, stroke: 'rgba(239,232,218,.4)' }} />
      </svg>
    ),
    action: () => useScene.getState().addProp(type, [0, 0, -1.2], { color: c.hex }),
    group: type === 'paper' ? 'Паперові фони' : 'Тканини, хутро, плівка',
  }
}

function panelIcon(d: PanelDef) {
  const fill = SURFACES[d.surfaces[0]].hex
  const st = { fill, stroke: 'rgba(239,232,218,.45)' }
  if (d.shape === 'disc') return <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="12" style={st} /></svg>
  const k = 26 / Math.max(d.w, d.h)
  const w = d.w * k
  const h = d.h * k
  return (
    <svg viewBox="0 0 40 40">
      <rect x={20 - w / 2} y={20 - h / 2} width={w} height={h} style={d.kind === 'scrim' ? { fill: 'rgba(239,232,218,.25)', stroke: 'rgba(239,232,218,.7)' } : st} />
    </svg>
  )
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
  if (k === 'optical') return 'Проєкція · гобо'
  if (k === 'reflector' || k === 'snoot' || k === 'barndoors' || k === 'fresnel') return 'Жорстке світло'
  return 'Інше'
}

const LIGHT_GROUPS = ['Імпульсні', 'Постійні · COB', 'Постійні · LED-панелі', 'Постійні · трубки', 'Постійні · френелі й HMI', 'Постійні · кільцеві лампи', 'Практичне світло в кадрі']
function lightGroup(f: Fixture) {
  if (f.category === 'impulse') return LIGHT_GROUPS[0]
  if (f.mount === 'practical') return LIGHT_GROUPS[6]
  if (f.head === 'cob') return LIGHT_GROUPS[1]
  if (f.head === 'panel') return LIGHT_GROUPS[2]
  if (f.head === 'tube') return LIGHT_GROUPS[3]
  if (f.head === 'fresnel' || f.head === 'hmi') return LIGHT_GROUPS[4]
  if (f.head === 'ringlamp') return LIGHT_GROUPS[5]
  if (f.head === 'wand') return LIGHT_GROUPS[1]
  return 'Постійні'
}

function useItems(tab: string): Item[] {
  const st = useScene()
  const setFloor = (f: FloorType) => () => st.updateStudio({ floor: f })
  switch (tab) {
    case 'light':
      return [...FIXTURES]
        .sort((a, b) => LIGHT_GROUPS.indexOf(lightGroup(a)) - LIGHT_GROUPS.indexOf(lightGroup(b)))
        .map((f) => ({
          id: f.id,
          name: f.name,
          meta: fixtureMeta(f),
          icon: FIXTURE_ICON[f.head] ?? ICONS.mono,
          drag: 'fixture:' + f.id,
          action: () => st.addLight(f.id),
          group: lightGroup(f),
        }))
    case 'model':
      return [
        { id: 'mf', name: 'Манекен жіночий', meta: '1.70 м · нейтральний сірий', icon: ICONS.female, drag: 'mannequin-f', action: () => st.addModel('female') },
        { id: 'mm', name: 'Манекен чоловічий', meta: '1.82 м · нейтральний сірий', icon: ICONS.male, drag: 'mannequin-m', action: () => st.addModel('male') },
        ...PEOPLE.map((p) => ({
          id: 'rp-' + p.id,
          name: p.name,
          meta: p.meta,
          icon: p.female ? ICONS.female : ICONS.male,
          drag: 'person:' + p.id,
          action: () => st.addGlbModel('builtin:' + p.id, p.name, undefined, p.height),
          group: p.female ? 'Реалістичні люди · жінки' : 'Реалістичні люди · чоловіки',
        })),
        { id: 'glb', name: 'Своя модель .glb / .gltf', meta: 'Rigged, морфи, Draco/KTX2', icon: ICONS.generic, action: () => document.getElementById('glb-input')?.click() },
        ...POSES.map((p) => ({
          id: 'pose-' + p.id,
          name: p.name,
          meta: p.seat ? `Сидіння: ${getProp(p.seat).name.toLowerCase()}` : 'Клік — застосувати до вибраної моделі',
          icon: ICONS.female,
          drag: 'pose:' + p.id,
          action: () => {
            const sel = st.selection
            const id = sel && (sel.type === 'model' || sel.type === 'joint') ? sel.id : st.models[0]?.id
            if (id) st.setPose(id, p.id)
          },
          active: !!st.models.find((m) => m.poseId === p.id && (st.selection as { id?: string } | null)?.id === m.id),
          group: 'Пози · ' + p.group,
        })),
      ]
    case 'background':
      return [
        {
          id: 'plan-draw',
          name: 'Намалювати свою кімнату',
          meta: 'План будь-якої форми, вікна, двері, підкладка',
          icon: (
            <svg viewBox="0 0 40 40">
              <path d="M8 10h16v8h8v14H8z" style={{ fill: 'rgba(239,232,218,.08)', stroke: 'rgba(239,232,218,.7)' }} />
              <path d="M8 16v8" style={{ stroke: '#9cc7ff', strokeWidth: 2.4 }} />
            </svg>
          ),
          action: () => useUI.getState().setPlanOpen(true),
          group: 'Кімнати',
        },
        ...ROOMS.map((r) => ({
          id: 'room-' + r.id,
          name: r.name,
          meta: r.meta,
          icon: r.outdoor ? outdoorIcon(r) : roomIcon(r),
          action: () => st.applyRoom(r.id),
          active: st.studio.roomId === r.id,
          group: r.outdoor ? 'Надворі' : r.studio.set ? 'Локації з декораціями' : 'Кімнати',
        })),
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
        { id: 'fp', name: 'Підлога: паркет ялинкою', meta: 'Дубові дощечки під 45°', icon: ICONS.floor, action: setFloor('parquet') },
        { id: 'fg', name: 'Підлога: глянцевий чорний', meta: 'З відбиттям', icon: ICONS.floor, action: setFloor('gloss') },
        { id: 'vflatw', name: 'V-flat білий', meta: '1.2 × 2.4 м · відбивач', icon: panelIcon(PANELS.find((p) => p.id === 'vflat-white')!), drag: 'panel:vflat-white', action: () => st.addPanel('vflat-white') },
        { id: 'vflatb', name: 'V-flat чорний', meta: '1.2 × 2.4 м · негативна заливка', icon: panelIcon(PANELS.find((p) => p.id === 'vflat-black')!), drag: 'panel:vflat-black', action: () => st.addPanel('vflat-black') },
        { id: 'wmetal', name: 'Задня стіна: металеві листи', meta: 'Розмите відбиття · без циклорами', icon: ICONS.cyc, action: () => st.updateStudio({ cyc: false, backWall: 'metal', roomId: undefined }) },
        { id: 'wmesh', name: 'Задня стіна: металеві сітки', meta: 'Сітка 10 см на стійках', icon: ICONS.cyc, action: () => st.updateStudio({ cyc: false, backWall: 'mesh', roomId: undefined }) },
        { id: 'wbrick', name: 'Задня стіна: цегла', meta: 'Фарбована, колір у «Студії»', icon: ICONS.cyc, action: () => st.updateStudio({ cyc: false, backWall: 'brick', roomId: undefined }) },
        { id: 'wcurtain', name: 'Задня стіна: оксамитова завіса', meta: 'Глибокі складки', icon: ICONS.cyc, action: () => st.updateStudio({ cyc: false, backWall: 'curtain', roomId: undefined }) },
      ]
        .map((it): Item => ({ group: 'Циклорама, підлога, стіни', ...it }))
        .concat(
          CANVAS_ART.map(
            (c): Item => ({
              id: 'bd-canvas-' + c.hex,
              name: c.name,
              meta: 'Полотно з живописом 3 × 3 м, на кліпсах',
              icon: <span className="art-swatch" style={{ background: c.css }} />,
              action: () => useScene.getState().addProp('canvas', [0, 0, -1.2], { color: c.hex }),
              group: 'Полотна з картиною',
            }),
          ),
          [
            {
              id: 'bd-canvas-custom',
              name: 'Своя картина чи фото…',
              meta: 'Завантаж зображення — воно стане розписом полотна',
              icon: ICONS.generic,
              action: () => document.getElementById('canvas-input')?.click(),
              group: 'Полотна з картиною',
            },
          ],
          PAPER_COLORS.map((c) => backdropItem('paper', 'Папір', c, 'Безшовний 2.72 м на стійках')),
          MUSLIN_COLORS.map((c) => backdropItem('muslin', 'Тканина', c, 'Розписна, мʼята, 3 × 3 м')),
          FUR_COLORS.map((c) => backdropItem('fur', 'Хутро', c, 'Довгий ворс, 2.5 × 3 м')),
          LATEX_COLORS.map((c) => ({ ...backdropItem('latex', 'Латекс', c, 'Глянцевий 3.2 м, кліпси, шлейф 3 м'), group: 'Латекс' })),
          LATEX_COLORS.slice(0, 3).map((c) => ({
            ...backdropItem('latex-podium', 'Латекс з подіумом', c, 'Латекс накриває подіум 1.8 × 1.1 × 0.3 м'),
            group: 'Латекс',
            // подіум ставиться під модель, модель піднімається на нього
            action: () => {
              const s = useScene.getState()
              const m = s.models[0]
              const [mx, , mz] = m?.position ?? [0, 0, 0]
              s.addProp('latex-podium', [mx, 0, mz - 1.1], { color: c.hex })
              if (m) s.updateModel(m.id, { position: [mx, 0.3, mz] })
            },
          })),
          PLASTIC_COLORS.map((c) => backdropItem('plastic', 'Плівка', c, 'Мʼятий поліетилен 3 × 3 м, просвічує')),
        )
    case 'modifiers': {
      const sel = st.selection?.type === 'light' ? st.lights.find((l) => l.id === (st.selection as { id: string }).id) : undefined
      const order = ['Софтбокси', 'Тарілки', 'Парасолі й параболи', 'Жорстке світло', 'Проєкція · гобо', 'Інше']
      const list = MODIFIERS.filter((m) => m.kind !== 'bare' || sel)
        .slice()
        .sort((a, b) => order.indexOf(modGroup(a.kind)) - order.indexOf(modGroup(b.kind)))
      return list.map((m) => {
        const ok = sel ? isCompatible(sel.fixtureId, m.id) : true
        return {
          id: m.id,
          name: m.name,
          meta: (m.w ? `${Math.round(m.w * 100)}${m.h !== m.w && m.h ? '×' + Math.round(m.h * 100) : ''} см · ${m.beam}° · −${Math.log2(1 / m.transmission).toFixed(1)} ст.` : m.name) + (m.grids?.length ? ' · соти' : ''),
          icon: MOD_ICON[m.kind] ?? ICONS.generic,
          action: sel && ok ? () => st.setModifier(sel.id, m.id) : undefined,
          note: !sel ? 'Вибери прилад у сцені' : !ok ? `Не підходить до «${getFixture(sel.fixtureId).short}»` : sel.modifierId === m.id ? 'Встановлено' : undefined,
          active: sel?.modifierId === m.id,
          group: modGroup(m.kind),
        }
      })
    }
    case 'filters': {
      const sel = st.selection?.type === 'light' ? st.lights.find((l) => l.id === (st.selection as { id: string }).id) : undefined
      const gelOk = sel ? gelMount(sel.fixtureId, sel.modifierId).ok : true
      return FILTER_GROUPS.flatMap((g) =>
        FILTERS.filter((f) => g.kinds.includes(f.kind)).map((f) => {
          const on = !!sel?.filters.some((x) => x.id === f.id)
          const sameKind = sel?.filters.find((x) => x.id !== f.id && getFilter(x.id).kind === f.kind)
          return {
            id: f.id,
            name: f.name,
            meta: f.kind === 'gel' ? f.hex.toUpperCase() : f.mired ? `${f.mired > 0 ? '+' : ''}${f.mired} MK · −${f.loss} ст.` : `−${f.loss} ст.`,
            icon: swatchIcon(f.hex),
            action: sel && gelOk ? () => st.toggleFilter(sel.id, { id: f.id }) : undefined,
            note: !sel ? 'Вибери прилад у сцені' : !gelOk ? `На «${getFixture(sel.fixtureId).short}» фільтри не ставлять` : on ? 'Стоїть · клік — зняти' : sameKind ? `Замінить «${getFilter(sameKind.id).name}»` : undefined,
            active: on,
            group: g.label,
          }
        }),
      )
    }
    case 'gobo': {
      const sel = st.selection?.type === 'light' ? st.lights.find((l) => l.id === (st.selection as { id: string }).id) : undefined
      const capable = sel ? goboCapable(sel.fixtureId, sel.modifierId) : false
      const canOptical = sel ? isCompatible(sel.fixtureId, 'optical-85') : false
      const apply = (id: string) =>
        sel && (capable || canOptical)
          ? () => {
              if (!capable) st.setModifier(sel.id, 'optical-85')
              st.updateGobo(sel.id, { id })
            }
          : undefined
      const note = (id: string) =>
        !sel ? 'Вибери прилад у сцені' : sel.gobo.id === id ? 'Встановлено' : !capable ? (canOptical ? 'Клік — замінить насадку на оптичний спот' : 'Потрібен моноблок або COB з оптичним спотом') : undefined
      return [
        ...GOBOS.map((g) => ({ id: g.id, name: g.name, meta: 'Процедурне гобо', icon: <GoboThumb id={g.id} />, action: apply(g.id), note: note(g.id), active: sel?.gobo.id === g.id, group: 'Бібліотека' })),
        ...st.customGobos.map((g) => ({
          id: 'c' + g.id,
          name: g.name,
          meta: 'Свій PNG',
          icon: <GoboThumb id={'custom:' + g.id} url={g.url} />,
          action: apply('custom:' + g.id),
          note: note('custom:' + g.id),
          active: sel?.gobo.id === 'custom:' + g.id,
          group: 'Мої гобо',
        })),
      ]
    }
    case 'flags':
      return PANEL_GROUPS.flatMap((g) =>
        PANELS.filter((p) => p.kind === g.kind).map((p) => ({
          id: p.id,
          name: p.name,
          meta: p.surfaces.length > 1 ? p.surfaces.map((x) => SURFACES[x].name.toLowerCase()).join(' · ') : `${p.shape === 'disc' ? 'Ø' + Math.round(p.w * 100) : Math.round(p.w * 100) + '×' + Math.round(p.h * 100)} см`,
          icon: panelIcon(p),
          drag: 'panel:' + p.id,
          action: () => st.addPanel(p.id),
          group: g.label,
        })),
      )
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
    {
      // вітер і летючі матеріали — нагорі, щоб вентилятор не губився внизу списку
      const WIND = new Set(['fan', 'chiffon', 'plastic'])
      const list = PROPS.filter((p) => p.group !== 'Фони' || p.id === 'plastic').map((p) => ({
        id: p.id,
        name: p.name,
        meta: p.meta,
        icon: ICONS.generic,
        drag: 'prop:' + p.id,
        action: () => (p.id === 'glass-stage' ? addGlassStage() : p.id === 'reeded-glass' ? addReededGlass() : st.addProp(p.id)),
        group: WIND.has(p.id) ? 'Вітер · шифон · плівка' : p.group,
      }))
      // одна група — один заголовок: збираємо однакові групи разом, у порядку першої появи
      const order = ['Вітер · шифон · плівка', ...new Set(list.map((x) => x.group))]
      return list.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group))
    }
    default:
      return []
  }
}

/** Скляний подіум під модель: модель стає на скло, камера лягає під нього й дивиться вгору. */
function addGlassStage() {
  const s = useScene.getState()
  const m = s.models[0]
  const [mx, , mz] = m?.position ?? [0, 0, 0]
  s.addProp('glass-stage', [mx, 0, mz])
  if (m) s.updateModel(m.id, { position: [mx, STAGE_TOP, mz] })
  if (!s.camera.locked) s.updateCamera({ position: [mx + 0.12, 0.18, mz + 0.62], target: [mx, STAGE_TOP + 1.0, mz - 0.05] })
}

/** Рифлене скло між камерою й моделлю, ближче до камери, лицем до неї. */
function addReededGlass() {
  const s = useScene.getState()
  const m = s.models[0]
  const mp = m?.position ?? [0, 0, 0]
  const c = s.camera.position
  const k = 0.3
  const pos: [number, number, number] = [c[0] + (mp[0] - c[0]) * k, 0, c[2] + (mp[2] - c[2]) * k]
  const yaw = (Math.atan2(c[0] - pos[0], c[2] - pos[2]) * 180) / Math.PI
  s.addProp('reeded-glass', pos, { yaw })
}

const KIT_PREFIX: Record<string, string> = { light: 'f', modifiers: 'm', flags: 'p' }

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
  const kit = useKit((s) => activeKit(s))
  const onlyMine = useKit((s) => s.onlyMine)
  const setOnlyMine = useKit((s) => s.setOnlyMine)
  const prefix = KIT_PREFIX[tab]
  const mine = !!(kit && onlyMine && prefix)
  const items = useItems(tab).filter(
    (i) => (!q || i.name.toLowerCase().includes(q.toLowerCase())) && (!mine || i.id === 'bare' || (kit!.items[prefix + ':' + i.id] ?? 0) > 0),
  )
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
      {kit && prefix && (
        <div className="lib-mine">
          <label className="kit-check" title="Показувати лише обладнання з профілю">
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
            Лише моє
          </label>
          <button className="btn ghost tiny" onClick={() => useUI.getState().setKitOpen(true)} title="Редагувати профіль обладнання">
            {kit.name}
          </button>
        </div>
      )}
      <input className="search" placeholder="Пошук…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      <input
        id="canvas-input"
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          const image = await shrinkImage(f)
          const st = useScene.getState()
          const sel = st.selection?.type === 'prop' ? st.props.find((x) => x.id === (st.selection as { id: string }).id) : undefined
          if (sel?.type === 'canvas') st.updateProp(sel.id, { image, color: 'custom' })
          else st.addProp('canvas', [0, 0, -1.2], { color: 'custom', image })
        }}
      />
      {tab === 'model' && (
        <input
          id="glb-input"
          type="file"
          accept=".glb,.gltf"
          style={{ display: 'none' }}
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const id = await saveAsset(f)
            useScene.getState().addGlbModel(id, f.name.replace(/\.(glb|gltf)$/i, ''))
          }}
        />
      )}
      <div className="lib-list">
        {tab === 'gobo' && (
          // довідка гортається разом зі списком — на телефоні не закриває картки
          <div className="lib-upload">
            <GoboUpload label="+ Свій PNG" />
            <span className="note">
              Гобо вставляють у проєкційну насадку (група «Проєкція · гобо» в насадках), лінза фокусує малюнок. Свій PNG: прозоре й біле — світло, чорне — тінь.
            </span>
          </div>
        )}
        {mine && !items.some((i) => i.id !== 'bare') && (
          <div className="note">
            У профілі «{kit!.name}» цього ще немає.{' '}
            <button className="link" onClick={() => useUI.getState().setKitOpen(true)}>
              Додати обладнання
            </button>
          </div>
        )}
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
      <div className="lib-foot">
        {tab === 'modifiers' || tab === 'stands' || tab === 'gobo'
          ? 'Клік — встановити на вибраний прилад.'
          : tab === 'filters'
            ? 'Клік — поставити фільтр, ще клік — зняти. Фільтр того ж типу замінюється; різні типи (CTO + ND + дифузія) комбінуються.'
            : 'Перетягни картку у вʼюпорт або клікни, щоб додати.'}
      </div>
    </aside>
  )
}
