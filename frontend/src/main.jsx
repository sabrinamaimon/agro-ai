import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Offline support: the service worker keeps the app and the offline scanner's files on the phone
/* global __ONKUR_BUILD__ */
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`/sw.js?v=${__ONKUR_BUILD__}`).then((reg) => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {})
      })
    }).catch((e) => console.warn('Service worker:', e))
    // Then save the offline scanner's models and result cards in the background (the page is settled by then)
    const prepare = () => import('./services/offlineScan.js')
      .then((m) => m.prepareOffline())
      .then((ok) => ok && window.dispatchEvent(new Event('onkur-offline-ready')))
      .catch((e) => console.warn('Offline files not saved:', e))
    if (navigator.serviceWorker.controller) setTimeout(prepare, 5000)
    else navigator.serviceWorker.addEventListener('controllerchange', () => setTimeout(prepare, 3000), { once: true })
  })
}
