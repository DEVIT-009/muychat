import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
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
import { supabase } from '@/lib/supabase'

export default function CreateShopPage() {
  const navigate = useNavigate()
  const { userId, shops } = useCurrentShop()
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

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-primary p-4">
      {/* Invited by a shop? Join it instead of creating one. */}
      <MyInvites className="w-full max-w-sm bg-card p-3" onJoined={(invite) => openShop(invite.shopId)} />
      <Card className="w-full max-w-sm [--card-spacing:--spacing(6)]">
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
              <Button type="button" variant="ghost" onClick={handleLogout}>
                Log out
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
