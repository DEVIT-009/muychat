import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import ConfirmDialog from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useCurrentShop } from '@/lib/current-shop'
import type { ShopRole } from '@/lib/shop'
import {
  cancelInvite,
  changeRole,
  transferOwnership,
  getMembers,
  getPendingInvites,
  inviteMember,
  removeMember,
  type PendingInvite,
  type TeamMember,
} from '@/lib/team'

function errorText(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback
}

const ROLE_STYLE: Record<ShopRole, string> = {
  owner: 'bg-primary text-primary-foreground',
  admin: 'bg-secondary text-secondary-foreground',
  staff: 'bg-muted text-muted-foreground',
}

const ROLE_LABEL: Record<ShopRole, string> = { owner: 'Owner', admin: 'Admin', staff: 'Staff' }
const ROLE_HINT: Record<ShopRole, string> = {
  owner: 'Hand over the shop',
  admin: 'Chats, team and channels',
  staff: 'Answers chats',
}

// Waiting for "Yes" in the pop-up.
type PendingConfirm = { kind: 'remove' | 'handover'; member: TeamMember }

function RoleTag({ role }: { role: ShopRole }) {
  return <span className={`px-2 py-0.5 text-xs font-medium capitalize ${ROLE_STYLE[role]}`}>{role}</span>
}

