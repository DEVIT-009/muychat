import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import AuthLayout from '@/components/AuthLayout'
import EmailCodeForm from '@/components/EmailCodeForm'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/lib/auth-context'
import { supabase } from '@/lib/supabase'

// New account: name, phone (optional), email, password. The shop name is asked
// later (/create-shop), because invited staff don't have a shop of their own.
// Afterwards people go to the home page and choose a plan there.
export default function RegisterPage() {
  const { session } = useAuth()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [emailTaken, setEmailTaken] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Logged in → home page. After the code, savePassword must finish first.
  if (session && !checkEmail) {
    return <Navigate to="/" replace />
  }

  const profile = { full_name: name.trim(), phone: phone.trim() || null }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setEmailTaken(false)

    if (!name.trim()) {
      setError('Please enter your name.')
      return
    }
    if (phone.trim() && !/^\+?[\d\s-]{8,20}$/.test(phone.trim())) {
      setError('Please check your phone number, or leave it empty.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setSubmitting(true)
    // No session yet: Supabase emails a code first (EmailCodeForm).
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: profile },
    })
    setSubmitting(false)

    if (signUpError?.code === 'user_already_exists' || signUpError?.code === 'email_exists') setEmailTaken(true)
    else if (signUpError?.code === 'over_email_send_rate_limit') setError('Please wait a minute, then try again.')
    else if (signUpError) setError(signUpError.message)
    // Supabase gives no error for an email that already has an account, only an
    // empty identities list (and it sends no code).
    else if (data.user?.identities?.length === 0) setEmailTaken(true)
    else if (!data.session) setCheckEmail(true)
  }

  // If this email was registered before but never confirmed, Supabase keeps the
  // OLD password and name, maybe typed by someone else. The code proves who owns
  // the email, so save what this person typed.
  async function savePassword() {
    const { error: passwordError } = await supabase.auth.updateUser({ password })
    if (passwordError && passwordError.code !== 'same_password') {
      return `Your email is confirmed, but the password was not saved (${passwordError.message}). Please press Confirm again.`
    }
    await supabase.auth.updateUser({ data: profile })
    setCheckEmail(false) // → home page
    return null
  }

  const loginLink = (
    <Link
      to="/login"
      className="font-medium text-foreground underline underline-offset-4"
    >
      Log in
    </Link>
  )

  return (
    <AuthLayout headline={'Start answering\nin one inbox'} text="Create your account, choose a plan and open your shop.">
      {checkEmail ? (
        <EmailCodeForm email={email.trim()} onBack={() => setCheckEmail(false)} onVerified={savePassword} />
      ) : (
        <>
          <h2 className="font-heading text-4xl leading-none font-bold">Create your account</h2>
          <p className="mt-2 mb-8 text-sm text-muted-foreground">
            You choose a plan on the home page after this step.
          </p>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="name">Your name</Label>
              <Input
                id="name"
                autoComplete="name"
                maxLength={100}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="phone">Phone number (optional)</Label>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                placeholder="012 345 678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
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
                autoComplete="new-password"
                aria-describedby="password-hint"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p id="password-hint" className="text-xs text-muted-foreground">
                At least 6 characters
              </p>
            </div>
            {emailTaken && (
              <p role="alert" className="text-sm text-destructive">
                This email already has an account. {loginLink} instead.
              </p>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create account'}
            </Button>
            {/* New tab, so the typed form is not lost. */}
            <p className="text-xs text-muted-foreground">
              By creating an account, you agree to the{' '}
              <Link to="/terms" target="_blank" className="underline underline-offset-4">
                Terms
              </Link>{' '}
              and{' '}
              <Link to="/privacy" target="_blank" className="underline underline-offset-4">
                Privacy Policy
              </Link>
              .
            </p>
          </form>
          <p className="mt-6 text-sm text-muted-foreground">Already have an account? {loginLink}</p>
        </>
      )}
    </AuthLayout>
  )
}
