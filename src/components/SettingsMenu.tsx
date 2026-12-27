import { useNavigate } from 'react-router'
import { LogOut, Radio, Settings, Users } from 'lucide-react'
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

type Props = {
  email?: string
  onLogout: () => void
}

// Settings button in the Inbox header: my email, Team, Channels, Log out.
export default function SettingsMenu({ email, onLogout }: Props) {
  const navigate = useNavigate()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="Settings" />}>
        <Settings />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          {email && <DropdownMenuLabel className="truncate">{email}</DropdownMenuLabel>}
          <DropdownMenuItem onClick={() => navigate('/team')} className="gap-2 py-2">
            <Users /> Team
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate('/channels')} className="gap-2 py-2">
            <Radio /> Channels
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={onLogout} className="gap-2 py-2">
          <LogOut /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
