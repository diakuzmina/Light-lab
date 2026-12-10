import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // Long-lived vendor chunks cache across app updates.
        manualChunks(id: string) {
          const at = id.lastIndexOf('node_modules/')
          if (at < 0) return
          const pkg = id.slice(at + 13).split('/').slice(0, id[at + 13] === '@' ? 2 : 1).join('/')
          if (id.includes('node_modules/three/build/')) return 'three'
          if (['react', 'react-dom', 'scheduler', 'zustand', 'zundo'].includes(pkg)) return 'react'
        },
      },
    },
  },
})
