import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import AuthLayout from '@/components/AuthLayout'
import EmailCodeForm from '@/components/EmailCodeForm'
import NewPasswordForm from '@/components/NewPasswordForm'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/lib/auth-context'
import { supabase } from '@/lib/supabase'

// 1. Type your email → 2. type the code from the email → 3. new password → home page.
// The code logs the person in, so step 3 shows as soon as there is a session
// (also after reloading the page).
export default function ForgotPasswordPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { session, loading } = useAuth()
  // The login page passes on the email that was already typed there.
  const [email, setEmail] = useState<string>(location.state?.email ?? '')
  const [codeSent, setCodeSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const sendCode = () => supabase.auth.resetPasswordForEmail(email.trim())

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSending(true)
    const { error: sendError } = await sendCode()
    setSending(false)
    if (sendError) {
      setError(
        sendError.code === 'over_email_send_rate_limit' ? 'Please wait a minute, then try again.' : sendError.message,
      )
      return
    }
    setCodeSent(true)
  }

  if (loading) return null

  return (
    <AuthLayout headline={'Back to\nyour chats'} text="Get a code by email and choose a new password.">
      {session ? (
        <>
          <h2 className="font-heading text-4xl leading-none font-bold">Choose a new password</h2>
          <p className="mt-2 mb-8 text-sm text-muted-foreground">
            For <span className="font-medium break-all text-foreground">{session.user.email}</span>. Your other devices
            will be logged out.
          </p>
          <NewPasswordForm onSaved={() => navigate('/', { replace: true })} />
        </>
      ) : codeSent ? (
        <EmailCodeForm
          email={email.trim()}
          type="recovery"
          // Supabase doesn't tell us if the account exists.
          intro="If this email has a MuyChat account, we sent a 6-digit code to"
          sendCode={sendCode}
          onBack={() => setCodeSent(false)}
        />
      ) : (
        <>
          <h2 className="font-heading text-4xl leading-none font-bold">Forgot your password?</h2>
          <p className="mt-2 mb-8 text-sm text-muted-foreground">Type your email and we send you a code.</p>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@shop.com"
                autoComplete="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={sending}>
              {sending ? 'Sending…' : 'Send code'}
            </Button>
          </form>
          <p className="mt-6 text-sm text-muted-foreground">
            Remember it?{' '}
            <Link
              to="/login"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Log in
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  )
}
