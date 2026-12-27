import { useRef } from 'react'
import { Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type Props = {
  value: string
  onChange: (value: string) => void
  className?: string
}

// Search box in the Inbox header (navy bar). Esc or X clears it.
export default function ChatSearch({ value, onChange, className }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div role="search" className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onChange('')}
        placeholder="Search customer or channel"
        aria-label="Search chats by customer or channel"
        autoComplete="off"
        className="border-border bg-card px-9 text-ellipsis"
      />
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute top-1 right-1"
          aria-label="Clear search"
          onClick={() => {
            onChange('')
            inputRef.current?.focus()
          }}
        >
          <X />
        </Button>
      )}
    </div>
  )
}
