import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Offline-Unterstützung nur auf echtem Hosting (z. B. GitHub Pages), nicht in der Entwicklung.
if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:' && window.top === window) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
