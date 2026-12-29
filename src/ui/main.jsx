import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Welcome from '../welcome/Welcome.jsx'
import { chooseScheme, useScheme } from './ink.js'
import { extensionPresent, rememberPresence, rememberedPresence, screenOf } from './presence.js'
import { loadSettings } from './settings.js'
import { withTransition } from './transition.js'
import './motion.css'

const DEMO = new URLSearchParams(globalThis.location?.search ?? '').has('demo')

// The root page: the home page until the extension is installed, then the
// Dispatch, Active Mission and Settings screens. ?demo always opens the app.
function Root() {
  useScheme()
  const [present, setPresent] = useState(rememberedPresence)
  useEffect(() => {
    if (DEMO) return
    extensionPresent(loadSettings().extensionId).then((found) => {
      rememberPresence(found)
      // The home page opens into the app, or the app closes into the home page.
      withTransition(() => setPresent(found), 'box')
    })
  }, [])
  const screen = screenOf({ demo: DEMO, present })
  return screen === 'app' ? <App /> : screen === 'home' ? <Welcome /> : null
}

// The saved colors, before the first render.
chooseScheme(loadSettings())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)

// The service worker keeps the files of the site, so that the app starts with
// no server. Only in the build: the dev server changes its files all the time.
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => {})
