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

export type MessageKind = 'text' | 'photo' | 'sticker' | 'video' | 'voice' | 'audio' | 'file'

export type Message = {
  id: string
  from: Sender
  kind: MessageKind
  text: string | null // the message, or a file's caption (may be empty)
  createdAt: string
  // A shop reply sent outside MuyChat (e.g. from the Facebook Page inbox).
  sentOutside: boolean
  // Photo / video / voice / file. hasFile = false: it could not be saved
  // (e.g. over 20 MB). Get the file with getFileUrl/downloadFile (lib/files.ts).
  file: { hasFile: boolean; name: string | null; mime: string | null; size: number | null } | null
}

// maxText: longest message the platform accepts. maxCaption: longest text
// with a photo/file (Messenger has no captions: it is sent as a 2nd message).
export const CHANNEL_INFO: Record<Channel, { label: string; maxText: number; maxCaption: number }> = {
  telegram: { label: 'Telegram', maxText: 4096, maxCaption: 1024 },
  facebook: { label: 'Facebook', maxText: 2000, maxCaption: 2000 },
  instagram: { label: 'Instagram', maxText: 1000, maxCaption: 1000 },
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

const MESSAGE_FIELDS = 'id, sender, sender_user_id, text, created_at, kind, file_key, file_name, file_mime, file_size'

export type MessageRow = {
  id: string
  sender: Sender
  sender_user_id: string | null // staff who sent it; null on shop messages = sent outside MuyChat
  text: string | null
  created_at: string
  kind: MessageKind
  file_key: string | null
  file_name: string | null
  file_mime: string | null
  file_size: number | null
}

export function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    from: row.sender,
    kind: row.kind,
    text: row.text,
    createdAt: row.created_at,
    sentOutside: row.sender === 'shop' && !row.sender_user_id,
    file:
      row.kind === 'text'
        ? null
        : { hasFile: row.file_key !== null, name: row.file_name, mime: row.file_mime, size: row.file_size },
  }
}

// Short text for the chat list (same as message_preview in the database).
export function messagePreview(m: Message): string {
  const caption = m.text ? `: ${m.text}` : ''
  switch (m.kind) {
    case 'text':
      return m.text ?? ''
    case 'photo':
      return `📷 Photo${caption}`
    case 'sticker':
      return `${m.text ?? ''} Sticker`.trim()
    case 'video':
      return `🎬 Video${caption}`
    case 'voice':
      return `🎤 Voice message${caption}`
    case 'audio':
      return `🎵 ${m.file?.name ?? 'Audio'}${caption}`
    case 'file':
      return `📎 ${m.file?.name ?? 'File'}${caption}`
  }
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
    .select(MESSAGE_FIELDS)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data as MessageRow[]).map(toMessage)
}

// Send a staff reply. The bot server checks you work at this shop, sends it
// to the customer (Telegram / Messenger), then saves it. Throws with a readable message.
export async function sendMessage(conversationId: string, text: string): Promise<Message> {
  const answer = await callWorker<{ message: MessageRow }>('/messages/send', { conversationId, text })
  return toMessage(answer.message)
}

// Send a photo or file (with an optional caption) the same way.
export async function sendFile(conversationId: string, file: File, caption: string): Promise<Message> {
  const form = new FormData()
  form.append('conversationId', conversationId)
  form.append('file', file)
  if (caption) form.append('caption', caption)
  const answer = await callWorker<{ message: MessageRow }>('/messages/send-file', form)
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

// Calls onMessage for each new or changed message in this chat.
export function listenToMessages(
  conversationId: string,
  handlers: { onMessage: (message: Message) => void; onConnected: () => void },
): () => void {
  const channel = supabase
    .channel(`messages:${conversationId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
      (payload) => {
        if (payload.eventType === 'DELETE') return
        handlers.onMessage(toMessage(payload.new as MessageRow))
      },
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
