import { useEffect } from 'react'
import { useUI } from '../store/ui'

const mac = /Mac|iPhone|iPad/.test(navigator.platform)
const MOD = mac ? '⌘' : 'Ctrl'

const GROUPS: { title: string; items: [string[], string][] }[] = [
  {
    title: 'Правка',
    items: [
      [[MOD, 'Z'], 'Скасувати'],
      [[MOD, 'Shift', 'Z'], 'Повторити'],
      [[MOD, 'C'], 'Копіювати обʼєкт'],
      [[MOD, 'V'], 'Вставити копію'],
      [[MOD, 'D'], 'Дублювати'],
      [['Delete'], 'Видалити'],
      [['Esc'], 'Зняти виділення'],
    ],
  },
  {
    title: 'Вибір і рух',
    items: [
      [['1', '…', '9'], 'Прилад за номером'],
      [['Tab'], 'Наступний прилад (Shift — попередній)'],
      [['←', '→', '↑', '↓'], 'Зсунути на 5 см (Shift — 25 см)'],
      [['PgUp', 'PgDn'], 'Вище / нижче на 5 см'],
      [['Shift', 'тягнути'], 'Змінити висоту'],
      [['Alt', 'тягнути'], 'По колу навколо моделі'],
      [['G'], 'Гізмо: рух'],
      [['R'], 'Гізмо: поворот'],
      [['F'], 'Наблизити до обʼєкта'],
      [['A'], 'Навести: клік по точці, куди світити'],
    ],
  },
  {
    title: 'Світло',
    items: [
      [['['], 'Потужність −1/3 стопа'],
      [[']'], 'Потужність +1/3 стопа'],
      [['S'], 'Соло вибраного приладу'],
      [['L'], 'Заблокувати / розблокувати'],
      [['M'], 'Експонометр'],
    ],
  },
  {
    title: 'Вид і кадр',
    items: [
      [['O'], 'Орбіта'],
      [['T'], 'Зверху'],
      [['C'], 'З камери'],
      [['H'], 'Режим презентації'],
      [['W'], 'Робоче світло: увімкнути / вимкнути'],
      [['J'], 'Схема світла (PNG)'],
      [['/'], 'Асистент: зібрати сцену з опису'],
      [['K'], 'Знімок сцени з приладами'],
      [['Space'], 'Зробити кадр (миттєво)'],
      [['Shift', 'Space'], 'Точний кадр'],
      [[MOD, 'S'], 'Зберегти сетап'],
      [[MOD, 'Shift', 'S'], 'Посилання на сетап'],
      [[MOD, 'E'], 'Експорт'],
      [['?'], 'Ця шпаргалка'],
    ],
  },
]

export function ShortcutsDialog() {
  const close = () => useUI.getState().setShortcutsOpen(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?' || (e.code === 'Slash' && e.shiftKey)) {
        e.stopPropagation()
        e.preventDefault()
        close()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  return (
    <div className="modal-back" onClick={close}>
      <div className="modal shortcuts" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Гарячі клавіші">
        <div className="modal-head">
          <div>
            <div className="label">
              <span className="fr">KEY</span> — ГАРЯЧІ КЛАВІШІ
            </div>
            <h2 className="modal-title">Шпаргалка</h2>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn ghost"
              onClick={() => {
                close()
                useUI.getState().setTourOpen(true)
              }}
            >
              Пройти тур
            </button>
            <button className="btn icon ghost" onClick={close} aria-label="Закрити" title="Закрити (Esc)">
              ✕
            </button>
          </div>
        </div>
        <div className="shortcuts-body">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <div className="label">{g.title}</div>
              <ul>
                {g.items.map(([keys, what]) => (
                  <li key={what}>
                    <span className="keys">
                      {keys.map((k, i) => (k === '…' || k === 'тягнути' ? <span key={i} className="sep">{k}</span> : <kbd key={i}>{k}</kbd>))}
                    </span>
                    <span className="what">{what}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
