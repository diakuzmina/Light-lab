// Встановлення як застосунку (PWA): Chrome/Edge на ПК і Android дають подію
// beforeinstallprompt — ловимо її і показуємо свою кнопку «Встановити».
import { create } from 'zustand'

interface PromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export const useInstall = create<{ prompt: PromptEvent | null; installed: boolean }>(() => ({
  prompt: null,
  installed: window.matchMedia('(display-mode: standalone)').matches,
}))

export function setupInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    useInstall.setState({ prompt: e as PromptEvent })
  })
  window.addEventListener('appinstalled', () => useInstall.setState({ prompt: null, installed: true }))
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {})
    })
  }
}

export async function install() {
  const p = useInstall.getState().prompt
  if (!p) return false
  await p.prompt()
  const r = await p.userChoice
  useInstall.setState({ prompt: null })
  return r.outcome === 'accepted'
}
