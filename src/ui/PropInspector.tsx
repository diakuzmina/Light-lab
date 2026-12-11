import { useScene, type PropItem } from '../store/scene'
import { PROP_SWATCHES, getProp, mirrorSpread } from '../data/props'
import { computeMirrors } from '../lib/mirrors'
import { Field, SectionHead, Segmented, Slider, Swatches } from './controls'
import { shrinkImage } from '../three/paintings'

const PROP_COLORS: Record<string, { hex: string; name: string }[]> = {
  default: [
    { hex: '#e9e7e2', name: 'Білий' },
    { hex: '#1d1d1f', name: 'Чорний' },
    { hex: '#a07a52', name: 'Дерево' },
    { hex: '#2b2622', name: 'Темне дерево' },
    { hex: '#8e1712', name: 'Червоний' },
    { hex: '#9a958f', name: 'Сірий' },
  ],
  bottle: [
    { hex: '#2f5a36', name: 'Зелене скло' },
    { hex: '#6b3d17', name: 'Бурштин' },
    { hex: '#e9eef0', name: 'Прозоре' },
    { hex: '#1f2f55', name: 'Синє' },
  ],
}

export function PropInspector({ p }: { p: PropItem }) {
  const st = useScene()
  const d = getProp(p.type)
  const up = (patch: Partial<PropItem>) => st.updateProp(p.id, patch)
  const m = p.mirror
  const em = d.mirror || p.type === 'glass-water' ? computeMirrors(st)[p.id] : undefined
  const isGlass = p.type === 'glass-water'
  return (
    <>
      <div className="section">
        <SectionHead fr="FR.01" title={d.group === 'Дзеркала й ефекти' ? 'Ефект' : d.group === 'Фони' ? 'Фон' : d.group === 'Меблі' ? 'Меблі' : 'Реквізит'} right={<span className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>{d.meta}</span>} />
        <div className="rows">
          <Field label="Назва">
            <input className="select" placeholder={d.name} value={p.name} onChange={(e) => up({ name: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          </Field>
          {!m && !isGlass && (
            <Field label={p.type === 'canvas' ? 'Картина' : 'Колір / матеріал'}>
              <Swatches
                value={p.color}
                onChange={(color) => up({ color })}
                options={[...(PROP_SWATCHES[p.type] ?? PROP_COLORS[p.type] ?? PROP_COLORS.default), ...(p.type === 'canvas' && p.image ? [{ hex: 'custom', name: 'Своя картина', css: `center / cover url(${p.image})` }] : [])]}
              />
            </Field>
          )}
          {p.type === 'canvas' && (
            <>
              <label className="btn file-btn">
                {p.image ? 'Замінити свою картину…' : 'Завантажити свою картину чи фото…'}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f) up({ image: await shrinkImage(f), color: 'custom' })
                  }}
                />
              </label>
              <p className="note">Зображення лягає на полотно, а його низ продовжується на шлейф по підлозі. Своя картина зберігається в сетапі, але не йде в посилання (там буде стандартний пейзаж).</p>
            </>
          )}
          <div className="row2">
            <Slider label="X" value={p.position[0]} min={-4} max={4} step={0.01} unit="м" onChange={(x) => up({ position: [x, p.position[1], p.position[2]] })} />
            <Slider label="Z" value={p.position[2]} min={-2} max={5} step={0.01} unit="м" onChange={(z) => up({ position: [p.position[0], p.position[1], z] })} />
          </div>
          <Slider label={m ? 'Висота центру' : 'Висота (підставка)'} value={p.position[1]} min={0} max={2.5} step={0.01} unit="м" onChange={(y) => up({ position: [p.position[0], y, p.position[2]] })} />
          <Slider label="Поворот" value={p.yaw} min={-180} max={180} step={1} digits={0} unit="°" onChange={(yaw) => up({ yaw })} />
          {m && <Slider label="Нахил" value={p.pitch} min={-90} max={90} step={1} digits={0} unit="°" onChange={(pitch) => up({ pitch })} />}
          {d.seat && <p className="note">Висота сидіння {Math.round(d.seat * 100)} см. Для сидячих поз модель ставиться над предметом.</p>}
        </div>
      </div>

      {m && (
        <div className="section">
          <SectionHead fr="FR.02" title={p.type === 'liquid' ? 'Рідке дзеркало' : 'Дзеркало'} />
          <div className="rows">
            <div className="row2">
              <Slider label="Ширина" value={m.w} min={0.2} max={2} step={0.01} unit="м" onChange={(w) => st.updateMirror(p.id, p.type === 'mirror-round' ? { w, h: w } : { w })} />
              {p.type !== 'mirror-round' && <Slider label="Висота" value={m.h} min={0.2} max={2} step={0.01} unit="м" onChange={(h) => st.updateMirror(p.id, { h })} />}
            </div>
            <Slider label="Вигин (− увігнуте / + опукле)" value={m.bend} min={-1} max={1} step={0.01} format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`} onChange={(bend) => st.updateMirror(p.id, { bend })} />
            <Slider label="Хвиля" value={m.wave} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(wave) => st.updateMirror(p.id, { wave })} />
            {m.wave > 0 && <Slider label="Частота хвилі" value={m.waveFreq} min={0.5} max={8} step={0.1} digits={1} onChange={(waveFreq) => st.updateMirror(p.id, { waveFreq })} />}
            <Slider label="Зімʼятість" value={m.crumple} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(crumple) => st.updateMirror(p.id, { crumple })} />
            <Slider label="Яскравість відбиття" value={m.reflect} min={0.3} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(reflect) => st.updateMirror(p.id, { reflect })} />
            <Segmented
              full
              small
              value={m.animate ? 'on' : 'off'}
              onChange={(v) => st.updateMirror(p.id, { animate: v === 'on' })}
              options={[
                { id: 'off', label: 'Нерухома' },
                { id: 'on', label: 'Плівка рухається' },
              ]}
            />
          </div>
        </div>
      )}

      {(m || isGlass) && (
        <div className="section">
          <SectionHead fr={m ? 'FR.03' : 'FR.02'} title="Відбите світло" />
          <div className="rows">
            <div className="readout">
              <div>
                <div className="label">Падає на поверхню</div>
                <div className="v">{em ? Math.round(em.incomingLux).toLocaleString('uk') : 0} лк</div>
              </div>
              <div>
                <div className="label">Пучок</div>
                <div className="v">{em && em.I > 0.01 ? `${Math.round(((em.half * 2 * 180) / Math.PI))}° · ${Math.round(em.I).toLocaleString('uk')} кд` : '—'}</div>
              </div>
              {m && (
                <div>
                  <div className="label">Розсіювання</div>
                  <div className="v">{Math.round(mirrorSpread(m) * 100)}%</div>
                </div>
              )}
            </div>
            <p className="note">
              {isGlass
                ? 'Склянка збирає світло найсильнішого приладу в каустичну пляму позаду себе.'
                : 'Відбиття за законом r = 2(n·l)n − l. Пласке дзеркало дає чітку пляму своєї форми, деформована плівка — сітку каустик. Точні каустики — у «Точному кадрі».'}
            </p>
          </div>
        </div>
      )}
    </>
  )
}
