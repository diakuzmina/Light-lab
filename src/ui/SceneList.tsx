import { useScene, type Selection } from '../store/scene'
import { Icon, SectionHead } from './controls'

export function SceneList() {
  const s = useScene()
  const isSel = (x: Selection) => JSON.stringify(x) === JSON.stringify(s.selection)
  const rows: { key: string; sel: Selection; name: string; visible?: boolean; toggle?: () => void; tag: string }[] = [
    { key: 'studio', sel: { type: 'studio' }, name: `Студія · цикло ${s.studio.cycShape}`, tag: 'BG' },
    {
      key: 'camera',
      sel: { type: 'camera' },
      name: `Камера · ${Math.round(s.camera.focal)} мм`,
      tag: 'CAM',
      visible: s.camera.visible,
      toggle: () => s.updateCamera({ visible: !s.camera.visible }),
    },
    ...s.models.map((m) => ({
      key: m.id,
      sel: { type: 'model', id: m.id } as Selection,
      name: m.name,
      tag: 'MOD',
      visible: m.visible,
      toggle: () => s.updateModel(m.id, { visible: !m.visible }),
    })),
    ...s.lights.map((l) => ({
      key: l.id,
      sel: { type: 'light', id: l.id } as Selection,
      name: l.name,
      tag: 'LGT',
      visible: l.visible,
      toggle: () => s.updateLight(l.id, { visible: !l.visible }),
    })),
  ]
  return (
    <div className="scene-list">
      <div className="section-head">
        <SectionHead fr="SC" title={`Сцена · ${rows.length}`} />
      </div>
      <div className="scene-items">
        {rows.map((r) => (
          <div key={r.key} className={'scene-item' + (isSel(r.sel) ? ' active' : '')} onClick={() => s.select(r.sel)} role="button">
            <span className="idx">{r.tag}</span>
            <span className="nm">{r.name}</span>
            {r.toggle ? (
              <button
                className="eye"
                title={r.visible ? 'Сховати' : 'Показати'}
                onClick={(e) => {
                  e.stopPropagation()
                  r.toggle!()
                }}
              >
                {r.visible ? Icon.eye : Icon.eyeOff}
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
