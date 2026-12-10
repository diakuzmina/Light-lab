import { useScene } from '../store/scene'
import { useUI } from '../store/ui'
import { useTools } from '../store/tools'
import { importSetupFile } from './Setups'
import { PRESETS } from '../data/presets'
import { install, useInstall } from '../lib/install'
import { applyPreset } from './Presets'

/** Чи є збережена з минулого разу сцена (persist у localStorage). */
function hasSaved() {
  try {
    return !!localStorage.getItem('dina-light-studio/scene')
  } catch {
    return false
  }
}

const QUICK = ['rembrandt', 'butterfly', 'clamshell', 'lowkey']

export function StartScreen() {
  const close = () => useUI.getState().setStartOpen(false)
  const name = useScene((s) => s.setupName)
  const lights = useScene((s) => s.lights.length)
  const lang = useTools((s) => s.lang)
  const canInstall = useInstall((s) => !!s.prompt && !s.installed)
  const setLang = useTools((s) => s.setLang)
  const saved = hasSaved()

  return (
    <div className="start">
      <div className="start-top">
        <div className="brand">
          <span className="brand-name">DINA VISUELLE</span>
          <span className="brand-sub">Light Studio</span>
        </div>
        <button className="btn ghost lang" onClick={() => setLang(lang === 'uk' ? 'en' : 'uk')}>
          <span className={lang === 'uk' ? 'on' : ''}>UA</span>/<span className={lang === 'en' ? 'on' : ''}>EN</span>
        </button>
      </div>
      <div className="start-main">
        <div className="label start-kicker">
          <span className="fr">FR.00</span> — СИМУЛЯТОР СТУДІЙНОГО СВІТЛА
        </div>
        <h1 className="start-title">
          Світло вирішує, тебе <em>помітять</em> чи прогортають.
        </h1>
        <p className="start-lead">
          Збери схему з реальних приладів, насадок, прапорів і відбивачів, подивись кадр через видошукач і зніми його у фотореалістичному режимі — ще до того, як заходити в студію.
        </p>
        <div className="start-actions">
          <button
            className="btn primary big"
            onClick={() => {
              useScene.getState().resetScene()
              close()
            }}
          >
            Новий сетап
          </button>
          <button className="btn big" onClick={() => useUI.getState().openPresets()}>
            Відкрити пресет
          </button>
          {saved && (
            <button className="btn big ghost" onClick={close} title={`${lights} прил.`}>
              Продовжити «{name}»
            </button>
          )}
          <button
            className="btn big ghost"
            onClick={async () => {
              if (await importSetupFile()) close()
            }}
          >
            Імпорт JSON
          </button>
          {canInstall && (
            <button className="btn big ghost" onClick={() => install()} title="Окреме вікно, іконка на робочому столі, працює без інтернету">
              Встановити застосунок
            </button>
          )}
        </div>
        <div className="start-quick">
          <span className="label">Швидкий старт</span>
          {QUICK.map((id) => {
            const p = PRESETS.find((x) => x.id === id)!
            return (
              <button
                key={id}
                className="chip"
                onClick={() => {
                  close()
                  applyPreset(id)
                }}
              >
                {p.name[lang]}
              </button>
            )
          })}
        </div>
      </div>
      <div className="start-foot mono">
        <span>01 — Прилади й насадки</span>
        <span>02 — Видошукач і експонометр</span>
        <span>03 — Shot: path tracing</span>
        <span>04 — Схема й lighting sheet</span>
      </div>
    </div>
  )
}
