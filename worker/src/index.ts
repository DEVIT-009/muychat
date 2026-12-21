// MuyChat bot server (Cloudflare Worker).
//
// POST /telegram/webhook/:channelId  Telegram sends each new message of that
//                                    channel's bot here. We save it.
// POST /channels/telegram/connect    The app connects a shop's bot (owner/admin).
// POST /channels/disconnect          The app disconnects a channel (owner/admin).
// POST /messages/send                The app sends a staff reply. We check the
//                                    user, send it to Telegram, then save it.
// POST /messages/send-file           The app sends a photo/file (form data).
// GET  /files/:messageId             The app gets a message's photo/file, if
//                                    the user can see that message.
// POST /shops/invite                 Owner/admin invites someone by email.

import { Bot, GrammyError, InputFile, webhookCallback } from 'grammy'
import type { Message } from 'grammy/types'
import { Hono, type Context } from 'hono'
import { cors } from 'hono/cors'
import type { Env } from './env'
import { cleanFileName, kindForUpload, MAX_FILE_SIZE, SAFE_IMAGE_TYPES } from './files'
import { createAdminClient, getAppUser, getChannelSecret, type AppUser, type ChannelSecret } from './supabase'
import {
  botFromSecret,
  isValidBotToken,
  newWebhookSecret,
  saveCustomerMessage,
  webhookUrl,
} from './telegram'

const MAX_TEXT = 4096 // Telegram's limit for one message
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const app = new Hono<{ Bindings: Env }>()

app.get('/', (c) => c.text('MuyChat worker is running'))

// The browser app may call these from APP_ORIGIN only.
for (const path of ['/messages/*', '/channels/*', '/shops/*', '/files/*']) {
  app.use(path, (c, next) =>
    cors({ origin: c.env.APP_ORIGIN, allowHeaders: ['authorization', 'content-type'], allowMethods: ['GET', 'POST'] })(
      c,
      next,
    ),
  )
}

// ---------------------------------------------------------------------
// Incoming: Telegram → MuyChat
// ---------------------------------------------------------------------

app.post('/telegram/webhook/:channelId', async (c) => {
  const channelId = c.req.param('channelId')
  if (!UUID.test(channelId)) return c.text('Not found', 404)

  const db = createAdminClient(c.env)
  const secret = await getChannelSecret(db, channelId)
  if (!secret) return c.text('Not found', 404)

  const bot = botFromSecret(secret)
  // Only private chats with the bot (not groups or channels).
  bot.chatType('private').on('message', (ctx) => saveCustomerMessage(ctx, db, c.env.FILES, channelId))

  // Checks the secret header, then runs the handler above.
  return webhookCallback(bot, 'hono', { secretToken: secret.webhook_secret })(c)
})

// ---------------------------------------------------------------------
// Connect a Telegram bot to a shop.
// Body: { shopId, token }   Header: Authorization: Bearer <Supabase access token>
// Answers { channel: { id, name } } or { error }.
// ---------------------------------------------------------------------

