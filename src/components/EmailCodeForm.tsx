import type { AuthError } from '@supabase/supabase-js'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/lib/supabase'

const CODE_LENGTH = 6 // same as otp_length in supabase/config.jsonc
const RESEND_SECONDS = 60 // online, Supabase allows one email per minute

type Props = {
  email: string
  type?: 'email' | 'recovery' // confirm a new account, or forgot password
  intro?: string // the words before the email address
  // Sends another code (default: the code for a new account).
  sendCode?: () => Promise<{ error: AuthError | null }>
  onBack: () => void
  // Runs after the right code. Returns an error text, or null when all is good.
  onVerified?: () => Promise<string | null>
}

// "Check your email": type the 6-digit code (new account or forgot password).
// The right code also logs the person in.
export default function EmailCodeForm({
  email,
  type = 'email',
  intro = `We sent a ${CODE_LENGTH}-digit code to`,
  sendCode = () => supabase.auth.resend({ type: 'signup', email }),
  onBack,
  onVerified,
}: Props) {
  const [code, setCode] = useState('')
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(RESEND_SECONDS)

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setInfo(null)
    if (code.length !== CODE_LENGTH) {
      setError(`Please type the ${CODE_LENGTH} numbers from the email.`)
      return
    }

    setBusy(true)
    // A code works once: if only the last step failed, don't check it again.
    if (!verified) {
      const { error: verifyError } = await supabase.auth.verifyOtp({ email, token: code, type })
      if (verifyError) {
        setBusy(false)
        setError(
          verifyError.code === 'otp_expired'
            ? 'This code is wrong or too old. Check it, or send a new code.'
            : verifyError.message,
        )
        return
      }
      setVerified(true)
    }
    const problem = (await onVerified?.()) ?? null
    setBusy(false)
    setError(problem)
  }

  async function sendAgain() {
    setError(null)
    setInfo(null)
    setBusy(true)
    const { error: resendError } = await sendCode()
    setBusy(false)
    if (resendError) {
      setError(
        resendError.code === 'over_email_send_rate_limit'
          ? 'Please wait a little before asking for another code.'
          : resendError.message,
      )
      return
    }
    setCode('')
    setInfo('We sent a new code. The old one no longer works.')
    setWait(RESEND_SECONDS)
  }

  return (
    <>
      <h2 className="font-heading text-4xl leading-none font-bold">Check your email</h2>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">
        {intro} <span className="font-medium break-all text-foreground">{email}</span>.
        Can't find it? Look in Spam too.
      </p>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">Code</Label>
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            className="h-12 text-center text-2xl tracking-[0.4em] md:text-2xl"
            value={code}
            disabled={verified}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          />
        </div>
        {info && (
          <p role="status" className="text-sm text-muted-foreground">
            {info}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Please wait…' : 'Confirm'}
        </Button>
        {!verified && (
          <>
            <Button type="button" variant="outline" className="w-full" disabled={busy || wait > 0} onClick={sendAgain}>
              {wait > 0 ? `Send a new code (${wait}s)` : 'Send a new code'}
            </Button>
            <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={onBack}>
              Back
            </Button>
          </>
        )}
      </form>
    </>
  )
}
