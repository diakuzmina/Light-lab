import { useState } from 'react'
import { useScene } from '../store/scene'
import { Icon } from './controls'
import { useHistory } from '../store/history'
import { useUI } from '../store/ui'
import { useTools } from '../store/tools'
import { shareCurrentSetup } from '../lib/share'

export function Header({ onShot, onSave, onExport }: { onShot: (exact?: boolean) => void; onSave: () => void; onExport: () => void }) {
  const name = useScene((s) => s.setupName)
  const setName = useScene((s) => s.setSetupName)
  const h = useHistory()
  const lang = useTools((s) => s.lang)
  const setLang = useTools((s) => s.setLang)
  const [menu, setMenu] = useState(false)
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
      <button className="btn icon ghost m-only" data-tour="menu" onClick={() => setMenu((v) => !v)} aria-label="Меню" title="Меню">
        <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="1.6" fill="none">
          <path d={menu ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} />
        </svg>
      </button>
      <div className={'header-group header-menu' + (menu ? ' open' : '')} onClick={() => setMenu(false)}>
        <button className="btn ghost ai" onClick={() => useUI.getState().setAssistantOpen(true)} title="Опиши кадр словами — асистент збере світло, фон, локацію (/)">
          ✦ Асистент
        </button>
        <button className="btn ghost" data-tour="presets" onClick={() => useUI.getState().openPresets()} title="Готові схеми світла з поясненнями">
          Пресети
        </button>
        <button className="btn ghost" onClick={() => useUI.getState().openSetups()} title="Збережені сетапи, імпорт і експорт JSON">
          Сетапи
        </button>
        <button className="btn ghost" onClick={() => useUI.getState().setKitOpen(true)} title="Профілі обладнання: що є в студії">
          Обладнання
        </button>
        <button className="btn ghost share" data-tour="share" onClick={() => shareCurrentSetup()} title="Скопіювати посилання на цей сетап (Ctrl+Shift+S)">
          {Icon.share}
          <span className="lbl">Поділитись</span>
        </button>
        <button className="btn ghost" onClick={onSave} title="Зберегти копію сетапу в списку (поточна сцена й так зберігається автоматично)">
          Зберегти
        </button>
        <button className="btn ghost" onClick={onExport} title="Кадр PNG/JPG, схема світла, lighting sheet">
          Експорт
        </button>
        <button className="btn ghost m-only" onClick={() => onShot(true)} title="Рахується як справжнє фото: відбите світло, мʼякі тіні">
          Точний кадр
        </button>
        <button className="btn ghost m-only" onClick={() => useUI.getState().setTourOpen(true)} title="Короткий тур по інтерфейсу">
          Як користуватись
        </button>
        <button className="btn ghost d-only" data-tour="help" onClick={() => useUI.getState().setShortcutsOpen(true)} title="Гарячі клавіші й тур (?)">
          ?
        </button>
        <button className="btn ghost lang m-only" onClick={() => setLang(lang === 'uk' ? 'en' : 'uk')}>
          <span className={lang === 'uk' ? 'on' : ''}>UA</span>/<span className={lang === 'en' ? 'on' : ''}>EN</span>
        </button>
      </div>
      <button className="btn ghost lang d-only" onClick={() => setLang(lang === 'uk' ? 'en' : 'uk')} title="Мова інтерфейсу / Interface language">
        <span className={lang === 'uk' ? 'on' : ''}>UA</span>/<span className={lang === 'en' ? 'on' : ''}>EN</span>
      </button>
      <button className="btn exact d-only" onClick={() => onShot(true)} title="Точний кадр: рахується як справжнє фото — відбите світло, мʼякі тіні, відблиски. Займає від півхвилини (Shift+Space)">
        Точний кадр
      </button>
      <button className="btn primary" data-tour="shot" onClick={() => onShot()} title="Зробити кадр — миттєво, як у видошукачі (Space / P)">
        {Icon.shutter}
        <span className="lbl">Зробити кадр</span>
      </button>
    </header>
  )
}
