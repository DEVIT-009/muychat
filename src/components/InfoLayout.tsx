import type { ReactNode } from 'react'
import PlanHeader from '@/components/PlanHeader'
import SiteFooter from '@/components/SiteFooter'

type Props = {
  title: string
  intro: string
  updated?: string // "Last updated" date
  children: ReactNode // InfoSection items
}

// Look of the Privacy, Terms and Contact pages.
export default function InfoLayout({ title, intro, updated, children }: Props) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PlanHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-12 md:px-8 md:py-16">
        <h1 className="font-heading text-5xl leading-none font-bold text-balance md:text-7xl">{title}</h1>
        <p className="mt-5 max-w-2xl text-lg text-muted-foreground">{intro}</p>
        {updated && <p className="mt-3 text-sm text-muted-foreground">Last updated: {updated}</p>}
        <div className="mt-10 border-b md:mt-14">{children}</div>
      </main>
      <SiteFooter narrow />
    </div>
  )
}

// One part of the page. Computers: title on the left, text on the right.
export function InfoSection({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-6 gap-3 border-t py-7 md:grid-cols-[1fr_2fr] md:gap-10">
      <h2 className="font-heading text-2xl leading-tight font-bold">{title}</h2>
      <div className="max-w-2xl space-y-3 leading-relaxed [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-4 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  )
}
