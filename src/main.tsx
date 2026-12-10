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
import App from './App'
import { useScene } from './store/scene'
import { computeBounce } from './lib/bounce'

// Доступ до стану сцени з консолі браузера — лише в режимі розробки
if (import.meta.env.DEV) {
  const w = window as unknown as { __scene: typeof useScene; __bounce: () => unknown }
  w.__scene = useScene
  w.__bounce = () => computeBounce(useScene.getState())
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
