import { useScene } from '../store/scene'
import { Icon, Segmented } from './controls'

export function Header({ onShot, onSave }: { onShot: () => void; onSave: () => void }) {
  const name = useScene((s) => s.setupName)
  const setName = useScene((s) => s.setSetupName)
  return (
    <header className="header">
      <div className="brand">
        <span className="brand-name">DINA VISUELLE</span>
        <span className="brand-sub">Light Studio</span>
      </div>
      <input className="setup-name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} aria-label="Назва сетапу" />
      <div className="header-group">
        <button className="btn icon ghost" disabled title="Скасувати (Ctrl+Z) — Етап 2">
          {Icon.undo}
        </button>
        <button className="btn icon ghost" disabled title="Повторити (Ctrl+Y) — Етап 2">
          {Icon.redo}
        </button>
      </div>
      <div className="header-spacer" />
      <div className="header-group">
        <button className="btn ghost" onClick={onSave} title="Сетап автоматично зберігається в браузері">
          Зберегти
        </button>
        <button className="btn ghost" disabled title="Експорт кадру, схеми й lighting sheet — Етап 5">
          Експорт
        </button>
      </div>
      <Segmented
        value="live"
        onChange={() => {}}
        options={[
          { id: 'live', label: 'Live' },
          { id: 'shot', label: 'Shot', disabled: true },
        ]}
      />
      <button className="btn primary" onClick={onShot} title="Зробити кадр (Space / P)">
        {Icon.shutter}
        Зробити кадр
      </button>
    </header>
  )
}
