import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Context } from 'hono'
import type { Env } from './env'

// Service-role client: bypasses RLS. Only use after checking who is asking.
export function createAdminClient(env: Env): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export type AppUser = {
  userId: string
  // Client that acts AS this user: RLS decides what they can see.
  userDb: SupabaseClient
}

// Reads "Authorization: Bearer <Supabase access token>" from the app.
// Returns the user, or null if the login is missing or invalid.
export async function getAppUser(c: Context<{ Bindings: Env }>): Promise<AppUser | null> {
  const jwt = c.req.header('authorization')?.replace(/^Bearer\s+/i, '')
  if (!jwt) return null

  const userDb = createClient(c.env.SUPABASE_URL, c.env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  })
  const { data, error } = await userDb.auth.getUser(jwt)
  if (error || !data.user) return null
  return { userId: data.user.id, userDb }
}

export type ChannelSecret = {
  bot_token: string // Telegram: bot token. Facebook: Page access token.
  webhook_secret: string | null // Telegram only (Facebook: null)
  bot_info: unknown // Telegram: getMe result. Facebook: { id, name } of the Page.
}

export async function getChannelSecret(db: SupabaseClient, channelId: string): Promise<ChannelSecret | null> {
  const { data, error } = await db
    .from('channel_secrets')
    .select('bot_token, webhook_secret, bot_info')
    .eq('channel_id', channelId)
    .maybeSingle()
  if (error) throw new Error(`Could not load channel secret: ${error.message}`)
  return data as ChannelSecret | null
}
