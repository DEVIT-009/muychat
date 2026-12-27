import { supabase } from '@/lib/supabase'
import { callWorker } from '@/lib/worker'

export type Channel = 'telegram' | 'facebook' | 'instagram'
export type Sender = 'customer' | 'shop'

export type ConversationSummary = {
  id: string
  customerId: string
  customerName: string
  mayHavePhoto: boolean // ask the Worker for a profile photo?
  channel: Channel
  channelName: string // e.g. the Page or bot name
  unread: number
  lastMessageText: string | null
  lastMessageSender: Sender | null
  lastMessageAt: string | null
  customerSeenAt: string | null // the customer saw our messages up to here (Facebook only)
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
  senderUserId: string | null // staff member who sent it
  edited: boolean
  removed: 'everyone' | 'muychat' | null // 'muychat' = the customer can still see it
  // Photo / video / voice / file. hasFile = false: it could not be saved
  // (e.g. over 20 MB). Get the file with getFileUrl/downloadFile (lib/files.ts).
  file: { hasFile: boolean; name: string | null; mime: string | null; size: number | null } | null
}

// maxText: longest message the platform accepts. maxCaption: longest text
// with a photo/file (Messenger has no captions: it is sent as a 2nd message).
// canChangeSent: the platform lets us edit / unsend messages (Meta doesn't).
export const CHANNEL_INFO: Record<
  Channel,
  { label: string; maxText: number; maxCaption: number; canChangeSent: boolean }
> = {
  telegram: { label: 'Telegram', maxText: 4096, maxCaption: 1024, canChangeSent: true },
  facebook: { label: 'Facebook', maxText: 2000, maxCaption: 2000, canChangeSent: false },
  instagram: { label: 'Instagram', maxText: 1000, maxCaption: 1000, canChangeSent: false },
}

export function canEditMessage(m: Message, channel: Channel): boolean {
  return CHANNEL_INFO[channel].canChangeSent && m.from === 'shop' && !m.removed
}

// Telegram bots can delete a message for everyone for 48 hours.
export function canRemoveForEveryone(m: Message, channel: Channel): boolean {
  return CHANNEL_INFO[channel].canChangeSent && Date.now() - Date.parse(m.createdAt) < 48 * 60 * 60 * 1000
}

// Up to when the customer has seen our messages (ms, 0 = unknown). Facebook
// tells us. A customer who writes back has seen what came before: for Telegram
// that is the only sign (it never tells bots when a message is read).
export function seenUntil(customerSeenAt: string | null, messages: Message[]): number {
  const replies = messages.filter((m) => m.from === 'customer').map((m) => Date.parse(m.createdAt))
  return Math.max(Date.parse(customerSeenAt ?? '') || 0, ...replies)
}

type ConversationRow = {
  id: string
  unread_count: number
  last_message_text: string | null
  last_message_sender: Sender | null
  last_message_at: string | null
  customer_seen_at: string | null
  customer: { id: string; name: string; avatar_key: string | null; avatar_checked_at: string | null } | null
  channel: { type: Channel; name: string; connected_at: string | null } | null
}

const MESSAGE_FIELDS = 'id, sender, sender_user_id, text, created_at, kind, file_key, file_name, file_mime, file_size, edited_at, removed_at, removed_for_everyone'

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
  edited_at: string | null
  removed_at: string | null
  removed_for_everyone: boolean
}

export function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    from: row.sender,
    kind: row.kind,
    text: row.text,
    createdAt: row.created_at,
    sentOutside: row.sender === 'shop' && !row.sender_user_id,
    senderUserId: row.sender_user_id,
    edited: row.edited_at !== null,
    removed: row.removed_at === null ? null : row.removed_for_everyone ? 'everyone' : 'muychat',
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

// Chats whose customer name, platform ("Facebook") or channel name match every
// word of the search. An empty search gives all chats.
export function searchConversations(list: ConversationSummary[], search: string) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  return list.filter((c) => {
    const text = `${c.customerName} ${CHANNEL_INFO[c.channel].label} ${c.channelName}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

// Filter above the chat list.
export type ChannelFilterValue = 'all' | Channel

export function filterByChannel(list: ConversationSummary[], filter: ChannelFilterValue) {
  return filter === 'all' ? list : list.filter((c) => c.channel === filter)
}

// The shop's chats, newest first (RLS only returns chats of your own shops).
export async function getConversations(shopId: string): Promise<ConversationSummary[]> {
  const { data, error } = await supabase
    .from('conversations')
    .select(
      'id, unread_count, last_message_text, last_message_sender, last_message_at, customer_seen_at, ' +
        'customer:customers(id, name, avatar_key, avatar_checked_at), channel:channels(type, name, connected_at)',
    )
    .eq('shop_id', shopId)
    .order('last_message_at', { ascending: false, nullsFirst: false })

  if (error) throw error
  return (data as unknown as ConversationRow[]).map((row) => ({
    id: row.id,
    customerId: row.customer?.id ?? '',
    customerName: row.customer?.name ?? 'Unknown',
    mayHavePhoto: mayHavePhoto(row),
    channel: row.channel?.type ?? 'telegram',
    channelName: row.channel?.name ?? '',
    unread: row.unread_count,
    lastMessageText: row.last_message_text,
    lastMessageSender: row.last_message_sender,
    lastMessageAt: row.last_message_at,
    customerSeenAt: row.customer_seen_at,
  }))
}

// We have a photo, or the Worker should look for one (at most once a week,
// and only a connected channel can be asked).
function mayHavePhoto({ customer, channel }: ConversationRow): boolean {
  if (!customer) return false
  if (customer.avatar_key) return true
  const week = 7 * 24 * 60 * 60 * 1000
  const checked = Date.parse(customer.avatar_checked_at ?? '') || 0
  return Boolean(channel?.connected_at) && Date.now() - checked >= week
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

// Change a message we sent (Telegram only), also in the customer's chat.
export async function editMessage(messageId: string, text: string): Promise<Message> {
  const answer = await callWorker<{ message: MessageRow }>('/messages/edit', { messageId, text })
  return toMessage(answer.message)
}

// Remove a message we sent. forEveryone: also in the customer's chat (Telegram only).
export async function removeMessage(messageId: string, forEveryone: boolean): Promise<Message> {
  const answer = await callWorker<{ message: MessageRow }>('/messages/remove', { messageId, forEveryone })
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
  customerSeenAt: string | null
}

type ConversationChangeRow = {
  id: string
  unread_count: number
  last_message_text: string | null
  last_message_sender: Sender | null
  last_message_at: string | null
  customer_seen_at: string | null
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
          customerSeenAt: row.customer_seen_at,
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
