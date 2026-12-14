import { supabase } from '@/lib/supabase'

export type Shop = {
  id: string
  name: string
  created_at: string
}

export type ShopRole = 'owner' | 'admin' | 'staff'

// A shop I belong to, with my role in it.
export type MyShop = Shop & { role: ShopRole }

// My shops (oldest membership first), each with my role.
export async function getMyShops(userId: string): Promise<MyShop[]> {
  const { data, error } = await supabase
    .from('shop_members')
    .select('role, shop:shops(id, name, created_at)')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data as unknown as { role: ShopRole; shop: Shop }[]).map((m) => ({ ...m.shop, role: m.role }))
}

// Create a shop and become its owner (database function create_shop).
export async function createShop(name: string): Promise<Shop> {
  const { data, error } = await supabase.rpc('create_shop', { p_name: name })

  if (error) throw error
  return data as Shop
}
