import type { ShopRole } from '@/lib/shop'
import { supabase } from '@/lib/supabase'
import { callWorker } from '@/lib/worker'

export type TeamMember = { userId: string; email: string; role: ShopRole; joinedAt: string }
export type PendingInvite = { id: string; email: string; role: ShopRole; createdAt: string }
export type MyInvite = { id: string; shopId: string; shopName: string; role: ShopRole }

// Members of a shop, with emails (owners first).
export async function getMembers(shopId: string): Promise<TeamMember[]> {
  const { data, error } = await supabase.rpc('get_shop_members', { p_shop_id: shopId })
  if (error) throw error
  return (data as { user_id: string; email: string; role: ShopRole; created_at: string }[]).map((m) => ({
    userId: m.user_id,
    email: m.email,
    role: m.role,
    joinedAt: m.created_at,
  }))
}

// Invites of a shop that nobody accepted yet.
export async function getPendingInvites(shopId: string): Promise<PendingInvite[]> {
  const { data, error } = await supabase
    .from('shop_invites')
    .select('id, email, role, created_at')
    .eq('shop_id', shopId)
    .is('accepted_at', null)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as { id: string; email: string; role: ShopRole; created_at: string }[]).map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    createdAt: i.created_at,
  }))
}

// Owner/admin: invite by email. New people get a sign-up email.
export async function inviteMember(shopId: string, email: string, role: 'admin' | 'staff'): Promise<void> {
  await callWorker<{ inviteId: string }>('/shops/invite', { shopId, email, role })
}

export async function cancelInvite(inviteId: string): Promise<void> {
  const { error } = await supabase.from('shop_invites').delete().eq('id', inviteId)
  if (error) throw error
}

// Owner/admin: remove someone from the team (RLS: admins can't remove owners).
export async function removeMember(shopId: string, userId: string): Promise<void> {
  const { error, count } = await supabase
    .from('shop_members')
    .delete({ count: 'exact' })
    .eq('shop_id', shopId)
    .eq('user_id', userId)
  if (error) throw error
  if (count === 0) throw new Error('You are not allowed to remove this person.')
}

// Owner/admin: switch someone between admin and staff. RLS: nobody can make
// or change an owner this way (use transferOwnership).
export async function changeRole(shopId: string, userId: string, role: ShopRole): Promise<void> {
  const { error, count } = await supabase
    .from('shop_members')
    .update({ role }, { count: 'exact' })
    .eq('shop_id', shopId)
    .eq('user_id', userId)
  if (error) {
    if (error.message.includes('row-level security')) throw new Error('You are not allowed to give this role.')
    throw error
  }
  if (count === 0) throw new Error("You are not allowed to change this person's role.")
}

// Owner only: hand the shop to another member. They become the owner and
// I become an admin (a shop has exactly one owner).
export async function transferOwnership(shopId: string, newOwnerId: string): Promise<void> {
  const { error } = await supabase.rpc('transfer_shop_ownership', { p_shop_id: shopId, p_new_owner_id: newOwnerId })
  if (error) throw error
}

// Invites waiting for ME (by my login email).
export async function getMyInvites(): Promise<MyInvite[]> {
  const { data, error } = await supabase.rpc('get_my_invites')
  if (error) throw error
  return (data as { id: string; shop_id: string; shop_name: string; role: ShopRole }[]).map((i) => ({
    id: i.id,
    shopId: i.shop_id,
    shopName: i.shop_name,
    role: i.role,
  }))
}

export async function acceptInvite(inviteId: string): Promise<void> {
  const { error } = await supabase.rpc('accept_shop_invite', { p_invite_id: inviteId })
  if (error) throw error
}

export async function declineInvite(inviteId: string): Promise<void> {
  const { error } = await supabase.rpc('decline_shop_invite', { p_invite_id: inviteId })
  if (error) throw error
}
