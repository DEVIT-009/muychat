import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import { getMyShops, type Shop } from '@/lib/shop'
import { supabase } from '@/lib/supabase'

export default function InboxPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const [shops, setShops] = useState<Shop[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getMyShops()
      .then(setShops)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load your shop.'))
  }, [])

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
  if (shops.length === 0) {
    return <Navigate to="/create-shop" replace />
  }

  const shop = shops[0]

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      <header className="flex items-center justify-between border-b bg-white px-6 py-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-bold text-blue-600">MuyChat</h1>
          <span className="font-medium text-slate-700">{shop.name}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">{session?.user.email}</span>
          <Button variant="outline" onClick={handleLogout}>
            Log out
          </Button>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center">
        <p className="text-slate-500">Inbox — your conversations will appear here.</p>
      </main>
    </div>
  )
}
