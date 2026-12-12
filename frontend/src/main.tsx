import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from '@/app/App'
import '@/index.css'

const container = document.getElementById('root')
if (!container) throw new Error('Root element #root not found')

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
