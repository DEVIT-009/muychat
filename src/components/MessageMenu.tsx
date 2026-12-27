import { useState } from 'react'
import { EllipsisVertical, Pencil, Trash2 } from 'lucide-react'
import ConfirmDialog from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { canEditMessage, canRemoveForEveryone, CHANNEL_INFO, type Channel, type Message } from '@/lib/inbox'

type Props = {
  message: Message
  channel: Channel
  onEdit: () => void
  onRemove: (forEveryone: boolean) => Promise<void>
}

// "⋮" next to a message the shop sent: Edit, Remove for everyone, Remove from
// MuyChat. What is offered depends on what the platform allows.
export default function MessageMenu({ message, channel, onEdit, onRemove }: Props) {
  const [confirm, setConfirm] = useState<'everyone' | 'muychat' | null>(null)
  const [open, setOpen] = useState(false)
  const { label, canChangeSent } = CHANNEL_INFO[channel]
  const forEveryone = confirm === 'everyone'

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Message options"
              // Mouse: shows when you point at the message. Touch: always there.
              className="self-center text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100"
            />
          }
        >
          <EllipsisVertical />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuGroup>
            {!canChangeSent && (
              <DropdownMenuLabel>{label} does not let shops edit or unsend a sent message.</DropdownMenuLabel>
            )}
            {canEditMessage(message, channel) && (
              <DropdownMenuItem onClick={onEdit} className="gap-2 py-2">
                <Pencil /> Edit
              </DropdownMenuItem>
            )}
            {/* Read the clock only while the menu is open. */}
            {open && canRemoveForEveryone(message, channel) && (
              <DropdownMenuItem variant="destructive" onClick={() => setConfirm('everyone')} className="gap-2 py-2">
                <Trash2 /> Remove for everyone
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" onClick={() => setConfirm('muychat')} className="gap-2 py-2">
              <Trash2 /> Remove from MuyChat only
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={forEveryone ? 'Remove for everyone?' : 'Remove from MuyChat only?'}
        description={
          forEveryone
            ? `The message is deleted here and in the customer's ${label} chat. You can't undo this.`
            : `The message is deleted for your whole team in MuyChat, but the customer can still see it in ${label}. You can't undo this.`
        }
        confirmLabel="Remove"
        destructive
        onConfirm={() => onRemove(forEveryone)}
      />
    </>
  )
}
