import { useEffect, useRef, useState } from 'react'
import { useUI } from '../store/ui'
import { ASSISTANT_EXAMPLES, runAssistant } from '../lib/assistant'
import { autoExposeSoon } from './Presets'

interface Turn {
  q: string
  steps: string[]
}

/** Асистент: опиши кадр словами — сцена збирається сама. Кожен крок можна скасувати (Ctrl+Z). */
export function AssistantDialog() {
  const close = () => useUI.getState().setAssistantOpen(false)
  const [text, setText] = useState('')
  const [log, setLog] = useState<Turn[]>([])
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    ref.current?.focus()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const send = (q: string) => {
    if (!q.trim()) return
    const r = runAssistant(q)
    if (r.ok && !/f\s*\/?\s*\d/i.test(q)) autoExposeSoon()
    setLog((l) => [...l, { q, steps: r.steps }])
    setText('')
  }
  return (
    <div className="modal-back" onMouseDown={close}>
      <div className="modal assistant" onMouseDown={(e) => e.stopPropagation()} style={{ width: 'min(640px, 94vw)' }}>
        <div className="modal-head">
          <div>
            <div className="label">
              <span className="fr">FR.AI</span> — АСИСТЕНТ
            </div>
            <h2 className="serif" style={{ margin: '4px 0 0' }}>
              Опиши кадр — я зберу світло
            </h2>
          </div>
          <button className="btn icon ghost" onClick={close} aria-label="Закрити">
            ×
          </button>
        </div>
        <div style={{ padding: '12px 20px 20px', display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '70vh', overflow: 'auto' }}>
          {log.length === 0 && (
            <p className="note">
              Пиши як фотографу-асистенту: схема, настрій, фон, локація, кольори, обʼєктив. Розумію українську й англійську. Усе можна скасувати через Ctrl+Z або підправити в інспекторі.
            </p>
          )}
          {log.map((t, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ alignSelf: 'flex-end', background: 'var(--accent, #E2231A)', color: '#fff', padding: '8px 12px', borderRadius: 10, maxWidth: '85%' }}>{t.q}</div>
              <div style={{ alignSelf: 'flex-start', background: 'rgba(239,232,218,.06)', border: '1px solid var(--line)', padding: '8px 12px', borderRadius: 10, maxWidth: '90%' }}>
                <div className="label" style={{ marginBottom: 4 }}>
                  ГОТОВО
                </div>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {t.steps.map((s, k) => (
                    <li key={k}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {ASSISTANT_EXAMPLES.map((ex) => (
              <button key={ex} className="btn small" onClick={() => send(ex)} style={{ textTransform: 'none', letterSpacing: 0, fontSize: 11 }}>
                {ex}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <textarea
              ref={ref}
              className="select"
              rows={2}
              value={text}
              placeholder="Напр.: low-key портрет з контровим справа ззаду, чорний фон"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Escape') close()
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send(text)
                }
              }}
              style={{ flex: 1, height: 'auto', resize: 'none', padding: 8, fontFamily: 'inherit' }}
            />
            <button className="btn primary" onClick={() => send(text)}>
              Зібрати
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
