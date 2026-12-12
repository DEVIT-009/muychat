import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import { supabase } from '@/lib/supabase'

export default function InboxPage() {
  const navigate = useNavigate()
  const { session } = useAuth()

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      <header className="flex items-center justify-between border-b bg-white px-6 py-3">
        <h1 className="text-xl font-bold text-blue-600">MuyChat</h1>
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
