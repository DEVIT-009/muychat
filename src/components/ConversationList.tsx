import ChannelBadge from '@/components/ChannelBadge'
import CustomerAvatar from '@/components/CustomerAvatar'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { formatChatTime, type ConversationSummary } from '@/lib/inbox'
import { cn } from '@/lib/utils'

type Props = {
  conversations: ConversationSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
  minimized: boolean // only pictures; the name shows on hover
}

export default function ConversationList({ conversations, selectedId, onSelect, minimized }: Props) {
  if (conversations.length === 0) {
    return (
      <p className={cn('text-center text-sm text-muted-foreground', minimized ? 'px-1 py-4' : 'p-6')}>No chats yet.</p>
    )
  }

  if (minimized) {
    return (
      <TooltipProvider>
        <ul>
          {conversations.map((c) => (
            <li key={c.id}>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      onClick={() => onSelect(c.id)}
                      aria-label={c.unread > 0 ? `${c.customerName}, ${c.unread} unread` : c.customerName}
                      className={cn(
                        'flex w-full justify-center py-2.5 hover:bg-background',
                        c.id === selectedId && 'bg-accent hover:bg-accent',
                      )}
                    />
                  }
                >
                  <span className="relative">
                    <CustomerAvatar conversation={c} />
                    <span className="absolute -right-1.5 -bottom-1.5 bg-card p-0.5">
                      <ChannelBadge channel={c.channel} />
                    </span>
                    {c.unread > 0 && <UnreadCount count={c.unread} className="absolute -top-1.5 -right-1.5 bg-primary text-primary-foreground" />}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="right">{c.customerName}</TooltipContent>
              </Tooltip>
            </li>
          ))}
        </ul>
      </TooltipProvider>
    )
  }

  return (
    <ul className="divide-y">
      {conversations.map((c) => {
        const isSelected = c.id === selectedId
        return (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onSelect(c.id)}
              className={cn(
                'flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-background',
                isSelected && 'bg-accent hover:bg-accent',
              )}
            >
              <CustomerAvatar conversation={c} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <ChannelBadge channel={c.channel} />
                  <span className="truncate font-heading text-lg leading-tight font-bold text-foreground">{c.customerName}</span>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">{formatChatTime(c.lastMessageAt)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <p className={cn('truncate text-sm', c.unread > 0 ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                    {c.lastMessageSender === 'shop' && 'You: '}
                    {c.lastMessageText}
                  </p>
                  {c.unread > 0 && <UnreadCount count={c.unread} className="ml-auto" />}
                </div>
              </div>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function UnreadCount({ count, className }: { count: number; className?: string }) {
  return (
    <span
      className={cn(
        'flex h-5 min-w-5 shrink-0 items-center justify-center bg-secondary px-1 text-xs font-semibold text-secondary-foreground',
        className,
      )}
    >
      {count}
    </span>
  )
}
