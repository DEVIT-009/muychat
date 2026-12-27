import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import ChannelBadge from '@/components/ChannelBadge'
import ConfirmDialog from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCurrentShop } from '@/lib/current-shop'
import {
  connectTelegram,
  disconnectChannel,
  getChannels,
  startFacebookConnect,
  type ShopChannel,
} from '@/lib/channels'
import { CHANNEL_INFO } from '@/lib/inbox'

function errorText(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback
}

export default function ChannelsPage() {
  const { shop, error: shopError } = useCurrentShop()
  const role = shop?.role ?? null
  const shopId = shop?.id
  const [channels, setChannels] = useState<ShopChannel[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [token, setToken] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [connected, setConnected] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  // Channel waiting for "Disconnect" in the pop-up (kept while it fades out).
  const [toDisconnect, setToDisconnect] = useState<ShopChannel | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  // Facebook: set after coming back from FacebookConnectPage.
  const location = useLocation()
  const facebookConnected = (location.state as { connected?: string } | null)?.connected ?? null
  const [facebookStarting, setFacebookStarting] = useState(false)
  const [facebookError, setFacebookError] = useState<string | null>(null)

  // The shop picked in the Inbox.
  useEffect(() => {
    if (!shopId) return
    getChannels(shopId)
      .then(setChannels)
      .catch((err) => setError(errorText(err, 'Could not load channels.')))
  }, [shopId])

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

  async function handleFacebook() {
    if (!shop) return
    setFacebookStarting(true)
    setFacebookError(null)
    try {
      await startFacebookConnect(shop.id) // leaves the page on success
    } catch (err) {
      setFacebookError(errorText(err, 'Could not open Facebook.'))
      setFacebookStarting(false)
    }
  }

  async function handleDisconnect(channel: ShopChannel) {
    if (!shop) return
    setBusyId(channel.id)
    setListError(null)
    setConnected(null)
    try {
      await disconnectChannel(channel.id)
      setChannels(await getChannels(shop.id))
    } catch (err) {
      setListError(errorText(err, 'Could not disconnect the channel.'))
    } finally {
      setBusyId(null)
    }
  }

  if (error || shopError) {
    return <div className="flex min-h-screen items-center justify-center text-destructive">{error ?? shopError}</div>
  }
  if (shop === undefined) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Loading…</div>
  }
  if (shop === null) {
    return <Navigate to="/create-shop" replace />
  }

  const canManage = role === 'owner' || role === 'admin'

  return (
    <div className="min-h-dvh bg-background">
      <header className="brand-bar flex items-center gap-3 px-4 py-3 md:px-6">
        <Button variant="ghost" size="icon" nativeButton={false} render={<Link to="/inbox" />} aria-label="Back to inbox">
          <ArrowLeft />
        </Button>
        <h1 className="shrink-0 font-heading text-3xl leading-none font-bold">Channels</h1>
        <span className="truncate text-muted-foreground">{shop.name}</span>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 md:p-6">
        <Card>
          <CardHeader>
            <CardTitle>Your channels</CardTitle>
            <CardDescription>Where customer messages come from.</CardDescription>
          </CardHeader>
          <CardContent>
            {channels === null || channels.length === 0 ? (
              <p className="text-sm text-muted-foreground">No channels yet.</p>
            ) : (
              <ul className="divide-y">
                {channels.map((ch) => (
                  <li key={ch.id} className="flex items-center gap-3 py-3">
                    <ChannelBadge channel={ch.type} className="size-6" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-heading text-lg leading-tight font-bold text-foreground">{ch.name}</div>
                      <div className="text-xs text-muted-foreground">{CHANNEL_INFO[ch.type].label}</div>
                    </div>
                    {ch.connectedAt ? (
                      <>
                        <span className="bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                          Connected
                        </span>
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            disabled={busyId === ch.id}
                            onClick={() => {
                              setToDisconnect(ch)
                              setConfirmOpen(true)
                            }}
                          >
                            {busyId === ch.id ? 'Disconnecting…' : 'Disconnect'}
                          </Button>
                        )}
                      </>
                    ) : (
                      <span className="bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        Not connected
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {listError && <p className="mt-2 text-sm text-destructive">{listError}</p>}
          </CardContent>
        </Card>

        {canManage && (
          <Card>
            <CardHeader>
              <CardTitle>Connect a Facebook Page</CardTitle>
              <CardDescription>Messenger chats with your Page come into this inbox.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                <li>Log in with the Facebook account that manages your Page.</li>
                <li>When Facebook asks, tick your Page and allow everything MuyChat asks for.</li>
                <li>Back here, pick the Page to connect.</li>
              </ol>
              {facebookError && <p className="text-sm text-destructive">{facebookError}</p>}
              {facebookConnected && (
                <p className="text-sm text-green-700">
                  ✓ {facebookConnected} is connected. Send your Page a message on Messenger to try it.
                </p>
              )}
              <Button
                onClick={handleFacebook}
                disabled={facebookStarting}
                className="bg-[#1877F2] text-white hover:bg-[#1877F2]/90"
              >
                <ChannelBadge channel="facebook" className="fill-white" />
                {facebookStarting ? 'Opening Facebook…' : 'Continue with Facebook'}
              </Button>
            </CardContent>
          </Card>
        )}

        {canManage ? (
          <Card>
            <CardHeader>
              <CardTitle>Connect a Telegram bot</CardTitle>
              <CardDescription>Customers message your bot; your team answers here.</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                <li>
                  In Telegram, open <span className="font-medium">@BotFather</span> and send{' '}
                  <code className="bg-muted px-1">/newbot</code> (or use a bot you already have).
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
                {connectError && <p className="text-sm text-destructive">{connectError}</p>}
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
          <p className="text-center text-sm text-muted-foreground">Only the shop owner or an admin can connect channels.</p>
        )}
      </main>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={`Disconnect ${toDisconnect?.name ?? 'this channel'}?`}
        description="New messages stop coming in and your team can't reply. Old chats stay. You can connect it again later."
        confirmLabel="Disconnect"
        destructive
        onConfirm={() => (toDisconnect ? handleDisconnect(toDisconnect) : undefined)}
      />
    </div>
  )
}
