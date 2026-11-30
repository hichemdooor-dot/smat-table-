import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Guest from './Guest.jsx'
import './styles.css'

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js', { scope: import.meta.env.BASE_URL }).catch(error => console.warn('Service worker registration failed', error)))
}

const tableQr = new URLSearchParams(window.location.search).get('table')
createRoot(document.getElementById('root')).render(
  <React.StrictMode>{tableQr ? <Guest qrToken={tableQr} /> : <App />}</React.StrictMode>
)