app.post('/channels/telegram/connect', async (c) => {
  const env = c.env
  const user = await getAppUser(c)
  if (!user) return c.json({ error: 'Please log in again.' }, 401)

  const body = (await c.req.json().catch(() => null)) as { shopId?: unknown; token?: unknown } | null
  const shopId = typeof body?.shopId === 'string' ? body.shopId : ''
  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  if (!UUID.test(shopId)) return c.json({ error: 'Shop not found.' }, 400)
  if (!isValidBotToken(token)) {
    return c.json({ error: 'This does not look like a bot token. Copy it again from @BotFather.' }, 400)
  }

  // 1. Only owners/admins of this shop (checked as the user, with RLS).
  const { data: allowed, error: roleError } = await user.userDb.rpc('has_shop_role', {
    p_shop_id: shopId,
    p_roles: ['owner', 'admin'],
  })
  if (roleError) return c.json({ error: roleError.message }, 500)
  if (!allowed) return c.json({ error: 'Only the shop owner or an admin can connect channels.' }, 403)

  if (!env.WORKER_PUBLIC_URL?.startsWith('https://')) {
    return c.json({ error: 'The bot server has no public https address (WORKER_PUBLIC_URL).' }, 500)
  }

  // 2. Ask Telegram who this bot is (also proves the token works).
  let me
  try {
    me = await new Bot(token).api.getMe()
  } catch (err) {
    if (err instanceof GrammyError && (err.error_code === 401 || err.error_code === 404)) {
      return c.json({ error: 'Telegram says this token is not valid. Check it in @BotFather.' }, 400)
    }
    console.error('getMe failed', err)
    return c.json({ error: 'Could not reach Telegram. Try again.' }, 502)
  }

  // 3. Find or create the channel. One bot can belong to one shop only.
  const db = createAdminClient(env)
  const { data: existing, error: findError } = await db
    .from('channels')
    .select('id, shop_id')
    .eq('type', 'telegram')
    .eq('external_id', String(me.id))
    .maybeSingle()
  if (findError) return c.json({ error: findError.message }, 500)
  if (existing && existing.shop_id !== shopId) {
    return c.json({ error: 'This bot is already connected to another shop.' }, 409)
  }

  let channelId = existing?.id as string | undefined
  if (!channelId) {
    const { data: created, error: createError } = await db
      .from('channels')
      .insert({ shop_id: shopId, type: 'telegram', name: `@${me.username}`, external_id: String(me.id) })
      .select('id')
      .single()
    if (createError) return c.json({ error: createError.message }, 500)
    channelId = created.id as string
  }

  // 4. Save the token (hidden table) with a fresh webhook secret.
  const webhookSecret = newWebhookSecret()
  const { error: secretError } = await db.from('channel_secrets').upsert({
    channel_id: channelId,
    bot_token: token,
    webhook_secret: webhookSecret,
    bot_info: me,
    updated_at: new Date().toISOString(),
  })
  if (secretError) return c.json({ error: secretError.message }, 500)

  // 5. Tell Telegram where to send this bot's messages.
  try {
    await new Bot(token, { botInfo: me }).api.setWebhook(webhookUrl(env.WORKER_PUBLIC_URL, channelId), {
      secret_token: webhookSecret,
      allowed_updates: ['message'],
    })
  } catch (err) {
    console.error('setWebhook failed', err)
    const reason = err instanceof GrammyError ? err.description : 'network error'
    return c.json({ error: `Telegram could not set the webhook (${reason}).` }, 502)
  }

  // 6. Mark it connected (the app shows this).
  const name = `@${me.username}`
  const { error: updateError } = await db
    .from('channels')
    .update({ name, connected_at: new Date().toISOString() })
    .eq('id', channelId)
  if (updateError) return c.json({ error: updateError.message }, 500)

  return c.json({ channel: { id: channelId, name } })
})

// ---------------------------------------------------------------------
// Disconnect a channel from its shop.
// Body: { channelId }   Header: Authorization: Bearer <Supabase access token>
// Answers { ok: true } or { error }.
// The channel and its chats stay (history); new messages stop coming in and
// replies can't be sent. Connecting the same bot again turns it back on.
// ---------------------------------------------------------------------

app.post('/channels/disconnect', async (c) => {
  const user = await getAppUser(c)
  if (!user) return c.json({ error: 'Please log in again.' }, 401)

  const body = (await c.req.json().catch(() => null)) as { channelId?: unknown } | null
  const channelId = typeof body?.channelId === 'string' ? body.channelId : ''
  if (!UUID.test(channelId)) return c.json({ error: 'Channel not found.' }, 400)

  // 1. Load the channel AS THE USER: RLS only finds it if they work at that shop.
  const { data: channel, error } = await user.userDb
    .from('channels')
    .select('id, shop_id, type')
    .eq('id', channelId)
    .maybeSingle()
  if (error) return c.json({ error: error.message }, 500)
  if (!channel) return c.json({ error: 'Channel not found.' }, 404)

  // 2. Only owners/admins of that shop.
  const { data: allowed, error: roleError } = await user.userDb.rpc('has_shop_role', {
    p_shop_id: channel.shop_id,
    p_roles: ['owner', 'admin'],
  })
  if (roleError) return c.json({ error: roleError.message }, 500)
  if (!allowed) return c.json({ error: 'Only the shop owner or an admin can disconnect channels.' }, 403)

  // 3. Tell Telegram to stop sending this bot's messages to us. If this fails
  //    (token revoked, Telegram down) we still disconnect: without the secret
  //    the webhook answers "not found" and nothing is saved.
  const db = createAdminClient(c.env)
  const secret = await getChannelSecret(db, channelId)
  if (secret && channel.type === 'telegram') {
    try {
      await botFromSecret(secret).api.deleteWebhook()
    } catch (err) {
      console.error('deleteWebhook failed (disconnecting anyway)', err)
    }
  }

  // 4. Forget the token and mark it not connected.
  const { error: deleteError } = await db.from('channel_secrets').delete().eq('channel_id', channelId)
  if (deleteError) return c.json({ error: deleteError.message }, 500)
  const { error: updateError } = await db.from('channels').update({ connected_at: null }).eq('id', channelId)
  if (updateError) return c.json({ error: updateError.message }, 500)

  return c.json({ ok: true })
})

