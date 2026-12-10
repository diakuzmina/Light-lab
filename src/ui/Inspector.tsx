import { useScene, CYC_COLORS, modelChestPoint, modelFacePoint, type LightItem, type ModelItem, type Vec3 } from '../store/scene'
import { APERTURES, ASPECTS, BODY_PRESETS, ISOS, LENSES, SENSORS, SHUTTERS, WB_PRESETS, formatAperture, formatShutter } from '../data/camera'
import { depthOfField, equivFocal, ev100, exposureScale, horizontalFov, luxForExposure, verticalFov } from '../lib/optics'
import { softboxIlluminance, softboxLossStops, softboxLuminance } from '../lib/lightPhysics'
import { SOFTBOX_DEPTH } from '../three/Softbox'
import { Field, Icon, SectionHead, Segmented, Select, Slider, StepSlider, Swatches, Toggle } from './controls'

const WALL_COLORS = [
  { hex: '#3a3a3a', name: 'Темно-сірий' },
  { hex: '#111111', name: 'Чорний' },
  { hex: '#e8e6e1', name: 'Білий' },
  { hex: '#6b5a4a', name: 'Теплий' },
]

/** Полярні координати приладу/камери відносно цілі: відстань по підлозі та азимут. */
function polar(pos: Vec3, target: Vec3) {
  const dx = pos[0] - target[0]
  const dz = pos[2] - target[2]
  return { dist: Math.hypot(dx, dz), az: ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360 }
}
function fromPolar(target: Vec3, dist: number, azDeg: number, y: number): Vec3 {
  const a = (azDeg * Math.PI) / 180
  return [target[0] + Math.sin(a) * dist, y, target[2] + Math.cos(a) * dist]
}

function StudioInspector() {
  const st = useScene((s) => s.studio)
  const up = useScene((s) => s.updateStudio)
  return (
    <>
      <div className="section">
        <SectionHead fr="FR.01" title="Циклорама" />
        <div className="rows">
          <Segmented
            full
            value={st.cycShape}
            onChange={(v) => up({ cycShape: v })}
            options={[
              { id: 'L', label: 'L-подібна' },
              { id: 'U', label: 'U-подібна' },
            ]}
          />
          <div className="row2">
            <Slider label="Ширина" value={st.cycWidth} min={3} max={14} step={0.1} digits={1} unit="м" onChange={(v) => up({ cycWidth: v })} />
            <Slider label="Глибина" value={st.cycDepth} min={3} max={12} step={0.1} digits={1} unit="м" onChange={(v) => up({ cycDepth: v })} />
          </div>
          <div className="row2">
            <Slider label="Висота" value={st.cycHeight} min={2.5} max={6} step={0.1} digits={1} unit="м" onChange={(v) => up({ cycHeight: v })} />
            <Slider label="Радіус коуша" value={st.cycRadius} min={0.3} max={1.8} step={0.05} digits={2} unit="м" accent onChange={(v) => up({ cycRadius: v })} />
          </div>
          <Field label="Колір">
            <Swatches value={st.cycColor} options={CYC_COLORS} onChange={(hex) => up({ cycColor: hex })} />
          </Field>
          <Field label="Підлога">
            <Select
              value={st.floor}
              onChange={(v) => up({ floor: v })}
              options={[
                { id: 'cyclo', label: 'Біла цикло (безшовна)' },
                { id: 'concrete', label: 'Бетон' },
                { id: 'wood', label: 'Дерево' },
                { id: 'gloss', label: 'Глянцевий чорний (відбиття)' },
              ]}
            />
          </Field>
        </div>
      </div>
      <div className="section">
        <SectionHead fr="FR.02" title="Приміщення" />
        <div className="rows">
          <div className="row2">
            <Slider label="Ширина" value={st.roomWidth} min={8} max={30} step={0.5} digits={1} unit="м" onChange={(v) => up({ roomWidth: Math.max(v, st.cycWidth + 1) })} />
            <Slider label="Глибина" value={st.roomDepth} min={8} max={30} step={0.5} digits={1} unit="м" onChange={(v) => up({ roomDepth: Math.max(v, st.cycDepth + 2) })} />
          </div>
          <Slider label="Висота стелі" value={st.roomHeight} min={3} max={10} step={0.1} digits={1} unit="м" onChange={(v) => up({ roomHeight: Math.max(v, st.cycHeight + 0.3) })} />
          <Field label="Колір стін">
            <Swatches value={st.wallColor} options={WALL_COLORS} onChange={(hex) => up({ wallColor: hex })} />
          </Field>
          <Field label="Колір стелі">
            <Swatches value={st.ceilingColor} options={WALL_COLORS} onChange={(hex) => up({ ceilingColor: hex })} />
          </Field>
          <Slider
            label="Навколишнє світло"
            value={Math.log10(st.ambientLux + 1)}
            min={0}
            max={3.4}
            step={0.01}
            format={() => `${Math.round(st.ambientLux)} лк`}
            onChange={(v) => up({ ambientLux: Math.round(Math.pow(10, v) - 1) })}
          />
          <p className="note">0 лк — темна студія, ~100 лк — робоче світло, ~2000 лк — «вікно вдень». Колір стін і стелі тонує відбите світло.</p>
        </div>
      </div>
    </>
  )
}

