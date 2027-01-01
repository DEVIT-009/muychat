import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import ChannelFilter from '@/components/ChannelFilter'
import ChatPanel from '@/components/ChatPanel'
import ChatSearch from '@/components/ChatSearch'
import ConversationList from '@/components/ConversationList'
import Logo from '@/components/Logo'
import MyInvites from '@/components/MyInvites'
import SettingsMenu from '@/components/SettingsMenu'
import ShopSwitcher from '@/components/ShopSwitcher'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import { useChatListSize } from '@/lib/chat-list-size'
import { useCurrentShop } from '@/lib/current-shop'
import {
  CHANNEL_INFO,
  filterByChannel,
  getConversations,
  listenToConversations,
  markConversationRead,
  messagePreview,
  searchConversations,
  type ChannelFilterValue,
  type ConversationChange,
  type ConversationSummary,
  type Message,
} from '@/lib/inbox'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

function errorText(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback
}

// Newest chat first; chats with no messages last.
function sortByLastMessage(list: ConversationSummary[]) {
  return [...list].sort((a, b) => (Date.parse(b.lastMessageAt ?? '') || 0) - (Date.parse(a.lastMessageAt ?? '') || 0))
}

export default function InboxPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const { shops, shop, switchShop, reload: reloadShops, error: shopError } = useCurrentShop()
  const [error, setError] = useState<string | null>(null)
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null)
  const [search, setSearch] = useState('')
  const [channelFilter, setChannelFilter] = useState<ChannelFilterValue>('all')
  const { minimized, toggle: toggleMinimized } = useChatListSize()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // The live listener reads the open chat from here (so it doesn't restart on every click).
  const selectedIdRef = useRef<string | null>(null)
  const conversationsRef = useRef<ConversationSummary[] | null>(null)
  useEffect(() => {
    selectedIdRef.current = selectedId
    conversationsRef.current = conversations
  }, [selectedId, conversations])

  const shopId = shop?.plan ? shop.id : undefined

  // Live chat list. Each time the connection starts (or comes back after the
  // phone sleeps), load the full list so nothing is missed.
  useEffect(() => {
    if (!shopId) return
    const id = shopId

    function loadAll() {
      getConversations(id)
        .then(setConversations)
        .catch((err) => setError(errorText(err, 'Could not load your chats.')))
    }

    function applyChange(change: ConversationChange) {
      // A customer wrote in the chat that is open right now → it's already read.
      if (change.id === selectedIdRef.current && change.unread > 0) {
        change = { ...change, unread: 0 }
        markConversationRead(change.id).catch((err) => console.error('Could not mark chat as read', err))
      }

      // A brand-new chat needs the customer's name and channel: reload the list.
      if (!conversationsRef.current?.some((c) => c.id === change.id)) {
        loadAll()
        return
      }
      setConversations((list) =>
        list ? sortByLastMessage(list.map((c) => (c.id === change.id ? { ...c, ...change } : c))) : list,
      )
    }

    return listenToConversations(id, { onChange: applyChange, onConnected: loadAll })
  }, [shopId])

  // Another shop: close the open chat and show "Loading chats…" until its list arrives.
  function handleSwitchShop(id: string) {
    if (id === shopId) return
    setSelectedId(null)
    setConversations(null)
    setSearch('')
    setChannelFilter('all')
    switchShop(id)
  }

  // Joined a shop from the invite banner: open it right away.
  async function handleJoined(joinedShopId: string) {
    await reloadShops()
    handleSwitchShop(joinedShopId)
  }

  function handleSelect(id: string) {
    setSelectedId(id)
    const chat = conversations?.find((c) => c.id === id)
    if (chat && chat.unread > 0) {
      // Show it as read right away, then save it.
      setConversations((list) => list?.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) ?? null)
      markConversationRead(id).catch((err) => console.error('Could not mark chat as read', err))
    }
  }

  // After a reply is saved: update the list row and move the chat to the top.
  function handleSent(conversationId: string, message: Message) {
    setConversations((list) => {
      if (!list) return list
      const chat = list.find((c) => c.id === conversationId)
      if (!chat) return list
      const updated: ConversationSummary = {
        ...chat,
        unread: 0,
        lastMessageText: messagePreview(message),
        lastMessageSender: message.from,
        lastMessageAt: message.createdAt,
      }
      return sortByLastMessage(list.map((c) => (c.id === conversationId ? updated : c)))
    })
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  if (error || shopError) {
    return (
      <div className="flex min-h-screen items-center justify-center text-destructive">{error ?? shopError}</div>
    )
  }

  if (shop === undefined || shops === null) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">Loading…</div>
    )
  }

  // No shop yet → create one first.
  if (!shop) {
    return <Navigate to="/create-shop" replace />
  }
  // Switched to a shop whose owner has no plan.
  if (!shop.plan) {
    return <Navigate to="/plans" replace />
  }

  const selected = conversations?.find((c) => c.id === selectedId) ?? null
  const found = searchConversations(filterByChannel(conversations ?? [], channelFilter), search)
  const channelLabel = channelFilter === 'all' ? '' : `${CHANNEL_INFO[channelFilter].label} `
  const noteClass = cn('text-center text-sm break-words text-muted-foreground', minimized ? 'px-1 py-4' : 'p-6')

  return (
    <div className="flex h-dvh flex-col bg-background">
      {/* Logo | search | shop + settings. On phones the search gets its own row. */}
      <header className="brand-bar grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-4 md:px-6 lg:grid-cols-[1fr_minmax(0,28rem)_1fr]">
        <h1 aria-label="MuyChat" className="justify-self-start">
          <Logo light compact />
        </h1>
        {/* On phones an open chat fills the screen, so the search is hidden then. */}
        <ChatSearch
          value={search}
          onChange={setSearch}
          className={cn('order-last col-span-2 sm:order-none sm:col-span-1', selected && 'hidden md:block')}
        />
        <div className="flex min-w-0 items-center justify-end gap-2 sm:col-start-3">
          <ShopSwitcher shops={shops} current={shop} onSwitch={handleSwitchShop} />
          <SettingsMenu email={session?.user.email} onLogout={handleLogout} />
        </div>
      </header>
      <MyInvites className="border-b bg-card px-4 py-2 md:px-6" onJoined={(invite) => handleJoined(invite.shopId)} />
      <main className="flex min-h-0 flex-1">
        {/* Chat list: always on desktop; on phones only when no chat is open. */}
        <aside
          className={cn(
            'w-full shrink-0 flex-col border-r bg-card md:flex',
            minimized ? 'md:w-20' : 'md:w-80 lg:w-96',
            selected ? 'hidden' : 'flex',
          )}
        >
          {/* Filters + minimize button (no minimize on phones: the list fills the screen). */}
          <div className={cn('flex shrink-0 items-center gap-1 border-b px-3 py-2', minimized && 'flex-col-reverse')}>
            <ChannelFilter value={channelFilter} onChange={setChannelFilter} minimized={minimized} />
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleMinimized}
              aria-label={minimized ? 'Expand chat list' : 'Minimize chat list'}
              aria-expanded={!minimized}
              className="hidden md:inline-flex"
            >
              {minimized ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {conversations === null ? (
              <p className={noteClass}>{minimized ? 'Loading…' : 'Loading chats…'}</p>
            ) : conversations.length > 0 && found.length === 0 ? (
              <p className={noteClass}>
                {minimized
                  ? 'No chats'
                  : search.trim()
                    ? `No ${channelLabel}chats found for “${search.trim()}”.`
                    : `No ${channelLabel}chats yet.`}
              </p>
            ) : (
              <ConversationList conversations={found} selectedId={selectedId} onSelect={handleSelect} minimized={minimized} />
            )}
          </div>
        </aside>

        {/* Chat panel: on phones only when a chat is open. */}
        <section className={`min-w-0 flex-1 md:block ${selected ? 'block' : 'hidden'}`}>
          {selected ? (
            <ChatPanel
              key={selected.id}
              conversation={selected}
              myUserId={session?.user.id}
              canChangeAll={shop.role !== 'staff'}
              onBack={() => setSelectedId(null)}
              onSent={(message) => handleSent(selected.id, message)}
            />
          ) : (
            <div className="flex h-full items-center justify-center p-6 text-center font-heading text-3xl font-bold text-foreground">
              Pick a chat on the left to start.
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
