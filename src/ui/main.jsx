import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Welcome from '../welcome/Welcome.jsx'
import { extensionPresent, rememberPresence, rememberedPresence, screenOf } from './presence.js'
import { loadSettings } from './settings.js'
import './app.css'
import '../welcome/welcome.css'

const DEMO = new URLSearchParams(globalThis.location?.search ?? '').has('demo')

// The root page: the home page until the extension is installed, then the Plan
// and Fly modes. ?demo always opens the app.
function Root() {
  const [present, setPresent] = useState(rememberedPresence)
  useEffect(() => {
    if (DEMO) return
    extensionPresent(loadSettings().extensionId).then((found) => {
      rememberPresence(found)
      setPresent(found)
    })
  }, [])
  const screen = screenOf({ demo: DEMO, present })
  return screen === 'app' ? <App /> : screen === 'home' ? <Welcome /> : null
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)

// The service worker keeps the files of the site, so that the app starts with
// no server. Only in the build: the dev server changes its files all the time.
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => {})