function CameraInspector() {
  const c = useScene((s) => s.camera)
  const up = useScene((s) => s.updateCamera)
  const model = useScene((s) => s.models[0])
  const body = BODY_PRESETS.find((b) => b.id === c.bodyId) ?? BODY_PRESETS[0]
  const lens = LENSES.find((l) => l.id === c.lensId) ?? LENSES[0]
  const lensOptions = LENSES.filter((l) => body.lensIds.includes(l.id) || l.id === c.lensId)
  const dist = Math.hypot(c.position[0] - c.target[0], c.position[1] - c.target[1], c.position[2] - c.target[2])
  const dof = depthOfField(c.sensorId, c.focal, c.aperture, dist)
  const p = polar(c.position, c.target)
  const fmtM = (v: number) => (Number.isFinite(v) ? `${v.toFixed(2)} м` : '∞')

  return (
    <>
      <div className="section">
        <SectionHead fr="FR.01" title="Камера і обʼєктив" />
        <div className="rows">
          <Field label="Пресет камери">
            <Select
              value={c.bodyId}
              options={BODY_PRESETS.map((b) => ({ id: b.id, label: b.name }))}
              onChange={(id) => {
                const b = BODY_PRESETS.find((x) => x.id === id)!
                const l = LENSES.find((x) => x.id === b.lensIds[0])!
                const keep = b.lensIds.includes(c.lensId)
                up({ bodyId: id, sensorId: b.sensorId, ...(keep ? {} : { lensId: l.id, focal: l.min }) })
              }}
            />
          </Field>
          <Field label="Сенсор">
            <Select value={c.sensorId} options={SENSORS.map((s) => ({ id: s.id, label: s.name }))} onChange={(sensorId) => up({ sensorId })} />
          </Field>
          <Field label="Обʼєктив">
            <Select
              value={c.lensId}
              options={lensOptions.map((l) => ({ id: l.id, label: l.name }))}
              onChange={(id) => {
                const l = LENSES.find((x) => x.id === id)!
                up({ lensId: id, focal: Math.min(l.max, Math.max(l.min, c.focal)), aperture: Math.max(l.maxAperture, c.aperture) })
              }}
            />
          </Field>
          {lens.max > lens.min && (
            <Slider label="Фокусна (зум)" value={c.focal} min={lens.min} max={lens.max} step={1} digits={0} unit="мм" accent onChange={(focal) => up({ focal })} />
          )}
          <div className="readout">
            <div>
              <div className="label">Кут огляду</div>
              <div className="v">
                {horizontalFov(c.sensorId, c.aspect, c.focal).toFixed(1)}° × {verticalFov(c.sensorId, c.aspect, c.focal).toFixed(1)}°
              </div>
            </div>
            <div>
              <div className="label">Екв. FF</div>
              <div className="v">{Math.round(equivFocal(c.sensorId, c.focal))} мм</div>
            </div>
          </div>
        </div>
      </div>

      <div className="section">
        <SectionHead fr="FR.02" title="Експозиція" />
        <div className="rows">
          <StepSlider label="Діафрагма" values={APERTURES.filter((a) => a >= lens.maxAperture - 1e-6)} value={c.aperture} format={formatAperture} accent onChange={(aperture) => up({ aperture })} />
          <StepSlider label="Витримка" values={SHUTTERS} value={c.shutter} format={formatShutter} onChange={(shutter) => up({ shutter })} />
          <StepSlider label="ISO" values={ISOS} value={c.iso} format={(v) => String(v)} onChange={(iso) => up({ iso })} />
          <Slider label="Баланс білого" value={c.wbK} min={2500} max={10000} step={50} digits={0} unit="K" onChange={(wbK) => up({ wbK })} />
          <div className="swatches">
            {WB_PRESETS.map((w) => (
              <button key={w.id} className={'lib-tab' + (c.wbK === w.k ? ' active' : '')} onClick={() => up({ wbK: w.k })} title={`${w.k} K`}>
                {w.name}
              </button>
            ))}
          </div>
          <div className="readout">
            <div>
              <div className="label">EV100</div>
              <div className="v">{ev100(c.aperture, c.shutter, c.iso).toFixed(1)}</div>
            </div>
            <div>
              <div className="label">Норма при</div>
              <div className="v">{Math.round(luxForExposure(c.aperture, c.shutter, c.iso))} лк</div>
            </div>
          </div>
          <p className="note">
            Експозиція фізична: сіра карта 18% під {Math.round(luxForExposure(c.aperture, c.shutter, c.iso))} лк дає середній тон. Коефіцієнт k = {exposureScale(c.aperture, c.shutter, c.iso).toExponential(2)}.
          </p>
        </div>
      </div>

      <div className="section">
        <SectionHead fr="FR.03" title="Кадр і позиція" />
        <div className="rows">
          <Field label="Співвідношення сторін">
            <Segmented small full value={c.aspect} options={ASPECTS.map((a) => ({ id: a.id, label: a.id }))} onChange={(aspect) => up({ aspect })} />
          </Field>
          <Slider label="Відстань до моделі" value={p.dist} min={0.6} max={10} step={0.05} unit="м" accent onChange={(d) => up({ position: fromPolar(c.target, d, p.az, c.position[1]) })} />
          <Slider label="Кут навколо моделі" value={p.az > 180 ? p.az - 360 : p.az} min={-180} max={180} step={1} digits={0} unit="°" onChange={(a) => up({ position: fromPolar(c.target, p.dist, a, c.position[1]) })} />
          <div className="row2">
            <Slider label="Висота камери" value={c.position[1]} min={0.3} max={3.2} step={0.01} unit="м" onChange={(y) => up({ position: [c.position[0], y, c.position[2]] })} />
            <Slider label="Висота цілі" value={c.target[1]} min={0} max={2.4} step={0.01} unit="м" onChange={(y) => up({ target: [c.target[0], y, c.target[2]] })} />
          </div>
          <div className="row2">
            <button className="btn" onClick={() => up({ target: modelChestPoint(model) })}>
              Навести на торс
            </button>
            <button className="btn" onClick={() => up({ target: modelFacePoint(model) })}>
              Навести на очі
            </button>
          </div>
          <div className="readout">
            <div>
              <div className="label">Фокус</div>
              <div className="v">{dist.toFixed(2)} м</div>
            </div>
            <div>
              <div className="label">ГРІП</div>
              <div className="v">{Number.isFinite(dof.total) ? `${(dof.total * 100).toFixed(0)} см` : '∞'}</div>
            </div>
            <div>
              <div className="label">Ближня межа</div>
              <div className="v">{fmtM(dof.near)}</div>
            </div>
            <div>
              <div className="label">Дальня межа</div>
              <div className="v">{fmtM(dof.far)}</div>
            </div>
          </div>
          <p className="note">Розмиття за глибиною різкості зʼявиться у фотореальному режимі Shot (Етап 5).</p>
        </div>
      </div>
    </>
  )
}

