import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ArrowLeft, Ban, Check, CheckCheck, FileText, Paperclip, Pencil, Send, X } from 'lucide-react'
import ChannelBadge from '@/components/ChannelBadge'
import CustomerAvatar from '@/components/CustomerAvatar'
import MessageAttachment from '@/components/MessageAttachment'
import MessageMenu from '@/components/MessageMenu'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  CHANNEL_INFO,
  editMessage,
  formatMessageTime,
  getMessages,
  listenToMessages,
  mergeMessages,
  removeMessage,
  seenUntil,
  sendFile,
  sendMessage,
  type ConversationSummary,
  type Message,
} from '@/lib/inbox'
import { formatFileSize, MAX_FILE_SIZE } from '@/lib/files'
import { cn } from '@/lib/utils'

type Props = {
  conversation: ConversationSummary
  myUserId: string | undefined
  canChangeAll: boolean // owner/admin: may edit/remove other staff's messages too
  onBack: () => void
  onSent: (message: Message) => void
}

// Render with key={conversation.id} so state resets when another chat opens.
export default function ChatPanel({ conversation, myUserId, canChangeAll, onBack, onSent }: Props) {
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  // Editing a sent message uses the same text box; `draft` keeps what you were typing.
  const [editing, setEditing] = useState<{ message: Message; draft: string } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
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

  // Scroll to the newest message (not when an older one is edited or removed).
  const newestId = messages?.at(-1)?.id
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [newestId])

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
  // A caption may be empty; a text message may not.
  const isCaption = editing ? editing.message.kind !== 'text' : file !== null
  const tooLong = isCaption && trimmed.length > maxCaption
  const canSend = (isCaption || trimmed !== '') && !tooLong && !sending

  const seenAt = seenUntil(conversation.customerSeenAt, messages ?? [])
  const isSeen = (m: Message) => Date.parse(m.createdAt) <= seenAt
  const lastSent = messages?.findLast((m) => m.from === 'shop' && !m.removed)

  function startEdit(message: Message) {
    setEditing({ message, draft: editing?.draft ?? text })
    setText(message.text ?? '')
    setSendError(null)
    // After the menu has closed and given the focus back.
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  function stopEdit() {
    setText(editing?.draft ?? '')
    setEditing(null)
    setSendError(null)
  }

  async function handleRemove(message: Message, forEveryone: boolean) {
    setSendError(null)
    try {
      const removed = await removeMessage(message.id, forEveryone)
      setMessages((list) => mergeMessages(list ?? [], [removed]))
      if (editing?.message.id === message.id) stopEdit()
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Could not remove the message.')
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSend) return
    setSending(true)
    setSendError(null)
    try {
      if (editing) {
        const edited = await editMessage(editing.message.id, trimmed)
        setMessages((list) => mergeMessages(list ?? [], [edited]))
        stopEdit()
        return
      }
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
      <div className="flex items-center gap-3 border-b bg-card px-4 py-3">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label="Back to chats">
          <ArrowLeft />
        </Button>
        <CustomerAvatar conversation={conversation} />
        <div className="min-w-0">
          <div className="truncate font-heading text-2xl leading-tight font-bold">{conversation.customerName}</div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ChannelBadge channel={conversation.channel} />
            via {CHANNEL_INFO[conversation.channel].label}
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {loadError && <p className="text-center text-sm text-destructive">{loadError}</p>}
        {!loadError && messages === null && <p className="text-center text-sm text-muted-foreground">Loading…</p>}
        {messages?.map((m) => (
          <div key={m.id}>
            <div className={cn('group flex gap-1', m.from === 'shop' ? 'justify-end' : 'justify-start')}>
              {m.from === 'shop' && !m.removed && (canChangeAll || m.senderUserId === myUserId) && (
                <MessageMenu
                  message={m}
                  channel={conversation.channel}
                  onEdit={() => startEdit(m)}
                  onRemove={(forEveryone) => handleRemove(m, forEveryone)}
                />
              )}
              {m.removed ? (
                <p className="flex max-w-[75%] items-center gap-1.5 border border-dashed px-3 py-2 text-sm text-muted-foreground">
                  <Ban className="size-4 shrink-0" />
                  {m.removed === 'everyone' ? 'Message removed' : 'Removed from MuyChat. The customer can still see it.'}
                </p>
              ) : (
                <div
                  className={cn(
                    'max-w-[75%] px-3 py-2 text-sm',
                    m.from === 'shop' ? 'bg-bubble text-white' : 'bg-card text-foreground ring-1 ring-border',
                  )}
                >
                  {m.kind !== 'text' && (
                    <MessageAttachment
                      message={m}
                      mine={m.from === 'shop'}
                      channelLabel={CHANNEL_INFO[conversation.channel].label}
                    />
                  )}
                  {/* A sticker's text is its emoji: not shown. */}
                  {m.text && m.kind !== 'sticker' && (
                    <p className={cn('whitespace-pre-wrap break-words', m.kind !== 'text' && 'mt-1')}>{m.text}</p>
                  )}
                  <p
                    className={cn(
                      'mt-1 flex items-center justify-end gap-1 text-[10px]',
                      m.from === 'shop' ? 'text-white/75' : 'text-muted-foreground',
                    )}
                  >
                    {m.sentOutside && `Sent from ${CHANNEL_INFO[conversation.channel].label} · `}
                    {m.edited && 'edited '}
                    {formatMessageTime(m.createdAt)}
                    {m.from === 'shop' &&
                      (isSeen(m) ? (
                        <CheckCheck role="img" aria-label="Seen" className="size-3.5 text-secondary" />
                      ) : (
                        <Check role="img" aria-label="Sent" className="size-3.5" />
                      ))}
                  </p>
                </div>
              )}
            </div>
            {/* In words, under our newest message (like Messenger). */}
            {m.id === lastSent?.id && (
              <p className="mt-0.5 text-right text-xs text-muted-foreground">{isSeen(m) ? 'Seen' : 'Sent'}</p>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {sendError && <p className="border-t bg-card px-3 pt-2 text-sm text-destructive">{sendError}</p>}
      {editing && (
        <div className="flex items-center gap-2 border-t bg-card px-3 pt-3 text-sm">
          <Pencil className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">
            Editing{editing.message.text ? `: ${editing.message.text}` : ' caption'}
          </span>
          <Button type="button" variant="ghost" size="icon-sm" onClick={stopEdit} disabled={sending} aria-label="Cancel editing">
            <X />
          </Button>
        </div>
      )}
      {file && !editing && (
        <div className="flex items-center gap-2 border-t bg-card px-3 pt-3">
          <FileText className="size-5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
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
        <p className="bg-card px-3 pt-2 text-sm text-destructive">
          A caption can be at most {maxCaption} characters.
        </p>
      )}
      <form onSubmit={handleSubmit} className={cn('flex gap-2 bg-card p-3', !file && !editing && 'border-t')}>
        <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChosen} />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending || editing !== null}
          aria-label="Attach a photo or file"
        >
          <Paperclip />
        </Button>
        <Input
          ref={inputRef}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && editing && !sending) stopEdit()
          }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={isCaption ? 'Add a caption…' : 'Type a message…'}
          maxLength={maxText}
        />
        <Button type="submit" disabled={!canSend}>
          {editing ? <Check /> : <Send />}
          {editing ? (sending ? 'Saving…' : 'Save') : sending ? 'Sending…' : 'Send'}
        </Button>
      </form>
    </div>
  )
}
