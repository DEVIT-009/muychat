import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'

// The main button of the website: a chat bubble (like the logo) with a moving
// gradient. Special on purpose, so use it only for "Get Started" (styles:
// .get-started in index.css). All other buttons use ui/button.
export default function GetStartedButton({ to, className }: { to: string; className?: string }) {
  return (
    <Link to={to} className={cn('get-started font-heading text-2xl font-bold', className)}>
      Get Started
      <ArrowRight aria-hidden="true" className="get-started-arrow size-6" />
    </Link>
  )
}