function ModelInspector({ m }: { m: ModelItem }) {
  const up = useScene((s) => s.updateModel)
  const set = (p: Partial<ModelItem>) => up(m.id, p)
  return (
    <div className="section">
      <SectionHead fr="FR.01" title="Модель" />
      <div className="rows">
        <Segmented
          full
          value={m.variant}
          onChange={(variant) => set({ variant })}
          options={[
            { id: 'female', label: 'Жіночий' },
            { id: 'male', label: 'Чоловічий' },
          ]}
        />
        <Slider label="Зріст" value={m.height} min={1.2} max={2.05} step={0.01} unit="м" accent onChange={(height) => set({ height })} />
        <Slider label="Поворот" value={m.rotationY} min={-180} max={180} step={1} digits={0} unit="°" onChange={(rotationY) => set({ rotationY })} />
        <div className="row2">
          <Slider label="X" value={m.position[0]} min={-4} max={4} step={0.01} unit="м" onChange={(x) => set({ position: [x, 0, m.position[2]] })} />
          <Slider label="Z" value={m.position[2]} min={-2} max={5} step={0.01} unit="м" onChange={(z) => set({ position: [m.position[0], 0, z] })} />
        </div>
        <Field label="Матеріал манекена">
          <Swatches
            value={m.skinColor}
            onChange={(skinColor) => set({ skinColor })}
            options={[
              { hex: '#9a958f', name: 'Нейтральний сірий' },
              { hex: '#e6e2db', name: 'Білий гіпс' },
              { hex: '#c79f84', name: 'Світла шкіра' },
              { hex: '#8a5f45', name: 'Смаглява шкіра' },
              { hex: '#4a3226', name: 'Темна шкіра' },
              { hex: '#1a1a1a', name: 'Чорний' },
            ]}
          />
        </Field>
        <p className="note">Пози, поворот голови й погляду, власні .glb моделі — Етап 4.</p>
      </div>
    </div>
  )
}

