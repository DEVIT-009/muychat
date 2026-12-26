// Local dev: after starting a new cloudflared tunnel, run
//
//   pnpm tunnel https://xxxx.trycloudflare.com
//
// It saves WORKER_PUBLIC_URL in worker/.dev.vars and points every connected
// Telegram bot's webhook at the new address. Then restart `pnpm dev`.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const DEV_VARS = new URL('../.dev.vars', import.meta.url)

function fail(message) {
  console.error(`\n✗ ${message}\n`)
  process.exit(1)
}

const publicUrl = (process.argv[2] ?? '').replace(/\/+$/, '')
if (!publicUrl.startsWith('https://')) fail('Usage: pnpm tunnel https://xxxx.trycloudflare.com')
if (!existsSync(DEV_VARS)) fail('worker/.dev.vars not found. Copy .dev.vars.example to .dev.vars and fill it in.')

// 1. Save the address in .dev.vars.
const lines = readFileSync(DEV_VARS, 'utf8').split('\n')
const index = lines.findIndex((l) => l.startsWith('WORKER_PUBLIC_URL='))
if (index >= 0) lines[index] = `WORKER_PUBLIC_URL=${publicUrl}`
else lines.push(`WORKER_PUBLIC_URL=${publicUrl}`)
writeFileSync(DEV_VARS, lines.join('\n'))
console.log(`✓ WORKER_PUBLIC_URL=${publicUrl}`)

// 2. Point each connected Telegram bot at it.
process.loadEnvFile(DEV_VARS)
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) fail('SUPABASE_URL / SUPABASE_SECRET_KEY are empty in worker/.dev.vars')

const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
const { data, error } = await db
  .from('channel_secrets')
  .select('channel_id, bot_token, webhook_secret, channel:channels(name, type)')
if (error) fail(`Supabase: ${error.message}`)

const bots = data.filter((row) => row.channel?.type === 'telegram')
if (bots.length === 0) console.log('• No connected bots yet. Connect one in the app: Inbox → Channels.')

for (const row of bots) {
  const res = await fetch(`https://api.telegram.org/bot${row.bot_token}/setWebhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      url: `${publicUrl}/telegram/webhook/${row.channel_id}`,
      secret_token: row.webhook_secret,
      allowed_updates: ['message'],
    }),
  })
  const result = await res.json()
  console.log(result.ok ? `✓ ${row.channel.name}: webhook updated` : `✗ ${row.channel.name}: ${result.description}`)
}

// 3. Facebook: Meta can't be updated from here. Paste the new address yourself.
console.log(`\nFacebook Pages: in the Meta app → Messenger API settings → Webhooks, set the Callback URL to\n  ${publicUrl}/meta/webhook`)

console.log('\nRestart `pnpm dev` in worker/ so it picks up the new address.\n')
