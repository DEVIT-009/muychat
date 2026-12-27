// Connect a Facebook Page from the app ("Continue with Facebook").
//
// 1. loginUrl: the app opens Facebook's login page. The person picks which
//    Pages MuyChat may use. Facebook sends them back to the app
//    (APP_ORIGIN/channels/facebook) with a one-time "code".
// 2. listPages: the Worker swaps the code for the person's token (needs the
//    app secret, so only the Worker can do it) and lists their Pages. The
//    token goes back to the app only inside a sealed "ticket" (encrypted with
//    a key made from the app secret, valid 15 minutes): the browser can't
//    read it, it can only hand it back.
// 3. connectPage: the person picks a Page; the Worker opens the ticket, gets
//    that Page's token, saves it and subscribes the Page to our webhook.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Env } from './env'
import { GRAPH_URL } from './facebook'

// What MuyChat asks for. pages_show_list: see the person's Pages.
// pages_messaging: read and send messages. pages_manage_metadata: webhook.
// pages_read_engagement: Page name. business_management: Pages that belong
// to a business portfolio (otherwise Facebook doesn't list them).
const SCOPES = [
  'pages_show_list',
  'pages_messaging',
  'pages_manage_metadata',
  'pages_read_engagement',
  'business_management',
]
const NEEDED_SCOPES = ['pages_show_list', 'pages_messaging', 'pages_manage_metadata']
const TICKET_MINUTES = 15

// A readable error for the app (HTTP status + text).
export class ConnectError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 409 | 500 | 502,
  ) {
    super(message)
  }
}

type MetaSettings = { appId: string; appSecret: string; redirectUri: string; configId?: string }

export function metaSettings(env: Env): MetaSettings {
  if (!env.META_APP_ID || !env.META_APP_SECRET) {
    throw new ConnectError('The bot server has no Meta app settings (META_APP_ID / META_APP_SECRET).', 500)
  }
  return {
    appId: env.META_APP_ID,
    appSecret: env.META_APP_SECRET,
    redirectUri: facebookRedirectUri(env),
    configId: env.META_LOGIN_CONFIG_ID || undefined,
  }
}

// Where Facebook sends the person back to (a page of the app).
export function facebookRedirectUri(env: Env): string {
  return `${env.APP_ORIGIN.replace(/\/+$/, '')}/channels/facebook`
}

// ---------------------------------------------------------------------
// 1. The Facebook login address.
// ---------------------------------------------------------------------

export function loginUrl(meta: MetaSettings, state: string): string {
  const params = new URLSearchParams({
    client_id: meta.appId,
    redirect_uri: meta.redirectUri,
    state,
    response_type: 'code',
  })
  if (meta.configId) {
    // Facebook Login for Business: the permissions are set in the configuration.
    params.set('config_id', meta.configId)
    params.set('override_default_response_type', 'true')
  } else {
    params.set('scope', SCOPES.join(','))
    params.set('auth_type', 'rerequest') // ask again for permissions declined before
  }
  return `https://www.facebook.com/v24.0/dialog/oauth?${params}`
}

// ---------------------------------------------------------------------
// Graph API helper
// ---------------------------------------------------------------------

async function graphGet<T>(path: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`${GRAPH_URL}${path}?${new URLSearchParams(params)}`)
  const answer = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } }
  if (!res.ok || answer.error) {
    console.error('Facebook Graph error', path, answer.error)
    throw new ConnectError(`Facebook said: ${answer.error?.message ?? `error ${res.status}`}`, 502)
  }
  return answer
}

// ---------------------------------------------------------------------
// 2. Code → token → Pages
// ---------------------------------------------------------------------

export type PageChoice = {
  id: string
  name: string
  canMessage: boolean // the person may handle messages for this Page
  status: 'connected_here' | 'other_shop' | null
}

// Swaps the one-time code for a long-lived token of the person (~60 days).
// Page tokens made from it don't expire.
export async function tokenFromCode(meta: MetaSettings, code: string): Promise<string> {
  const short = await graphGet<{ access_token: string }>('/oauth/access_token', {
    client_id: meta.appId,
    client_secret: meta.appSecret,
    redirect_uri: meta.redirectUri,
    code,
  })
  const long = await graphGet<{ access_token: string }>('/oauth/access_token', {
    grant_type: 'fb_exchange_token',
    client_id: meta.appId,
    client_secret: meta.appSecret,
    fb_exchange_token: short.access_token,
  })
  return long.access_token
}

// Refuses if the person unticked a permission MuyChat needs.
export async function checkPermissions(userToken: string) {
  const { data } = await graphGet<{ data: { permission: string; status: string }[] }>('/me/permissions', {
    access_token: userToken,
  })
  const granted = new Set(data.filter((p) => p.status === 'granted').map((p) => p.permission))
  const missing = NEEDED_SCOPES.filter((p) => !granted.has(p))
  if (missing.length) {
    throw new ConnectError(
      `MuyChat needs these Facebook permissions: ${missing.join(', ')}. Click "Continue with Facebook" again and allow them.`,
      400,
    )
  }
}

type FacebookPage = { id: string; name: string; access_token?: string; tasks?: string[] }

