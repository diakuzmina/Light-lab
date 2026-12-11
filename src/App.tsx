import { useCallback, useEffect, useState } from 'react'
import { Header } from './ui/Header'
import { Library } from './ui/Library'
import { Inspector } from './ui/Inspector'
import { SceneList } from './ui/SceneList'
import { ViewfinderPanel } from './ui/Viewfinder'
import { Gallery } from './ui/Gallery'
import { Viewport } from './three/Viewport'
import { useScene } from './store/scene'
import { takeShot, saveSceneShot, saveSchemeShot } from './ui/capture'
import { ShotOverlay } from './ui/ShotOverlay'
import { ExportDialog } from './ui/ExportDialog'
import { PresetsDialog } from './ui/Presets'
import { AssistantDialog } from './ui/Assistant'
import { RoomPlanDialog } from './ui/RoomPlan'
import { SetupsDialog } from './ui/Setups'
import { StartScreen } from './ui/StartScreen'
import { history } from './store/history'
import { focusSelected } from './three/focus'
import { useUI } from './store/ui'
import { WORK_ON, useTools } from './store/tools'
import { saveCurrent } from './lib/setups'
import { applyLang } from './i18n/translate'
import { MobileTabs } from './ui/MobileTabs'
import { Tour, tourSeen } from './ui/Tour'
import { KitDialog, IncomingDialog } from './ui/Kit'
import { readSharedHash, shareCurrentSetup } from './lib/share'
import { useKit, parseKit } from './store/kit'
import { ShortcutsDialog } from './ui/Shortcuts'
import * as hk from './lib/hotkeys'
import { lightLabel } from './store/scene'
import { formatImpulse } from './lib/lightPhysics'
import { getFixture } from './data/fixtures'

