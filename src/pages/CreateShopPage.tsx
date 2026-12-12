import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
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
import { createShop } from '@/lib/shop'
import { supabase } from '@/lib/supabase'

export default function CreateShopPage() {
  const navigate = useNavigate()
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
      await createShop(trimmed)
      navigate('/inbox', { replace: true })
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
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl">Create your shop</CardTitle>
          <CardDescription>
            Give your shop a name. You can invite your staff later.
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
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create shop'}
            </Button>
            <Button type="button" variant="ghost" onClick={handleLogout}>
              Log out
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
