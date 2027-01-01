import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import AuthLayout from '@/components/AuthLayout'
import EmailCodeForm from '@/components/EmailCodeForm'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/lib/auth-context'
import { setRememberMe } from '@/lib/remember-me'
import { supabase } from '@/lib/supabase'

export default function LoginPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [needsCode, setNeedsCode] = useState(false)

  // Logged in (also after typing the email code) → home page.
  if (session) {
    return <Navigate to="/" replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)

    setRememberMe(remember)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })

    // Right password, but they never typed the code from registering: send a new
    // one. "Too soon" is fine, then the last code still works.
    if (error?.code === 'email_not_confirmed') {
      const { error: resendError } = await supabase.auth.resend({ type: 'signup', email: email.trim() })
      setSubmitting(false)
      if (resendError && resendError.code !== 'over_email_send_rate_limit') setError(resendError.message)
      else setNeedsCode(true)
      return
    }

    setSubmitting(false)
    if (error) {
      setError(error.message)
      return
    }
    navigate('/', { replace: true })
  }

  return (
    <AuthLayout
      headline={'All your chats\nin one inbox'}
      text="Answer Facebook and Telegram customers together with your team."
    >
      {needsCode ? (
        <EmailCodeForm email={email.trim()} onBack={() => setNeedsCode(false)} />
      ) : (
        <>
          <h2 className="font-heading text-4xl leading-none font-bold">Log in</h2>
          <p className="mt-2 mb-8 text-sm text-muted-foreground">Open your shop inbox.</p>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@shop.com"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <Label className="font-normal">
                <Checkbox checked={remember} onCheckedChange={setRemember} />
                Remember me
              </Label>
              <Link
                to="/forgot-password"
                state={{ email: email.trim() }}
                className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Forgot password?
              </Link>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Logging in…' : 'Log in'}
            </Button>
          </form>
          <p className="mt-6 text-sm text-muted-foreground">
            New to MuyChat?{' '}
            <Link to="/register" className="font-medium text-foreground underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  )
}
