import { supabase } from '@/lib/supabase'
import { callWorker } from '@/lib/worker'

export type Channel = 'telegram' | 'facebook' | 'instagram'
export type Sender = 'customer' | 'shop'

export type ConversationSummary = {
  id: string
  customerName: string
  channel: Channel
  unread: number
  lastMessageText: string | null
  lastMessageSender: Sender | null
  lastMessageAt: string | null
}

export type Message = {
  id: string
  from: Sender
  text: string
  createdAt: string
}

export const CHANNEL_INFO: Record<Channel, { label: string }> = {
  telegram: { label: 'Telegram' },
  facebook: { label: 'Facebook' },
  instagram: { label: 'Instagram' },
}

type ConversationRow = {
  id: string
  unread_count: number
  last_message_text: string | null
  last_message_sender: Sender | null
  last_message_at: string | null
  customer: { name: string } | null
  channel: { type: Channel } | null
}

export type MessageRow = { id: string; sender: Sender; text: string; created_at: string }

export function toMessage(row: MessageRow): Message {
  return { id: row.id, from: row.sender, text: row.text, createdAt: row.created_at }
}

// The shop's chats, newest first (RLS only returns chats of your own shops).
export async function getConversations(shopId: string): Promise<ConversationSummary[]> {
  const { data, error } = await supabase
    .from('conversations')
    .select(
      'id, unread_count, last_message_text, last_message_sender, last_message_at, customer:customers(name), channel:channels(type)',
    )
    .eq('shop_id', shopId)
    .order('last_message_at', { ascending: false, nullsFirst: false })

  if (error) throw error
  return (data as unknown as ConversationRow[]).map((row) => ({
    id: row.id,
    customerName: row.customer?.name ?? 'Unknown',
    channel: row.channel?.type ?? 'telegram',
    unread: row.unread_count,
    lastMessageText: row.last_message_text,
    lastMessageSender: row.last_message_sender,
    lastMessageAt: row.last_message_at,
  }))
}

// All messages of one chat, oldest first.
export async function getMessages(conversationId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('id, sender, text, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data as MessageRow[]).map(toMessage)
}

// Send a staff reply. The bot server checks you work at this shop, sends it
// to the customer (Telegram), then saves it. Throws with a readable message.
export async function sendMessage(conversationId: string, text: string): Promise<Message> {
  const answer = await callWorker<{ message: MessageRow }>('/messages/send', { conversationId, text })
  return toMessage(answer.message)
}

export async function markConversationRead(conversationId: string): Promise<void> {
  const { error } = await supabase.from('conversations').update({ unread_count: 0 }).eq('id', conversationId)
  if (error) throw error
}

// "09:41" today, "Yesterday", "Mon" this week, otherwise "12 Dec".
export function formatChatTime(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const day = 24 * 60 * 60 * 1000

  if (date.getTime() >= startOfToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
  }
  if (date.getTime() >= startOfToday - day) return 'Yesterday'
  if (date.getTime() >= startOfToday - 6 * day) return date.toLocaleDateString([], { weekday: 'short' })
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

// Time shown inside a message bubble: always "09:41".
export function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
}

// ---------------------------------------------------------------------
// Realtime (live updates). Supabase checks RLS, so you only get changes
// of your own shops. Each function returns a function that stops listening.
// ---------------------------------------------------------------------

// The fields of a conversation that change when a message arrives or a chat is read.
export type ConversationChange = {
  id: string
  unread: number
  lastMessageText: string | null
  lastMessageSender: Sender | null
  lastMessageAt: string | null
}

type ConversationChangeRow = {
  id: string
  unread_count: number
  last_message_text: string | null
  last_message_sender: Sender | null
  last_message_at: string | null
}

// Calls onChange when a chat of this shop is added or updated.
// onConnected runs every time the connection (re)starts: reload there to catch anything missed.
export function listenToConversations(
  shopId: string,
  handlers: { onChange: (change: ConversationChange) => void; onConnected: () => void },
): () => void {
  const channel = supabase
    .channel(`conversations:${shopId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'conversations', filter: `shop_id=eq.${shopId}` },
      (payload) => {
        if (payload.eventType === 'DELETE') return
        const row = payload.new as ConversationChangeRow
        handlers.onChange({
          id: row.id,
          unread: row.unread_count,
          lastMessageText: row.last_message_text,
          lastMessageSender: row.last_message_sender,
          lastMessageAt: row.last_message_at,
        })
      },
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') handlers.onConnected()
    })

  return () => {
    supabase.removeChannel(channel)
  }
}

// Calls onMessage for each new message in this chat.
export function listenToMessages(
  conversationId: string,
  handlers: { onMessage: (message: Message) => void; onConnected: () => void },
): () => void {
  const channel = supabase
    .channel(`messages:${conversationId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
      (payload) => handlers.onMessage(toMessage(payload.new as MessageRow)),
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') handlers.onConnected()
    })

  return () => {
    supabase.removeChannel(channel)
  }
}

// Add messages to a list without duplicates, keeping oldest → newest order.
export function mergeMessages(list: Message[], incoming: Message[]): Message[] {
  const byId = new Map(list.map((m) => [m.id, m]))
  for (const m of incoming) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
}
