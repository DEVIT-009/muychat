import { supabase } from '@/lib/supabase'

export type PlanId = 'plus' | 'pro'

// Static for now: change plan names, prices and features here (home page + plan pages).
export const PLANS: {
  id: PlanId
  name: string
  description: string
  price: string
  features: string[]
  highlight: boolean
}[] = [
  {
    id: 'plus',
    name: 'Plus',
    description: 'For sellers who answer customers themselves.',
    price: 'Price coming soon',
    features: ['One shop', 'Telegram and Facebook Page chats', 'Photos, videos, voice and files'],
    highlight: false,
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'For shops that answer customers as a team.',
    price: 'Price coming soon',
    features: ['Everything in Plus', 'More than one shop', 'Invite your staff', 'Owner, admin and staff roles'],
    highlight: true,
  },
]

// The plan in "?plan=plus" (null = none or not a real plan).
export function findPlan(id: string | null) {
  return PLANS.find((p) => p.id === id) ?? null
}

// My own plan (it covers the shops I own). null = no plan.
export async function getMyPlan(userId: string): Promise<PlanId | null> {
  const { data, error } = await supabase.from('subscriptions').select('plan').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return (data?.plan as PlanId | undefined) ?? null
}

// DEMO: no real payment yet, the plan is switched on for free.
export async function payDemo(plan: PlanId) {
  const { error } = await supabase.rpc('activate_demo_plan', { p_plan: plan })
  if (error) throw error
}
