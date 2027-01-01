// Facebook Page messages (Messenger Platform).
//
// Meta sends ALL Pages' messages for our Meta app to one address:
// POST /meta/webhook. Each call is signed with the app secret
// (header X-Hub-Signature-256). We find the shop's channel by the Page id.
//
// Customer messages are saved as customer messages. "Echoes" are messages the
// Page itself sent: from MuyChat (already saved, skipped) or from Facebook's
// own apps (saved as shop messages without a staff member).

import type { SupabaseClient } from '@supabase/supabase-js'
import { cleanFileName, copyUrlToR2, type MessageKind } from './files'
import { rememberPendingFile } from './pending-files'

export const GRAPH_URL = 'https://graph.facebook.com/v24.0'

// ---------------------------------------------------------------------
// The parts of Meta's webhook body we use.
// ---------------------------------------------------------------------

export type MetaWebhookBody = {
  object?: string // 'page' for Facebook Pages ('instagram' later)
  entry?: Array<{
    id?: string // the Page id
    messaging?: MessagingEvent[]
  }>
}

type MessagingEvent = {
  sender?: { id?: string } // the customer's id for this Page (PSID)
  recipient?: { id?: string } // the Page id
  timestamp?: number // when it was sent (ms)
  read?: { watermark?: number } // the customer saw all Page messages up to this time (ms)
  message?: {
    mid?: string
    text?: string
    is_echo?: boolean // a message the Page sent (not from the customer)
    app_id?: number | string // echoes: the app that sent it (ours = sent from MuyChat)
    attachments?: Attachment[]
  }
}

type Attachment = {
  type?: string // image | video | audio | file | fallback | template | ...
  payload?: { url?: string; title?: string; sticker_id?: number } | null
}

// ---------------------------------------------------------------------
// Signature check: HMAC-SHA256 of the raw body with the app secret.
// ---------------------------------------------------------------------

export async function isValidMetaSignature(rawBody: ArrayBuffer, header: string | undefined, appSecret: string) {
  if (!header?.startsWith('sha256=')) return false
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const hex = header.slice('sha256='.length)
  if (!/^[0-9a-f]{64}$/i.test(hex)) return false
  const signature = new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)))
  // crypto.subtle.verify compares in constant time.
  return crypto.subtle.verify('HMAC', key, signature, rawBody)
}

// ---------------------------------------------------------------------
// Saving incoming messages.
// ---------------------------------------------------------------------

export type FacebookChannel = {
  id: string
  pageId: string
  pageToken: string
  appId: string | null // our Meta app's id (from the token), to spot our own echoes
}

// Loads a connected Facebook channel by its Page id, or null (unknown Page,
// or disconnected: then the message is ignored).
export async function getFacebookChannel(db: SupabaseClient, pageId: string): Promise<FacebookChannel | null> {
  const { data, error } = await db
    .from('channels')
    .select('id, external_id, secret:channel_secrets(bot_token, bot_info)')
    .eq('type', 'facebook')
    .eq('external_id', pageId)
    .maybeSingle()
  if (error) throw new Error(`Could not load Facebook channel: ${error.message}`)
  const row = data as {
    id: string
    external_id: string
    secret: { bot_token: string; bot_info: { app_id?: string } | null } | null
  } | null
  if (!row?.secret) return null
  const appId = row.secret.bot_info?.app_id
  return { id: row.id, pageId: row.external_id, pageToken: row.secret.bot_token, appId: appId ? String(appId) : null }
}

// Kinds we copy into R2. Other attachment types become text.
const FILE_TYPES: Record<string, { kind: Exclude<MessageKind, 'text'>; mime: string }> = {
  image: { kind: 'photo', mime: 'image/jpeg' },
  video: { kind: 'video', mime: 'video/mp4' },
  audio: { kind: 'voice', mime: 'audio/mp4' }, // Messenger voice clips come as "audio"
  file: { kind: 'file', mime: 'application/octet-stream' },
}