// ---------------------------------------------------------------------
// Outgoing: staff reply in MuyChat → Telegram
// POST /messages/send       JSON { conversationId, text }
// POST /messages/send-file  form data: conversationId, file, caption (optional)
// Header: Authorization: Bearer <Supabase access token>
// Answers { message } (same fields as MESSAGE_FIELDS) or { error }.
// ---------------------------------------------------------------------

// The message fields the app reads.
const MESSAGE_FIELDS = 'id, sender, text, created_at, kind, file_key, file_name, file_mime, file_size'

type ConversationForSend = {
  id: string
  shop_id: string
  customer: { external_id: string } | null
  channel: { id: string; type: string } | null
}

type ChatForSend = {
  conversation: ConversationForSend
  customerId: string // the customer's Telegram id
  channelId: string
  secret: ChannelSecret
}

// Loads a chat the user may send to, with its bot. Returns an error response
// if the chat is not theirs, or its channel can't send.
async function loadChatForSend(
  c: Context<{ Bindings: Env }>,
  user: AppUser,
  conversationId: string,
): Promise<ChatForSend | Response> {
  if (!UUID.test(conversationId)) return c.json({ error: 'Chat not found.' }, 404)

  // Load the chat AS THE USER: RLS only finds it if they work at that shop.
  const { data, error } = await user.userDb
    .from('conversations')
    .select('id, shop_id, customer:customers(external_id), channel:channels(id, type)')
    .eq('id', conversationId)
    .maybeSingle()
  if (error) return c.json({ error: error.message }, 500)
  const conversation = data as unknown as ConversationForSend | null
  if (!conversation || !conversation.customer || !conversation.channel) {
    return c.json({ error: 'Chat not found.' }, 404)
  }

  // Only Telegram for now, and only connected channels (demo chats are not).
  const { channel, customer } = conversation
  if (channel.type !== 'telegram') {
    return c.json({ error: `Sending to ${channel.type} is not supported yet.` }, 400)
  }
  const secret = await getChannelSecret(createAdminClient(c.env), channel.id)
  if (!secret) {
    return c.json({ error: 'This Telegram channel is not connected, so the message cannot be sent.' }, 400)
  }
  return { conversation, customerId: customer.external_id, channelId: channel.id, secret }
}

// A readable answer when Telegram refuses to send.
function telegramSendError(c: Context<{ Bindings: Env }>, err: unknown): Response {
  if (err instanceof GrammyError && err.error_code === 403) {
    return c.json({ error: 'The customer blocked the bot or deleted the chat, so they cannot get messages.' }, 422)
  }
  if (err instanceof GrammyError && err.error_code === 401) {
    return c.json({ error: 'The bot token stopped working. Connect the bot again in Channels.' }, 422)
  }
  console.error('Telegram send failed', err)
  const reason = err instanceof GrammyError ? err.description : 'network error'
  return c.json({ error: `Telegram did not accept the message (${reason}).` }, 502)
}

