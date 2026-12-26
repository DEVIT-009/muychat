// Settings the Worker needs. Local dev: worker/.dev.vars (git-ignored).
export type Env = {
  SUPABASE_URL: string
  SUPABASE_PUBLISHABLE_KEY: string // to check the app user's login (RLS applies)
  SUPABASE_SECRET_KEY: string // service role: bypasses RLS. Never send to the browser.
  APP_ORIGIN: string // the app's address, allowed to call /messages/* and /channels/* (CORS)
  WORKER_PUBLIC_URL: string // public https address of this Worker (Telegram sends webhooks here)
  META_APP_ID?: string // Meta app id (not secret): for "Continue with Facebook"
  META_APP_SECRET?: string // Meta app secret: checks that Facebook webhooks really come from Meta
  META_LOGIN_CONFIG_ID?: string // optional: Facebook Login for Business configuration id
  META_VERIFY_TOKEN?: string // any random text; typed into the Meta app's webhook settings too
  FILES: R2Bucket // chat photos, videos and files (wrangler.jsonc → r2_buckets)
}
