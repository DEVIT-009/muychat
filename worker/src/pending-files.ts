// Files from customers that could not be downloaded the first time.
//
// The message is saved right away without its file, and pending_files
// remembers where the file is. A cron (wrangler.jsonc → triggers) calls
// retryPendingFiles every few minutes. When the file is saved, the message is
// updated and the open chat shows it live (Realtime).

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Env } from './env'
import { copyTelegramFileToR2, copyUrlToR2, type CopyResult } from './files'
import { createAdminClient, getChannelSecret } from './supabase'
import { botFromSecret } from './telegram'

const MINUTE = 60 * 1000
// Wait before each background try; after the last one we give up (~16 hours).
const WAITS = [1, 5, 15, 60, 180, 720].map((minutes) => minutes * MINUTE)
// Few files per run: a free Worker may only make 50 outside calls per run.
const FILES_PER_RUN = 5

export type PendingFile = {
  messageId: string
  channelId: string
  source: string // Telegram: file_id. Facebook: the file's link.
  key: string
  mime: string
}

// Never throws: the message itself is already saved.
export async function rememberPendingFile(db: SupabaseClient, file: PendingFile) {
  const { error } = await db.from('pending_files').insert({
    message_id: file.messageId,
    channel_id: file.channelId,
    source: file.source,
    file_key: file.key,
    file_mime: file.mime,
    next_try_at: new Date(Date.now() + WAITS[0]).toISOString(),
  })
  if (error) console.error('Could not remember the file for later', error)
}

type PendingRow = {
  message_id: string
  channel_id: string
  source: string
  file_key: string
  file_mime: string
  attempts: number
  channel: { type: string } | null
  message: { removed_at: string | null } | null
}

export async function retryPendingFiles(env: Env) {
  const db = createAdminClient(env)
  const { data, error } = await db
    .from('pending_files')
    .select('message_id, channel_id, source, file_key, file_mime, attempts, channel:channels(type), message:messages(removed_at)')
    .lte('next_try_at', new Date().toISOString())
    .order('next_try_at')
    .limit(FILES_PER_RUN)
  if (error) throw new Error(`Could not load pending files: ${error.message}`)

  for (const row of data as unknown as PendingRow[]) {
    try {
      await retryOne(env, db, row)
    } catch (err) {
      // One bad file must not stop the others; it stays for its next try.
      console.error('Retrying a file failed', row.message_id, err)
    }
  }
}

async function retryOne(env: Env, db: SupabaseClient, row: PendingRow) {
  const forget = async () => {
    const { error } = await db.from('pending_files').delete().eq('message_id', row.message_id)
    if (error) console.error('Could not delete the pending file', error)
  }
  // Removed in MuyChat meanwhile: don't bring its file back.
  if (row.message?.removed_at) return forget()

  // Count this try first, so a crash can't make us try it again and again.
  const attempts = row.attempts + 1
  const lastTry = attempts >= WAITS.length
  const { error: claimError } = await db
    .from('pending_files')
    .update({ attempts, next_try_at: new Date(Date.now() + (WAITS[attempts] ?? WAITS[WAITS.length - 1])).toISOString() })
    .eq('message_id', row.message_id)
  if (claimError) throw new Error(claimError.message)

  const result = await download(env, db, row)
  if (result.status === 'saved') {
    const { error } = await db
      .from('messages')
      .update({ file_key: row.file_key, file_mime: result.mime, file_size: result.size })
      .eq('id', row.message_id)
      .is('removed_at', null)
    if (error) throw new Error(error.message)
    return forget()
  }
  if (result.status === 'too_big') {
    // The size makes the app say "over 20 MB".
    if (result.size) await db.from('messages').update({ file_size: result.size }).eq('id', row.message_id)
    return forget()
  }
  if (lastTry) {
    console.error('Gave up on a customer file', row.message_id)
    return forget()
  }
}

async function download(env: Env, db: SupabaseClient, row: PendingRow): Promise<CopyResult> {
  if (row.channel?.type !== 'telegram') return copyUrlToR2(env.FILES, row.source, row.file_key, row.file_mime)
  const secret = await getChannelSecret(db, row.channel_id)
  if (!secret) return { status: 'failed' } // disconnected: maybe connected again by the next try
  const file = { fileId: row.source, mime: row.file_mime, size: null }
  return copyTelegramFileToR2(botFromSecret(secret).api, env.FILES, file, row.file_key)
}
