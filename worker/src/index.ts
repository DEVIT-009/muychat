// MuyChat bot server (Cloudflare Worker).
//
// POST /telegram/webhook/:channelId  Telegram sends each new message of that
//                                    channel's bot here. We save it.
// GET  /meta/webhook                 Meta checks our webhook address once.
// POST /meta/webhook                 Meta sends Facebook Page messages here.
// POST /channels/telegram/connect    The app connects a shop's bot (owner/admin).
// POST /channels/facebook/login-url  Facebook login address (owner/admin).
// POST /channels/facebook/pages      After Facebook login: the person's Pages.
// POST /channels/facebook/connect    Connect one of those Pages (owner/admin).
// POST /channels/disconnect          The app disconnects a channel (owner/admin).
// POST /messages/send                The app sends a staff reply. We check the
//                                    user, send it to Telegram / Messenger,
//                                    then save it.
// POST /messages/send-file           The app sends a photo/file (form data).
// POST /messages/edit                Change a sent message (Telegram only).
// POST /messages/remove              Remove a sent message: for everyone
//                                    (Telegram, 48 hours) or only in MuyChat.
// GET  /customers/:id/photo          The app gets a customer's profile photo.
// GET  /files/:messageId             The app gets a message's photo/file, if
//                                    the user can see that message.
// POST /shops/invite                 Owner/admin invites someone by email.
//
// Every 5 minutes (cron)             Try again to download customer files that
//                                    failed (pending-files.ts).

import { Bot, GrammyError, InputFile, webhookCallback } from 'grammy'
import type { Message } from 'grammy/types'
import { Hono, type Context } from 'hono'
import { cors } from 'hono/cors'
import type { Env } from './env'
import {
  checkPermissions,
  connectPage,
  ConnectError,
  getPages,
  loginUrl,
  metaSettings,
  openTicket,
  pageChoices,
  sealTicket,
  tokenFromCode,
} from './facebook-connect'
import {
  FACEBOOK_MAX_TEXT,
  facebookSendError,
  getFacebookChannel,
  isValidMetaSignature,
  saveFacebookMessage,
  saveFacebookSeen,
  sendFacebookFile,
  sendFacebookText,
  unsubscribePage,
  type MetaWebhookBody,
} from './facebook'
import { customerPhotoKey, type CustomerForPhoto } from './customer-photo'
import { cleanFileName, kindForUpload, MAX_FILE_SIZE, SAFE_IMAGE_TYPES } from './files'
import { retryPendingFiles } from './pending-files'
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
for (const path of ['/messages/*', '/channels/*', '/shops/*', '/files/*', '/customers/*']) {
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
  // No webhook secret = not a Telegram channel (e.g. a Facebook Page).
  if (!secret?.webhook_secret) return c.text('Not found', 404)

  const bot = botFromSecret(secret)
  // Only private chats with the bot (not groups or channels).
  bot.chatType('private').on('message', (ctx) => saveCustomerMessage(ctx, db, c.env.FILES, channelId))

  // Checks the secret header, then runs the handler above.
  return webhookCallback(bot, 'hono', { secretToken: secret.webhook_secret })(c)
})

// ---------------------------------------------------------------------
// Incoming: Facebook Page (Messenger) → MuyChat
// One address for all Pages; the Page id in each entry tells us the channel.
// ---------------------------------------------------------------------

// Meta calls this once when the webhook address is saved in the Meta app.
app.get('/meta/webhook', (c) => {
  const token = c.env.META_VERIFY_TOKEN
  if (token && c.req.query('hub.mode') === 'subscribe' && c.req.query('hub.verify_token') === token) {
    return c.text(c.req.query('hub.challenge') ?? '')
  }
  return c.text('Forbidden', 403)
})

