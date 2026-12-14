import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { acceptInvite, declineInvite, getMyInvites, type MyInvite } from '@/lib/team'
import { cn } from '@/lib/utils'

type Props = {
  onJoined?: (invite: MyInvite) => void
  className?: string
}

// Invites sent to my email. Shows nothing when there are none.
export default function MyInvites({ onJoined, className }: Props) {
  const [invites, setInvites] = useState<MyInvite[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [joined, setJoined] = useState<string | null>(null)

  useEffect(() => {
    getMyInvites()
      .then(setInvites)
      .catch((err) => console.error('Could not load invites', err))
  }, [])

  async function handle(invite: MyInvite, action: 'join' | 'decline') {
    setBusyId(invite.id)
    setError(null)
    try {
      if (action === 'join') await acceptInvite(invite.id)
      else await declineInvite(invite.id)
      setInvites((list) => list.filter((i) => i.id !== invite.id))
      if (action === 'join') {
        setJoined(invite.shopName)
        onJoined?.(invite)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setBusyId(null)
    }
  }

  if (invites.length === 0 && !joined && !error) return null

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {invites.map((invite) => (
        <div
          key={invite.id}
          className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm"
        >
          <p className="min-w-0 flex-1 text-slate-800">
            You're invited to join <span className="font-semibold">{invite.shopName}</span> as {invite.role}.
          </p>
          <div className="flex gap-2">
            <Button size="sm" disabled={busyId === invite.id} onClick={() => handle(invite, 'join')}>
              Join
            </Button>
            <Button size="sm" variant="ghost" disabled={busyId === invite.id} onClick={() => handle(invite, 'decline')}>
              Decline
            </Button>
          </div>
        </div>
      ))}
      {joined && <p className="text-sm text-green-700">✓ You joined {joined}.</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
