import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import MyInvites from '@/components/MyInvites'
import PlanCards from '@/components/PlanCards'
import PlanHeader from '@/components/PlanHeader'
import { Button } from '@/components/ui/button'
import { saveCurrentShopId, useCurrentShop } from '@/lib/current-shop'
import { findPlan, getMyPlan, type PlanId } from '@/lib/plan'

// Choose Plus or Pro. People without a plan are sent here instead of the inbox.
// Staff don't need their own plan: the shop owner's plan covers them.
export default function PlansPage() {
  const navigate = useNavigate()
  const { userId, shops, shop, error: shopError } = useCurrentShop()
  const [myPlan, setMyPlan] = useState<PlanId | null | undefined>(undefined) // undefined = loading
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    getMyPlan(userId)
      .then(setMyPlan)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load your plan.'))
  }, [userId])

  function openShop(shopId: string) {
    if (userId) saveCurrentShopId(userId, shopId)
    navigate('/inbox')
  }

  if (error || shopError) {
    return <div className="flex min-h-dvh items-center justify-center text-destructive">{error ?? shopError}</div>
  }
  if (shops === null || myPlan === undefined) {
    return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Loading…</div>
  }

  const openShops = shops.filter((s) => s.plan)
  // I work in this shop, but only its owner can choose its plan.
  const waitingForOwner = shop && !shop.plan && shop.role !== 'owner' ? shop : null

  let title = 'Choose your plan'
  let text = 'You need Plus or Pro to open your chats.'
  if (myPlan) {
    title = `You have ${findPlan(myPlan)?.name}`
    text = 'You can change your plan here.'
  } else if (openShops.length > 0) {
    text = 'You need Plus or Pro for a shop of your own. The shops you work in are paid by their owner.'
  }

  return (
    <div className="min-h-dvh bg-background">
      <PlanHeader />
      <main className="mx-auto max-w-5xl px-5 py-10 md:px-8 md:py-14">
        <MyInvites className="mb-8" onJoined={(invite) => openShop(invite.shopId)} />
        {waitingForOwner && (
          <p className="mb-8 border border-secondary bg-accent px-4 py-3 text-sm">
            <span className="font-semibold">{waitingForOwner.name}</span> has no plan. Ask the shop owner to choose one,
            then you can open its chats.
          </p>
        )}
        <h1 className="font-heading text-5xl leading-none font-bold md:text-6xl">{title}</h1>
        <p className="mt-4 max-w-md text-muted-foreground">{text}</p>
        {(openShops.length > 0 || (myPlan && shops.length === 0)) && (
          <div className="mt-6 flex flex-wrap gap-2">
            {openShops.map((s) => (
              <Button key={s.id} variant="outline" onClick={() => openShop(s.id)}>
                Open {s.name}
              </Button>
            ))}
            {shops.length === 0 && <Button onClick={() => navigate('/create-shop')}>Create your shop</Button>}
          </div>
        )}
        <div className="mt-10">
          <PlanCards currentPlan={myPlan} chooseLink={(plan) => `/checkout?plan=${plan}`} />
        </div>
      </main>
    </div>
  )
}
