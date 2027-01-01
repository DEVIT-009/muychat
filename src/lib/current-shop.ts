import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { getMyShops, type MyShop } from '@/lib/shop'

// The shop you're working in is remembered on this device (per user), so
// Inbox, Team and Channels all show the same shop, even after a reload.
const storageKey = (userId: string) => `muychat:current-shop:${userId}`

export function saveCurrentShopId(userId: string, shopId: string) {
  localStorage.setItem(storageKey(userId), shopId)
}

function loadCurrentShopId(userId: string | undefined) {
  return userId ? localStorage.getItem(storageKey(userId)) : null
}

// shop: undefined = still loading, null = you have no shop yet.
// If the saved shop is gone (e.g. you were removed), your first shop with a
// plan is used (or just the first one).
export function useCurrentShop() {
  const { session } = useAuth()
  const userId = session?.user.id
  const [shops, setShops] = useState<MyShop[] | null>(null)
  const [savedId, setSavedId] = useState<string | null>(() => loadCurrentShopId(userId))
  const [error, setError] = useState<string | null>(null)

  const onError = (err: unknown) => setError(err instanceof Error ? err.message : 'Could not load your shops.')

  useEffect(() => {
    if (!userId) return
    getMyShops(userId).then(setShops).catch(onError)
  }, [userId])

  // Load the list again (e.g. after joining a shop).
  const reload = useCallback(async () => {
    if (!userId) return
    await getMyShops(userId).then(setShops).catch(onError)
  }, [userId])

  const switchShop = useCallback(
    (shopId: string) => {
      if (!userId) return
      saveCurrentShopId(userId, shopId)
      setSavedId(shopId)
    },
    [userId],
  )

  const shop: MyShop | null | undefined =
    shops === null ? undefined : (shops.find((s) => s.id === savedId) ?? shops.find((s) => s.plan) ?? shops[0] ?? null)

  return { userId, shops, shop, switchShop, reload, error }
}
