import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Send } from 'lucide-react'
import ChannelBadge from '@/components/ChannelBadge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  CHANNEL_INFO,
  formatMessageTime,
  getMessages,
  listenToMessages,
  mergeMessages,
  sendMessage,
  type ConversationSummary,
  type Message,
} from '@/lib/inbox'
import { cn } from '@/lib/utils'

type Props = {
  conversation: ConversationSummary
  onBack: () => void
  onSent: (message: Message) => void
}

// Render with key={conversation.id} so state resets when another chat opens.
export default function ChatPanel({ conversation, onBack, onSent }: Props) {
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  // Listen for new messages live. Each time the connection starts (or comes
  // back after the phone sleeps), load the full list so nothing is missed.
  useEffect(() => {
    return listenToMessages(conversation.id, {
      onMessage: (message) => setMessages((list) => mergeMessages(list ?? [], [message])),
      onConnected: () => {
        getMessages(conversation.id)
          .then((loaded) => {
            setLoadError(null)
            setMessages((list) => mergeMessages(list ?? [], loaded))
          })
          .catch((err) => setLoadError(err instanceof Error ? err.message : 'Could not load messages.'))
      },
    })
  }, [conversation.id])

  // Scroll to the newest message.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed || sending) return
    setSending(true)
    setSendError(null)
    try {
      const message = await sendMessage(conversation.id, trimmed)
      setMessages((list) => mergeMessages(list ?? [], [message]))
      setText('')
      onSent(message)
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Could not send the message.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b bg-white px-4 py-3">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label="Back to chats">
          <ArrowLeft />
        </Button>
        <div className="flex size-9 items-center justify-center rounded-full bg-slate-200 font-semibold text-slate-600">
          {conversation.customerName.charAt(0)}
        </div>
        <div>
          <div className="font-medium text-slate-900">{conversation.customerName}</div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <ChannelBadge channel={conversation.channel} />
            via {CHANNEL_INFO[conversation.channel].label}
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {loadError && <p className="text-center text-sm text-red-600">{loadError}</p>}
        {!loadError && messages === null && <p className="text-center text-sm text-slate-500">Loading…</p>}
        {messages?.map((m) => (
          <div key={m.id} className={cn('flex', m.from === 'shop' ? 'justify-end' : 'justify-start')}>
            <div
              className={cn(
                'max-w-[75%] rounded-2xl px-3 py-2 text-sm',
                m.from === 'shop' ? 'bg-blue-600 text-white' : 'bg-white text-slate-800 shadow-sm',
              )}
            >
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
              <p className={cn('mt-1 text-right text-[10px]', m.from === 'shop' ? 'text-blue-100' : 'text-slate-400')}>
                {formatMessageTime(m.createdAt)}
              </p>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {sendError && <p className="border-t bg-white px-3 pt-2 text-sm text-red-600">{sendError}</p>}
      <form onSubmit={handleSubmit} className="flex gap-2 border-t bg-white p-3">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message…"
          maxLength={4096}
        />
        <Button type="submit" disabled={!text.trim() || sending}>
          <Send /> {sending ? 'Sending…' : 'Send'}
        </Button>
      </form>
    </div>
  )
}
