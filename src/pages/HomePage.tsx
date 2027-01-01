import { Link } from 'react-router'
import AccountMenu from '@/components/AccountMenu'
import GetStartedButton from '@/components/GetStartedButton'
import {
  ChannelsSection,
  FeaturesSection,
  QuestionsSection,
  StepsSection,
  TeamSection,
} from '@/components/HomeSections'
import InboxPreview from '@/components/InboxPreview'
import Logo from '@/components/Logo'
import PlanCards from '@/components/PlanCards'
import Reveal from '@/components/Reveal'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import { useCurrentShop } from '@/lib/current-shop'
import { cn } from '@/lib/utils'

// Public front page (no login needed).
export default function HomePage() {
  const { session, loading } = useAuth()
  const { shop, error: shopError } = useCurrentShop()
  // Logged in, but the inbox can't open yet: /inbox sends them to the next step.
  const needsSetup = shop !== undefined && !shop?.plan

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="brand-bar sticky top-0 z-10">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-5 py-4 md:px-8">
          <Logo light className="mr-auto shrink-0" />
          {/* Same style as the button next to it. Phones: no room when logged in. */}
          <Button
            variant={session ? 'secondary' : 'outline'}
            className={cn(session && 'hidden sm:inline-flex')}
            nativeButton={false}
            render={<a href="#plans" />}
          >
            Plans
          </Button>
          {!loading && !session && (
            <Button variant="outline" nativeButton={false} render={<Link to="/login" />}>
              Log in
            </Button>
          )}
          {session && (shop !== undefined || shopError) && (
            <Button variant="secondary" nativeButton={false} render={<Link to="/inbox" />}>
              {/* Shorter on phones, so the logo fits. */}
              <span className="sm:hidden">{needsSetup ? 'Continue' : 'Inbox'}</span>
              <span className="hidden sm:inline">{needsSetup ? 'Continue setup' : 'Open inbox'}</span>
            </Button>
          )}
          <AccountMenu shop={shop} />
        </div>
      </header>

      <main className="flex-1">
        {/* bg-primary, not brand-bar: the preview needs the normal light colors. */}
        <section className="-mt-px overflow-hidden bg-primary">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-5 pt-12 md:px-8 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pt-20">
            <div className="brand-bar bg-transparent lg:pt-8 lg:pb-28">
              <h1 className="font-heading text-6xl leading-[0.95] font-bold text-balance sm:text-7xl xl:text-8xl">
                Every customer message in one inbox
              </h1>
              <p className="mt-6 max-w-md text-lg text-muted-foreground">
                MuyChat brings your shop's Facebook Page and Telegram chats together, so you and your staff can answer
                from one screen.
              </p>
              {/* No account → register. With one, /inbox checks the plan (none → /plans). */}
              <GetStartedButton to={session ? '/inbox' : '/register'} className="mt-8" />
            </div>
            <InboxPreview className="w-full max-w-lg self-end justify-self-center lg:justify-self-end" />
          </div>
        </section>

        <ChannelsSection />
        <StepsSection />
        <FeaturesSection />
        <TeamSection />

        <section id="plans" className="mx-auto scroll-mt-10 max-w-6xl px-5 py-16 md:px-8 md:py-24">
          <Reveal>
            <h2 className="font-heading text-5xl leading-none font-bold md:text-6xl">Choose your plan</h2>
            <p className="mt-4 max-w-md text-muted-foreground">
              Start with Plus. Move to Pro when more people join your shop.
            </p>
          </Reveal>
          <div className="mt-10">
            <PlanCards chooseLink={(plan) => (session ? `/checkout?plan=${plan}` : '/register')} />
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
