import symbolLight from '@/assets/logo/symbol-light.svg'
import symbol from '@/assets/logo/symbol.svg'
import textLight from '@/assets/logo/text-light.svg'
import text from '@/assets/logo/text.svg'
import { cn } from '@/lib/utils'

type Props = {
  // For navy backgrounds (rose symbol, cream text).
  light?: boolean
  // Phones show only the symbol.
  compact?: boolean
  // Set the size with a height, e.g. "h-9".
  className?: string
}

// MuyChat logo: symbol (chat bubble with the Khmer number one, "muy") + text.
export default function Logo({ light, compact, className }: Props) {
  return (
    <span className={cn('flex h-9 items-center gap-2', className)}>
      <img src={light ? symbolLight : symbol} alt="" className="h-[92%] w-auto" />
      <img src={light ? textLight : text} alt="MuyChat" className={cn('h-full w-auto', compact && 'hidden sm:block')} />
    </span>
  )
}
