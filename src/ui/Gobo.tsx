import { useMemo, useRef, useState } from 'react'
import { useScene, uid } from '../store/scene'
import { downscaleImage, goboCanvas } from '../three/gobos'

const thumbs = new Map<string, string>()

/** Мініатюра гобо (як проєкція: біле — світло). */
export function GoboThumb({ id, url }: { id: string; url?: string }) {
  const src = useMemo(() => {
    if (url) return url
    const hit = thumbs.get(id)
    if (hit) return hit
    const c = goboCanvas(id)
    if (!c) return ''
    const small = document.createElement('canvas')
    small.width = small.height = 72
    small.getContext('2d')!.drawImage(c, 0, 0, 72, 72)
    const data = small.toDataURL()
    thumbs.set(id, data)
    return data
  }, [id, url])
  return <img src={src} alt="" draggable={false} />
}

/** Завантаження власного PNG як гобо: зменшуємо до 512 px і зберігаємо в сетапі. */
export function GoboUpload({ onAdded, label = '+ PNG' }: { onAdded?: (id: string) => void; label?: string }) {
  const add = useScene((s) => s.addCustomGobo)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <button className="gobo-cell upload" onClick={() => input.current?.click()} title="Завантажити свій PNG (прозоре й біле — світло, чорне — тінь)">
        <span className="none">{busy ? '…' : label}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          setBusy(true)
          try {
            const url = await downscaleImage(f)
            const id = uid()
            add({ id, name: f.name.replace(/\.[^.]+$/, ''), url })
            onAdded?.(id)
          } finally {
            setBusy(false)
          }
        }}
      />
    </>
  )
}
