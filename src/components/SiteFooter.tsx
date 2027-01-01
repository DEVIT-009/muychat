import { Link } from 'react-router'
import Logo from '@/components/Logo'
import { cn } from '@/lib/utils'

const LINKS = [
  { to: '/privacy', label: 'Privacy' },
  { to: '/terms', label: 'Terms' },
  { to: '/contact', label: 'Contact' },
]

// Bottom of the public pages. narrow = lines up with PlanHeader.
export default function SiteFooter({ narrow = false }: { narrow?: boolean }) {
  return (
    <footer className="border-t">
      <div
        className={cn(
          'mx-auto flex flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 py-6 text-sm text-muted-foreground md:px-8',
          narrow ? 'max-w-5xl' : 'max-w-6xl',
        )}
      >
        <Link to="/" aria-label="MuyChat home page">
          <Logo className="h-8" />
        </Link>
        <nav aria-label="About MuyChat" className="flex gap-6">
          {LINKS.map((link) => (
            <Link key={link.to} to={link.to} className="py-1 underline-offset-4 hover:text-foreground hover:underline">
              {link.label}
            </Link>
          ))}
        </nav>
        <p>For online sellers in Cambodia</p>
      </div>
    </footer>
  )
}
