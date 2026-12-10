import { useEffect } from 'react'
import { useUI, type MobileTab } from '../store/ui'
import { useScene } from '../store/scene'
import { useEditor } from '../three/editorObjects'

const TABS: { id: MobileTab; label: string; icon: React.ReactNode }[] = [
  {
    id: 'library',
    label: 'Світло',
    icon: (
      <svg viewBox="0 0 24 24">
        <path d="M5 9h9l4-3v12l-4-3H5z" />
        <path d="M8 15v4" />
      </svg>
    ),
  },
  {
    id: 'viewfinder',
    label: 'Кадр',
    icon: (
      <svg viewBox="0 0 24 24">
        <rect x="4" y="6" width="16" height="12" />
        <path d="M9.3 6v12M14.7 6v12M4 10h16M4 14h16" opacity="0.45" />
      </svg>
    ),
  },
  {
    id: 'inspector',
    label: 'Параметри',
    icon: (
      <svg viewBox="0 0 24 24">
        <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="10" cy="17" r="2" />
      </svg>
    ),
  },
  {
    id: 'scene',
    label: 'Сцена',
    icon: (
      <svg viewBox="0 0 24 24">
        <path d="M5 7h14M5 12h14M5 17h14" />
      </svg>
    ),
  },
  {
    id: 'gallery',
    label: 'Плівка',
    icon: (
      <svg viewBox="0 0 24 24">
        <rect x="3" y="7" width="7" height="10" />
        <rect x="14" y="7" width="7" height="10" />
      </svg>
    ),
  },
]

/** Нижня панель вкладок на телефоні: що показати під вʼюпортом. Повторний тап ховає панель. */
export function MobileTabs() {
  const tab = useUI((s) => s.mobileTab)
  const setTab = useUI((s) => s.setMobileTab)

  // Вибрав обʼєкт у вʼюпорті чи в списку — одразу його параметри.
  useEffect(
    () =>
      useScene.subscribe((s, p) => {
        if (s.selection && s.selection !== p.selection && !useEditor.getState().draggingId && window.matchMedia('(max-width: 900px)').matches) {
          const cur = useUI.getState().mobileTab
          if (cur !== 'inspector' && cur !== 'library') useUI.getState().setMobileTab('inspector')
        }
      }),
    [],
  )

  return (
    <nav className="m-tabs">
      {TABS.map((t) => (
        <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(tab === t.id ? null : t.id)}>
          {t.icon}
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  )
}
