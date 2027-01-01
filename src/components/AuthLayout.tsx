import type { ReactNode } from 'react'
import { Link } from 'react-router'
import Logo from '@/components/Logo'
import LogoBackdrop from '@/components/LogoBackdrop'
import TypingText from '@/components/TypingText'

type Props = {
  headline: string // typed on the navy side; put a fixed line break (\n) in it
  text: string
  children: ReactNode // the form
}

// Login and register: two sides on tablets and computers; on phones the message
// sits above the form.
export default function AuthLayout({ headline, text, children }: Props) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] md:grid-cols-2 md:grid-rows-1 lg:grid-cols-[1.25fr_1fr]">
      <section className="brand-bar relative flex flex-col justify-between gap-10 overflow-hidden p-6 md:p-10 lg:p-14">
        <LogoBackdrop className="-top-6 -right-10 h-[115%] md:-top-[8%] md:-right-[30%] md:h-[85%]" />
        <Link to="/" className="relative self-start">
          <Logo light className="h-10 md:h-12" />
        </Link>
        <div className="relative">
          <h1 className="font-heading text-5xl leading-none font-bold whitespace-pre lg:text-7xl xl:text-8xl">
            {/* Fixed line break, so it doesn't change while the title font loads. */}
            <TypingText text={headline} />
          </h1>
          <p className="mt-4 max-w-sm text-base text-muted-foreground lg:text-lg">{text}</p>
        </div>
      </section>

      <main className="flex justify-center bg-card p-6 pt-10 md:items-center md:p-10">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  )
}
