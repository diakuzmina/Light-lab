import { useScene, headHeightRange, isLightActive, lightLabel, type LightItem, type RgbEffect, type Vec3 } from '../store/scene'
import { FIXTURES, GROUPS, MOD_GROUPS, STANDS, compatibleModifiers, getFixture, getModifier, getStand, isCompatible, type GroupId, type StandType } from '../data/fixtures'
import { CUSTOM_GEL_ID, FILTERS, FILTER_GROUPS, getFilter } from '../data/filters'
import { GOBOS, goboCapable, goboHint } from '../data/gobos'
import { gelMount } from '../data/gelMount'
import { GoboThumb, GoboUpload } from './Gobo'
import { computeEmission, formatImpulse, illuminanceOnAxis } from '../lib/lightPhysics'
import { formatShutter, syncSpeedFor } from '../data/camera'
import { standLayout } from '../three/lights/Stands'
import { Field, SectionHead, Segmented, Slider, Toggle } from './controls'
import { SpotPreview } from './SpotPreview'
import { useTools } from '../store/tools'

function polar(pos: Vec3, target: Vec3) {
  const dx = pos[0] - target[0]
  const dz = pos[2] - target[2]
  return { dist: Math.hypot(dx, dz), az: ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360 }
}
function fromPolar(target: Vec3, dist: number, azDeg: number, y: number): Vec3 {
  const a = (azDeg * Math.PI) / 180
  return [target[0] + Math.sin(a) * dist, y, target[2] + Math.cos(a) * dist]
}

const EFFECTS: { id: RgbEffect; label: string }[] = [
  { id: 'none', label: 'Без ефекту' },
  { id: 'pulse', label: 'Пульс' },
  { id: 'fire', label: 'Вогонь' },
  { id: 'police', label: 'Поліція' },
  { id: 'lightning', label: 'Блискавка' },
]

