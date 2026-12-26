import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** The address bar's #fragment, without the #, kept up to date as it changes. */
export function useLocationHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash.slice(1))
}