// Saves one message: from the customer, or an echo of a Page reply sent
// outside MuyChat. A Messenger message can hold several photos: each becomes
// its own chat message (the text goes with the first one).
export async function saveFacebookMessage(
  db: SupabaseClient,
  bucket: R2Bucket,
  channel: FacebookChannel,
  event: MessagingEvent,
) {
  const message = event.message
  if (!message?.mid) return
  const echo = message.is_echo === true
  // Echo: the Page wrote to the customer. Otherwise the customer wrote to the Page.
  const customerId = echo ? event.recipient?.id : event.sender?.id
  if (!customerId || customerId === channel.pageId) return
  // Sent from MuyChat: the Worker already saved it.
  if (echo && message.app_id && channel.appId && String(message.app_id) === channel.appId) return

  const name = await customerName(db, channel, customerId)
  const save = (m: Omit<SaveInput, 'echo' | 'sentAt' | 'channel' | 'customerId' | 'name'>) =>
    saveMessage(db, { ...m, echo, sentAt: event.timestamp, channel, customerId, name })
  const attachments = message.attachments ?? []
  const files = attachments.filter((a) => a.type && FILE_TYPES[a.type] && a.payload?.url)

  if (files.length === 0) {
    const text = message.text || otherAttachmentsText(attachments) || '[Unsupported message type]'
    await save({ mid: message.mid, text })
    return
  }

  for (const [i, attachment] of files.entries()) {
    const info = FILE_TYPES[attachment.type!]
    const url = attachment.payload!.url!
    const kind = attachment.payload?.sticker_id ? 'sticker' : info.kind
    // The first one keeps the real message id; the others get ":1", ":2"…
    const mid = i === 0 ? message.mid : `${message.mid}:${i}`
    const key = `facebook/${channel.id}/${mid.replace(/[^A-Za-z0-9_-]/g, '_')}`
    const copied = await copyUrlToR2(bucket, url, key, info.mime)
    const messageId = await save({
      mid,
      text: i === 0 ? message.text ?? null : null,
      kind,
      fileKey: copied.status === 'saved' ? key : null,
      fileName: kind === 'file' ? fileNameFromUrl(url) : null,
      fileMime: copied.status === 'saved' ? copied.mime : info.mime,
      fileSize: copied.status === 'failed' ? null : copied.size,
    })
    // The download failed: try again in the background (no id = a duplicate).
    if (messageId && copied.status === 'failed') {
      await rememberPendingFile(db, { messageId, channelId: channel.id, source: url, key, mime: info.mime })
    }
  }
}

type SaveInput = {
  echo: boolean
  sentAt?: number // ms; only used for echoes
  channel: FacebookChannel
  customerId: string
  name: string
  mid: string
  text: string | null
  kind?: MessageKind
  fileKey?: string | null
  fileName?: string | null
  fileMime?: string | null
  fileSize?: number | null
}

// Returns the new message's id, or null if it was already saved.
async function saveMessage(db: SupabaseClient, m: SaveInput): Promise<string | null> {
  const { data: messageId, error } = await db.rpc(m.echo ? 'receive_page_echo' : 'receive_customer_message', {
    p_channel_type: 'facebook',
    p_channel_external_id: m.channel.pageId,
    p_customer_external_id: m.customerId,
    p_customer_name: m.name,
    p_text: m.text,
    p_message_external_id: m.mid,
    p_kind: m.kind ?? 'text',
    p_file_key: m.fileKey ?? null,
    p_file_name: m.fileName ?? null,
    p_file_mime: m.fileMime ?? null,
    p_file_size: m.fileSize ?? null,
  })
  // Throwing makes Meta retry later; the database skips duplicates.
  if (error) throw new Error(`Could not save Facebook message: ${error.message}`)

  // Echo: use Facebook's own time, so "seen up to …" compares exactly.
  if (m.echo && messageId && m.sentAt) {
    const { error: timeError } = await db
      .from('messages')
      .update({ created_at: new Date(m.sentAt).toISOString() })
      .eq('id', messageId)
    if (timeError) console.error('Could not set the echo time', timeError)
  }
  return messageId as string | null
}

// The customer opened the chat: they saw every Page message up to `watermark`.
export async function saveFacebookSeen(db: SupabaseClient, channel: FacebookChannel, event: MessagingEvent) {
  const customerId = event.sender?.id
  const watermark = event.read?.watermark
  if (!customerId || !watermark) return

  const { data: customer, error } = await db
    .from('customers')
    .select('id')
    .eq('channel_id', channel.id)
    .eq('external_id', customerId)
    .maybeSingle()
  if (error) throw new Error(`Could not load customer: ${error.message}`)
  if (!customer) return

  // Events can arrive out of order: only ever move forward.
  const seenAt = new Date(watermark).toISOString()
  const { error: updateError } = await db
    .from('conversations')
    .update({ customer_seen_at: seenAt })
    .eq('customer_id', customer.id)
    .or(`customer_seen_at.is.null,customer_seen_at.lt.${seenAt}`)
  if (updateError) throw new Error(`Could not save seen: ${updateError.message}`)
}

// The customer's name. Known customers keep the name we have (staff may have
// renamed them). New ones: ask Facebook; if that fails, "Facebook user".
async function customerName(db: SupabaseClient, channel: FacebookChannel, customerId: string): Promise<string> {
  const { data } = await db
    .from('customers')
    .select('name')
    .eq('channel_id', channel.id)
    .eq('external_id', customerId)
    .maybeSingle()
  if (data?.name) return data.name as string

  try {
    const url = `${GRAPH_URL}/${encodeURIComponent(customerId)}?fields=first_name,last_name&access_token=${encodeURIComponent(channel.pageToken)}`
    const res = await fetch(url)
    const profile = (await res.json()) as { first_name?: string; last_name?: string; error?: { message?: string } }
    if (!res.ok) throw new Error(profile.error?.message ?? `answered ${res.status}`)
    const name = [profile.first_name, profile.last_name].filter(Boolean).join(' ')
    if (name) return name
  } catch (err) {
    console.error('Could not get the Facebook customer name', err)
  }
  return 'Facebook user'
}