// The Pages the person shared with MuyChat (with their Page tokens).
export async function getPages(userToken: string): Promise<FacebookPage[]> {
  const { data } = await graphGet<{ data: FacebookPage[] }>('/me/accounts', {
    fields: 'id,name,access_token,tasks',
    limit: '100',
    access_token: userToken,
  })
  return data
}

// Pages for the app to show: no tokens, plus where each one is connected.
export async function pageChoices(db: SupabaseClient, shopId: string, pages: FacebookPage[]): Promise<PageChoice[]> {
  const ids = pages.map((p) => p.id)
  const { data, error } = ids.length
    ? await db.from('channels').select('external_id, shop_id, connected_at').eq('type', 'facebook').in('external_id', ids)
    : { data: [], error: null }
  if (error) throw new ConnectError(error.message, 500)
  const rows = (data ?? []) as { external_id: string; shop_id: string; connected_at: string | null }[]
  return pages.map((p) => {
    const row = rows.find((r) => r.external_id === p.id)
    return {
      id: p.id,
      name: p.name,
      canMessage: !p.tasks || p.tasks.includes('MESSAGING') || p.tasks.includes('MANAGE'),
      status: !row ? null : row.shop_id !== shopId ? 'other_shop' : row.connected_at ? 'connected_here' : null,
    }
  })
}

// ---------------------------------------------------------------------
// The sealed ticket (AES-GCM, key from the app secret).
// ---------------------------------------------------------------------

type Ticket = { token: string; shopId: string; userId: string; expires: number }

async function ticketKey(appSecret: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`muychat-facebook-ticket:${appSecret}`))
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
}

export async function sealTicket(appSecret: string, ticket: Omit<Ticket, 'expires'>): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const body = JSON.stringify({ ...ticket, expires: Date.now() + TICKET_MINUTES * 60_000 })
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await ticketKey(appSecret), new TextEncoder().encode(body)),
  )
  const out = new Uint8Array(iv.length + sealed.length)
  out.set(iv)
  out.set(sealed, iv.length)
  return toBase64Url(out)
}

// Opens a ticket. It must be for this person and this shop, and not too old.
export async function openTicket(appSecret: string, text: string, shopId: string, userId: string): Promise<string> {
  const expired = new ConnectError('This Facebook login is too old. Click "Continue with Facebook" again.', 400)
  let ticket: Ticket
  try {
    const bytes = fromBase64Url(text)
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(0, 12) },
      await ticketKey(appSecret),
      bytes.slice(12),
    )
    ticket = JSON.parse(new TextDecoder().decode(plain)) as Ticket
  } catch {
    throw expired
  }
  if (ticket.expires < Date.now() || ticket.shopId !== shopId || ticket.userId !== userId) throw expired
  return ticket.token
}

// ---------------------------------------------------------------------
// 3. Connect one Page to a shop.
// ---------------------------------------------------------------------

export async function connectPage(
  db: SupabaseClient,
  meta: MetaSettings,
  shopId: string,
  page: { id: string; name: string; token: string },
): Promise<{ id: string; name: string }> {
  // One Page can belong to one shop only.
  const { data: existing, error: findError } = await db
    .from('channels')
    .select('id, shop_id')
    .eq('type', 'facebook')
    .eq('external_id', page.id)
    .maybeSingle()
  if (findError) throw new ConnectError(findError.message, 500)
  if (existing && existing.shop_id !== shopId) {
    throw new ConnectError('This Page is already connected to another shop.', 409)
  }

  let channelId = existing?.id as string | undefined
  if (!channelId) {
    const { data: created, error } = await db
      .from('channels')
      .insert({ shop_id: shopId, type: 'facebook', name: page.name, external_id: page.id })
      .select('id')
      .single()
    if (error) throw new ConnectError(error.message, 500)
    channelId = created.id as string
  }

  // The Page token (hidden table). app_id: echoes from our app are replies
  // MuyChat already saved.
  const { error: secretError } = await db.from('channel_secrets').upsert({
    channel_id: channelId,
    bot_token: page.token,
    webhook_secret: null,
    bot_info: { id: page.id, name: page.name, app_id: meta.appId },
    updated_at: new Date().toISOString(),
  })
  if (secretError) throw new ConnectError(secretError.message, 500)

  // Send this Page's messages, its own replies and "seen" to our webhook.
  const res = await fetch(
    `${GRAPH_URL}/${encodeURIComponent(page.id)}/subscribed_apps?` +
      new URLSearchParams({ subscribed_fields: 'messages,message_echoes,message_reads', access_token: page.token }),
    { method: 'POST' },
  )
  const answer = (await res.json().catch(() => ({}))) as { success?: boolean; error?: { message?: string } }
  if (!res.ok || !answer.success) {
    console.error('subscribed_apps failed', answer.error)
    throw new ConnectError(
      `Facebook could not send this Page's messages to MuyChat (${answer.error?.message ?? res.status}).`,
      502,
    )
  }

  const { error: updateError } = await db
    .from('channels')
    .update({ name: page.name, connected_at: new Date().toISOString() })
    .eq('id', channelId)
  if (updateError) throw new ConnectError(updateError.message, 500)

  return { id: channelId, name: page.name }
}
