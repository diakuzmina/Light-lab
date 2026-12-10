import { useScene } from '../store/scene'
import { Icon, Segmented } from './controls'
import { useHistory } from '../store/history'

export function Header({ onShot, onSave, onExport }: { onShot: () => void; onSave: () => void; onExport: () => void }) {
  const mode = useScene((s) => s.renderMode)
  const setMode = useScene((s) => s.setRenderMode)
  const name = useScene((s) => s.setupName)
  const setName = useScene((s) => s.setSetupName)
  const h = useHistory()
  return (
    <header className="header">
      <div className="brand">
        <span className="brand-name">DINA VISUELLE</span>
        <span className="brand-sub">Light Studio</span>
      </div>
      <input className="setup-name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} aria-label="Назва сетапу" />
      <div className="header-group">
        <button className="btn icon ghost" disabled={!h.canUndo} onClick={h.undo} title="Скасувати (Ctrl+Z)">
          {Icon.undo}
        </button>
        <button className="btn icon ghost" disabled={!h.canRedo} onClick={h.redo} title="Повторити (Ctrl+Y / Ctrl+Shift+Z)">
          {Icon.redo}
        </button>
      </div>
      <div className="header-spacer" />
      <div className="header-group">
        <button className="btn ghost" onClick={onSave} title="Сетап автоматично зберігається в браузері">
          Зберегти
        </button>
        <button className="btn ghost" onClick={onExport} title="Кадр PNG/JPG, схема світла, lighting sheet">
          Експорт
        </button>
      </div>
      <div title={mode === 'shot' ? 'Кадр рахується path tracing: реальні відбиття, мʼякі тіні, ГРІП (5–60 с)' : 'Кадр — миттєвий растровий рендер'}>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { id: 'live', label: 'Live' },
            { id: 'shot', label: 'Shot' },
          ]}
        />
      </div>
      <button className="btn primary" onClick={onShot} title="Зробити кадр (Space / P)">
        {Icon.shutter}
        Зробити кадр
      </button>
    </header>
  )
}
