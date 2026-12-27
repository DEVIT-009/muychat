import { useCustomerPhoto } from '@/lib/files'
import type { ConversationSummary } from '@/lib/inbox'

// The customer's profile photo from Telegram / Messenger, or the first letter
// of their name (no photo, hidden by them, or still loading).
export default function CustomerAvatar({ conversation }: { conversation: ConversationSummary }) {
  const url = useCustomerPhoto(conversation.customerId, conversation.mayHavePhoto)
  if (url) return <img src={url} alt="" className="size-10 shrink-0 object-cover" />
  return (
    <span className="flex size-10 shrink-0 items-center justify-center bg-secondary/50 font-semibold text-foreground">
      {conversation.customerName.charAt(0)}
    </span>
  )
}