app.post('/messages/send', async (c) => {
  // 1. Who is asking? (their Supabase login)
  const user = await getAppUser(c)
  if (!user) return c.json({ error: 'Please log in again.' }, 401)

  // 2. Check the input.
  const body = (await c.req.json().catch(() => null)) as { conversationId?: unknown; text?: unknown } | null
  const conversationId = typeof body?.conversationId === 'string' ? body.conversationId : ''
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!conversationId || !text) return c.json({ error: 'Message is empty.' }, 400)
  if (text.length > MAX_TEXT) return c.json({ error: `Message is too long (max ${MAX_TEXT} characters).` }, 400)

  // 3. The chat must be theirs, with a connected bot.
  const chat = await loadChatForSend(c, user, conversationId)
  if (chat instanceof Response) return chat

  // 4. Send to the customer on Telegram.
  let sent: Message.TextMessage
  try {
    sent = await botFromSecret(chat.secret).api.sendMessage(chat.customerId, text)
  } catch (err) {
    return telegramSendError(c, err)
  }

  // 5. Save it (service role; we already checked the user above).
  const { data: saved, error: saveError } = await createAdminClient(c.env)
    .from('messages')
    .insert({
      shop_id: chat.conversation.shop_id,
      conversation_id: chat.conversation.id,
      sender: 'shop',
      sender_user_id: user.userId,
      text,
      external_id: String(sent.message_id),
    })
    .select(MESSAGE_FIELDS)
    .single()

  if (saveError) {
    console.error('Sent to Telegram but could not save', saveError)
    return c.json({ error: 'The message was sent, but could not be saved. Reload the page.' }, 500)
  }
  return c.json({ message: saved })
})

const MAX_CAPTION = 1024 // Telegram's limit for a photo/file caption

app.post('/messages/send-file', async (c) => {
  const user = await getAppUser(c)
  if (!user) return c.json({ error: 'Please log in again.' }, 401)

  // 1. Check the input.
  const form = await c.req.formData().catch(() => null)
  const conversationId = form?.get('conversationId')
  const file = form?.get('file')
  const captionValue = form?.get('caption')
  const caption = typeof captionValue === 'string' ? captionValue.trim() : ''
  if (typeof conversationId !== 'string' || !(file instanceof File)) {
    return c.json({ error: 'Please choose a file.' }, 400)
  }
  if (file.size === 0) return c.json({ error: 'This file is empty.' }, 400)
  if (file.size > MAX_FILE_SIZE) return c.json({ error: 'The file is too big (max 20 MB).' }, 400)
  if (caption.length > MAX_CAPTION) {
    return c.json({ error: `The caption is too long (max ${MAX_CAPTION} characters).` }, 400)
  }

  // 2. The chat must be theirs, with a connected bot.
  const chat = await loadChatForSend(c, user, conversationId)
  if (chat instanceof Response) return chat

  // 3. Send to the customer on Telegram.
  const name = cleanFileName(file.name)
  const mime = file.type || 'application/octet-stream'
  const kind = kindForUpload(mime, file.size)
  const bytes = new Uint8Array(await file.arrayBuffer())
  const api = botFromSecret(chat.secret).api
  const input = new InputFile(bytes, name)
  const options = caption ? { caption } : {}
  let sent: Message
  try {
    if (kind === 'photo') sent = await api.sendPhoto(chat.customerId, input, options)
    else if (kind === 'video') sent = await api.sendVideo(chat.customerId, input, options)
    else if (kind === 'audio') sent = await api.sendAudio(chat.customerId, input, options)
    else sent = await api.sendDocument(chat.customerId, input, options)
  } catch (err) {
    return telegramSendError(c, err)
  }

  // 4. Keep our own copy in R2. If that fails the customer still got it, so
  //    we save the message anyway (the app shows "file not available").
  let fileKey: string | null = `uploads/${chat.channelId}/${crypto.randomUUID()}`
  try {
    await c.env.FILES.put(fileKey, bytes, { httpMetadata: { contentType: mime } })
  } catch (err) {
    console.error('Sent to Telegram but could not save the file in R2', err)
    fileKey = null
  }

  // 5. Save the message (service role; we already checked the user above).
  const { data: saved, error: saveError } = await createAdminClient(c.env)
    .from('messages')
    .insert({
      shop_id: chat.conversation.shop_id,
      conversation_id: chat.conversation.id,
      sender: 'shop',
      sender_user_id: user.userId,
      text: caption || null,
      external_id: String(sent.message_id),
      kind,
      file_key: fileKey,
      file_name: name,
      file_mime: mime.slice(0, 255),
      file_size: file.size,
    })
    .select(MESSAGE_FIELDS)
    .single()

  if (saveError) {
    console.error('Sent to Telegram but could not save', saveError)
    return c.json({ error: 'The file was sent, but could not be saved. Reload the page.' }, 500)
  }
  return c.json({ message: saved })
})

