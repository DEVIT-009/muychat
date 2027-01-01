import { useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useCurrentShop } from '@/lib/current-shop'
import { getMyPlan, type PlanId } from '@/lib/plan'

type Props = {
  own?: boolean // needs a plan of my own (creating a shop), not just a shop with a plan
  children: ReactNode
}

// Opens the page only with Plus or Pro; everyone else goes to /plans. Use inside
// ProtectedRoute. A shop is open when its owner has a plan, so staff don't pay.
export default function RequirePlan({ own = false, children }: Props) {
  const { userId, shop, error: shopError } = useCurrentShop()
  const [myPlan, setMyPlan] = useState<PlanId | null | undefined>(undefined) // undefined = loading
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    getMyPlan(userId)
      .then(setMyPlan)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not check your plan.'))
  }, [userId])

  if (error || shopError) {
    return <div className="flex min-h-dvh items-center justify-center text-destructive">{error ?? shopError}</div>
  }
  if (shop === undefined || myPlan === undefined) {
    return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Loading…</div>
  }

  // No shop yet: my own plan counts (the page then sends me to /create-shop).
  const allowed = own || !shop ? myPlan : shop.plan
  return allowed ? children : <Navigate to="/plans" replace />
}