export default function App() {
  const [flash, setFlash] = useState(0)
  const toast = useUI((s) => s.toast)
  const say = useUI((s) => s.say)
  const exportOpen = useUI((s) => s.exportOpen)
  const presetsOpen = useUI((s) => s.presetsOpen)
  const assistantOpen = useUI((s) => s.assistantOpen)
  const planOpen = useUI((s) => s.planOpen)
  const setupsOpen = useUI((s) => s.setupsOpen)
  const startOpen = useUI((s) => s.startOpen)
  const shortcutsOpen = useUI((s) => s.shortcutsOpen)
  const kitOpen = useUI((s) => s.kitOpen)

  // Сетап чи профіль обладнання за посиланням (#s=… / #kit=…) — на старті й коли хеш змінився.
  useEffect(() => {
    const take = async () => {
      const p = await readSharedHash()
      if (!p) return
      const ui = useUI.getState()
      if (p.kind === 'error') return ui.say(p.message)
      ui.setStartOpen(false)
      if (p.kind === 'setup') return ui.setIncoming(p.doc)
      const k = parseKit(p.data)
      if (!k) return ui.say('Посилання на профіль пошкоджене')
      useKit.getState().addKit(k.name, k.items)
      ui.setKitOpen(true)
      ui.say(`Профіль «${k.name}» додано`)
    }
    take()
    window.addEventListener('hashchange', take)
    return () => window.removeEventListener('hashchange', take)
  }, [])

  // Перший запуск: після стартового екрана (і пресетів, якщо пішли туди) — показати тур.
  useEffect(() => {
    if (tourSeen()) return
    let done = false
    return useUI.subscribe((s, p) => {
      const busy = (u: typeof s) => u.startOpen || u.presetsOpen || u.assistantOpen || u.planOpen || u.setupsOpen || !!u.incoming || u.kitOpen
      if (!done && busy(p) && !busy(s)) {
        done = true
        setTimeout(() => useUI.getState().setTourOpen(true), 350)
      }
    })
  }, [])
  const mobileTab = useUI((s) => s.mobileTab)
  const [presentation, setPresentation] = useState(false)

  const shot = useCallback((exact = false) => takeShot(() => setFlash((f) => f + 1), exact), [])

  const lang = useTools((s) => s.lang)
  useEffect(() => applyLang(lang), [lang])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const ui = useUI.getState()
      if (ui.exportOpen || ui.galleryModal || ui.presetsOpen || ui.assistantOpen || ui.planOpen || ui.setupsOpen || ui.startOpen || ui.tourOpen || ui.shortcutsOpen || ui.kitOpen || ui.incoming) return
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
      if (mod && e.code === 'KeyC') {
        if (window.getSelection()?.toString()) return // звичайне копіювання тексту
        if (hk.copySelected()) {
          e.preventDefault()
          ui.say('Скопійовано — Ctrl+V, щоб вставити')
        }
        return
      }
      if (mod && e.code === 'KeyV') {
        if (hk.paste()) e.preventDefault()
        return
      }
      if (mod && e.shiftKey && e.code === 'KeyS') {
        e.preventDefault()
        void shareCurrentSetup()
        return
      }
      if (mod && e.code === 'KeyS') {
        e.preventDefault()
        void saveCurrent().then((x) => ui.say(`Збережено «${x.name}» у сетапах`))
        return
      }
      if (mod && e.code === 'KeyE') {
        e.preventDefault()
        ui.openExport()
        return
      }
      if (mod || e.altKey) return
      if (e.key === '?' || (e.code === 'Slash' && e.shiftKey) || e.key === 'F1') {
        e.preventDefault()
        ui.setShortcutsOpen(true)
        return
      }
      // стрілки: точний зсув по підлозі; PgUp/PgDn — висота
      const step = e.shiftKey ? 0.25 : 0.05
      const arrows: Record<string, [number, number, number]> = {
        ArrowLeft: [-step, 0, 0],
        ArrowRight: [step, 0, 0],
        ArrowUp: [0, 0, -step],
        ArrowDown: [0, 0, step],
        PageUp: [0, step, 0],
        PageDown: [0, -step, 0],
      }
      if (arrows[e.key] && st.selection) {
        e.preventDefault()
        hk.nudge(...arrows[e.key])
        return
      }
      if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
        const l = hk.stepPower(e.code === 'BracketRight' ? 1 : -1)
        if (l) {
          const fx = getFixture(l.fixtureId)
          ui.say(`${lightLabel(l)}: ${fx.category === 'impulse' ? formatImpulse(l.power) : Math.round(l.power) + '%'}`)
        }
        return
      }
      if (e.code === 'Tab') {
        // не заважати звичайній навігації Tab по кнопках
        if (tag !== 'BODY' && tag !== 'CANVAS') return
        if (hk.cycleLight(e.shiftKey ? -1 : 1)) e.preventDefault()
        return
      }
      if (/^Digit[1-9]$/.test(e.code)) {
        hk.selectLightByIndex(Number(e.code.slice(5)) - 1)
        return
      }
      if (e.code === 'KeyK') {
        e.preventDefault()
        void saveSceneShot()
        return
      }
      if (e.code === 'Slash' && !e.shiftKey) {
        e.preventDefault()
        useUI.getState().setAssistantOpen(true)
        return
      }
      if (e.code === 'KeyJ') {
        e.preventDefault()
        void saveSchemeShot()
        return
      }
      if (e.code === 'KeyW') {
        const t = useTools.getState()
        t.setWorkLight(t.workLight === 0 ? WORK_ON : 0)
        ui.say(t.workLight === 0 ? 'Робоче світло увімкнено — прилади видно' : 'Робоче світло вимкнено — сцена як у реальності')
        return
      }
      if (e.code === 'KeyS') {
        const on = hk.toggleSolo()
        if (on !== null) ui.say(on ? 'Соло: світить лише вибраний прилад' : 'Соло вимкнено')
        return
      }
      if (e.code === 'KeyL') {
        const on = hk.toggleLock()
        if (on !== null) ui.say(on ? 'Заблоковано' : 'Розблоковано')
        return
      }
      if (e.code === 'KeyG') st.setGizmoMode('translate')
      else if (e.code === 'KeyR') st.setGizmoMode('rotate')
      else if (e.code === 'KeyF') focusSelected()
      else if (e.code === 'KeyA') {
        const t = st.selection?.type
        if (t === 'light' || t === 'panel' || t === 'camera') useTools.getState().setAimPick(!useTools.getState().aimPick)
      }
      else if (e.code === 'KeyM') useTools.getState().setMeter(!useTools.getState().meter)
      else if (e.code === 'Space' || e.key === 'p' || e.key === 'P' || e.key === 'з' || e.key === 'З') {
        e.preventDefault()
        shot(e.shiftKey)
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
        if (useTools.getState().aimPick) useTools.getState().setAimPick(false)
        else if (st.viewfinderExpanded) st.setViewfinderExpanded(false)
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
      {assistantOpen && <AssistantDialog />}
      {planOpen && <RoomPlanDialog />}
      {setupsOpen && <SetupsDialog />}
      {startOpen && <StartScreen />}
      {shortcutsOpen && <ShortcutsDialog />}
      {kitOpen && <KitDialog />}
      <IncomingDialog />
      <Tour />
    </div>
  )
}