// ---------------------------------------------------------------------
// Get a message's photo/file.
// GET /files/:messageId   Header: Authorization: Bearer <Supabase access token>
// The message is loaded AS THE USER, so RLS only finds it if they work at
// that shop. Answers the file, or { error }.
// ---------------------------------------------------------------------

app.get('/files/:messageId', async (c) => {
  const user = await getAppUser(c)
  if (!user) return c.json({ error: 'Please log in again.' }, 401)

  const messageId = c.req.param('messageId')
  if (!UUID.test(messageId)) return c.json({ error: 'File not found.' }, 404)

  const { data, error } = await user.userDb
    .from('messages')
    .select('kind, file_key, file_mime')
    .eq('id', messageId)
    .maybeSingle()
  if (error) return c.json({ error: error.message }, 500)
  const row = data as { kind: string; file_key: string | null; file_mime: string | null } | null
  if (!row?.file_key) return c.json({ error: 'File not found.' }, 404)

  const object = await c.env.FILES.get(row.file_key)
  if (!object) return c.json({ error: 'File not found.' }, 404)

  // Pictures, video and audio play in the page. Anything else (or an image
  // type that could run scripts, like SVG) is sent as a plain download.
  const mime = row.file_mime ?? 'application/octet-stream'
  const playable =
    (row.kind === 'photo' || row.kind === 'sticker') ? SAFE_IMAGE_TYPES.includes(mime)
    : row.kind === 'video' ? mime.startsWith('video/')
    : row.kind === 'voice' || row.kind === 'audio' ? mime.startsWith('audio/')
    : false
  // c.body (not new Response) so the CORS middleware's headers are kept.
  return c.body(object.body, 200, {
    'content-type': playable ? mime : 'application/octet-stream',
    'content-length': String(object.size),
    'cache-control': 'private, max-age=3600',
    'x-content-type-options': 'nosniff',
  })
})

// ---------------------------------------------------------------------
// Invite someone to a shop by email.
// Body: { shopId, email, role: 'admin' | 'staff' }   Header: Authorization: Bearer <token>
// Answers { inviteId } or { error }.
// People without an account get an email with a sign-up link (local: Mailpit).
// People with an account see the invite next time they open the app.
// The answer is the same in both cases, so it doesn't reveal who has an account.
// ---------------------------------------------------------------------

app.post('/shops/invite', async (c) => {
  const env = c.env
  const user = await getAppUser(c)
  if (!user) return c.json({ error: 'Please log in again.' }, 401)

  const body = (await c.req.json().catch(() => null)) as { shopId?: unknown; email?: unknown; role?: unknown } | null
  const shopId = typeof body?.shopId === 'string' ? body.shopId : ''
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const role = body?.role === 'admin' ? 'admin' : 'staff'
  if (!UUID.test(shopId)) return c.json({ error: 'Shop not found.' }, 400)
  if (!email) return c.json({ error: 'Please enter an email address.' }, 400)

  // 1. Save the invite AS THE USER: the database checks they are owner/admin.
  const { data: inviteId, error } = await user.userDb.rpc('create_shop_invite', {
    p_shop_id: shopId,
    p_email: email,
    p_role: role,
  })
  if (error) return c.json({ error: error.message }, 400)

  // 2. New people: email a sign-up link that opens the "Set password" page.
  const { error: mailError } = await createAdminClient(env).auth.admin.inviteUserByEmail(email, {
    redirectTo: `${env.APP_ORIGIN}/set-password`,
  })
  // "Already registered" is normal (they'll see the invite in the app).
  if (mailError && mailError.code !== 'email_exists') {
    console.error('inviteUserByEmail failed', mailError)
    return c.json({ error: `The invite was saved, but the email could not be sent (${mailError.message}).` }, 502)
  }

  return c.json({ inviteId })
})

export default app
