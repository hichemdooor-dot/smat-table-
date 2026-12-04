import React, { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
const App = lazy(() => import('./App.jsx'))
const Guest = lazy(() => import('./Guest.jsx'))
import './styles.css'

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js', { scope: import.meta.env.BASE_URL }).catch(error => console.warn('Service worker registration failed', error)))
}

const tableQr = new URLSearchParams(window.location.search).get('table')
createRoot(document.getElementById('root')).render(
  <Suspense fallback={<main className="setup" role="status"><section className="setup-card">SMART TABLE · Loading…</section></main>}>
    <React.StrictMode>{tableQr ? <Guest qrToken={tableQr} /> : <App />}</React.StrictMode>
  </Suspense>
)
