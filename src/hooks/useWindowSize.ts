import { useSyncExternalStore } from 'react'

const SERVER_SIZE = { width: 0, height: 0 }

let size: typeof SERVER_SIZE | undefined

// Reading the size makes the browser lay out the page, so it is read once and shared by every
// component instead of once per component each time they mount.
const getSize = () => (size ??= { width: window.innerWidth, height: window.innerHeight })

const getServerSize = () => SERVER_SIZE

function subscribe(onChange: () => void) {
  const onResize = () => {
    if (size?.width !== window.innerWidth || size.height !== window.innerHeight) size = undefined
    onChange()
  }

  window.addEventListener('resize', onResize)
  return () => window.removeEventListener('resize', onResize)
}

export function useWindowSize() {
  return useSyncExternalStore(subscribe, getSize, getServerSize)
}
