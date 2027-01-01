import { useNavigate } from 'react-router'
import { ChevronDown, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/lib/auth-context'
import type { MyShop } from '@/lib/shop'
import { supabase } from '@/lib/supabase'

type Props = {
  shop: MyShop | null | undefined // undefined = loading (or could not load)
}

// Which account am I in? First letter, email and shop (phones: only the
// letter), with Log out inside. For pages without the Inbox's settings menu.
export default function AccountMenu({ shop }: Props) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const email = session?.user.email
  if (!email) return null

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" className="-mr-2 h-auto min-w-0 gap-2.5 py-0 pr-2 pl-0" aria-label={`Account: ${email}`} />
        }
      >
        <span className="flex size-9 shrink-0 items-center justify-center border bg-card text-lg uppercase">
          {email.charAt(0)}
        </span>
        <span className="hidden max-w-48 min-w-0 flex-col text-left font-sans leading-tight font-normal sm:flex">
          <span className="truncate text-sm">{email}</span>
          {/* Keeps its line while loading, so nothing jumps. */}
          <span className="truncate text-xs text-muted-foreground">
            {shop === undefined ? '\u00a0' : shop ? shop.name : 'No shop yet'}
          </span>
        </span>
        <ChevronDown className="hidden text-muted-foreground sm:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Logged in as</DropdownMenuLabel>
          <div className="px-1.5 pb-2 text-sm">
            {/* The full address, never cut off: similar accounts must be easy to tell apart. */}
            <div className="font-medium break-all">{email}</div>
            {shop !== undefined && (
              <div className="truncate text-muted-foreground">{shop ? shop.name : 'No shop yet'}</div>
            )}
          </div>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={handleLogout} className="gap-2 py-2">
          <LogOut /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
