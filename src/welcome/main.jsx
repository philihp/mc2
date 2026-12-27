import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Welcome from './Welcome.jsx'
import { useScheme } from '../ui/ink.js'
import '../ui/motion.css'

// The page renders again when the system color scheme changes.
const Root = () => {
  useScheme()
  return <Welcome />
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