app.post('/meta/webhook', async (c) => {
  const appSecret = c.env.META_APP_SECRET
  if (!appSecret) {
    console.error('META_APP_SECRET is not set: Facebook messages are refused')
    return c.text('Not configured', 500)
  }

  // 1. Only Meta knows the app secret, so a valid signature proves it's them.
  const raw = await c.req.arrayBuffer()
  if (!(await isValidMetaSignature(raw, c.req.header('x-hub-signature-256'), appSecret))) {
    return c.text('Bad signature', 401)
  }

  let body: MetaWebhookBody
  try {
    body = JSON.parse(new TextDecoder().decode(raw)) as MetaWebhookBody
  } catch {
    return c.text('Bad JSON', 400)
  }
  // Instagram comes later; other objects are ignored.
  if (body.object !== 'page') return c.text('ok')

  // 2. Save each customer message, in order. If saving fails we answer 500
  //    and Meta sends it again later (duplicates are skipped).
  const db = createAdminClient(c.env)
  try {
    for (const entry of body.entry ?? []) {
      if (!entry.id || !entry.messaging?.length) continue
      const channel = await getFacebookChannel(db, entry.id)
      if (!channel) continue // unknown or disconnected Page
      for (const event of entry.messaging) {
        if (event.read) await saveFacebookSeen(db, channel, event)
        else await saveFacebookMessage(db, c.env.FILES, channel, event)
      }
    }
  } catch (err) {
    console.error('Facebook webhook failed', err)
    return c.text('Error', 500)
  }
  return c.text('ok')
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
// Connect a Facebook Page to a shop (see facebook-connect.ts for the steps).
// All three: Header Authorization: Bearer <Supabase access token>, owner/admin
// of the shop only. Answers JSON or { error }.
// ---------------------------------------------------------------------

// Checks login + owner/admin role. Returns the user, or an error response.
async function requireShopManager(c: Context<{ Bindings: Env }>, shopId: string): Promise<AppUser | Response> {
  const user = await getAppUser(c)
  if (!user) return c.json({ error: 'Please log in again.' }, 401)
  if (!UUID.test(shopId)) return c.json({ error: 'Shop not found.' }, 400)
  const { data: allowed, error } = await user.userDb.rpc('has_shop_role', {
    p_shop_id: shopId,
    p_roles: ['owner', 'admin'],
  })
  if (error) return c.json({ error: error.message }, 500)
  if (!allowed) return c.json({ error: 'Only the shop owner or an admin can connect channels.' }, 403)
  return user
}

function connectErrorResponse(c: Context<{ Bindings: Env }>, err: unknown): Response {
  if (err instanceof ConnectError) return c.json({ error: err.message }, err.status)
  console.error('Facebook connect failed', err)
  return c.json({ error: 'Could not reach Facebook. Try again.' }, 502)
}

// Body: { shopId, state }  →  { url }  (the app opens it)
app.post('/channels/facebook/login-url', async (c) => {
  const body = (await c.req.json().catch(() => null)) as { shopId?: unknown; state?: unknown } | null
  const shopId = typeof body?.shopId === 'string' ? body.shopId : ''
  const state = typeof body?.state === 'string' ? body.state : ''
  const user = await requireShopManager(c, shopId)
  if (user instanceof Response) return user
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(state)) return c.json({ error: 'Bad request.' }, 400)
  try {
    return c.json({ url: loginUrl(metaSettings(c.env), state) })
  } catch (err) {
    return connectErrorResponse(c, err)
  }
})

// Body: { shopId, code }  →  { ticket, pages: PageChoice[] }
app.post('/channels/facebook/pages', async (c) => {
  const body = (await c.req.json().catch(() => null)) as { shopId?: unknown; code?: unknown } | null
  const shopId = typeof body?.shopId === 'string' ? body.shopId : ''
  const code = typeof body?.code === 'string' ? body.code : ''
  const user = await requireShopManager(c, shopId)
  if (user instanceof Response) return user
  if (!code) return c.json({ error: 'Facebook did not send a login code. Try again.' }, 400)
  try {
    const meta = metaSettings(c.env)
    const userToken = await tokenFromCode(meta, code)
    await checkPermissions(userToken)
    const pages = await getPages(userToken)
    const ticket = await sealTicket(meta.appSecret, { token: userToken, shopId, userId: user.userId })
    return c.json({ ticket, pages: await pageChoices(createAdminClient(c.env), shopId, pages) })
  } catch (err) {
    return connectErrorResponse(c, err)
  }
})

// Body: { shopId, ticket, pageId }  →  { channel: { id, name } }
app.post('/channels/facebook/connect', async (c) => {
  const body = (await c.req.json().catch(() => null)) as
    | { shopId?: unknown; ticket?: unknown; pageId?: unknown }
    | null
  const shopId = typeof body?.shopId === 'string' ? body.shopId : ''
  const ticket = typeof body?.ticket === 'string' ? body.ticket : ''
  const pageId = typeof body?.pageId === 'string' ? body.pageId : ''
  const user = await requireShopManager(c, shopId)
  if (user instanceof Response) return user
  try {
    const meta = metaSettings(c.env)
    const userToken = await openTicket(meta.appSecret, ticket, shopId, user.userId)
    const page = (await getPages(userToken)).find((p) => p.id === pageId)
    if (!page?.access_token) {
      return c.json({ error: 'This Page was not shared with MuyChat. Continue with Facebook again and tick it.' }, 400)
    }
    const channel = await connectPage(createAdminClient(c.env), meta, shopId, {
      id: page.id,
      name: page.name,
      token: page.access_token,
    })
    return c.json({ channel })
  } catch (err) {
    return connectErrorResponse(c, err)
  }
})

// ---------------------------------------------------------------------
// Disconnect a channel from its shop.
// Body: { channelId }   Header: Authorization: Bearer <Supabase access token>
// Answers { ok: true } or { error }.
// The channel and its chats stay (history); new messages stop coming in and
// replies can't be sent. Connecting the same bot / Page again turns it back on.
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

  // 3. Tell Telegram / Facebook to stop sending this channel's messages to
  //    us. If this fails (token revoked, service down) we still disconnect:
  //    without the secret, incoming messages are ignored.
  const db = createAdminClient(c.env)
  const secret = await getChannelSecret(db, channelId)
  if (secret && channel.type === 'telegram') {
    try {
      await botFromSecret(secret).api.deleteWebhook()
    } catch (err) {
      console.error('deleteWebhook failed (disconnecting anyway)', err)
    }
  }
  if (secret && channel.type === 'facebook') {
    const pageId = (secret.bot_info as { id?: string } | null)?.id
    try {
      if (pageId) await unsubscribePage(pageId, secret.bot_token)
    } catch (err) {
      console.error('Facebook unsubscribe failed (disconnecting anyway)', err)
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
// Outgoing: staff reply in MuyChat → Telegram / Facebook Messenger
// POST /messages/send       JSON { conversationId, text }
// POST /messages/send-file  form data: conversationId, file, caption (optional)
// Header: Authorization: Bearer <Supabase access token>
// Answers { message } (same fields as MESSAGE_FIELDS) or { error }.
// ---------------------------------------------------------------------

// The message fields the app reads.
const MESSAGE_FIELDS =
  'id, sender, sender_user_id, text, created_at, kind, file_key, file_name, file_mime, file_size, ' +
  'edited_at, removed_at, removed_for_everyone'

type SendChannelType = 'telegram' | 'facebook'

type ConversationForSend = {
  id: string
  shop_id: string
  customer: { external_id: string } | null
  channel: { id: string; type: string } | null
}

type ChatForSend = {
  conversation: ConversationForSend
  customerId: string // the customer's id on Telegram / Facebook
  channelId: string
  channelType: SendChannelType
  secret: ChannelSecret // Telegram: bot token. Facebook: Page token.
}

const CHANNEL_LABEL: Record<SendChannelType, string> = { telegram: 'Telegram', facebook: 'Facebook' }

// Loads a chat the user may send to, with its channel's token. Returns an
// error response if the chat is not theirs, or its channel can't send.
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

  // Telegram and Facebook, and only connected channels (demo chats are not).
  const { channel, customer } = conversation
  if (channel.type !== 'telegram' && channel.type !== 'facebook') {
    return c.json({ error: 'Replying on Instagram from MuyChat is not ready yet.' }, 400)
  }
  const channelType = channel.type as SendChannelType
  const secret = await getChannelSecret(createAdminClient(c.env), channel.id)
  if (!secret) {
    return c.json(
      { error: `This ${CHANNEL_LABEL[channelType]} channel is not connected, so the message cannot be sent.` },
      400,
    )
  }
  return { conversation, customerId: customer.external_id, channelId: channel.id, channelType, secret }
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

type ShopMessage = {
  externalId: string
  sentAt: Date // just before sending, so it is never later than the platform's own time ("seen")
  text: string | null
  kind?: string
  fileKey?: string | null
  fileName?: string | null
  fileMime?: string | null
  fileSize?: number | null
}

// Saves a reply the customer already got (service role; the user was checked).
// Upsert: if Facebook's echo of this reply was saved first, it becomes this
// staff member's message instead of a second copy.
async function saveShopMessage(env: Env, chat: ChatForSend, user: AppUser, m: ShopMessage) {
  return createAdminClient(env)
    .from('messages')
    .upsert(
      {
        shop_id: chat.conversation.shop_id,
        conversation_id: chat.conversation.id,
        sender: 'shop',
        sender_user_id: user.userId,
        text: m.text,
        external_id: m.externalId,
        created_at: m.sentAt.toISOString(),
        kind: m.kind ?? 'text',
        file_key: m.fileKey ?? null,
        file_name: m.fileName ?? null,
        file_mime: m.fileMime ?? null,
        file_size: m.fileSize ?? null,
      },
      { onConflict: 'conversation_id,external_id' },
    )
    .select(MESSAGE_FIELDS)
    .single()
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

  // 3. The chat must be theirs, with a connected channel.
  const chat = await loadChatForSend(c, user, conversationId)
  if (chat instanceof Response) return chat
  if (chat.channelType === 'facebook' && text.length > FACEBOOK_MAX_TEXT) {
    return c.json({ error: `Messenger messages can be at most ${FACEBOOK_MAX_TEXT} characters.` }, 400)
  }

  // 4. Send it to the customer.
  const sentAt = new Date()
  let externalId: string
  if (chat.channelType === 'facebook') {
    try {
      externalId = await sendFacebookText(chat.secret.bot_token, chat.customerId, text)
    } catch (err) {
      const { error, status } = facebookSendError(err)
      return c.json({ error }, status)
    }
  } else {
    try {
      const sent = await botFromSecret(chat.secret).api.sendMessage(chat.customerId, text)
      externalId = String(sent.message_id)
    } catch (err) {
      return telegramSendError(c, err)
    }
  }

  // 5. Save it.
  const { data: saved, error: saveError } = await saveShopMessage(c.env, chat, user, { externalId, sentAt, text })
  if (saveError) {
    console.error('Sent but could not save', saveError)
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

  // 2. The chat must be theirs, with a connected channel.
  const chat = await loadChatForSend(c, user, conversationId)
  if (chat instanceof Response) return chat
  // Telegram: the caption goes with the file. Messenger has no captions: it
  // is sent as a second (text) message.
  const maxCaption = chat.channelType === 'facebook' ? FACEBOOK_MAX_TEXT : MAX_CAPTION
  if (caption.length > maxCaption) {
    return c.json({ error: `The caption is too long (max ${maxCaption} characters).` }, 400)
  }

  // 3. Send it to the customer.
  const name = cleanFileName(file.name)
  const mime = file.type || 'application/octet-stream'
  const kind = kindForUpload(mime, file.size)
  const bytes = new Uint8Array(await file.arrayBuffer())
  const sentAt = new Date()
  let externalId: string
  if (chat.channelType === 'facebook') {
    try {
      externalId = await sendFacebookFile(chat.secret.bot_token, chat.customerId, { bytes, name, mime, kind })
    } catch (err) {
      const { error, status } = facebookSendError(err)
      return c.json({ error }, status)
    }
  } else {
    const api = botFromSecret(chat.secret).api
    const input = new InputFile(bytes, name)
    const options = caption ? { caption } : {}
    try {
      let sent: Message
      if (kind === 'photo') sent = await api.sendPhoto(chat.customerId, input, options)
      else if (kind === 'video') sent = await api.sendVideo(chat.customerId, input, options)
      else if (kind === 'audio') sent = await api.sendAudio(chat.customerId, input, options)
      else sent = await api.sendDocument(chat.customerId, input, options)
      externalId = String(sent.message_id)
    } catch (err) {
      return telegramSendError(c, err)
    }
  }

  // 4. Keep our own copy in R2. If that fails the customer still got it, so
  //    we save the message anyway (the app shows "file not available").
  let fileKey: string | null = `uploads/${chat.channelId}/${crypto.randomUUID()}`
  try {
    await c.env.FILES.put(fileKey, bytes, { httpMetadata: { contentType: mime } })
  } catch (err) {
    console.error('Sent but could not save the file in R2', err)
    fileKey = null
  }

  // 5. Save the message.
  const { data: saved, error: saveError } = await saveShopMessage(c.env, chat, user, {
    externalId,
    sentAt,
    text: chat.channelType === 'telegram' ? caption || null : null,
    kind,
    fileKey,
    fileName: name,
    fileMime: mime.slice(0, 255),
    fileSize: file.size,
  })
  if (saveError) {
    console.error('Sent but could not save', saveError)
    return c.json({ error: 'The file was sent, but could not be saved. Reload the page.' }, 500)
  }

  // 6. Messenger: the caption as its own message, right after the file.
  if (chat.channelType === 'facebook' && caption) {
    const captionSentAt = new Date()
    let captionId: string
    try {
      captionId = await sendFacebookText(chat.secret.bot_token, chat.customerId, caption)
    } catch (err) {
      const { error, status } = facebookSendError(err)
      return c.json({ error: `The file was sent, but the text was not. ${error}` }, status)
    }
    const { error: captionError } = await saveShopMessage(c.env, chat, user, {
      externalId: captionId,
      sentAt: captionSentAt,
      text: caption,
    })
    if (captionError) console.error('Caption sent but could not save', captionError)
  }
  return c.json({ message: saved })
})

// ---------------------------------------------------------------------
// Change or remove a message the shop sent.
// POST /messages/edit    { messageId, text }
// POST /messages/remove  { messageId, forEveryone }
// Header: Authorization: Bearer <Supabase access token>
// Answers { message } or { error }.
// Staff: only their own messages. Owner/admin: every shop message.
// Telegram: bots may edit their messages, and delete them for 48 hours.
// Facebook: Pages cannot edit or unsend, so "remove" only works in MuyChat.
// ---------------------------------------------------------------------

type SentMessage = {
  id: string
  shop_id: string
  conversation_id: string
  sender: string
  sender_user_id: string | null
  kind: string
  external_id: string | null
  file_key: string | null
  removed_at: string | null
}

// Loads a message this user may change, or an error response.
async function loadSentMessage(
  c: Context<{ Bindings: Env }>,
  user: AppUser,
  messageId: unknown,
): Promise<SentMessage | Response> {
  if (typeof messageId !== 'string' || !UUID.test(messageId)) return c.json({ error: 'Message not found.' }, 404)
  // AS THE USER: RLS only finds it if they work at that shop.
  const { data, error } = await user.userDb
    .from('messages')
    .select('id, shop_id, conversation_id, sender, sender_user_id, kind, external_id, file_key, removed_at')
    .eq('id', messageId)
    .maybeSingle()
  if (error) return c.json({ error: error.message }, 500)
  const message = data as SentMessage | null
  if (!message) return c.json({ error: 'Message not found.' }, 404)
  if (message.sender !== 'shop') return c.json({ error: 'You can only change messages your shop sent.' }, 403)
  if (message.removed_at) return c.json({ error: 'This message is already removed.' }, 409)

  if (message.sender_user_id !== user.userId) {
    const { data: allowed, error: roleError } = await user.userDb.rpc('has_shop_role', {
      p_shop_id: message.shop_id,
      p_roles: ['owner', 'admin'],
    })
    if (roleError) return c.json({ error: roleError.message }, 500)
    if (!allowed) return c.json({ error: 'You can only change messages you sent yourself.' }, 403)
  }
  return message
}

app.post('/messages/edit', async (c) => {
  const user = await getAppUser(c)
  if (!user) return c.json({ error: 'Please log in again.' }, 401)
  const body = (await c.req.json().catch(() => null)) as { messageId?: unknown; text?: unknown } | null
  const text = typeof body?.text === 'string' ? body.text.trim() : ''

  const message = await loadSentMessage(c, user, body?.messageId)
  if (message instanceof Response) return message
  const isText = message.kind === 'text'
  if (isText && !text) return c.json({ error: 'Message is empty.' }, 400)
  const max = isText ? MAX_TEXT : MAX_CAPTION
  if (text.length > max) return c.json({ error: `Message is too long (max ${max} characters).` }, 400)

  const chat = await loadChatForSend(c, user, message.conversation_id)
  if (chat instanceof Response) return chat
  if (chat.channelType !== 'telegram') {
    return c.json({ error: 'Facebook does not let Pages edit a message after it is sent.' }, 422)
  }
  if (!message.external_id) return c.json({ error: 'This message cannot be edited.' }, 422)

  const api = botFromSecret(chat.secret).api
  const telegramId = Number(message.external_id)
  try {
    if (isText) await api.editMessageText(chat.customerId, telegramId, text)
    else await api.editMessageCaption(chat.customerId, telegramId, { caption: text })
  } catch (err) {
    const reason = err instanceof GrammyError ? err.description : ''
    if (/message to edit not found|can't be edited/i.test(reason)) {
      return c.json({ error: 'Telegram cannot edit this message any more.' }, 422)
    }
    // "not modified" = Telegram already has exactly this text.
    if (!/not modified/i.test(reason)) return telegramSendError(c, err)
  }

  const { data: saved, error } = await createAdminClient(c.env)
    .from('messages')
    .update({ text: text || null, edited_at: new Date().toISOString() })
    .eq('id', message.id)
    .is('removed_at', null)
    .select(MESSAGE_FIELDS)
    .single()
  if (error) {
    console.error('Edited but could not save', error)
    return c.json({ error: 'The message was edited, but could not be saved. Reload the page.' }, 500)
  }
  return c.json({ message: saved })
})

app.post('/messages/remove', async (c) => {
  const user = await getAppUser(c)
  if (!user) return c.json({ error: 'Please log in again.' }, 401)
  const body = (await c.req.json().catch(() => null)) as { messageId?: unknown; forEveryone?: unknown } | null
  const forEveryone = body?.forEveryone === true

  const message = await loadSentMessage(c, user, body?.messageId)
  if (message instanceof Response) return message

  // 1. In the customer's chat.
  if (forEveryone) {
    const chat = await loadChatForSend(c, user, message.conversation_id)
    if (chat instanceof Response) return chat
    if (chat.channelType !== 'telegram') {
      return c.json({ error: "Facebook does not let Pages remove a message from the customer's chat." }, 422)
    }
    if (!message.external_id) return c.json({ error: 'This message cannot be removed for everyone.' }, 422)
    try {
      await botFromSecret(chat.secret).api.deleteMessage(chat.customerId, Number(message.external_id))
    } catch (err) {
      const reason = err instanceof GrammyError ? err.description : ''
      if (/can't be deleted/i.test(reason)) {
        return c.json({ error: 'Telegram only removes messages for everyone within 48 hours.' }, 422)
      }
      // "not found" = already gone there.
      if (!/message to delete not found/i.test(reason)) return telegramSendError(c, err)
    }
  }

  // 2. In MuyChat: erase the text and file, keep a "removed" note.
  const { data: saved, error } = await createAdminClient(c.env)
    .from('messages')
    .update({
      text: null,
      file_key: null,
      file_name: null,
      removed_at: new Date().toISOString(),
      removed_by: user.userId,
      removed_for_everyone: forEveryone,
    })
    .eq('id', message.id)
    .select(MESSAGE_FIELDS)
    .single()
  if (error) {
    console.error('Could not save the removal', error)
    return c.json({ error: 'Could not remove the message in MuyChat. Try again.' }, 500)
  }
  // Files staff uploaded belong to one message only. (Files that came from
  // Telegram/Facebook can be shared by several messages: those stay.)
  if (message.file_key?.startsWith('uploads/')) {
    await c.env.FILES.delete(message.file_key).catch((err) => console.error('Could not delete the file', err))
  }
  return c.json({ message: saved })
})

// ---------------------------------------------------------------------
// Get a customer's profile photo.
// GET /customers/:id/photo   Header: Authorization: Bearer <Supabase access token>
// The customer is loaded AS THE USER (RLS). Answers the picture, 204 if they
// have none, or { error }.
// ---------------------------------------------------------------------

app.get('/customers/:id/photo', async (c) => {
  const user = await getAppUser(c)
  if (!user) return c.json({ error: 'Please log in again.' }, 401)
  const customerId = c.req.param('id')
  if (!UUID.test(customerId)) return c.json({ error: 'Customer not found.' }, 404)

  const { data, error } = await user.userDb
    .from('customers')
    .select('id, external_id, channel_id, avatar_key, avatar_checked_at, channel:channels(type)')
    .eq('id', customerId)
    .maybeSingle()
  if (error) return c.json({ error: error.message }, 500)
  if (!data) return c.json({ error: 'Customer not found.' }, 404)

  const key = await customerPhotoKey(createAdminClient(c.env), c.env.FILES, data as unknown as CustomerForPhoto)
  const object = key ? await c.env.FILES.get(key) : null
  const mime = object?.httpMetadata?.contentType ?? ''
  if (!object || !SAFE_IMAGE_TYPES.includes(mime)) return c.body(null, 204)
  return c.body(object.body, 200, {
    'content-type': mime,
    'content-length': String(object.size),
    'cache-control': 'private, max-age=86400',
    'x-content-type-options': 'nosniff',
  })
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

export default {
  fetch: app.fetch,
  scheduled: (_event, env) => retryPendingFiles(env),
} satisfies ExportedHandler<Env>
