// True in a narrow window (the window beside EVE). The page has no layout
// rules in CSS, so the components select one column or two columns here.
import { useSyncExternalStore } from 'react'

const QUERY = '(max-width: 700px)'

const subscribe = (onChange) => {
  const query = window.matchMedia(QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export const useNarrow = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  )
