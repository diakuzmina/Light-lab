import { ROOMS } from '../data/rooms'
import { useScene, isLightActive, lightLabel, panelLabel, propLabel, type Selection } from '../store/scene'
import { getProp } from '../data/props'
import { getPanel } from '../data/panels'
import { GROUPS } from '../data/fixtures'
import { MAX_SHADOW_LIGHTS } from '../three/editorObjects'
import { Icon, SectionHead } from './controls'
import { useKit, activeKit, sceneUsage, shortages } from '../store/kit'
import { useUI } from '../store/ui'

type Row = {
  key: string
  sel: Selection
  name: string
  tag: string
  visible?: boolean
  locked?: boolean
  dim?: boolean
  toggle?: () => void
  lock?: () => void
  solo?: () => void
  soloOn?: boolean
}

export function SceneList() {
  const s = useScene()
  const isSel = (x: Selection) =>
    JSON.stringify(x) === JSON.stringify(s.selection) || (s.selection?.type === 'joint' && x?.type === 'model' && x.id === s.selection.id)
  const usedGroups = GROUPS.filter((g) => s.lights.some((l) => l.group === g))
  const kit = useKit((k) => activeKit(k))
  const missing = kit ? shortages(kit, sceneUsage(s.lights, s.panels)) : []
  const shadowCasters = s.lights.filter((l) => l.castShadow && isLightActive(l, s)).length

  const rows: Row[] = [
    { key: 'studio', sel: { type: 'studio' }, name: ROOMS.find((r) => r.id === s.studio.roomId)?.name ?? (s.studio.cyc === false ? 'Кімната без цикло' : `Студія · цикло ${s.studio.cycShape}`), tag: 'BG' },
    {
      key: 'camera',
      sel: { type: 'camera' },
      name: `Камера · ${Math.round(s.camera.focal)} мм`,
      tag: 'CAM',
      visible: s.camera.visible,
      locked: s.camera.locked,
      toggle: () => s.updateCamera({ visible: !s.camera.visible }),
      lock: () => s.updateCamera({ locked: !s.camera.locked }),
    },
    ...s.models.map((m) => ({
      key: m.id,
      sel: { type: 'model', id: m.id } as Selection,
      name: m.name,
      tag: 'MOD',
      visible: m.visible,
      locked: m.locked,
      toggle: () => s.updateModel(m.id, { visible: !m.visible }),
      lock: () => s.updateModel(m.id, { locked: !m.locked }),
    })),
    ...s.lights.map((l) => ({
      key: l.id,
      sel: { type: 'light', id: l.id } as Selection,
      name: lightLabel(l),
      tag: `${l.group}${l.channel}`,
      visible: l.visible,
      locked: l.locked,
      dim: !isLightActive(l, s),
      toggle: () => s.updateLight(l.id, { visible: !l.visible }),
      lock: () => s.updateLight(l.id, { locked: !l.locked }),
      solo: () => s.setSolo(s.soloId === l.id ? null : l.id),
      soloOn: s.soloId === l.id,
    })),
    ...s.panels.map((p) => {
      const k = getPanel(p.typeId).kind
      return {
        key: p.id,
        sel: { type: 'panel', id: p.id } as Selection,
        name: panelLabel(p),
        tag: k === 'flag' ? 'FLG' : k === 'neg' ? 'NEG' : k === 'scrim' ? 'SCR' : 'REF',
        visible: p.visible,
        locked: p.locked,
        toggle: () => s.updatePanel(p.id, { visible: !p.visible }),
        lock: () => s.updatePanel(p.id, { locked: !p.locked }),
      }
    }),
    ...s.props.map((p) => ({
      key: p.id,
      sel: { type: 'prop', id: p.id } as Selection,
      name: propLabel(p),
      tag: getProp(p.type).mirror ? 'MIR' : p.type === 'glass-water' ? 'FX' : 'PRP',
      visible: p.visible,
      locked: p.locked,
      toggle: () => s.updateProp(p.id, { visible: !p.visible }),
      lock: () => s.updateProp(p.id, { locked: !p.locked }),
    })),
  ]

  return (
    <div className="scene-list">
      <div className="section-head">
        <SectionHead
          fr="SC"
          title={`Сцена · ${rows.length}`}
          right={
            usedGroups.length > 0 && (
              <div className="groups" title="Групи як на пульті: клік — вимкнути/увімкнути групу">
                {usedGroups.map((g) => (
                  <button key={g} className={'grp' + (s.groupsOff.includes(g) ? ' off' : '')} onClick={() => s.toggleGroup(g)}>
                    {g}
                  </button>
                ))}
              </div>
            )
          }
        />
      </div>
      {shadowCasters > MAX_SHADOW_LIGHTS && <div className="note scene-hint">Тіні в Live — для {MAX_SHADOW_LIGHTS} найсильніших приладів, решта без тіней.</div>}
      {missing.length > 0 && (
        <button className="note scene-hint kit-hint" onClick={() => useUI.getState().setKitOpen(true)} title="Відкрити профіль обладнання">
          Бракує в «{kit!.name}»: {missing.slice(0, 3).map((m) => `${m.name} (${m.have}/${m.need})`).join(', ')}
          {missing.length > 3 ? ` і ще ${missing.length - 3}` : ''}
        </button>
      )}
      {s.soloId && (
        <button className="note scene-hint solo-hint" onClick={() => s.setSolo(null)}>
          Соло увімкнено — клік, щоб вимкнути
        </button>
      )}
      <div className="scene-items">
        {rows.map((r) => (
          <div key={r.key} className={'scene-item' + (isSel(r.sel) ? ' active' : '') + (r.dim ? ' dim' : '')} onClick={() => s.select(r.sel)} role="button">
            <span className="idx">{r.tag}</span>
            <span className="nm">{r.name}</span>
            <span className="tools">
              {r.solo && (
                <button className={'eye' + (r.soloOn ? ' on' : '')} title="Соло" onClick={(e) => (e.stopPropagation(), r.solo!())}>
                  {Icon.solo}
                </button>
              )}
              {r.lock && (
                <button className={'eye' + (r.locked ? ' on' : '')} title={r.locked ? 'Розблокувати' : 'Заблокувати'} onClick={(e) => (e.stopPropagation(), r.lock!())}>
                  {r.locked ? Icon.lock : Icon.unlock}
                </button>
              )}
              {r.toggle && (
                <button className="eye" title={r.visible ? 'Сховати' : 'Показати'} onClick={(e) => (e.stopPropagation(), r.toggle!())}>
                  {r.visible ? Icon.eye : Icon.eyeOff}
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
