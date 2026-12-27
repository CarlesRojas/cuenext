import { StartClient } from '@tanstack/react-start/client'
import { StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'

// The same ones the service worker opens
const PAGES = ['/', '/upcoming', '/discover', '/profile']

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const registerServiceWorker = () => {
    navigator.serviceWorker.register('/service-worker.js')
  }

  if (document.readyState === 'complete') registerServiceWorker()
  else window.addEventListener('load', registerServiceWorker)

  // The service worker has downloaded a new version of the app. It loads the next time the app
  // goes to the background, where nobody sees it happen, unless there is something to lose: a
  // half written review, an import...
  const canReload = () => PAGES.includes(window.location.pathname) && !document.querySelector('[role="dialog"]')

  navigator.serviceWorker.addEventListener('message', event => {
    if (event.data !== 'new-version') return

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && canReload()) window.location.reload()
    })
  })
}

hydrateRoot(
  document,
  <StrictMode>
    <StartClient />
  </StrictMode>,
)
