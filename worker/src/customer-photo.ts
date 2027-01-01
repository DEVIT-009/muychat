// A customer's profile photo from Telegram / Facebook.
//
// Links from the platforms expire (and Telegram's contain the bot token), so
// we keep a copy in R2: avatars/<customer id>/<...>. The app asks for it when
// it shows the chat; we ask the platform again at most once a week.

import type { SupabaseClient } from '@supabase/supabase-js'
import { GRAPH_URL } from './facebook'
import { copyTelegramFileToR2, copyUrlToR2 } from './files'
import { getChannelSecret, type ChannelSecret } from './supabase'
import { botFromSecret } from './telegram'

const DAY = 24 * 60 * 60 * 1000
const CHECK_AGAIN_AFTER = 7 * DAY

export type CustomerForPhoto = {
  id: string
  external_id: string
  channel_id: string
  avatar_key: string | null
  avatar_checked_at: string | null
  channel: { type: string } | null
}

// The R2 key of the customer's photo, or null if they have none (or hide it).
export async function customerPhotoKey(
  db: SupabaseClient,
  bucket: R2Bucket,
  customer: CustomerForPhoto,
): Promise<string | null> {
  const checked = customer.avatar_checked_at ? Date.parse(customer.avatar_checked_at) : 0
  if (Date.now() - checked < CHECK_AGAIN_AFTER) return customer.avatar_key

  const secret = await getChannelSecret(db, customer.channel_id)
  if (!secret) return customer.avatar_key // not connected: we can't ask

  let key = customer.avatar_key
  let checkedAt = Date.now()
  try {
    if (customer.channel?.type === 'telegram') key = await telegramPhoto(bucket, secret, customer)
    else if (customer.channel?.type === 'facebook') key = await facebookPhoto(bucket, secret, customer)
  } catch (err) {
    // Keep the old photo and try again tomorrow.
    console.error('Could not get the customer photo', err instanceof Error ? err.message : err)
    checkedAt -= CHECK_AGAIN_AFTER - DAY
  }

  const { error } = await db
    .from('customers')
    .update({ avatar_key: key, avatar_checked_at: new Date(checkedAt).toISOString() })
    .eq('id', customer.id)
  if (error) {
    console.error('Could not save the customer photo', error)
    return customer.avatar_key
  }
  if (customer.avatar_key && customer.avatar_key !== key) await bucket.delete(customer.avatar_key)
  return key
}

async function telegramPhoto(bucket: R2Bucket, secret: ChannelSecret, customer: CustomerForPhoto) {
  const api = botFromSecret(secret).api
  const { photos } = await api.getUserProfilePhotos(Number(customer.external_id), { limit: 1 })
  if (!photos[0]?.length) return null
  // Sizes go from small to big (160, 320, 640): 320 is enough.
  const size = photos[0].find((p) => p.width >= 320) ?? photos[0][photos[0].length - 1]
  const key = `avatars/${customer.id}/${size.file_unique_id}`
  const file = {
    kind: 'photo' as const,
    fileId: size.file_id,
    uniqueId: size.file_unique_id,
    name: null,
    mime: 'image/jpeg',
    size: size.file_size ?? null,
  }
  if ((await copyTelegramFileToR2(api, bucket, file, key)).status !== 'saved') throw new Error('download failed')
  return key
}

async function facebookPhoto(bucket: R2Bucket, secret: ChannelSecret, customer: CustomerForPhoto) {
  const res = await fetch(
    `${GRAPH_URL}/${encodeURIComponent(customer.external_id)}?` +
      new URLSearchParams({ fields: 'profile_pic', access_token: secret.bot_token }),
  )
  const profile = (await res.json()) as { profile_pic?: string; error?: { message?: string } }
  if (!res.ok) throw new Error(profile.error?.message ?? `Facebook answered ${res.status}`)
  if (!profile.profile_pic) return null
  const key = `avatars/${customer.id}/${crypto.randomUUID()}`
  if ((await copyUrlToR2(bucket, profile.profile_pic, key, 'image/jpeg')).status !== 'saved') throw new Error('download failed')
  return key
}
