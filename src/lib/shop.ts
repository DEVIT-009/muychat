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

// Create a shop and become its owner (database function create_shop).
export async function createShop(name: string): Promise<Shop> {
  const { data, error } = await supabase.rpc('create_shop', { p_name: name })

  if (error) throw error
  return data as Shop
}
