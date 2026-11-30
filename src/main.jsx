import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Guest from './Guest.jsx'
import './styles.css'

const tableQr = new URLSearchParams(window.location.search).get('table')
createRoot(document.getElementById('root')).render(
  <React.StrictMode>{tableQr ? <Guest qrToken={tableQr} /> : <App />}</React.StrictMode>
)
