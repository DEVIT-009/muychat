import ChannelBadge from '@/components/ChannelBadge'
import { formatChatTime, type ConversationSummary } from '@/lib/inbox'
import { cn } from '@/lib/utils'

type Props = {
  conversations: ConversationSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export default function ConversationList({ conversations, selectedId, onSelect }: Props) {
  if (conversations.length === 0) {
    return <p className="p-6 text-center text-sm text-slate-500">No chats yet.</p>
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
                'flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50',
                isSelected && 'bg-blue-50 hover:bg-blue-50',
              )}
            >
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-200 font-semibold text-slate-600">
                {c.customerName.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <ChannelBadge channel={c.channel} />
                  <span className="truncate font-medium text-slate-900">{c.customerName}</span>
                  <span className="ml-auto shrink-0 text-xs text-slate-400">{formatChatTime(c.lastMessageAt)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <p className={cn('truncate text-sm', c.unread > 0 ? 'font-medium text-slate-800' : 'text-slate-500')}>
                    {c.lastMessageSender === 'shop' && 'You: '}
                    {c.lastMessageText}
                  </p>
                  {c.unread > 0 && (
                    <span className="ml-auto flex size-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                      {c.unread}
                    </span>
                  )}
                </div>
              </div>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
