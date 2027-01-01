import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import AccountMenu from '@/components/AccountMenu'
import Logo from '@/components/Logo'
import LogoBackdrop from '@/components/LogoBackdrop'
import MyInvites from '@/components/MyInvites'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { saveCurrentShopId, useCurrentShop } from '@/lib/current-shop'
import { createShop } from '@/lib/shop'

export default function CreateShopPage() {
  const navigate = useNavigate()
  const { userId, shops, shop: currentShop } = useCurrentShop()
  const hasShops = (shops?.length ?? 0) > 0

  // Open this shop when the Inbox loads.
  function openShop(shopId: string) {
    if (userId) saveCurrentShopId(userId, shopId)
    navigate('/inbox', { replace: true })
  }
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const trimmed = name.trim()
    if (!trimmed) {
      setError('Please enter a shop name.')
      return
    }

    setSubmitting(true)
    try {
      const shop = await createShop(trimmed)
      openShop(shop.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the shop.')
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center gap-4 px-4 py-24">
      {/* Same navy background with the logo as the login page. */}
      <div className="brand-bar absolute inset-0 overflow-hidden">
        <LogoBackdrop className="-top-[8%] -right-[45%] h-[85%] md:-right-[8%] md:h-[115%]" />
        <Link to="/" className="absolute top-6 left-6 md:top-10 md:left-10">
          <Logo light className="h-10 md:h-12" />
        </Link>
        <div className="absolute top-7 right-6 md:top-11 md:right-10">
          <AccountMenu shop={currentShop} />
        </div>
      </div>
      {/* Invited by a shop? Join it instead of creating one. */}
      <MyInvites className="relative w-full max-w-sm bg-card p-3" onJoined={(invite) => openShop(invite.shopId)} />
      <Card className="relative w-full max-w-sm [--card-spacing:--spacing(6)]">
        <CardHeader>
          <CardTitle className="text-5xl">Create your shop</CardTitle>
          <CardDescription>
            {hasShops
              ? 'Start another shop. You will be its owner; your other shops stay as they are.'
              : 'Give your shop a name. You can invite your staff later.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="shop-name">Shop name</Label>
              <Input
                id="shop-name"
                placeholder="e.g. Sokha Fashion"
                maxLength={100}
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create shop'}
            </Button>
            {hasShops ? (
              <Button type="button" variant="ghost" nativeButton={false} render={<Link to="/inbox" />}>
                Back to inbox
              </Button>
            ) : (
              <Button type="button" variant="ghost" nativeButton={false} render={<Link to="/" />}>
                Back
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
