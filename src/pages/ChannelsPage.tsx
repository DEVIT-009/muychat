import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import ChannelBadge from '@/components/ChannelBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/lib/auth-context'
import { connectTelegram, getChannels, type ShopChannel } from '@/lib/channels'
import { CHANNEL_INFO } from '@/lib/inbox'
import { getMyRole, getMyShops, type Shop, type ShopRole } from '@/lib/shop'

function errorText(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback
}

export default function ChannelsPage() {
  const { session } = useAuth()
  const [shop, setShop] = useState<Shop | null | undefined>(undefined) // undefined = loading
  const [role, setRole] = useState<ShopRole | null>(null)
  const [channels, setChannels] = useState<ShopChannel[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [token, setToken] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [connected, setConnected] = useState<string | null>(null)

  const userId = session?.user.id

  // Uses the first shop for now (same as the Inbox).
  useEffect(() => {
    if (!userId) return
    getMyShops()
      .then(async (shops) => {
        const first = shops[0] ?? null
        if (first) {
          const [myRole, list] = await Promise.all([getMyRole(first.id, userId), getChannels(first.id)])
          setRole(myRole)
          setChannels(list)
        }
        setShop(first)
      })
      .catch((err) => setError(errorText(err, 'Could not load channels.')))
  }, [userId])

  async function handleConnect(e: FormEvent) {
    e.preventDefault()
    if (!shop || !token.trim()) return
    setConnecting(true)
    setConnectError(null)
    setConnected(null)
    try {
      const channel = await connectTelegram(shop.id, token.trim())
      setToken('')
      setConnected(channel.name)
      setChannels(await getChannels(shop.id))
    } catch (err) {
      setConnectError(errorText(err, 'Could not connect the bot.'))
    } finally {
      setConnecting(false)
    }
  }

  if (error) {
    return <div className="flex min-h-screen items-center justify-center text-red-600">{error}</div>
  }
  if (shop === undefined) {
    return <div className="flex min-h-screen items-center justify-center text-slate-500">Loading…</div>
  }
  if (shop === null) {
    return <Navigate to="/create-shop" replace />
  }

  const canManage = role === 'owner' || role === 'admin'

  return (
    <div className="min-h-dvh bg-slate-100">
      <header className="flex items-center gap-3 border-b bg-white px-4 py-3 md:px-6">
        <Button variant="ghost" size="icon" nativeButton={false} render={<Link to="/inbox" />} aria-label="Back to inbox">
          <ArrowLeft />
        </Button>
        <h1 className="text-xl font-bold text-slate-900">Channels</h1>
        <span className="truncate text-slate-500">{shop.name}</span>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 md:p-6">
        <Card>
          <CardHeader>
            <CardTitle>Your channels</CardTitle>
            <CardDescription>Where customer messages come from.</CardDescription>
          </CardHeader>
          <CardContent>
            {channels === null || channels.length === 0 ? (
              <p className="text-sm text-slate-500">No channels yet.</p>
            ) : (
              <ul className="divide-y">
                {channels.map((ch) => (
                  <li key={ch.id} className="flex items-center gap-3 py-3">
                    <ChannelBadge channel={ch.type} className="size-6" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-900">{ch.name}</div>
                      <div className="text-xs text-slate-500">{CHANNEL_INFO[ch.type].label}</div>
                    </div>
                    {ch.connectedAt ? (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                        Connected
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                        Not connected
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {canManage ? (
          <Card>
            <CardHeader>
              <CardTitle>Connect a Telegram bot</CardTitle>
              <CardDescription>Customers message your bot; your team answers here.</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-slate-600">
                <li>
                  In Telegram, open <span className="font-medium">@BotFather</span> and send{' '}
                  <code className="rounded bg-slate-100 px-1">/newbot</code> (or use a bot you already have).
                </li>
                <li>Copy the token it gives you (looks like 123456789:AA…).</li>
                <li>Paste it below. Only the bot server keeps it; your staff can't see it.</li>
              </ol>
              <form onSubmit={handleConnect} className="flex flex-col gap-3">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="bot-token">Bot token</Label>
                  <Input
                    id="bot-token"
                    type="password"
                    autoComplete="off"
                    placeholder="123456789:AA…"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                  />
                </div>
                {connectError && <p className="text-sm text-red-600">{connectError}</p>}
                {connected && (
                  <p className="text-sm text-green-700">
                    ✓ {connected} is connected. Send it a message in Telegram to try it.
                  </p>
                )}
                <Button type="submit" disabled={!token.trim() || connecting}>
                  {connecting ? 'Connecting…' : 'Connect bot'}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : (
          <p className="text-center text-sm text-slate-500">Only the shop owner or an admin can connect channels.</p>
        )}
      </main>
    </div>
  )
}
