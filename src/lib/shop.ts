import { supabase } from '@/lib/supabase'

export type Shop = {
  id: string
  name: string
  created_at: string
}

// Shops the logged-in user belongs to (RLS only returns your own shops).
export async function getMyShops(): Promise<Shop[]> {
  const { data, error } = await supabase
    .from('shops')
    .select('id, name, created_at')
    .order('created_at', { ascending: true })

  if (error) throw error
  return data as Shop[]
}

export type ShopRole = 'owner' | 'admin' | 'staff'

// Your role in a shop (null if you are not a member).
export async function getMyRole(shopId: string, userId: string): Promise<ShopRole | null> {
  const { data, error } = await supabase
    .from('shop_members')
    .select('role')
    .eq('shop_id', shopId)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error
  return (data?.role as ShopRole | undefined) ?? null
}

// Create a shop and become its owner (database function create_shop).
export async function createShop(name: string): Promise<Shop> {
  const { data, error } = await supabase.rpc('create_shop', { p_name: name })

  if (error) throw error
  return data as Shop
}
