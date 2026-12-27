import { supabase } from '@/lib/supabase'

// Calls the bot server (worker/) with the user's login token.
// Throws an Error with a readable message if it can't be reached.
async function fetchWorker(path: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Please log in again.')

  try {
    return await fetch(`${import.meta.env.VITE_WORKER_URL}${path}`, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${token}` },
    })
  } catch {
    throw new Error('Cannot reach the bot server. Is it running?')
  }
}

async function errorText(res: Response): Promise<string> {
  const answer = (await res.json().catch(() => null)) as { error?: string } | null
  return answer?.error ?? `Something went wrong (error ${res.status}).`
}

// POST to the bot server: JSON, or FormData (for files).
// Returns the JSON answer, or throws an Error with a readable message.
export async function callWorker<T>(path: string, body: unknown): Promise<T> {
  const res = await fetchWorker(
    path,
    body instanceof FormData
      ? { method: 'POST', body } // the browser sets the multipart content-type
      : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
  )
  if (!res.ok) throw new Error(await errorText(res))
  const answer = (await res.json().catch(() => null)) as T | null
  if (!answer) throw new Error(`Something went wrong (error ${res.status}).`)
  return answer
}

// GET a file from the bot server (an empty Blob = there is none). Throws an Error with a readable message.
export async function getWorkerFile(path: string): Promise<Blob> {
  const res = await fetchWorker(path)
  if (!res.ok) throw new Error(await errorText(res))
  return res.blob()
}
