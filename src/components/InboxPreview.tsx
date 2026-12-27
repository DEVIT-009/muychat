import ChannelBadge from '@/components/ChannelBadge'
import type { Channel } from '@/lib/inbox'
import { cn } from '@/lib/utils'

// Example chats, only for show (not from the database).
const CHATS: { name: string; channel: Channel; text: string; time: string; unread?: number }[] = [
  { name: 'Sophea Chan', channel: 'facebook', text: 'You: Yes, we have it. Where should we send it?', time: '10:42' },
  { name: 'Dara Kim', channel: 'telegram', text: 'When will my order arrive?', time: '10:35', unread: 2 },
  { name: 'Bopha Ly', channel: 'telegram', text: '📷 Photo', time: '10:18', unread: 1 },
  { name: 'Vuthy Sok', channel: 'facebook', text: 'You: Yes, we deliver to Siem Reap', time: '09:57' },
]

// Still picture of the MuyChat inbox for the home page.
export default function InboxPreview({ className }: { className?: string }) {
  return (
    <div
      role="img"
      aria-label="Example MuyChat inbox with Messenger and Telegram chats in one list and a reply to a customer"
      className={cn('bg-card text-foreground select-none', className)}
    >
      <div aria-hidden="true">
        <ul className="divide-y">
          {CHATS.map((c, i) => (
            <li key={c.name} className={cn('flex items-center gap-3 px-4 py-3 sm:px-5', i === 0 && 'bg-accent')}>
              <ChannelBadge channel={c.channel} className="size-6" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-heading text-lg leading-tight font-bold">{c.name}</p>
                <p className={cn('truncate text-sm', c.unread ? 'font-medium' : 'text-muted-foreground')}>{c.text}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-xs text-muted-foreground">{c.time}</span>
                {c.unread && (
                  <span className="flex h-5 min-w-5 items-center justify-center bg-secondary px-1 text-xs font-semibold text-secondary-foreground">
                    {c.unread}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-2 border-t bg-background p-4 text-sm sm:p-5">
          <p className="max-w-[80%] self-start bg-card px-3 py-2 ring-1 ring-border">Hi! I like the blue dress.</p>
          <p className="max-w-[80%] self-start bg-card px-3 py-2 ring-1 ring-border">Do you have this in size M?</p>
          <p className="max-w-[80%] self-end bg-bubble px-3 py-2 text-white">Yes, we have it. Where should we send it?</p>
        </div>
      </div>
    </div>
  )
}
