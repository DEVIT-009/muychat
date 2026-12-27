import { Check } from 'lucide-react'
import { Link } from 'react-router'
import {
  ChannelsSection,
  FeaturesSection,
  QuestionsSection,
  StepsSection,
  TeamSection,
} from '@/components/HomeSections'
import InboxPreview from '@/components/InboxPreview'
import Logo from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import { cn } from '@/lib/utils'

// Static for now: change plan names, prices and features here.
const PLANS = [
  {
    name: 'Plus',
    description: 'For sellers who answer customers themselves.',
    price: 'Price coming soon',
    features: ['One shop', 'Telegram and Facebook Page chats', 'Photos, videos, voice and files'],
    highlight: false,
  },
  {
    name: 'Pro',
    description: 'For shops that answer customers as a team.',
    price: 'Price coming soon',
    features: ['Everything in Plus', 'More than one shop', 'Invite your staff', 'Owner, admin and staff roles'],
    highlight: true,
  },
]

// Public front page (no login needed).
export default function HomePage() {
  const { session, loading } = useAuth()

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="brand-bar sticky top-0 z-10">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-5 py-4 md:px-8">
          <Logo light className="mr-auto" />
          <Button variant="ghost" nativeButton={false} render={<a href="#plans" />}>
            Plans
          </Button>
          {!loading && (
            <Button variant="outline" nativeButton={false} render={<Link to={session ? '/inbox' : '/login'} />}>
              {session ? 'Open inbox' : 'Log in'}
            </Button>
          )}
        </div>
      </header>

      <main className="flex-1">
        {/* bg-primary, not brand-bar: the preview needs the normal light colors. */}
        <section className="-mt-px overflow-hidden bg-primary">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 pt-12 md:px-8 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pt-20">
            <div className="brand-bar bg-transparent lg:pt-8 lg:pb-28">
              <h1 className="font-heading text-6xl leading-[0.95] font-bold text-balance sm:text-7xl xl:text-8xl">
                Every customer message in one inbox
              </h1>
              <p className="mt-6 max-w-md text-lg text-muted-foreground">
                MuyChat brings your shop's Facebook Page and Telegram chats together, so you and your staff can answer
                from one screen.
              </p>
              {/* No action yet: what "Get Started" does will be decided later. */}
              <Button type="button" variant="secondary" className="mt-8 h-13 px-8 text-xl">
                Get Started
              </Button>
            </div>
            <InboxPreview className="w-full max-w-lg self-end justify-self-center lg:justify-self-end" />
          </div>
        </section>

        <ChannelsSection />
        <StepsSection />
        <FeaturesSection />
        <TeamSection />

        <section id="plans" className="mx-auto scroll-mt-10 max-w-6xl px-5 py-16 md:px-8 md:py-24">
          <h2 className="font-heading text-5xl leading-none font-bold md:text-6xl">Choose your plan</h2>
          <p className="mt-4 max-w-md text-muted-foreground">
            Start with Plus. Move to Pro when more people join your shop.
          </p>
          <div className="mt-10 grid md:grid-cols-2">
            {PLANS.map((plan) => (
              <article
                key={plan.name}
                className={cn('flex flex-col p-6 md:p-10', plan.highlight ? 'brand-bar' : 'bg-card')}
              >
                <h3 className="font-heading text-6xl leading-none font-bold">{plan.name}</h3>
                <p className="mt-3 text-muted-foreground">{plan.description}</p>
                <p className="mt-8 font-heading text-2xl font-bold">{plan.price}</p>
                <ul className="mt-6 mb-10 flex flex-col gap-3">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <Check className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
                {/* No action yet: subscriptions come later. */}
                <Button
                  type="button"
                  variant={plan.highlight ? 'secondary' : 'default'}
                  className="mt-auto h-12 w-full text-lg"
                >
                  Choose {plan.name}
                </Button>
              </article>
            ))}
          </div>
        </section>

        <QuestionsSection />
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-muted-foreground md:px-8">
          <Logo className="h-8" />
          <p>For online sellers in Cambodia</p>
        </div>
      </footer>
    </div>
  )
}
