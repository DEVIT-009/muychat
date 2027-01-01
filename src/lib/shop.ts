import type { PlanId } from '@/lib/plan'
import { supabase } from '@/lib/supabase'

export type Shop = {
  id: string
  name: string
  created_at: string
}

export type ShopRole = 'owner' | 'admin' | 'staff'

// A shop I belong to, with my role in it and its owner's plan (null = no plan,
// so its chats are closed).
export type MyShop = Shop & { role: ShopRole; plan: PlanId | null }

// My shops (oldest membership first), each with my role and its plan.
export async function getMyShops(userId: string): Promise<MyShop[]> {
  const [members, plans] = await Promise.all([
    supabase
      .from('shop_members')
      .select('role, shop:shops(id, name, created_at)')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    supabase.rpc('get_my_shop_plans'),
  ])

  if (members.error) throw members.error
  if (plans.error) throw plans.error
  const planOf = new Map((plans.data as { shop_id: string; plan: PlanId }[]).map((p) => [p.shop_id, p.plan]))
  return (members.data as unknown as { role: ShopRole; shop: Shop }[]).map((m) => ({
    ...m.shop,
    role: m.role,
    plan: planOf.get(m.shop.id) ?? null,
  }))
}

// Create a shop and become its owner (database function create_shop).
export async function createShop(name: string): Promise<Shop> {
  const { data, error } = await supabase.rpc('create_shop', { p_name: name })

  if (error) throw error
  return data as Shop
}
