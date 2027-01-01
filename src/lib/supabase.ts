import { createClient } from '@supabase/supabase-js'
import { forgetLoginIfBrowserClosed, setRememberMe } from '@/lib/remember-me'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Add them to .env.local.',
  )
}

// Supabase's own default name, written out because "Remember me" needs it too.
const storageKey = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`
forgetLoginIfBrowserClosed(storageKey)

export const supabase = createClient(supabaseUrl, supabaseKey, { auth: { storageKey } })

// After logging out, the next login starts fresh (remembered unless unticked).
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') setRememberMe(true)
})
