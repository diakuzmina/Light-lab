import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/cormorant-garamond/cyrillic-500.css'
import '@fontsource/cormorant-garamond/latin-500.css'
import '@fontsource/cormorant-garamond/cyrillic-500-italic.css'
import '@fontsource/cormorant-garamond/latin-500-italic.css'
import '@fontsource-variable/inter'
import '@fontsource/jetbrains-mono/cyrillic-400.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import './styles/app.css'
import { useTools } from './store/tools'
import App from './App'
import { useScene } from './store/scene'
import { computeMirrors } from './lib/mirrors'
import { takeShot } from './ui/capture'
import { useShot } from './three/shot/engine'
import { setupInstall } from './lib/install'
import { computeBounce } from './lib/bounce'

// Доступ до стану сцени з консолі браузера — лише в режимі розробки
if (import.meta.env.DEV) {
  const w = window as unknown as { __scene: typeof useScene; __bounce: () => unknown; __mirrors: () => unknown }
  w.__mirrors = () => computeMirrors(useScene.getState())
  ;(window as unknown as { __shot: () => Promise<void> }).__shot = () => takeShot(() => {})
  ;(window as unknown as { __shotState: unknown }).__shotState = useShot
  w.__scene = useScene
  ;(window as unknown as { __tools: unknown }).__tools = useTools
  w.__bounce = () => computeBounce(useScene.getState())
}

setupInstall()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
