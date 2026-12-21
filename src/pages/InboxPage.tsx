import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import ChatPanel from '@/components/ChatPanel'
import ConversationList from '@/components/ConversationList'
import MyInvites from '@/components/MyInvites'
import ShopSwitcher from '@/components/ShopSwitcher'
import { Radio, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import { useCurrentShop } from '@/lib/current-shop'
import {
  getConversations,
  listenToConversations,
  markConversationRead,
  messagePreview,
  type ConversationChange,
  type ConversationSummary,
  type Message,
} from '@/lib/inbox'
import { supabase } from '@/lib/supabase'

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
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // The live listener reads the open chat from here (so it doesn't restart on every click).
  const selectedIdRef = useRef<string | null>(null)
  const conversationsRef = useRef<ConversationSummary[] | null>(null)
  useEffect(() => {
    selectedIdRef.current = selectedId
    conversationsRef.current = conversations
  }, [selectedId, conversations])

  const shopId = shop?.id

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
      <div className="flex min-h-screen items-center justify-center text-red-600">{error ?? shopError}</div>
    )
  }

  if (shop === undefined || shops === null) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-500">Loading…</div>
    )
  }

  // No shop yet → create one first.
  if (!shop) {
    return <Navigate to="/create-shop" replace />
  }

  const selected = conversations?.find((c) => c.id === selectedId) ?? null

  return (
    <div className="flex h-dvh flex-col bg-slate-100">
      <header className="flex items-center justify-between gap-3 border-b bg-white px-4 py-3 md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="hidden text-xl font-bold text-blue-600 sm:block">MuyChat</h1>
          <ShopSwitcher shops={shops} current={shop} onSwitch={handleSwitchShop} />
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-500 sm:inline">{session?.user.email}</span>
          {/* Icon only on phones, icon + word on bigger screens. */}
          <Button variant="outline" nativeButton={false} render={<Link to="/team" />} aria-label="Team">
            <Users /> <span className="hidden sm:inline">Team</span>
          </Button>
          <Button variant="outline" nativeButton={false} render={<Link to="/channels" />} aria-label="Channels">
            <Radio /> <span className="hidden sm:inline">Channels</span>
          </Button>
          <Button variant="outline" onClick={handleLogout}>
            Log out
          </Button>
        </div>
      </header>
      <MyInvites className="border-b bg-white px-4 py-2 md:px-6" onJoined={(invite) => handleJoined(invite.shopId)} />
      <main className="flex min-h-0 flex-1">
        {/* Chat list: always on desktop; on phones only when no chat is open. */}
        <aside
          className={`w-full overflow-y-auto border-r bg-white md:block md:w-80 lg:w-96 ${selected ? 'hidden' : 'block'}`}
        >
          {conversations === null ? (
            <p className="p-6 text-center text-sm text-slate-500">Loading chats…</p>
          ) : (
            <ConversationList conversations={conversations} selectedId={selectedId} onSelect={handleSelect} />
          )}
        </aside>

        {/* Chat panel: on phones only when a chat is open. */}
        <section className={`min-w-0 flex-1 md:block ${selected ? 'block' : 'hidden'}`}>
          {selected ? (
            <ChatPanel
              key={selected.id}
              conversation={selected}
              onBack={() => setSelectedId(null)}
              onSent={(message) => handleSent(selected.id, message)}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-slate-500">
              Pick a chat on the left to start.
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