export default function TeamPage() {
  const { userId, shop, reload: reloadShops, error: shopError } = useCurrentShop()
  const myRole = shop?.role ?? null
  const shopId = shop?.id
  const [members, setMembers] = useState<TeamMember[]>([])
  const [invites, setInvites] = useState<PendingInvite[]>([])
  const [error, setError] = useState<string | null>(null)

  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'admin' | 'staff'>('staff')
  const [inviting, setInviting] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [invited, setInvited] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  // The pop-up keeps its text while it fades out, so `confirm` stays set after closing.
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  function ask(pending: PendingConfirm) {
    setConfirm(pending)
    setConfirmOpen(true)
  }

  const reload = useCallback(async (shopId: string) => {
    const [m, i] = await Promise.all([getMembers(shopId), getPendingInvites(shopId)])
    setMembers(m)
    setInvites(i)
  }, [])

  // The shop picked in the Inbox.
  useEffect(() => {
    if (!shopId) return
    Promise.all([getMembers(shopId), getPendingInvites(shopId)])
      .then(([m, i]) => {
        setMembers(m)
        setInvites(i)
      })
      .catch((err) => setError(errorText(err, 'Could not load your team.')))
  }, [shopId])

  async function handleInvite(e: FormEvent) {
    e.preventDefault()
    if (!shop || !email.trim()) return
    setInviting(true)
    setInviteError(null)
    setInvited(null)
    try {
      await inviteMember(shop.id, email.trim(), role)
      setInvited(email.trim().toLowerCase())
      setEmail('')
      await reload(shop.id)
    } catch (err) {
      setInviteError(errorText(err, 'Could not send the invite.'))
    } finally {
      setInviting(false)
    }
  }

  async function handleCancel(invite: PendingInvite) {
    if (!shop) return
    setActionError(null)
    try {
      await cancelInvite(invite.id)
      await reload(shop.id)
    } catch (err) {
      setActionError(errorText(err, 'Could not cancel the invite.'))
    }
  }

  async function handleRemove(member: TeamMember) {
    if (!shop) return
    setActionError(null)
    try {
      await removeMember(shop.id, member.userId)
      await reload(shop.id)
    } catch (err) {
      setActionError(errorText(err, 'Could not remove this person.'))
    }
  }

  // Picking "Owner" asks first (pop-up); admin ↔ staff changes right away.
  function pickRole(member: TeamMember, newRole: ShopRole) {
    if (newRole === member.role) return
    if (newRole === 'owner') ask({ kind: 'handover', member })
    else handleRoleChange(member, newRole)
  }

  async function handleRoleChange(member: TeamMember, newRole: ShopRole) {
    if (!shop) return
    const handOver = newRole === 'owner'
    setActionError(null)
    setBusyUserId(member.userId)
    try {
      if (handOver) {
        await transferOwnership(shop.id, member.userId)
        await reloadShops() // my own role changed too
      } else {
        await changeRole(shop.id, member.userId, newRole)
      }
      await reload(shop.id)
    } catch (err) {
      setActionError(errorText(err, 'Could not change the role.'))
    } finally {
      setBusyUserId(null)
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

  const canManage = myRole === 'owner' || myRole === 'admin'
  // Owners can remove anyone else; admins can remove admins/staff (not owners). Nobody removes themselves here.
  // Same rule for changing roles: admin ↔ staff. "Owner" (owner only) hands the shop over.
  const canRemove = (m: TeamMember) =>
    m.userId !== userId && (myRole === 'owner' || (myRole === 'admin' && m.role !== 'owner'))
  const rolesICanGive: ShopRole[] = myRole === 'owner' ? ['owner', 'admin', 'staff'] : ['admin', 'staff']

  return (
    <div className="min-h-dvh bg-background">
      <header className="brand-bar flex items-center gap-3 px-4 py-3 md:px-6">
        <Button variant="ghost" size="icon" nativeButton={false} render={<Link to="/inbox" />} aria-label="Back to inbox">
          <ArrowLeft />
        </Button>
        <h1 className="shrink-0 font-heading text-3xl leading-none font-bold">Team</h1>
        <span className="truncate text-muted-foreground">{shop.name}</span>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 md:p-6">
        {canManage && (
          <Card>
            <CardHeader>
              <CardTitle>Invite someone</CardTitle>
              <CardDescription>
                They get an email to join. If they already use MuyChat, they see the invite when they open the app.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleInvite} className="flex flex-col gap-3">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="invite-email">Email</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    placeholder="staff@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="invite-role">Role</Label>
                  <Select
                    value={role}
                    onValueChange={(v) => v && setRole(v as 'admin' | 'staff')}
                    items={[
                      { value: 'staff', label: 'Staff' },
                      { value: 'admin', label: 'Admin' },
                    ]}
                  >
                    <SelectTrigger id="invite-role" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(['staff', 'admin'] as const).map((r) => (
                        <SelectItem key={r} value={r} className="py-2">
                          <div>
                            <div className="font-medium">{ROLE_LABEL[r]}</div>
                            <div className="text-xs text-muted-foreground">{ROLE_HINT[r]}</div>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {inviteError && <p className="text-sm text-destructive">{inviteError}</p>}
                {invited && <p className="text-sm text-green-700">✓ Invite sent to {invited}.</p>}
                <Button type="submit" disabled={!email.trim() || inviting}>
                  {inviting ? 'Sending…' : 'Send invite'}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {actionError && <p className="text-center text-sm text-destructive">{actionError}</p>}

        <Card>
          <CardHeader>
            <CardTitle>Members</CardTitle>
            <CardDescription>
              Owner: full control (one per shop). Admin: team and channels. Staff: answers chats.
              {myRole === 'owner' && ' To hand the shop to someone, set their role to Owner; you become an admin.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {members.map((m) => (
                <li key={m.userId} className="flex items-center gap-3 py-3">
                  <div className="flex size-9 shrink-0 items-center justify-center bg-secondary/50 font-semibold text-foreground uppercase">
                    {m.email.charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1 truncate text-foreground">
                    {m.email}
                    {m.userId === userId && <span className="text-muted-foreground"> (you)</span>}
                  </div>
                  {canRemove(m) ? (
                    <Select
                      value={m.role}
                      disabled={busyUserId === m.userId}
                      onValueChange={(v) => v && pickRole(m, v as ShopRole)}
                      items={rolesICanGive.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
                    >
                      <SelectTrigger size="sm" className="w-24" aria-label={`Role of ${m.email}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent alignItemWithTrigger={false} align="end" className="min-w-56">
                        {rolesICanGive.map((r) => (
                          <SelectItem key={r} value={r} className="py-2">
                            <div>
                              <div className="font-medium">{ROLE_LABEL[r]}</div>
                              <div className="text-xs text-muted-foreground">{ROLE_HINT[r]}</div>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <RoleTag role={m.role} />
                  )}
                  {canRemove(m) && (
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => ask({ kind: 'remove', member: m })}>
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {invites.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Waiting to join</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {invites.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1 truncate text-foreground">{i.email}</div>
                    <RoleTag role={i.role} />
                    {canManage && (
                      <Button variant="ghost" size="sm" onClick={() => handleCancel(i)}>
                        Cancel
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </main>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        {...(confirm?.kind === 'handover'
          ? {
              title: `Hand over ${shop.name}?`,
              description: (
                <>
                  <span className="font-medium text-foreground">{confirm.member.email}</span> becomes the owner and you
                  become an admin. A shop has one owner, and only they can give it back.
                </>
              ),
              confirmLabel: 'Hand over',
              onConfirm: () => handleRoleChange(confirm.member, 'owner'),
            }
          : {
              title: `Remove from ${shop.name}?`,
              description: (
                <>
                  <span className="font-medium text-foreground">{confirm?.member.email}</span> can no longer see or
                  answer this shop's chats. You can invite them again later.
                </>
              ),
              confirmLabel: 'Remove',
              destructive: true,
              onConfirm: () => (confirm ? handleRemove(confirm.member) : undefined),
            })}
      />
    </div>
  )
}
