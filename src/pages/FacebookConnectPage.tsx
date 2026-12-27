import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import ChannelBadge from '@/components/ChannelBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  clearFacebookLogin,
  connectFacebookPage,
  getFacebookPages,
  readFacebookLogin,
  type FacebookPageChoice,
} from '@/lib/channels'
import { useCurrentShop } from '@/lib/current-shop'

function errorText(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback
}

type Start = { shopId: string; code: string; error: null } | { shopId: null; code: null; error: string }

// What Facebook sent back, checked against the login we started.
function readStart(params: URLSearchParams): Start {
  if (params.get('error')) {
    return { shopId: null, code: null, error: 'Facebook login was cancelled. Nothing was connected.' }
  }
  const login = readFacebookLogin(params.get('state'))
  const code = params.get('code')
  if (!login || !code) {
    return { shopId: null, code: null, error: 'This Facebook login link is out of date. Start again from Channels.' }
  }
  return { shopId: login.shopId, code, error: null }
}

// Facebook sends the person back here after "Continue with Facebook":
// /channels/facebook?code=…&state=…  (or ?error=… if they cancelled).
export default function FacebookConnectPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { shops, switchShop } = useCurrentShop()
  const [start] = useState(() => readStart(params))
  const shopId = start.shopId
  const [ticket, setTicket] = useState<string | null>(null)
  const [pages, setPages] = useState<FacebookPageChoice[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const error = start.error ?? loadError
  const [busyId, setBusyId] = useState<string | null>(null)
  const [connectError, setConnectError] = useState<string | null>(null)
  const started = useRef(false)

  // Runs once: the code from Facebook works only one time.
  useEffect(() => {
    if (started.current) return
    started.current = true

    clearFacebookLogin()
    // Remove the code from the address bar (it must not be reused or shared).
    window.history.replaceState(null, '', '/channels/facebook')

    if (!start.shopId) return
    getFacebookPages(start.shopId, start.code)
      .then((answer) => {
        setTicket(answer.ticket)
        setPages(answer.pages)
      })
      .catch((err) => setLoadError(errorText(err, 'Could not get your Facebook Pages.')))
  }, [start])

  async function handleConnect(page: FacebookPageChoice) {
    if (!shopId || !ticket) return
    setBusyId(page.id)
    setConnectError(null)
    try {
      await connectFacebookPage(shopId, ticket, page.id)
      switchShop(shopId) // the Channels page shows this shop
      navigate('/channels', { replace: true, state: { connected: page.name } })
    } catch (err) {
      setConnectError(errorText(err, 'Could not connect the Page.'))
      setBusyId(null)
    }
  }

  const shopName = shops?.find((s) => s.id === shopId)?.name

  return (
    <div className="min-h-dvh bg-background">
      <header className="brand-bar flex items-center gap-3 px-4 py-3 md:px-6">
        <Button
          variant="ghost"
          size="icon"
          nativeButton={false}
          render={<Link to="/channels" />}
          aria-label="Back to channels"
        >
          <ArrowLeft />
        </Button>
        <h1 className="shrink-0 font-heading text-3xl leading-none font-bold">Connect a Facebook Page</h1>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 md:p-6">
        <Card>
          <CardHeader>
            <CardTitle>Pick a Page</CardTitle>
            <CardDescription>
              {shopName ? `Its Messenger chats will come into ${shopName}.` : 'Its Messenger chats will come into your shop.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error ? (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm text-destructive">{error}</p>
                <Button variant="outline" nativeButton={false} render={<Link to="/channels" />}>
                  Back to Channels
                </Button>
              </div>
            ) : pages === null ? (
              <p className="text-sm text-muted-foreground">Getting your Pages from Facebook…</p>
            ) : pages.length === 0 ? (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm text-muted-foreground">
                  No Pages were shared with MuyChat. Go back, click “Continue with Facebook” again and tick your
                  Page when Facebook asks.
                </p>
                <Button variant="outline" nativeButton={false} render={<Link to="/channels" />}>
                  Back to Channels
                </Button>
              </div>
            ) : (
              <>
                <ul className="divide-y">
                  {pages.map((page) => (
                    <li key={page.id} className="flex items-center gap-3 py-3">
                      <ChannelBadge channel="facebook" className="size-6" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-heading text-lg leading-tight font-bold text-foreground">{page.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {page.status === 'connected_here'
                            ? 'Already connected to this shop (connect again to refresh it)'
                            : page.status === 'other_shop'
                              ? 'Connected to another shop'
                              : !page.canMessage
                                ? "You can't manage messages for this Page"
                                : 'Facebook Page'}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        disabled={busyId !== null || page.status === 'other_shop' || !page.canMessage}
                        onClick={() => handleConnect(page)}
                      >
                        {busyId === page.id ? 'Connecting…' : 'Connect'}
                      </Button>
                    </li>
                  ))}
                </ul>
                {connectError && <p className="mt-2 text-sm text-destructive">{connectError}</p>}
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
