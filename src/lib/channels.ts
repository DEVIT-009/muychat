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

// ---------------------------------------------------------------------
// Facebook Page: "Continue with Facebook" → pick a Page → connected.
// ---------------------------------------------------------------------

export type FacebookPageChoice = {
  id: string
  name: string
  canMessage: boolean // false: this person can't handle the Page's messages
  status: 'connected_here' | 'other_shop' | null
}

// Remembered while the person is on Facebook's page (this tab only).
const FACEBOOK_LOGIN_KEY = 'muychat:facebook-login'

type FacebookLogin = { state: string; shopId: string }

// Owner/admin: go to Facebook's login page. Facebook sends the person back to
// /channels/facebook (FacebookConnectPage).
export async function startFacebookConnect(shopId: string): Promise<void> {
  // A random "state": proves that the answer coming back is for this login.
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  const state = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  const { url } = await callWorker<{ url: string }>('/channels/facebook/login-url', { shopId, state })
  sessionStorage.setItem(FACEBOOK_LOGIN_KEY, JSON.stringify({ state, shopId } satisfies FacebookLogin))
  window.location.assign(url)
}

// Which shop the Facebook login was for, if the state matches (else null).
export function readFacebookLogin(state: string | null): FacebookLogin | null {
  const saved = sessionStorage.getItem(FACEBOOK_LOGIN_KEY)
  if (!saved || !state) return null
  try {
    const login = JSON.parse(saved) as FacebookLogin
    return login.state === state ? login : null
  } catch {
    return null
  }
}

// Forget the login after use: the code from Facebook works only once.
export function clearFacebookLogin() {
  sessionStorage.removeItem(FACEBOOK_LOGIN_KEY)
}

// After Facebook login: the Pages the person shared. The ticket lets the bot
// server finish the connection (the browser can't read it).
export async function getFacebookPages(
  shopId: string,
  code: string,
): Promise<{ ticket: string; pages: FacebookPageChoice[] }> {
  return callWorker('/channels/facebook/pages', { shopId, code })
}

export async function connectFacebookPage(
  shopId: string,
  ticket: string,
  pageId: string,
): Promise<{ id: string; name: string }> {
  const answer = await callWorker<{ channel: { id: string; name: string } }>('/channels/facebook/connect', {
    shopId,
    ticket,
    pageId,
  })
  return answer.channel
}
