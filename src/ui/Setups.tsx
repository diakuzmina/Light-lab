import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useScene } from '../store/scene'
import { useUI } from '../store/ui'
import { Icon } from './controls'
import { getLang } from '../i18n/translate'
import { shareCurrentSetup } from '../lib/share'
import { deleteSetup, exportJson, listSetups, pickJsonFile, saveCurrent, type SavedSetup } from '../lib/setups'

export async function importSetupFile() {
  const say = useUI.getState().say
  try {
    const doc = await pickJsonFile()
    if (!doc) return false
    useScene.getState().loadSetup(doc)
    const glb = (doc.models ?? []).some((m) => m.kind === 'glb')
    say(glb ? 'Сетап імпортовано. Моделі .glb треба завантажити заново' : `Сетап «${doc.setupName}» імпортовано`)
    return true
  } catch (e) {
    say(e instanceof Error ? e.message : 'Не вдалося прочитати файл')
    return false
  }
}

export function SetupsDialog() {
  const close = useUI((s) => s.closeSetups)
  const say = useUI((s) => s.say)
  const [list, setList] = useState<SavedSetup[]>(listSetups)
  const current = useScene((s) => s.setupName)

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [close])

  const open = (s: SavedSetup) => {
    useScene.getState().loadSetup(s.doc)
    say(`Відкрито «${s.name}»`)
    close()
  }

  return createPortal(
    <div className="modal-back" onMouseDown={close}>
      <div className="modal setups" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <div className="label">
              <span className="fr">FR.SV</span> — СЕТАПИ
            </div>
            <div className="modal-title">Збережені схеми</div>
          </div>
          <button className="btn icon" onClick={close} title="Закрити (Esc)">
            {Icon.close}
          </button>
        </div>
        <div className="setups-actions">
          <button
            className="btn primary"
            onClick={async () => {
              const e = await saveCurrent()
              setList(listSetups())
              say(`Збережено «${e.name}»`)
            }}
          >
            Зберегти «{current || 'Без назви'}»
          </button>
          <button className="btn" onClick={() => shareCurrentSetup()} title="Посилання, за яким відкриється ця сцена — без файлів і реєстрації">
            Посилання
          </button>
          <button className="btn" onClick={() => exportJson()} title="Файл сцени .json — для іншого компʼютера чи асистента">
            {Icon.download} Експорт JSON
          </button>
          <button
            className="btn"
            onClick={async () => {
              if (await importSetupFile()) close()
            }}
          >
            Імпорт JSON
          </button>
          <span className="note">Поточна сцена і так зберігається автоматично. Тут — окремі копії, до яких можна повернутись.</span>
        </div>
        <div className="setups-list">
          {list.length === 0 && <div className="export-empty">Ще немає збережених сетапів.</div>}
          {list.map((s) => (
            <div key={s.id} className="setup-row">
              <button className="setup-open" onClick={() => open(s)} title="Відкрити">
                {s.thumb ? <img src={s.thumb} alt="" /> : <span className="setup-nothumb" />}
                <span className="setup-info">
                  <span className="setup-title">{s.name}</span>
                  <span className="mono dim">
                    {new Date(s.savedAt).toLocaleString(getLang() === 'en' ? 'en-GB' : 'uk-UA', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} · {(s.doc.lights ?? []).length} прил.
                  </span>
                </span>
              </button>
              <button className="btn icon ghost" onClick={() => exportJson(s.doc)} title="Експорт JSON">
                {Icon.download}
              </button>
              <button
                className="btn icon ghost"
                onClick={() => {
                  deleteSetup(s.id)
                  setList(listSetups())
                }}
                title="Видалити"
              >
                {Icon.trash}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}
