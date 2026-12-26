import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ArrowLeft, FileText, Paperclip, Send, X } from 'lucide-react'
import ChannelBadge from '@/components/ChannelBadge'
import MessageAttachment from '@/components/MessageAttachment'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  CHANNEL_INFO,
  formatMessageTime,
  getMessages,
  listenToMessages,
  mergeMessages,
  sendFile,
  sendMessage,
  type ConversationSummary,
  type Message,
} from '@/lib/inbox'
import { formatFileSize, MAX_FILE_SIZE } from '@/lib/files'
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
  const [file, setFile] = useState<File | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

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

  function handleFileChosen(e: ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0] ?? null
    e.target.value = '' // so choosing the same file again still works
    if (!chosen) return
    if (chosen.size > MAX_FILE_SIZE) {
      setSendError('The file is too big (max 20 MB).')
      return
    }
    setSendError(null)
    setFile(chosen)
  }

  const { maxText, maxCaption } = CHANNEL_INFO[conversation.channel]
  const trimmed = text.trim()
  const tooLong = file !== null && trimmed.length > maxCaption
  const canSend = (file !== null || trimmed !== '') && !tooLong && !sending

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSend) return
    setSending(true)
    setSendError(null)
    try {
      const message = file ? await sendFile(conversation.id, file, trimmed) : await sendMessage(conversation.id, trimmed)
      setMessages((list) => mergeMessages(list ?? [], [message]))
      setText('')
      setFile(null)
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
              {m.kind !== 'text' && <MessageAttachment message={m} mine={m.from === 'shop'} />}
              {/* A sticker's text is its emoji: not shown. */}
              {m.text && m.kind !== 'sticker' && (
                <p className={cn('whitespace-pre-wrap break-words', m.kind !== 'text' && 'mt-1')}>{m.text}</p>
              )}
              <p className={cn('mt-1 text-right text-[10px]', m.from === 'shop' ? 'text-blue-100' : 'text-slate-400')}>
                {m.sentOutside && `Sent from ${CHANNEL_INFO[conversation.channel].label} · `}
                {formatMessageTime(m.createdAt)}
              </p>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {sendError && <p className="border-t bg-white px-3 pt-2 text-sm text-red-600">{sendError}</p>}
      {file && (
        <div className="flex items-center gap-2 border-t bg-white px-3 pt-3">
          <FileText className="size-5 shrink-0 text-slate-500" />
          <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
          <span className="shrink-0 text-xs text-slate-500">{formatFileSize(file.size)}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setFile(null)}
            disabled={sending}
            aria-label="Remove file"
          >
            <X />
          </Button>
        </div>
      )}
      {tooLong && (
        <p className="bg-white px-3 pt-2 text-sm text-red-600">
          A caption can be at most {maxCaption} characters.
        </p>
      )}
      <form onSubmit={handleSubmit} className={cn('flex gap-2 bg-white p-3', !file && 'border-t')}>
        <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChosen} />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending}
          aria-label="Attach a photo or file"
        >
          <Paperclip />
        </Button>
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={file ? 'Add a caption…' : 'Type a message…'}
          maxLength={maxText}
        />
        <Button type="submit" disabled={!canSend}>
          <Send /> {sending ? 'Sending…' : 'Send'}
        </Button>
      </form>
    </div>
  )
}
