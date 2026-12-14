import { supabase } from '@/lib/supabase'
import type { Channel } from '@/lib/inbox'
import { callWorker } from '@/lib/worker'

export type ShopChannel = {
  id: string
  type: Channel
  name: string
  connectedAt: string | null // null = not connected (demo channels, or a bot not yet connected in the app)
}

// The shop's channels (RLS: members of the shop only).
export async function getChannels(shopId: string): Promise<ShopChannel[]> {
  const { data, error } = await supabase
    .from('channels')
    .select('id, type, name, connected_at')
    .eq('shop_id', shopId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data as { id: string; type: Channel; name: string; connected_at: string | null }[]).map((row) => ({
    id: row.id,
    type: row.type,
    name: row.name,
    connectedAt: row.connected_at,
  }))
}

// Owner/admin: disconnect a channel. Its chats stay; new messages stop and
// replies can't be sent until it is connected again.
export async function disconnectChannel(channelId: string): Promise<void> {
  await callWorker<{ ok: true }>('/channels/disconnect', { channelId })
}

// Owner/admin: connect a Telegram bot. The bot server checks the token with
// Telegram, keeps it hidden, and sets the webhook.
export async function connectTelegram(shopId: string, token: string): Promise<{ id: string; name: string }> {
  const answer = await callWorker<{ channel: { id: string; name: string } }>('/channels/telegram/connect', {
    shopId,
    token,
  })
  return answer.channel
}
