import { useCallback, useEffect, useState } from 'react'
import { Header } from './ui/Header'
import { Library } from './ui/Library'
import { Inspector } from './ui/Inspector'
import { SceneList } from './ui/SceneList'
import { ViewfinderPanel } from './ui/Viewfinder'
import { Gallery } from './ui/Gallery'
import { Viewport } from './three/Viewport'
import { useScene } from './store/scene'
import { takeShot } from './ui/capture'
import { ShotOverlay } from './ui/ShotOverlay'
import { ExportDialog } from './ui/ExportDialog'
import { PresetsDialog } from './ui/Presets'
import { SetupsDialog } from './ui/Setups'
import { StartScreen } from './ui/StartScreen'
import { history } from './store/history'
import { focusSelected } from './three/focus'
import { useUI } from './store/ui'
import { useTools } from './store/tools'
import { saveCurrent } from './lib/setups'
import { applyLang } from './i18n/translate'
import { MobileTabs } from './ui/MobileTabs'
import { Tour, tourSeen } from './ui/Tour'

export default function App() {
  const [flash, setFlash] = useState(0)
  const toast = useUI((s) => s.toast)
  const say = useUI((s) => s.say)
  const exportOpen = useUI((s) => s.exportOpen)
  const presetsOpen = useUI((s) => s.presetsOpen)
  const setupsOpen = useUI((s) => s.setupsOpen)
  const startOpen = useUI((s) => s.startOpen)

  // Перший запуск: після стартового екрана (і пресетів, якщо пішли туди) — показати тур.
  useEffect(() => {
    if (tourSeen()) return
    let done = false
    return useUI.subscribe((s, p) => {
      const busy = (u: typeof s) => u.startOpen || u.presetsOpen || u.setupsOpen
      if (!done && busy(p) && !busy(s)) {
        done = true
        setTimeout(() => useUI.getState().setTourOpen(true), 350)
      }
    })
  }, [])
  const mobileTab = useUI((s) => s.mobileTab)
  const [presentation, setPresentation] = useState(false)

  const shot = useCallback(() => takeShot(() => setFlash((f) => f + 1)), [])

  const lang = useTools((s) => s.lang)
  useEffect(() => applyLang(lang), [lang])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const ui = useUI.getState()
      if (ui.exportOpen || ui.galleryModal || ui.presetsOpen || ui.setupsOpen || ui.startOpen || ui.tourOpen) return
      const st = useScene.getState()
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.code === 'KeyZ') {
        e.preventDefault()
        if (e.shiftKey) history.getState().redo()
        else history.getState().undo()
        return
      }
      if (mod && e.code === 'KeyY') {
        e.preventDefault()
        history.getState().redo()
        return
      }
      if (mod && e.code === 'KeyD') {
        e.preventDefault()
        st.duplicateSelected()
        return
      }
      if (mod) return
      if (e.code === 'KeyG') st.setGizmoMode('translate')
      else if (e.code === 'KeyR') st.setGizmoMode('rotate')
      else if (e.code === 'KeyF') focusSelected()
      else if (e.code === 'KeyM') useTools.getState().setMeter(!useTools.getState().meter)
      else if (e.code === 'Space' || e.key === 'p' || e.key === 'P' || e.key === 'з' || e.key === 'З') {
        e.preventDefault()
        shot()
      } else if (e.code === 'KeyT') st.setView('top')
      else if (e.code === 'KeyC') st.setView('camera')
      else if (e.code === 'KeyO') st.setView('orbit')
      else if (e.code === 'KeyH') {
        setPresentation((v) => {
          // презентація: лише кадр — вид через обʼєктив
          if (!v) st.setView('camera')
          return !v
        })
      }
      else if (e.key === 'Escape') {
        if (st.viewfinderExpanded) st.setViewfinderExpanded(false)
        else st.select(null)
        setPresentation(false)
      } else if (e.key === 'Delete' || e.key === 'Backspace') st.removeSelected()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shot])

  return (
    <div className={'app' + (presentation ? ' presentation' : '')} data-mtab={mobileTab ?? 'none'}>
      <Header
        onShot={shot}
        onSave={async () => {
          const e = await saveCurrent()
          say(`Збережено «${e.name}» у сетапах`)
        }}
        onExport={() => useUI.getState().openExport()}
      />
      <Library />
      <div className="viewport-area">
        <Viewport />
      </div>
      <aside className="inspector">
        <div className="pane pane-viewfinder">
          <ViewfinderPanel />
        </div>
        <div className="pane pane-inspector">
          <Inspector />
        </div>
        <div className="pane pane-scene">
          <SceneList />
        </div>
      </aside>
      <Gallery />
      <MobileTabs />
      {flash > 0 && <div key={flash} className="flash" />}
      {toast && <div className="toast">{toast}</div>}
      <ShotOverlay />
      {exportOpen && <ExportDialog />}
      {presetsOpen && <PresetsDialog />}
      {setupsOpen && <SetupsDialog />}
      {startOpen && <StartScreen />}
      <Tour />
    </div>
  )
}
