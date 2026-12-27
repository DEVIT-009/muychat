import { useState, useSyncExternalStore } from 'react'

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}

const STORAGE_KEY = 'muychat:chat-list-minimized'

// Is the chat list minimized (only pictures), like in Messenger?
// - Phone (under 768px): never, the list fills the screen.
// - Tablet / small window (768–1023px): starts minimized; opening it is not remembered.
// - Desktop: your choice, remembered on this device.
export function useChatListSize() {
  const isPhone = useMediaQuery('(max-width: 767.98px)')
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const [desktopMinimized, setDesktopMinimized] = useState(() => localStorage.getItem(STORAGE_KEY) === 'true')
  const [tabletMinimized, setTabletMinimized] = useState(true)

  const minimized = !isPhone && (isDesktop ? desktopMinimized : tabletMinimized)

  function toggle() {
    if (isDesktop) {
      localStorage.setItem(STORAGE_KEY, String(!minimized))
      setDesktopMinimized(!minimized)
    } else {
      setTabletMinimized(!minimized)
    }
  }

  return { minimized, toggle }
}
