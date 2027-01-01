import type { SupabaseClient } from '@supabase/supabase-js'
import { Bot, type Context } from 'grammy'
import type { BotFullInfo, Message } from 'grammy/types'
import { copyTelegramFileToR2, telegramFile } from './files'
import { rememberPendingFile } from './pending-files'
import type { ChannelSecret } from './supabase'

// Bot tokens look like "123456789:AA...". Checked before use, because the
// token becomes part of the Telegram API address.
export function isValidBotToken(token: string): boolean {
  return /^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(token)
}

// A bot from a saved channel (no getMe call needed: bot_info is saved).
export function botFromSecret(secret: ChannelSecret): Bot {
  return new Bot(secret.bot_token, { botInfo: secret.bot_info as BotFullInfo })
}

export function webhookUrl(publicUrl: string, channelId: string): string {
  return `${publicUrl.replace(/\/+$/, '')}/telegram/webhook/${channelId}`
}

// A random secret Telegram sends back in a header with every webhook call.
export function newWebhookSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// Save one incoming customer message (private chat with the bot).
// Photos, videos, voice and files are copied to R2 first.
export async function saveCustomerMessage(ctx: Context, db: SupabaseClient, bucket: R2Bucket, channelId: string) {
  const message = ctx.message
  const from = ctx.from
  if (!message || !from) return

  const name = [from.first_name, from.last_name].filter(Boolean).join(' ') || from.username || 'Telegram user'

  const file = telegramFile(message)
  const key = file && `telegram/${channelId}/${file.uniqueId}`
  const copied = file && key ? await copyTelegramFileToR2(ctx.api, bucket, file, key) : null

  const { data: messageId, error } = await db.rpc('receive_customer_message', {
    p_channel_type: 'telegram',
    p_channel_external_id: String(ctx.me.id),
    p_customer_external_id: String(from.id),
    p_customer_name: name,
    // A file's text is its caption (a sticker's is its emoji).
    p_text: file ? (file.kind === 'sticker' ? message.sticker?.emoji : message.caption) ?? null : messageText(message),
    p_message_external_id: String(message.message_id),
    p_kind: file?.kind ?? 'text',
    p_file_key: copied?.status === 'saved' ? key : null,
    p_file_name: file?.name ?? null,
    p_file_mime: file?.mime ?? null,
    p_file_size: (copied && copied.status !== 'failed' ? copied.size : null) ?? file?.size ?? null,
  })

  // Throwing makes Telegram retry later; the database skips duplicates.
  if (error) throw new Error(`Could not save Telegram message: ${error.message}`)

  // The download failed: try again in the background (no id = a duplicate).
  if (messageId && file && key && copied?.status === 'failed') {
    await rememberPendingFile(db, { messageId, channelId, source: file.fileId, key, mime: file.mime })
  }
}

// Text for messages that have no file we can show.
function messageText(message: Message): string {
  if (message.text) return message.text
  if (message.sticker) return `${message.sticker.emoji ?? ''} Sticker`.trim()
  if (message.location) return '📍 Location'
  if (message.contact) return `👤 Contact: ${message.contact.first_name} ${message.contact.phone_number}`
  return '[Unsupported message type]'
}
