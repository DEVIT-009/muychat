import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import Logo from '@/components/Logo'
import TypingText from '@/components/TypingText'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/lib/auth-context'
import { supabase } from '@/lib/supabase'

export default function LoginPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Already logged in → go straight to the inbox.
  if (session) {
    return <Navigate to="/inbox" replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)

    const { error } = await supabase.auth.signInWithPassword({ email, password })

    setSubmitting(false)
    if (error) {
      setError(error.message)
      return
    }
    navigate('/inbox', { replace: true })
  }

  return (
    // Two sides on tablets and computers; on phones the message sits above the form.
    <div className="grid min-h-dvh grid-rows-[auto_1fr] md:grid-cols-2 md:grid-rows-1 lg:grid-cols-[1.25fr_1fr]">
      <section className="brand-bar relative flex flex-col justify-between gap-10 overflow-hidden p-6 md:p-10 lg:p-14">
        {/* Big Khmer number one (muy) from the logo, only decoration. */}
        <svg
          viewBox="28 16 64 74"
          fill="none"
          aria-hidden="true"
          className="absolute -top-6 -right-10 h-[115%] stroke-card md:-top-[8%] md:-right-[30%] md:h-[85%]"
        >
          <path
            d="M59 44C59 52 54 55 48 55C39 55 34 49 34 42C34 30 45 22 60 22C76 22 86 32 86 47V58C86 74 76 84 60 84C47 84 38 79 35 71"
            strokeWidth="10.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <Logo light className="relative h-10 md:h-12" />
        <div className="relative">
          <h1 className="font-heading text-5xl leading-none font-bold whitespace-pre lg:text-7xl xl:text-8xl">
            {/* Fixed line break, so it doesn't change while the title font loads. */}
            <TypingText text={'All your chats\nin one inbox'} />
          </h1>
          <p className="mt-4 max-w-sm text-base text-muted-foreground lg:text-lg">
            Answer Facebook and Telegram customers together with your team.
          </p>
        </div>
      </section>

      <main className="flex justify-center bg-card p-6 pt-10 md:items-center md:p-10">
        <div className="w-full max-w-sm">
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
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Logging in…' : 'Log in'}
            </Button>
          </form>
        </div>
      </main>
    </div>
  )
}
