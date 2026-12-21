// Settings the Worker needs. Local dev: worker/.dev.vars (git-ignored).
export type Env = {
  SUPABASE_URL: string
  SUPABASE_PUBLISHABLE_KEY: string // to check the app user's login (RLS applies)
  SUPABASE_SECRET_KEY: string // service role: bypasses RLS. Never send to the browser.
  APP_ORIGIN: string // the app's address, allowed to call /messages/* and /channels/* (CORS)
  WORKER_PUBLIC_URL: string // public https address of this Worker (Telegram sends webhooks here)
  FILES: R2Bucket // chat photos, videos and files (wrangler.jsonc → r2_buckets)
}
