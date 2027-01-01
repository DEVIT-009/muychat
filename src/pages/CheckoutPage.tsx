import { useEffect, useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { Link, Navigate, useSearchParams } from 'react-router'
import DemoQr from '@/components/DemoQr'
import PlanHeader from '@/components/PlanHeader'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import { findPlan, getMyPlan, payDemo, type PlanId } from '@/lib/plan'
import { cn } from '@/lib/utils'

const METHODS = [
  { id: 'khqr', name: 'Bakong KHQR', text: 'Scan with any Cambodian bank app.' },
  { id: 'aba', name: 'ABA PayWay', text: 'Pay with the ABA Mobile app.' },
]

// DEMO payment for "?plan=plus" or "?plan=pro". Nothing is charged: the button
// only switches the plan on. Later: real KHQR / ABA PayWay through the Worker.
export default function CheckoutPage() {
  const [params] = useSearchParams()
  const plan = findPlan(params.get('plan'))
  const { session } = useAuth()
  const userId = session?.user.id
  const [myPlan, setMyPlan] = useState<PlanId | null | undefined>(undefined) // undefined = loading
  const [method, setMethod] = useState(METHODS[0].id)
  const [paying, setPaying] = useState(false)
  const [paid, setPaid] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    getMyPlan(userId)
      .then(setMyPlan)
      .catch((err) => {
        setMyPlan(null)
        setError(err instanceof Error ? err.message : 'Could not check your plan.')
      })
  }, [userId])

  if (!plan) return <Navigate to="/plans" replace />
  // Already paid for this plan → no second payment.
  if (myPlan === plan.id && !paid) return <Navigate to="/inbox" replace />
  if (myPlan === undefined) {
    return <div className="flex min-h-dvh items-center justify-center text-muted-foreground">Loading…</div>
  }

  async function handlePay(id: PlanId) {
    setPaying(true)
    setError(null)
    try {
      await payDemo(id)
      setPaid(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The payment did not work. Try again.')
    } finally {
      setPaying(false)
    }
  }

  if (paid) {
    return (
      <div className="min-h-dvh bg-background">
        <PlanHeader />
        <main className="mx-auto max-w-lg px-5 py-16">
          <div className="bg-card p-6 md:p-10">
            <span className="flex size-14 items-center justify-center bg-secondary">
              <Check className="size-8" aria-hidden="true" />
            </span>
            <h1 className="mt-6 font-heading text-5xl leading-none font-bold">You have {plan.name}</h1>
            <p className="mt-3 text-muted-foreground">The demo payment is done. No money was taken.</p>
            <Button
              className="mt-8 h-12 w-full text-lg"
              nativeButton={false}
              render={<Link to="/inbox" replace />}
            >
              Continue
            </Button>
          </div>
        </main>
      </div>
    )
  }

  const chosen = METHODS.find((m) => m.id === method) ?? METHODS[0]

  return (
    <div className="min-h-dvh bg-background">
      <PlanHeader />
      <main className="mx-auto max-w-5xl px-5 py-10 md:px-8 md:py-14">
        <Button variant="ghost" className="-ml-3" nativeButton={false} render={<Link to="/plans" />}>
          <ArrowLeft /> All plans
        </Button>
        <h1 className="mt-4 font-heading text-5xl leading-none font-bold md:text-6xl">Pay for {plan.name}</h1>
        <p className="mt-4 border border-secondary bg-accent px-4 py-3 text-sm">
          <span className="font-semibold">This is a demo.</span> No money is taken and the QR code does not work.
        </p>

        <div className="mt-8 grid bg-card md:grid-cols-2">
          <div className="flex flex-col p-6 md:p-10">
            <dl className="flex flex-col gap-3">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Plan</dt>
                <dd className="font-medium">{plan.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Price</dt>
                <dd className="font-medium">{plan.price}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Account</dt>
                <dd className="min-w-0 truncate font-medium">{session?.user.email}</dd>
              </div>
            </dl>

            <h2 id="pay-with" className="mt-8 font-heading text-2xl font-bold">
              Pay with
            </h2>
            <div role="group" aria-labelledby="pay-with" className="mt-3 flex flex-col gap-2">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={m.id === method}
                  onClick={() => setMethod(m.id)}
                  className={cn(
                    'border p-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                    m.id === method ? 'border-primary bg-accent' : 'hover:bg-background',
                  )}
                >
                  <span className="block font-heading text-lg leading-tight font-bold">{m.name}</span>
                  <span className="text-sm text-muted-foreground">{m.text}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-center border-t p-6 text-center md:border-t-0 md:border-l md:p-10">
            <p className="font-heading text-2xl font-bold">{chosen.name}</p>
            <DemoQr className="mt-5 w-full max-w-60" />
            {error && (
              <p role="alert" className="mt-4 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button className="mt-6 h-12 w-full text-lg" disabled={paying} onClick={() => handlePay(plan.id)}>
              {paying ? 'Checking…' : 'Finish demo payment'}
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
