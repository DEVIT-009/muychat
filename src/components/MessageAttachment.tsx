import { useState } from 'react'
import { Download, FileText, ImageOff, Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { downloadFile, formatFileSize, useFileUrl } from '@/lib/files'
import type { Message } from '@/lib/inbox'
import { cn } from '@/lib/utils'

type Props = { message: Message; mine: boolean }

// The photo / video / voice / file part of a chat bubble.
export default function MessageAttachment({ message, mine }: Props) {
  const file = message.file
  const visual = message.kind === 'photo' || message.kind === 'sticker' || message.kind === 'video'
  const media = visual || message.kind === 'voice' || message.kind === 'audio'
  // Photos, videos and sound load right away; other files only when downloaded.
  const { url, error } = useFileUrl(message.id, Boolean(file?.hasFile) && media)
  const [open, setOpen] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  if (!file) return null
  const muted = mine ? 'text-blue-100' : 'text-slate-500'

  if (!file.hasFile || error) {
    return (
      <div className={cn('flex items-center gap-2 text-xs', muted)}>
        <ImageOff className="size-4 shrink-0" />
        {error ?? 'This file could not be saved (it may be over 20 MB). Open it in Telegram.'}
      </div>
    )
  }

  if (media && !url) {
    return (
      <div className={cn('flex items-center justify-center', visual ? 'size-40' : 'h-10 w-56', muted)}>
        <Loader2 className="size-5 animate-spin" />
      </div>
    )
  }

  if (message.kind === 'photo' || message.kind === 'sticker') {
    const sticker = message.kind === 'sticker'
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className="block" aria-label="Show photo full size">
          <img
            src={url!}
            alt={sticker ? 'Sticker' : 'Photo'}
            className={cn('rounded-lg object-cover', sticker ? 'size-32 object-contain' : 'max-h-72 w-full max-w-64')}
          />
        </button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-[calc(100%-1rem)] bg-black p-2 sm:max-w-3xl">
            <DialogTitle className="sr-only">{sticker ? 'Sticker' : 'Photo'}</DialogTitle>
            <img src={url!} alt="" className="max-h-[85vh] w-full object-contain" />
          </DialogContent>
        </Dialog>
      </>
    )
  }

  if (message.kind === 'video') {
    return <video src={url!} controls playsInline preload="metadata" className="max-h-72 w-full max-w-64 rounded-lg bg-black" />
  }

  if (message.kind === 'voice' || message.kind === 'audio') {
    return (
      <div className="space-y-1">
        {message.kind === 'audio' && file.name && <p className="text-xs font-medium break-all">{file.name}</p>}
        <audio src={url!} controls preload="metadata" className="h-10 w-56 max-w-full" />
      </div>
    )
  }

  // Any other file: name + size, tap to download.
  async function handleDownload() {
    setDownloadError(null)
    try {
      await downloadFile(message.id, file?.name ?? 'file')
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Could not download the file.')
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleDownload}
        className={cn(
          'flex w-56 max-w-full items-center gap-2 rounded-lg p-2 text-left',
          mine ? 'bg-blue-500 hover:bg-blue-400' : 'bg-slate-100 hover:bg-slate-200',
        )}
      >
        <FileText className="size-8 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{file.name ?? 'File'}</span>
          <span className={cn('block text-xs', muted)}>{formatFileSize(file.size)}</span>
        </span>
        <Download className="size-4 shrink-0" />
      </button>
      {downloadError && <p className="mt-1 text-xs text-red-600">{downloadError}</p>}
    </div>
  )
}
