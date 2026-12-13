import { supabase } from '@/lib/supabase'

// POST to the bot server (worker/) with the user's login token.
// Returns the JSON answer, or throws an Error with a readable message.
export async function callWorker<T>(path: string, body: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Please log in again.')

  let res: Response
  try {
    res = await fetch(`${import.meta.env.VITE_WORKER_URL}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Cannot reach the bot server. Is it running?')
  }

  const answer = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok || !answer) throw new Error(answer?.error ?? `Something went wrong (error ${res.status}).`)
  return answer
}
