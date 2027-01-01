import { Bell, CheckCheck, Image, MessagesSquare, Pencil, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import ChannelBadge from '@/components/ChannelBadge'
import Reveal from '@/components/Reveal'
import { AnswerScene, ConnectScene, ShopScene } from '@/components/StepScenes'
import type { Channel } from '@/lib/inbox'
import { cn } from '@/lib/utils'

// Text sections of the public home page. All static: change the words here.

const CHANNELS: { channel: Channel; name: string; text: string }[] = [
  { channel: 'facebook', name: 'Facebook Page', text: 'Messages people send to your Page in Messenger.' },
  { channel: 'telegram', name: 'Telegram', text: "Messages people send to your shop's Telegram bot." },
  { channel: 'instagram', name: 'Instagram', text: 'Coming soon.' },
]

const STEPS = [
  {
    number: '១',
    Scene: ShopScene,
    title: 'Create your shop',
    text: 'Make an account, choose a plan and give your shop a name.',
  },
  {
    number: '២',
    Scene: ConnectScene,
    title: 'Connect your channels',
    text: 'Log in with Facebook and pick your Page, or paste the token of your Telegram bot.',
  },
  {
    number: '៣',
    Scene: AnswerScene,
    title: 'Answer your customers',
    text: 'New messages appear in your inbox. Your replies arrive in the app your customer uses.',
  },
]

const FEATURES = [
  { icon: MessagesSquare, title: 'Live chats', text: 'New messages show up right away. No need to reload the page.' },
  { icon: Image, title: 'Photos, voice and files', text: 'See what customers send, and send photos and files up to 20 MB back.' },
  { icon: Search, title: 'Find a customer fast', text: 'Search by name, or show only Telegram or only Facebook chats.' },
  { icon: Bell, title: 'Know who is waiting', text: 'Each chat shows how many messages you have not read yet.' },
  { icon: CheckCheck, title: 'Sent and seen', text: 'Check marks show when a Facebook customer has seen your message.' },
  { icon: Pencil, title: 'Fix a mistake', text: 'Edit a message you sent on Telegram, or remove it within 48 hours.' },
]

const ROLES = [
  { name: 'Owner', text: 'Runs the shop and decides who is an admin.' },
  { name: 'Admin', text: 'Invites staff and connects channels.' },
  { name: 'Staff', text: 'Answers customers.' },
]

const QUESTIONS = [
  {
    question: 'Can I use my personal Facebook account?',
    answer:
      'No. Facebook only allows this for Pages, so your shop needs a Facebook Page. You log in with your own account to connect it.',
  },
  {
    question: 'Do my customers need to install anything?',
    answer: 'No. They keep writing to you in Messenger or Telegram, the same as today.',
  },
  {
    question: 'Can I answer at any time?',
    answer:
      "On Telegram, yes. On Facebook, you can reply up to 24 hours after the customer's last message. This is Facebook's rule.",
  },
  {
    question: 'Can I still reply from Facebook?',
    answer: 'Yes. Replies you send from your Facebook Page also show up in MuyChat.',
  },
  {
    question: 'Does it work on my phone?',
    answer: 'Yes. Open MuyChat in the browser on your phone, tablet or computer.',
  },
]

export function ChannelsSection() {
  return (
    <HomeSection title="Works with the apps your customers use">
      <ul className="mt-10 grid gap-8 md:grid-cols-3">
        {CHANNELS.map((c, i) => (
          <Reveal as="li" key={c.channel} delay={i * 120} className="flex items-start gap-4">
            <ChannelBadge channel={c.channel} className="size-10" />
            <div>
              <ItemTitle>{c.name}</ItemTitle>
              <p className="mt-1 text-muted-foreground">{c.text}</p>
            </div>
          </Reveal>
        ))}
      </ul>
    </HomeSection>
  )
}

export function StepsSection() {
  return (
    <HomeSection title="Start in three steps" className="bg-card">
      <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
        {STEPS.map((step, i) => (
          // Small tablets: picture next to the text, so it doesn't get huge.
          <Reveal
            as="li"
            key={step.number}
            delay={i * 120}
            className="grid content-start gap-5 sm:max-md:grid-cols-2 sm:max-md:items-center sm:max-md:gap-8"
          >
            <div className="relative">
              <step.Scene />
              {/* Khmer numbers 1, 2, 3 (១ = muy, like in the logo). */}
              <span
                aria-hidden="true"
                className="absolute -bottom-px -left-px flex size-16 items-center justify-center bg-card text-4xl"
              >
                {step.number}
              </span>
            </div>
            <div>
              <ItemTitle>{step.title}</ItemTitle>
              <p className="mt-2 max-w-sm text-muted-foreground">{step.text}</p>
            </div>
          </Reveal>
        ))}
      </ol>
    </HomeSection>
  )
}

export function FeaturesSection() {
  return (
    <HomeSection title="Made for answering customers" split>
      <ul className="grid gap-x-10 gap-y-9 sm:grid-cols-2">
        {FEATURES.map((feature, i) => (
          <Reveal as="li" key={feature.title} delay={(i % 2) * 120} className="flex items-start gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center bg-secondary">
              <feature.icon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <ItemTitle>{feature.title}</ItemTitle>
              <p className="mt-1 text-muted-foreground">{feature.text}</p>
            </div>
          </Reveal>
        ))}
      </ul>
    </HomeSection>
  )
}

export function TeamSection() {
  return (
    <HomeSection
      title="Answer together with your staff"
      text="Invite people by email. Everyone has their own login, so you never share a password. Included in the Pro plan."
      className="brand-bar"
      split
    >
      <dl className="divide-y border-y">
        {ROLES.map((role) => (
          <Reveal key={role.name} className="grid gap-1 py-5 sm:grid-cols-[9rem_1fr] sm:items-baseline">
            <dt className="font-heading text-3xl leading-none font-bold">{role.name}</dt>
            <dd className="text-muted-foreground">{role.text}</dd>
          </Reveal>
        ))}
      </dl>
    </HomeSection>
  )
}

export function QuestionsSection() {
  return (
    <HomeSection title="Questions sellers ask" className="bg-card" split>
      <dl className="flex flex-col gap-8">
        {QUESTIONS.map((q) => (
          <Reveal key={q.question}>
            <dt className="font-heading text-2xl leading-tight font-bold">{q.question}</dt>
            <dd className="mt-1 max-w-xl text-muted-foreground">{q.answer}</dd>
          </Reveal>
        ))}
      </dl>
    </HomeSection>
  )
}

type SectionProps = {
  title: string
  text?: string
  className?: string
  split?: boolean // computers: title on the left, content on the right
  children: ReactNode
}

function HomeSection({ title, text, className, split, children }: SectionProps) {
  return (
    <section className={className}>
      <div
        className={cn(
          'mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-24',
          split && 'grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16',
        )}
      >
        <Reveal>
          <h2 className="font-heading text-5xl leading-none font-bold text-balance md:text-6xl">{title}</h2>
          {text && <p className="mt-4 max-w-md text-muted-foreground">{text}</p>}
        </Reveal>
        {children}
      </div>
    </section>
  )
}

function ItemTitle({ children }: { children: ReactNode }) {
  return <h3 className="font-heading text-2xl leading-tight font-bold">{children}</h3>
}