export function LightInspector({ l }: { l: LightItem }) {
  const st = useScene()
  const aimPick = useTools((t) => t.aimPick)
  const cam = st.camera
  const set = (p: Partial<LightItem>) => st.updateLight(l.id, p)
  const setMod = st.updateLightMod.bind(null, l.id)
  const fx = getFixture(l.fixtureId)
  const mod = getModifier(l.modifierId)
  const em = computeEmission(l, cam)
  const active = isLightActive(l, st)
  const impulse = fx.category === 'impulse'
  const sync = syncSpeedFor(cam.bodyId)

  const dx = l.target[0] - l.position[0]
  const dy = l.target[1] - l.position[1]
  const dz = l.target[2] - l.position[2]
  const len = Math.hypot(dx, dy, dz)
  const faceDist = Math.max(0.05, len - em.emitOffset)
  const tilt = (Math.atan2(-dy, Math.hypot(dx, dz)) * 180) / Math.PI
  const lux = active ? illuminanceOnAxis(em, faceDist) : 0
  const fstop = Math.sqrt((lux * cam.shutter * cam.iso) / 250)
  const p = polar(l.position, l.target)
  const [hMin, hMax] = headHeightRange(l.stand, st.studio.roomHeight)
  const stand = getStand(l.stand.type)
  const layout = standLayout(l.position, l.target, l.stand)
  const mods = compatibleModifiers(l.fixtureId)
  const cctRange = Array.isArray(fx.cct) ? fx.cct : null

  return (
    <>
      <div className="section">
        <SectionHead
          fr="FR.01"
          title="Прилад"
          right={
            <div className="header-group">
              <button className={'lib-tab' + (st.soloId === l.id ? ' active' : '')} onClick={() => st.setSolo(st.soloId === l.id ? null : l.id)} title="Соло: світить лише цей прилад">
                Соло
              </button>
              <Toggle label="" checked={l.enabled} onChange={(enabled) => set({ enabled })} />
            </div>
          }
        />
        <div className="rows">
          <Field label="Тип">
            <select className="select" value={l.fixtureId} onChange={(e) => st.setFixture(l.id, e.target.value)}>
              <optgroup label="Імпульсні">
                {FIXTURES.filter((f) => f.category === 'impulse').map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Постійні">
                {FIXTURES.filter((f) => f.category === 'continuous').map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
          <Field label="Назва">
            <input className="select" placeholder={lightLabel({ ...l, name: '' })} value={l.name} onChange={(e) => set({ name: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          </Field>
          {impulse ? (
            <Slider
              label="Потужність"
              value={l.power}
              min={-8}
              max={0}
              step={0.1}
              accent
              format={(v) => `${formatImpulse(v)} · ${Math.round((fx.energy ?? 0) * Math.pow(2, v))} Дж`}
              onChange={(power) => set({ power: Math.round(power * 10) / 10 })}
            />
          ) : (
            <Slider label="Потужність" value={l.power} min={1} max={100} step={1} accent format={(v) => `${Math.round(v)}% · ${Math.round(((fx.watts ?? 0) * v) / 100)} Вт`} onChange={(power) => set({ power })} />
          )}
          {fx.rgb && (
            <Segmented
              full
              small
              value={l.colorMode}
              onChange={(colorMode) => set({ colorMode })}
              options={[
                { id: 'cct', label: 'CCT' },
                { id: 'hsi', label: 'HSI / RGB' },
              ]}
            />
          )}
          {l.colorMode === 'hsi' && fx.rgb ? (
            <>
              <Slider label="Відтінок" value={l.hue} min={0} max={360} step={1} digits={0} unit="°" onChange={(hue) => set({ hue })} />
              <div className="hue-bar" />
              <Slider label="Насиченість" value={l.sat * 100} min={0} max={100} step={1} digits={0} unit="%" onChange={(v) => set({ sat: v / 100 })} />
            </>
          ) : cctRange ? (
            <Slider label="Колірна температура" value={l.cct} min={cctRange[0]} max={cctRange[1]} step={50} digits={0} unit="K" onChange={(cct) => set({ cct })} />
          ) : (
            <div className="readout single">
              <div>
                <div className="label">Колірна температура</div>
                <div className="v">{fx.cct as number} K (фіксована)</div>
              </div>
            </div>
          )}
          {(cctRange || fx.rgb) && <Slider label="Tint (− зелений / + пурпур)" value={l.tint} min={-1} max={1} step={0.05} onChange={(tint) => set({ tint })} />}
          {fx.rgb && (
            <Field label="Ефект">
              <select className="select" value={l.effect} onChange={(e) => set({ effect: e.target.value as RgbEffect })}>
                {EFFECTS.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {impulse && <Toggle label="Пілотне світло" checked={l.modeling} onChange={(modeling) => set({ modeling })} />}
          <div className="row2">
            <Field label="Група">
              <select className="select" value={l.group} onChange={(e) => set({ group: e.target.value as GroupId })}>
                {GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Канал">
              <select className="select" value={l.channel} onChange={(e) => set({ channel: Number(e.target.value) })}>
                {Array.from({ length: 16 }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Toggle label="Відкидає тінь" checked={l.castShadow} onChange={(castShadow) => set({ castShadow })} />
          <div className="readout">
            {impulse ? (
              <>
                <div>
                  <div className="label">Тривалість t0.5</div>
                  <div className="v">1/{Math.round(1 / ((fx.flashDuration ?? 0.001) * Math.pow(2, l.power * 0.6)))} с</div>
                </div>
                <div>
                  <div className="label">Синхронізація</div>
                  <div className={'v' + (em.syncFactor < 1 ? ' warn' : '')}>{em.syncFactor < 1 ? `>${formatShutter(sync)}!` : `до ${formatShutter(sync)}`}</div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="label">Потік</div>
                  <div className="v">{Math.round(em.fluxBare).toLocaleString('uk')} лм</div>
                </div>
                <div>
                  <div className="label">Вплив витримки</div>
                  <div className="v">{formatShutter(cam.shutter)} → так</div>
                </div>
              </>
            )}
          </div>
          {impulse && em.syncFactor < 1 && <p className="note warn">Витримка коротша за синхронізацію ({formatShutter(sync)}): шторка затвора зрізає спалах, у кадрі темна смуга.</p>}
          {!impulse && <p className="note">Постійне світло: експозиція залежить від витримки. Імпульсне — лише від діафрагми, ISO і потужності.</p>}
        </div>
      </div>

      <div className="section">
        <SectionHead fr="FR.02" title="Насадка" />
        <div className="rows">
          <select className="select" value={l.modifierId} onChange={(e) => st.setModifier(l.id, e.target.value)}>
            {MOD_GROUPS.map((g) => {
              const list = mods.filter((m) => g.kinds.includes(m.kind))
              if (!list.length) return null
              return (
                <optgroup key={g.label} label={g.label}>
                  {list.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </optgroup>
              )
            })}
          </select>
          <div className="mod-summary">
            <SpotPreview em={em} doors={l.mod.doors} blades={l.mod.blades} kind={mod.kind} />
            <div className="readout col">
              <div>
                <div className="label">Розмір джерела</div>
                <div className="v">{em.sizeM >= 0.1 ? `${Math.round(em.sizeM * 100)} см` : `${Math.round(em.sizeM * 1000)} мм`}</div>
              </div>
              <div>
                <div className="label">Кут променя</div>
                <div className="v">{Math.round(em.beamDeg)}°</div>
              </div>
              <div>
                <div className="label">Втрати</div>
                <div className="v">−{em.lossStops.toFixed(1)} ст.</div>
              </div>
            </div>
          </div>
          {mod.hasDiffusers && (
            <div className="row2">
              <Toggle label="Внутр. дифузор" checked={l.mod.innerDiff} onChange={(innerDiff) => setMod({ innerDiff })} />
              <Toggle label="Зовн. дифузор" checked={l.mod.outerDiff} onChange={(outerDiff) => setMod({ outerDiff })} />
            </div>
          )}
          {mod.grids && (
            <Field label="Соти">
              <Segmented
                small
                full
                value={String(l.mod.grid && mod.grids.includes(l.mod.grid) ? l.mod.grid : 0)}
                onChange={(v) => setMod({ grid: Number(v) || null })}
                options={[{ id: '0', label: 'Без' }, ...mod.grids.map((g) => ({ id: String(g), label: `${g}°` }))]}
              />
            </Field>
          )}
          {mod.focusable && <Slider label="Фокус ↔ дефокус" value={l.mod.focus} min={0} max={1} step={0.01} format={(v) => (v < 0.15 ? 'фокус' : v > 0.85 ? 'дефокус' : `${Math.round(v * 100)}%`)} onChange={(focus) => setMod({ focus })} />}
          {mod.options?.includes('sock') && <Toggle label="Дифузійна шкарпетка" checked={l.mod.sock} onChange={(sock) => setMod({ sock })} />}
          {mod.options?.includes('deflector') && <Toggle label="Дефлектор" checked={l.mod.deflector} onChange={(deflector) => setMod({ deflector })} />}
          {mod.options?.includes('skirt') && <Toggle label={mod.kind === 'lantern' ? 'Юбка' : 'Юбка-прапор'} checked={l.mod.skirt} onChange={(skirt) => setMod({ skirt })} />}
          {(mod.options?.includes('zoom') || (fx.head === 'speedlight' && mod.kind === 'bare')) && (
            <Slider label={fx.head === 'speedlight' ? 'Зум голови' : mod.zoomRange ? 'Зум' : 'Spot ↔ flood'} value={l.mod.zoom} min={0} max={1} step={0.01} format={(v) => (fx.head === 'speedlight' ? `${Math.round(24 + v * 81)} мм` : mod.zoomRange ? `${Math.round(mod.zoomRange[0] + (mod.zoomRange[1] - mod.zoomRange[0]) * v)}°` : v < 0.1 ? 'spot' : v > 0.9 ? 'flood' : `${Math.round(v * 100)}%`)} onChange={(zoom) => setMod({ zoom })} />
          )}
          {mod.options?.includes('iris') && (
            <>
              <Slider label="Ірисова діафрагма" value={l.mod.iris} min={0.1} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(iris) => setMod({ iris })} />
              <Slider label="Фокус (різкість краю)" value={l.mod.edge} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(edge) => setMod({ edge })} />
            </>
          )}
          {mod.options?.includes('blades') && (
            <Field label="Ножі (верх · низ · ліво · право)">
              <div className="row2">
                {(['Верх', 'Низ', 'Ліво', 'Право'] as const).map((n, i) => (
                  <Slider key={n} label={n} value={l.mod.blades[i]} min={0} max={0.5} step={0.01} format={(v) => `${Math.round(v * 200)}%`} onChange={(v) => setMod({ blades: l.mod.blades.map((b, k) => (k === i ? v : b)) as LightItem['mod']['blades'] })} />
                ))}
              </div>
            </Field>
          )}
          {(mod.options?.includes('doors') || mod.kind === 'barndoors') && (
            <Field label="Шторки, ° (0 — відкрита, 90 — закрита)">
              <div className="row2">
                {(['Верх', 'Низ', 'Ліво', 'Право'] as const).map((n, i) => (
                  <Slider key={n} label={n} value={l.mod.doors[i]} min={0} max={90} step={1} digits={0} unit="°" onChange={(v) => setMod({ doors: l.mod.doors.map((d, k) => (k === i ? v : d)) as LightItem['mod']['doors'] })} />
                ))}
              </div>
              <div className="chip-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {DOOR_PRESETS.map((p) => (
                  <button key={p.label} className="btn small" title={p.title} onClick={() => setMod({ doors: p.doors })}>
                    {p.label}
                  </button>
                ))}
              </div>
              <Slider label="Поворот шторок навколо осі" value={l.roll} min={-90} max={90} step={1} digits={0} unit="°" onChange={(roll) => set({ roll })} />
              <p className="note">Стулки зрізають промінь: прикрий верхню, щоб світло не било у фон, бічні — щоб звузити смугу. Кільце шторок обертається, тож смугу можна поставити під кутом.</p>
            </Field>
          )}
          {mod.kind === 'tubediff' && mod.id === 'tube-grid' && <p className="note">Соти для трубки в Live наближені (зменшують розсіювання світла по сцені).</p>}
        </div>
      </div>

      <FiltersSection l={l} lossStops={em.filterLoss} color={em.filterColor} spread={em.filterSpread} />
      <GoboSection l={l} />

      <div className="section">
        <SectionHead fr="FR.05" title="Стійка" />
        <div className="rows">
          <select className="select" value={l.stand.type} onChange={(e) => st.updateLightStand(l.id, { type: e.target.value as StandType })}>
            {STANDS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {stand.arm && (
            <>
              <Slider label={l.stand.type === 'boom' ? 'Виліт журавля' : 'Довжина важеля'} value={l.stand.armLength} min={stand.arm.min} max={stand.arm.max} step={0.05} unit="м" onChange={(armLength) => st.updateLightStand(l.id, { armLength })} />
              <Slider label="Кут важеля" value={l.stand.armElev} min={-30} max={60} step={1} digits={0} unit="°" onChange={(armElev) => st.updateLightStand(l.id, { armElev })} />
              <div className="row2">
                <Toggle label="Важіль авто" checked={l.stand.armYaw == null} onChange={(v) => st.updateLightStand(l.id, { armYaw: v ? null : Math.round(((layout.yaw * 180) / Math.PI + 360) % 360) })} />
                {l.stand.armYaw != null && <Slider label="Напрям" value={l.stand.armYaw} min={0} max={360} step={1} digits={0} unit="°" onChange={(armYaw) => st.updateLightStand(l.id, { armYaw })} />}
              </div>
            </>
          )}
          <Slider label="Нахил голови ↓" value={tilt} min={-80} max={89} step={1} digits={0} unit="°" onChange={(t) => {
            const flat = Math.hypot(dx, dz) || 0.01
            set({ target: [l.target[0], l.position[1] - Math.tan((t * Math.PI) / 180) * flat, l.target[2]], aimLock: false })
          }} />
          <Slider label="Поворот навколо осі" value={l.roll} min={-90} max={90} step={1} digits={0} unit="°" onChange={(roll) => set({ roll })} />
          <div className="readout">
            <div>
              <div className="label">Колона</div>
              <div className="v">{layout.top[1].toFixed(2)} м</div>
            </div>
            <div>
              <div className="label">Діапазон висоти</div>
              <div className="v">
                {hMin.toFixed(1)}–{hMax.toFixed(1)} м
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="section">
        <SectionHead fr="FR.06" title="Позиція" />
        <div className="rows">
          <Slider label="Відстань (по підлозі)" value={p.dist} min={0.2} max={8} step={0.05} unit="м" accent onChange={(d) => set({ position: fromPolar(l.target, d, p.az, l.position[1]) })} />
          <Slider label="Кут навколо цілі" value={p.az > 180 ? p.az - 360 : p.az} min={-180} max={180} step={1} digits={0} unit="°" onChange={(a) => set({ position: fromPolar(l.target, p.dist, a, l.position[1]) })} />
          <Slider label="Висота" value={l.position[1]} min={hMin} max={hMax} step={0.01} unit="м" onChange={(y) => set({ position: [l.position[0], y, l.position[2]] })} />
          <div className="row2">
            <button className="btn" onClick={() => st.aimLight(l.id, 'face')}>
              На обличчя
            </button>
            <button className="btn" onClick={() => st.aimLight(l.id, 'chest')}>
              На торс
            </button>
          </div>
          <button className={'btn' + (aimPick ? ' primary' : '')} onClick={() => useTools.getState().setAimPick(!aimPick)}>
            {aimPick ? 'Торкнись точки у сцені…' : 'Навести на будь-яку точку (фон, стіна) · A'}
          </button>
          <Toggle label="Слідкувати за моделлю" checked={l.aimLock} onChange={(aimLock) => (aimLock ? st.aimLight(l.id, 'face') : set({ aimLock }))} />
          <div className="readout">
            <div>
              <div className="label">До цілі</div>
              <div className="v">{faceDist.toFixed(2)} м</div>
            </div>
            <div>
              <div className="label">Нахил</div>
              <div className="v">{tilt.toFixed(0)}°</div>
            </div>
            <div>
              <div className="label">{impulse ? 'Освітл. (екв.)' : 'Освітленість'}</div>
              <div className="v">{Math.round(lux).toLocaleString('uk')} лк</div>
            </div>
            <div>
              <div className="label">Інцидентно</div>
              <div className="v">{lux > 0 ? `f/${fstop.toFixed(1)}` : '—'}</div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

function toHex(c: [number, number, number]) {
  const m = Math.max(c[0], c[1], c[2], 1e-6)
  const enc = (v: number) => {
    const x = Math.min(1, v / m)
    const g = x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055
    return Math.round(g * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return '#' + enc(c[0]) + enc(c[1]) + enc(c[2])
}

const DOOR_PRESETS: { label: string; title: string; doors: [number, number, number, number] }[] = [
  { label: 'Відкрити', title: 'Усі стулки відкриті', doors: [0, 0, 0, 0] },
  { label: 'Верх прикрити', title: 'Не світити у фон і в обʼєктив', doors: [55, 0, 0, 0] },
  { label: 'Горизонтальна смуга', title: 'Верх і низ майже закриті', doors: [70, 70, 10, 10] },
  { label: 'Вертикальна смуга', title: 'Бічні стулки майже закриті', doors: [10, 10, 70, 70] },
  { label: 'Вузьке вікно', title: 'Усі стулки прикриті — маленька пляма', doors: [60, 60, 60, 60] },
]

function FiltersSection({ l, lossStops, color, spread }: { l: LightItem; lossStops: number; color: [number, number, number]; spread: number }) {
  const st = useScene()
  const filters = l.filters ?? []
  const gm = gelMount(l.fixtureId, l.modifierId)
  if (!gm.ok)
    return (
      <div className="section">
        <SectionHead fr="FR.03" title="Фільтри й гелі" />
        <div className="rows">
          <p className="note">{gm.where}</p>
        </div>
      </div>
    )
  return (
    <div className="section">
      <SectionHead fr="FR.03" title="Фільтри й гелі" right={<span className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>{filters.length}/6</span>} />
      <div className="rows">
        {filters.length > 0 ? (
          <div className="filter-stack">
            {filters.map((f, i) => {
              const def = getFilter(f.id)
              return (
                <span key={i} className="filter-chip">
                  <span className="sw" style={{ background: f.hex ?? def.hex }} />
                  {def.name}
                  <button title="Зняти" onClick={() => st.removeFilter(l.id, i)}>
                    ×
                  </button>
                </span>
              )
            })}
          </div>
        ) : (
          <p className="note">Без фільтрів. Різні типи комбінуються: CTO + ND + дифузія. Новий фільтр того ж типу замінює старий.</p>
        )}
        <div className="row2">
          <select
            className="select"
            value=""
            onChange={(e) => {
              if (e.target.value) st.addFilter(l.id, { id: e.target.value })
            }}
          >
            <option value="">+ Поставити фільтр…</option>
            {FILTER_GROUPS.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {FILTERS.filter((f) => g.kinds.includes(f.kind)).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <label className="btn custom-gel" title="Свій колір гелю">
            Свій гель
            <input type="color" defaultValue="#ff3366" onChange={(e) => st.addFilter(l.id, { id: CUSTOM_GEL_ID, hex: e.target.value })} />
          </label>
        </div>
        <p className="note">
          <b>Куди кріпиться:</b> {gm.where}
        </p>
        {filters.length > 0 && gm.heat && <p className="note warn">{gm.heat}</p>}
        {gm.tip && <p className="note">{gm.tip}</p>}
        {filters.length > 0 && (
          <div className="readout">
            <div>
              <div className="label">Підсумкові втрати</div>
              <div className="v">−{lossStops.toFixed(1)} ст.</div>
            </div>
            <div>
              <div className="label">Колір світла</div>
              <div className="v">
                <span className="sw-inline" style={{ background: toHex(color) }} /> {spread > 0 ? `дифузія ${Math.round(spread * 100)}%` : 'без дифузії'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function GoboSection({ l }: { l: LightItem }) {
  const st = useScene()
  const g = l.gobo
  const capable = goboCapable(l.fixtureId, l.modifierId)
  const set = st.updateGobo.bind(null, l.id)
  const canOptical = isCompatible(l.fixtureId, 'optical-85')
  return (
    <div className="section">
      <SectionHead fr="FR.04" title="Гобо" />
      <div className="rows">
        {!capable ? (
          <>
            <p className="note">{goboHint(l.fixtureId)}</p>
            {canOptical && (
              <button className="btn" onClick={() => st.setModifier(l.id, 'optical-85')}>
                Поставити оптичний спот 85 мм
              </button>
            )}
          </>
        ) : (
          <>
            <div className="gobo-grid">
              <button className={'gobo-cell' + (!g.id ? ' active' : '')} onClick={() => set({ id: null })} title="Без гобо">
                <span className="none">—</span>
              </button>
              {GOBOS.map((x) => (
                <button key={x.id} className={'gobo-cell' + (g.id === x.id ? ' active' : '')} onClick={() => set({ id: x.id })} title={x.name}>
                  <GoboThumb id={x.id} />
                </button>
              ))}
              {st.customGobos.map((x) => (
                <button key={x.id} className={'gobo-cell' + (g.id === 'custom:' + x.id ? ' active' : '')} onClick={() => set({ id: 'custom:' + x.id })} title={x.name}>
                  <GoboThumb id={'custom:' + x.id} url={x.url} />
                </button>
              ))}
              <GoboUpload onAdded={(id) => set({ id: 'custom:' + id })} />
            </div>
            {g.id && (
              <>
                <Slider label="Обертання" value={g.rotation} min={-180} max={180} step={1} digits={0} unit="°" onChange={(rotation) => set({ rotation })} />
                <Slider label="Масштаб" value={g.scale} min={0.4} max={3} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(scale) => set({ scale })} />
                <Slider label="Фокус проєкції" value={g.focus} min={0} max={1} step={0.01} accent format={(v) => (v > 0.9 ? 'різко' : v < 0.2 ? 'розмито' : `${Math.round(v * 100)}%`)} onChange={(focus) => set({ focus })} />
                <div className="row2">
                  <Toggle label="Кольорове скло" checked={g.glass} onChange={(glass) => set({ glass })} />
                  <Slider label="Анімація" value={g.spin} min={-60} max={60} step={1} digits={0} unit="°/с" onChange={(spin) => set({ spin })} />
                </div>
                <p className="note">Гобо найкраще видно з haze (Студія → Атмосфера). Обертання й масштаб застосовуються до малюнка, ножі й ірис — до рамки.</p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
