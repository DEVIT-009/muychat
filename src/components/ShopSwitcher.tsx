import { useNavigate } from 'react-router'
import { Check, ChevronDown, Plus, Store } from 'lucide-react'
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
import type { MyShop } from '@/lib/shop'

type Props = {
  shops: MyShop[]
  current: MyShop
  onSwitch: (shopId: string) => void
}

// Pick which shop you're working in, or start a new one.
export default function ShopSwitcher({ shops, current, onSwitch }: Props) {
  const navigate = useNavigate()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" className="max-w-56 min-w-0 justify-between gap-2" aria-label="Switch shop" />}
      >
        <Store className="text-slate-400" />
        <span className="truncate font-medium text-slate-700">{current.name}</span>
        <ChevronDown className="text-slate-400" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Your shops</DropdownMenuLabel>
          {shops.map((s) => (
            <DropdownMenuItem key={s.id} onClick={() => onSwitch(s.id)} className="gap-2 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{s.name}</div>
                <div className="text-xs text-slate-500 capitalize">{s.role}</div>
              </div>
              {s.id === current.id && <Check className="text-blue-600" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate('/create-shop')} className="gap-2 py-2">
          <Plus /> Create a new shop
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
