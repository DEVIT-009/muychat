import { siFacebook, siInstagram, siTelegram, type SimpleIcon } from 'simple-icons'
import { cn } from '@/lib/utils'
import { CHANNEL_INFO, type Channel } from '@/lib/inbox'

// Brand logos from simple-icons (CC0), drawn in each brand's color.
const ICONS: Record<Channel, SimpleIcon> = {
  telegram: siTelegram,
  facebook: siFacebook,
  instagram: siInstagram,
}

// Small logo showing where a chat comes from (Telegram / Facebook / Instagram).
export default function ChannelBadge({ channel, className }: { channel: Channel; className?: string }) {
  const icon = ICONS[channel]
  const label = CHANNEL_INFO[channel].label
  return (
    <svg
      role="img"
      viewBox="0 0 24 24"
      fill={`#${icon.hex}`}
      aria-label={label}
      className={cn('size-4 shrink-0', className)}
    >
      <title>{label}</title>
      <path d={icon.path} />
    </svg>
  )
}
