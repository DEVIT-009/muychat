import { cn } from '@/lib/utils'

// Big Khmer number one (muy) from the logo, only decoration. The parent needs
// `brand-bar relative overflow-hidden`; pass the size and place with className.
export default function LogoBackdrop({ className }: { className?: string }) {
  return (
    <svg viewBox="28 16 64 74" fill="none" aria-hidden="true" className={cn('absolute stroke-card', className)}>
      <path
        d="M59 44C59 52 54 55 48 55C39 55 34 49 34 42C34 30 45 22 60 22C76 22 86 32 86 47V58C86 74 76 84 60 84C47 84 38 79 35 71"
        strokeWidth="10.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