// Text for attachments we don't keep as files (shared links, locations…).
function otherAttachmentsText(attachments: Attachment[]): string | null {
  for (const a of attachments) {
    if (a.type === 'fallback' && a.payload?.url) return `🔗 ${[a.payload.title, a.payload.url].filter(Boolean).join(' ')}`
    if (a.type === 'location') return '📍 Location'
  }
  return null
}

// Messenger file links end with the file name: .../report.pdf?...
function fileNameFromUrl(url: string): string {
  try {
    const last = new URL(url).pathname.split('/').pop() ?? ''
    return cleanFileName(decodeURIComponent(last))
  } catch {
    return 'file'
  }
}

// Stop sending this Page's messages to our app (used on Disconnect).
export async function unsubscribePage(pageId: string, pageToken: string) {
  const res = await fetch(
    `${GRAPH_URL}/${encodeURIComponent(pageId)}/subscribed_apps?access_token=${encodeURIComponent(pageToken)}`,
    { method: 'DELETE' },
  )
  if (!res.ok) throw new Error(`Facebook answered ${res.status}: ${await res.text()}`)
}

// ---------------------------------------------------------------------
// Sending replies (Send API). Each function returns Facebook's message id.
// ---------------------------------------------------------------------

export const FACEBOOK_MAX_TEXT = 2000 // Messenger's limit for one text message

// A refusal from Facebook, with its error code.
export class FacebookApiError extends Error {
  constructor(
    message: string,
    readonly code: number | undefined,
    readonly subcode: number | undefined,
  ) {
    super(message)
  }
}

async function callSendApi(pageToken: string, body: BodyInit, json: boolean): Promise<string> {
  const res = await fetch(`${GRAPH_URL}/me/messages?access_token=${encodeURIComponent(pageToken)}`, {
    method: 'POST',
    headers: json ? { 'content-type': 'application/json' } : undefined,
    body,
  })
  const answer = (await res.json().catch(() => ({}))) as {
    message_id?: string
    error?: { message?: string; code?: number; error_subcode?: number }
  }
  if (!res.ok || !answer.message_id) {
    const e = answer.error
    throw new FacebookApiError(e?.message ?? `Facebook answered ${res.status}`, e?.code, e?.error_subcode)
  }
  return answer.message_id
}

export function sendFacebookText(pageToken: string, customerId: string, text: string): Promise<string> {
  return callSendApi(
    pageToken,
    JSON.stringify({ recipient: { id: customerId }, messaging_type: 'RESPONSE', message: { text } }),
    true,
  )
}

// Messenger attachment types for our message kinds.
const ATTACHMENT_TYPE: Partial<Record<MessageKind, string>> = { photo: 'image', video: 'video', audio: 'audio' }

export function sendFacebookFile(
  pageToken: string,
  customerId: string,
  file: { bytes: Uint8Array; name: string; mime: string; kind: MessageKind },
): Promise<string> {
  const form = new FormData()
  form.append('recipient', JSON.stringify({ id: customerId }))
  form.append('messaging_type', 'RESPONSE')
  form.append(
    'message',
    JSON.stringify({ attachment: { type: ATTACHMENT_TYPE[file.kind] ?? 'file', payload: { is_reusable: false } } }),
  )
  form.append('filedata', new Blob([file.bytes], { type: file.mime }), file.name)
  return callSendApi(pageToken, form, false)
}

// A readable reason (and HTTP status) when Facebook refuses to send.
export function facebookSendError(err: unknown): { error: string; status: 422 | 502 } {
  if (err instanceof FacebookApiError) {
    if (err.code === 10 || err.subcode === 2018278) {
      return {
        error:
          'This customer last wrote more than 24 hours ago. Facebook only lets Pages reply within 24 hours ' +
          "of the customer's last message.",
        status: 422,
      }
    }
    if (err.code === 551 || err.subcode === 1545041) {
      return { error: 'This person is not available on Messenger right now.', status: 422 }
    }
    if (err.code === 190) {
      return { error: 'The Facebook Page token stopped working. Connect the Page again.', status: 422 }
    }
    console.error('Facebook send failed', err.code, err.subcode, err.message)
    return { error: `Facebook did not accept the message (${err.message}).`, status: 502 }
  }
  console.error('Facebook send failed', err)
  return { error: 'Could not reach Facebook. Try again.', status: 502 }
}
