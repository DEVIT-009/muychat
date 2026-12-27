import { useLayoutEffect, useRef, useState } from 'react'
import { Ellipsis, ListFilter } from 'lucide-react'
import ChannelBadge from '@/components/ChannelBadge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { CHANNEL_INFO, type ChannelFilterValue } from '@/lib/inbox'
import { cn } from '@/lib/utils'

const FILTERS: ChannelFilterValue[] = ['all', 'telegram', 'facebook', 'instagram']
const GAP = 4 // px between buttons (gap-1)
const MORE_WIDTH = 32 // px, the "…" button (size-8)

const labelOf = (filter: ChannelFilterValue) => (filter === 'all' ? 'All' : CHANNEL_INFO[filter].label)

// Which filters fit in the row. The rest go into the "…" menu. The chosen one always stays visible.
function filtersThatFit(widths: number[], available: number, value: ChannelFilterValue) {
  for (let count = FILTERS.length; count > 0; count--) {
    const shown = FILTERS.slice(0, count)
    if (!shown.includes(value)) shown[count - 1] = value
    const buttons = shown.reduce((sum, filter) => sum + widths[FILTERS.indexOf(filter)] + GAP, -GAP)
    if (buttons + (count < FILTERS.length ? GAP + MORE_WIDTH : 0) <= available) return shown
  }
  return [value]
}

type Props = {
  value: ChannelFilterValue
  onChange: (value: ChannelFilterValue) => void
  minimized: boolean // only room for one button: every filter is in its menu
}

// Filter above the chat list: All, Telegram, Facebook, Instagram.
export default function ChannelFilter({ value, onChange, minimized }: Props) {
  if (minimized) {
    return (
      <FilterMenu filters={FILTERS} value={value} onChange={onChange} label={`Filter chats: ${labelOf(value)}`}>
        {value === 'all' ? <ListFilter /> : <ChannelBadge channel={value} />}
      </FilterMenu>
    )
  }
  return <FilterRow value={value} onChange={onChange} />
}

function FilterRow({ value, onChange }: Omit<Props, 'minimized'>) {
  const rowRef = useRef<HTMLDivElement>(null)
  const rulerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ available: number; widths: number[] } | null>(null)

  // Measure again when the list gets wider/narrower or the font finishes loading.
  useLayoutEffect(() => {
    const row = rowRef.current
    const ruler = rulerRef.current
    if (!row || !ruler) return
    const measure = () =>
      setSize({
        available: row.clientWidth,
        widths: [...ruler.children].map((el) => el.getBoundingClientRect().width),
      })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    observer.observe(ruler)
    return () => observer.disconnect()
  }, [])

  const shown = size ? filtersThatFit(size.widths, size.available, value) : FILTERS
  const hidden = FILTERS.filter((filter) => !shown.includes(filter))

  return (
    <div ref={rowRef} role="group" aria-label="Filter chats by channel" className="relative flex min-w-0 flex-1 gap-1 overflow-hidden">
      {/* Invisible copy of all buttons, only used to measure their widths. */}
      <div ref={rulerRef} aria-hidden className="invisible absolute top-0 left-0 flex w-max gap-1">
        {FILTERS.map((filter) => (
          <Button key={filter} variant="ghost" tabIndex={-1}>
            {labelOf(filter)}
          </Button>
        ))}
      </div>
      {shown.map((filter) => (
        <Button
          key={filter}
          variant="ghost"
          aria-pressed={filter === value}
          onClick={() => onChange(filter)}
          className={cn('focus-visible:ring-inset', filter === value && 'bg-secondary hover:bg-secondary')}
        >
          {labelOf(filter)}
        </Button>
      ))}
      {hidden.length > 0 && (
        <FilterMenu filters={hidden} value={value} onChange={onChange} label="More filters">
          <Ellipsis />
        </FilterMenu>
      )}
    </div>
  )
}

type MenuProps = Omit<Props, 'minimized'> & {
  filters: ChannelFilterValue[]
  label: string
  children: React.ReactNode
}

function FilterMenu({ filters, value, onChange, label, children }: MenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" aria-label={label} className="focus-visible:ring-inset" />}
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-44">
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {filters.map((filter) => (
            <DropdownMenuRadioItem key={filter} value={filter} closeOnClick className="gap-2 py-2">
              {filter === 'all' ? <ListFilter /> : <ChannelBadge channel={filter} />}
              {labelOf(filter)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
