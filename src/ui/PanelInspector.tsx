import { useScene, modelChestPoint, type PanelItem } from '../store/scene'
import { getPanel, PANELS, PANEL_GROUPS, SURFACES, panelArea } from '../data/panels'
import { computeBounce } from '../lib/bounce'
import { lightLabel } from '../store/scene'
import { Field, SectionHead, Slider } from './controls'
import { useTools } from '../store/tools'

function polar(p: PanelItem, target: [number, number, number]) {
  const dx = p.position[0] - target[0]
  const dz = p.position[2] - target[2]
  return { dist: Math.hypot(dx, dz), az: ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360 }
}

export function PanelInspector({ p }: { p: PanelItem }) {
  const st = useScene()
  const aimPick = useTools((t) => t.aimPick)
  const d = getPanel(p.typeId)
  const up = (patch: Partial<PanelItem>) => st.updatePanel(p.id, patch)
  const b = computeBounce(st)
  const em = b.panels[p.id]
  const chest = modelChestPoint(st.models[0])
  const pol = polar(p, chest)
  const main = em?.mainLightId ? st.lights.find((l) => l.id === em.mainLightId) : undefined
  const rel = em && em.modelLux > 0 && b.keyLux > 0 ? Math.log2(em.modelLux / b.keyLux) : null
  const kindText =
    d.kind === 'flag'
      ? 'Прапор блокує світло і відкидає реальну тінь. Тіні від прапора дають прилади з тіньовою картою; мʼяку частину світла софтбоксів прапор послаблює, якщо закриває їх від моделі.'
      : d.kind === 'neg'
        ? 'Негативна заливка: чорна площина поруч із моделлю «забирає» відбите світло, тіньовий бік стає глибшим.'
        : d.kind === 'scrim'
          ? 'Рама дифузії, освітлена ззаду, стає новим мʼяким джерелом. Його розмір — освітлена пляма тканини.'
          : 'Відбивач стає новим джерелом. Біле дає мʼяке світло, срібло й золото — спрямований блік у напрямку відбиття.'

  const setPos = (dist: number, az: number) => {
    const a = (az * Math.PI) / 180
    up({ position: [chest[0] + Math.sin(a) * dist, p.position[1], chest[2] + Math.cos(a) * dist] })
  }

  return (
    <>
      <div className="section">
        <SectionHead fr="FR.01" title={d.kind === 'scrim' ? 'Рама і тканина' : 'Панель'} />
        <div className="rows">
          <select className="select" value={p.typeId} onChange={(e) => up({ typeId: e.target.value })}>
            {PANEL_GROUPS.map((g) => (
              <optgroup key={g.kind} label={g.label}>
                {PANELS.filter((x) => x.kind === g.kind).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <Field label="Назва">
            <input className="select" placeholder={d.name} value={p.name} onChange={(e) => up({ name: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          </Field>
          {d.surfaces.length > 1 && (
            <Field label={d.kind === 'scrim' ? 'Тканина' : 'Поверхня'}>
              <div className="surface-list">
                {d.surfaces.map((sid) => (
                  <button key={sid} className={'surface' + (p.surface === sid ? ' active' : '')} onClick={() => up({ surface: sid })} title={SURFACES[sid].name}>
                    <span className="sw" style={{ background: SURFACES[sid].hex }} />
                    {SURFACES[sid].name}
                  </button>
                ))}
              </div>
            </Field>
          )}
          {d.flip && (
            <button className="btn" onClick={() => up({ surface: p.surface === 'black' ? 'white' : 'black', yaw: (p.yaw + 180) % 360 })}>
              Перевернути іншим боком ({p.surface === 'black' ? 'білим' : 'чорним'} до моделі)
            </button>
          )}
          <div className="readout">
            <div>
              <div className="label">Розмір</div>
              <div className="v">
                {d.shape === 'disc' ? `Ø${Math.round(d.w * 100)} см` : `${Math.round(d.w * 100)}×${Math.round(d.h * 100)} см`} · {panelArea(d).toFixed(2)} м²
              </div>
            </div>
            <div>
              <div className="label">{d.kind === 'scrim' ? 'Пропускання' : 'Відбиття'}</div>
              <div className="v">
                {d.kind === 'scrim'
                  ? `${Math.round((SURFACES[p.surface].transmit ?? 0) * 100)}% · −${Math.log2(1 / (SURFACES[p.surface].transmit ?? 1)).toFixed(1)} ст.`
                  : `${Math.round(SURFACES[p.surface].reflect * 100)}%${SURFACES[p.surface].spec ? ' · дзеркальне' : ''}`}
              </div>
            </div>
          </div>
          <p className="note">{kindText}</p>
        </div>
      </div>

      <div className="section">
        <SectionHead fr="FR.02" title="Світло" />
        <div className="rows">
          <div className="readout">
            <div>
              <div className="label">{d.kind === 'scrim' ? 'Падає ззаду' : 'Падає на панель'}</div>
              <div className="v">{em ? `${Math.round(em.incomingLux).toLocaleString('uk')} лк` : '—'}</div>
            </div>
            <div>
              <div className="label">Від приладу</div>
              <div className="v">{main ? lightLabel(main) : '—'}</div>
            </div>
            {(d.kind === 'reflector' || d.kind === 'scrim') && (
              <>
                <div>
                  <div className="label">На модель</div>
                  <div className="v">{em && em.modelLux > 0.5 ? `${Math.round(em.modelLux).toLocaleString('uk')} лк` : '—'}</div>
                </div>
                <div>
                  <div className="label">Відносно ключа</div>
                  <div className="v">{rel != null ? `${rel >= 0 ? '+' : ''}${rel.toFixed(1)} ст. · 1:${Math.pow(2, Math.max(0, -rel)).toFixed(1)}` : '—'}</div>
                </div>
              </>
            )}
          </div>
          {d.kind === 'reflector' && em && em.incomingLux < 1 && <p className="note warn">На лицьовий бік не падає світло. Розверни відбивач до приладу або натисни «Відбити на модель».</p>}
          {d.kind === 'scrim' && em && em.incomingLux < 1 && <p className="note warn">Скрім працює, коли прилад світить у нього ззаду (з боку, протилежного стрілці).</p>}
        </div>
      </div>

      <div className="section">
        <SectionHead fr="FR.03" title="Позиція і поворот" />
        <div className="rows">
          <Slider label="Відстань до моделі" value={pol.dist} min={0.2} max={8} step={0.05} unit="м" accent onChange={(v) => setPos(v, pol.az)} />
          <Slider label="Кут навколо моделі" value={pol.az > 180 ? pol.az - 360 : pol.az} min={-180} max={180} step={1} digits={0} unit="°" onChange={(a) => setPos(pol.dist, a)} />
          <Slider label="Висота центру" value={p.position[1]} min={0.05} max={st.studio.roomHeight - 0.2} step={0.01} unit="м" onChange={(y) => up({ position: [p.position[0], y, p.position[2]] })} />
          <Slider label="Поворот (рискання)" value={p.yaw} min={-180} max={180} step={1} digits={0} unit="°" onChange={(yaw) => up({ yaw })} />
          <Slider label="Нахил" value={p.pitch} min={-90} max={90} step={1} digits={0} unit="°" onChange={(pitch) => up({ pitch })} />
          <Slider label="Поворот у площині" value={p.roll} min={-90} max={90} step={1} digits={0} unit="°" onChange={(roll) => up({ roll })} />
          <div className="row2">
            <button className="btn" onClick={() => st.aimPanel(p.id, 'model')}>
              Лицем до моделі
            </button>
            {d.kind === 'reflector' && (
              <button className="btn" onClick={() => st.aimPanel(p.id, 'bounce')} title="Нормаль — бісектриса між напрямом на найсильніший прилад і на модель">
                Відбити на модель
              </button>
            )}
          </div>
          <button className={'btn' + (aimPick ? ' primary' : '')} onClick={() => useTools.getState().setAimPick(!aimPick)}>
            {aimPick ? 'Торкнись точки у сцені…' : 'Розвернути до будь-якої точки · A'}
          </button>
        </div>
      </div>
    </>
  )
}
