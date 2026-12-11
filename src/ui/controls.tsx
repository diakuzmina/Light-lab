import { useEffect, useState, type ReactNode } from 'react'

type SliderProps = {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  digits?: number
  accent?: boolean
  format?: (v: number) => string
  onChange: (v: number) => void
}

/** Тонкий повзунок з числовим полем; під час перетягування значення підсвічується червоним. */
export function Slider({ label, value, min, max, step = 0.01, unit = '', digits = 2, accent, format, onChange }: SliderProps) {
  const [drag, setDrag] = useState(false)
  const [text, setText] = useState<string | null>(null)
  const pct = ((value - min) / (max - min)) * 100
  const shown = format ? format(value) : `${value.toFixed(digits)}${unit ? ' ' + unit : ''}`
  return (
    <div className={'slider' + (drag ? ' dragging' : '') + (accent ? ' accent' : '')}>
      <div className="slider-head">
        <span className="label">{label}</span>
        <input
          className="slider-value"
          value={text ?? shown}
          onFocus={() => setText(String(+value.toFixed(digits)))}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            const v = parseFloat((text ?? '').replace(',', '.'))
            if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v)))
            setText(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
            e.stopPropagation()
          }}
        />
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ['--pct' as string]: `${pct}%` }}
        onPointerDown={() => setDrag(true)}
        onPointerUp={() => setDrag(false)}
        onBlur={() => setDrag(false)}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  )
}

type StepSliderProps<T extends number> = {
  label: string
  values: readonly T[]
  value: T
  format: (v: T) => string
  accent?: boolean
  onChange: (v: T) => void
}

/** Повзунок по дискретній шкалі (діафрагма, витримка, ISO в 1/3 ступеня). */
export function StepSlider<T extends number>({ label, values, value, format, accent, onChange }: StepSliderProps<T>) {
  const [drag, setDrag] = useState(false)
  let idx = values.findIndex((v) => Math.abs(v - value) < 1e-9)
  if (idx < 0) {
    idx = values.reduce((best, v, i) => (Math.abs(Math.log(v / value)) < Math.abs(Math.log(values[best] / value)) ? i : best), 0)
  }
  const pct = (idx / (values.length - 1)) * 100
  return (
    <div className={'slider' + (drag ? ' dragging' : '') + (accent ? ' accent' : '')}>
      <div className="slider-head">
        <span className="label">{label}</span>
        <span className="slider-value">{format(values[idx])}</span>
      </div>
      <input
        type="range"
        min={0}
        max={values.length - 1}
        step={1}
        value={idx}
        style={{ ['--pct' as string]: `${pct}%` }}
        onPointerDown={() => setDrag(true)}
        onPointerUp={() => setDrag(false)}
        onBlur={() => setDrag(false)}
        onChange={(e) => onChange(values[parseInt(e.target.value)])}
      />
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  small,
  full,
}: {
  value: T
  options: readonly { id: T; label: string; disabled?: boolean }[]
  onChange: (v: T) => void
  small?: boolean
  full?: boolean
}) {
  return (
    <div className={'segmented' + (small ? ' small' : '') + (full ? ' full' : '')}>
      {options.map((o) => (
        <button key={o.id} className={o.id === value ? 'active' : ''} disabled={o.disabled} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Field({ label, children, right }: { label: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="field">
      <div className="field-head">
        <span className="label">{label}</span>
        {right}
      </div>
      {children}
    </div>
  )
}

export function Select<T extends string>({ value, options, onChange }: { value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function Swatches({ value, options, onChange }: { value: string; options: readonly { hex: string; name: string; css?: string }[]; onChange: (hex: string) => void }) {
  const [custom, setCustom] = useState(value)
  useEffect(() => setCustom(value), [value])
  return (
    <div className="swatches">
      {options.map((o) => (
        <button
          key={o.hex}
          title={o.name}
          className={'swatch' + (o.hex.toLowerCase() === value.toLowerCase() ? ' active' : '')}
          style={{ background: o.css ?? o.hex }}
          onClick={() => onChange(o.hex)}
        />
      ))}
      <input
        type="color"
        className="swatch-input"
        title="Свій колір (HEX)"
        value={custom.startsWith('#') ? custom : '#ffffff'}
        onChange={(e) => {
          setCustom(e.target.value)
          onChange(e.target.value)
        }}
      />
      <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>
        {value.startsWith('#') ? value.toUpperCase() : options.find((o) => o.hex === value)?.name ?? value}
      </span>
    </div>
  )
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span className="label">{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" />
    </label>
  )
}

export function SectionHead({ fr, title, right }: { fr: string; title: string; right?: ReactNode }) {
  return (
    <div className="section-head">
      <div>
        <div className="label">
          <span className="fr">{fr}</span> — {title.toUpperCase()}
        </div>
      </div>
      {right}
    </div>
  )
}

export const Icon = {
  eye: (
    <svg viewBox="0 0 24 24">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  eyeOff: (
    <svg viewBox="0 0 24 24">
      <path d="M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17.6 17.6 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
    </svg>
  ),
  undo: (
    <svg viewBox="0 0 24 24">
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </svg>
  ),
  redo: (
    <svg viewBox="0 0 24 24">
      <path d="M15 14l5-5-5-5" />
      <path d="M20 9H10a6 6 0 0 0 0 12h3" />
    </svg>
  ),
  expand: (
    <svg viewBox="0 0 24 24">
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  ),
  close: (
    <svg viewBox="0 0 24 24">
      <path d="M5 5l14 14M19 5L5 19" />
    </svg>
  ),
  copy: (
    <svg viewBox="0 0 24 24">
      <rect x="8" y="8" width="12" height="12" />
      <path d="M16 8V4H4v12h4" />
    </svg>
  ),
  lock: (
    <svg viewBox="0 0 24 24">
      <rect x="5" y="11" width="14" height="9" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  ),
  unlock: (
    <svg viewBox="0 0 24 24">
      <rect x="5" y="11" width="14" height="9" />
      <path d="M8 11V8a4 4 0 0 1 7.5-2" />
    </svg>
  ),
  solo: (
    <svg viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </svg>
  ),
  trash: (
    <svg viewBox="0 0 24 24">
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
    </svg>
  ),
  share: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="17" cy="5.5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="17" cy="18.5" r="2.5" />
      <path d="M8.2 10.8l6.6-4M8.2 13.2l6.6 4" />
    </svg>
  ),
  download: (
    <svg viewBox="0 0 24 24">
      <path d="M12 4v11M7 10l5 5 5-5M4 20h16" />
    </svg>
  ),
  shutter: (
    <svg viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3.5" />
    </svg>
  ),
}