function LightInspector({ l }: { l: LightItem }) {
  const up = useScene((s) => s.updateLight)
  const model = useScene((s) => s.models[0])
  const set = (p: Partial<LightItem>) => up(l.id, p)
  const p = polar(l.position, l.target)
  const dx = l.target[0] - l.position[0]
  const dy = l.target[1] - l.position[1]
  const dz = l.target[2] - l.position[2]
  const len = Math.hypot(dx, dy, dz)
  const faceDist = Math.max(0.05, len - SOFTBOX_DEPTH)
  const tilt = (Math.atan2(-dy, Math.hypot(dx, dz)) * 180) / Math.PI
  const lux = l.enabled ? softboxIlluminance(l, faceDist) : 0

  return (
    <>
      <div className="section">
        <SectionHead fr="FR.01" title="Прилад" right={<Toggle label="" checked={l.enabled} onChange={(enabled) => set({ enabled })} />} />
        <div className="rows">
          <Field label="Тип">
            <Select
              value={String(l.watts) as '60' | '300' | '600'}
              onChange={(v) => set({ watts: Number(v), name: l.name.replace(/COB \d+/, `COB ${v}`) })}
              options={[
                { id: '60', label: 'LED COB 60 Вт' },
                { id: '300', label: 'LED COB 300 Вт' },
                { id: '600', label: 'LED COB 600 Вт' },
              ]}
            />
          </Field>
          <Slider label="Потужність" value={l.power} min={1} max={100} step={1} digits={0} unit="%" accent onChange={(power) => set({ power })} />
          <Slider label="Колірна температура" value={l.cct} min={2700} max={10000} step={50} digits={0} unit="K" onChange={(cct) => set({ cct })} />
          <Toggle label="Відкидає тінь" checked={l.castShadow} onChange={(castShadow) => set({ castShadow })} />
        </div>
      </div>
      <div className="section">
        <SectionHead fr="FR.02" title="Софтбокс" />
        <div className="rows">
          <Field label="Розмір">
            <Segmented
              small
              full
              value={`${l.boxW}x${l.boxH}`}
              onChange={(v) => {
                const [w, h] = v.split('x').map(Number)
                set({ boxW: w, boxH: h })
              }}
              options={[
                { id: '0.6x0.6', label: '60' },
                { id: '0.9x0.9', label: '90' },
                { id: '1.2x1.2', label: '120' },
                { id: '0.6x0.9', label: '60×90' },
                { id: '0.9x1.2', label: '90×120' },
              ]}
            />
          </Field>
          <div className="readout">
            <div>
              <div className="label">Втрати</div>
              <div className="v">−{softboxLossStops().toFixed(1)} ст.</div>
            </div>
            <div>
              <div className="label">Яскравість</div>
              <div className="v">{Math.round(softboxLuminance(l)).toLocaleString('uk')} кд/м²</div>
            </div>
          </div>
          <p className="note">Усі насадки з реальними розмірами, сотами й кутом розсіювання — Етап 2.</p>
        </div>
      </div>
      <div className="section">
        <SectionHead fr="FR.03" title="Позиція" />
        <div className="rows">
          <Slider label="Відстань (по підлозі)" value={p.dist} min={0.3} max={8} step={0.05} unit="м" accent onChange={(d) => set({ position: fromPolar(l.target, d, p.az, l.position[1]) })} />
          <Slider label="Кут навколо моделі" value={p.az > 180 ? p.az - 360 : p.az} min={-180} max={180} step={1} digits={0} unit="°" onChange={(a) => set({ position: fromPolar(l.target, p.dist, a, l.position[1]) })} />
          <Slider label="Висота" value={l.position[1]} min={0.4} max={3.6} step={0.01} unit="м" onChange={(y) => set({ position: [l.position[0], y, l.position[2]] })} />
          <button className="btn" onClick={() => set({ target: modelFacePoint(model) })}>
            Навести на обличчя моделі
          </button>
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
              <div className="label">Освітленість</div>
              <div className="v">{Math.round(lux)} лк</div>
            </div>
            <div>
              <div className="label">Інцидентно</div>
              <div className="v">{lux > 0 ? incidentAperture(lux) : '—'}</div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

/** Діафрагма за інцидентним виміром при поточних ISO і витримці. */
function incidentAperture(lux: number) {
  const c = useScene.getState().camera
  const N = Math.sqrt((lux * c.shutter * c.iso) / 250)
  return `f/${N.toFixed(1)}`
}

export function Inspector() {
  const sel = useScene((s) => s.selection)
  const light = useScene((s) => (sel?.type === 'light' ? s.lights.find((l) => l.id === sel.id) : undefined))
  const model = useScene((s) => (sel?.type === 'model' ? s.models.find((m) => m.id === sel.id) : undefined))
  const removeSelected = useScene((s) => s.removeSelected)
  const title = !sel || sel.type === 'studio' ? 'Студія' : sel.type === 'camera' ? 'Камера' : sel.type === 'model' ? model?.name : light?.name

  return (
    <div className="inspector-scroll">
      <div className="panel-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <div className="label">
            <span className="fr">INS</span> — ІНСПЕКТОР
          </div>
          <h2 className="panel-title" style={{ fontSize: 22 }}>
            {title}
          </h2>
        </div>
        {(sel?.type === 'light' || sel?.type === 'model') && (
          <button className="btn icon ghost" onClick={removeSelected} title="Видалити (Delete)">
            {Icon.trash}
          </button>
        )}
      </div>
      {(!sel || sel.type === 'studio') && <StudioInspector />}
      {sel?.type === 'camera' && <CameraInspector />}
      {model && <ModelInspector m={model} />}
      {light && <LightInspector l={light} />}
    </div>
  )
}
