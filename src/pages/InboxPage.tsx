import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import ChatPanel from '@/components/ChatPanel'
import ConversationList from '@/components/ConversationList'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import {
  getConversations,
  listenToConversations,
  markConversationRead,
  type ConversationChange,
  type ConversationSummary,
  type Message,
} from '@/lib/inbox'
import { getMyShops, type Shop } from '@/lib/shop'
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
  const [shops, setShops] = useState<Shop[] | null>(null)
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

  // Uses the first shop for now.
  const shop = shops?.[0] ?? null

  useEffect(() => {
    getMyShops()
      .then(setShops)
      .catch((err) => setError(errorText(err, 'Could not load your shop.')))
  }, [])

  // Live chat list. Each time the connection starts (or comes back after the
  // phone sleeps), load the full list so nothing is missed.
  useEffect(() => {
    if (!shop) return
    const shopId = shop.id

    function loadAll() {
      getConversations(shopId)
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

    return listenToConversations(shopId, { onChange: applyChange, onConnected: loadAll })
  }, [shop])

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
        lastMessageText: message.text,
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

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center text-red-600">{error}</div>
    )
  }

  if (shops === null) {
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
        <div className="flex min-w-0 items-baseline gap-3">
          <h1 className="text-xl font-bold text-blue-600">MuyChat</h1>
          <span className="truncate font-medium text-slate-700">{shop.name}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-500 sm:inline">{session?.user.email}</span>
          <Button variant="outline" nativeButton={false} render={<Link to="/channels" />}>
            Channels
          </Button>
          <Button variant="outline" onClick={handleLogout}>
            Log out
          </Button>
        </div>
      </header>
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
