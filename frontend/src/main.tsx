import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { mayReload } from './lib/stale-page'

// Die Datei einer Seite fehlt, meist nach einem Deploy.
window.addEventListener('vite:preloadError', () => {
  if (mayReload(sessionStorage, Date.now())) window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
