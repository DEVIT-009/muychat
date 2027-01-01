// Photos, videos, voice messages and files in chats.
//
// The files live in R2 (env.FILES). The database only keeps a note about each
// file on its message row (kind, file_key, file_name, file_mime, file_size).

import { GrammyError, type Api } from 'grammy'
import type { Message } from 'grammy/types'

// A Telegram bot can only download files up to 20 MB. We use the same limit
// for files staff send from the app.
export const MAX_FILE_SIZE = 20 * 1024 * 1024

export type MessageKind = 'text' | 'photo' | 'sticker' | 'video' | 'voice' | 'audio' | 'file'

// Image types the app may show inside the chat. Anything else is a "file"
// that can only be downloaded (an SVG or HTML file could run scripts).
export const SAFE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

// A file attached to an incoming Telegram message.
export type TelegramFile = {
  kind: Exclude<MessageKind, 'text'>
  fileId: string
  uniqueId: string // the same for the same file, even across bots: used as the R2 key
  name: string | null
  mime: string
  size: number | null
}

// Finds the file in a Telegram message, or null for text, location etc.
export function telegramFile(message: Message): TelegramFile | null {
  if (message.photo?.length) {
    // Telegram sends several sizes, smallest first. Take the biggest we can download.
    const sizes = message.photo
    const best = [...sizes].reverse().find((p) => (p.file_size ?? 0) <= MAX_FILE_SIZE) ?? sizes[sizes.length - 1]
    return { kind: 'photo', fileId: best.file_id, uniqueId: best.file_unique_id, name: null, mime: 'image/jpeg', size: best.file_size ?? null }
  }
  if (message.sticker) {
    const s = message.sticker
    // Animated (.tgs) and video stickers can't be shown as a picture: text only.
    if (s.is_animated || s.is_video) return null
    return { kind: 'sticker', fileId: s.file_id, uniqueId: s.file_unique_id, name: null, mime: 'image/webp', size: s.file_size ?? null }
  }
  // A GIF comes as "animation" (an mp4 without sound); check it before "document".
  const video = message.animation ?? message.video
  if (video) {
    return {
      kind: 'video',
      fileId: video.file_id,
      uniqueId: video.file_unique_id,
      name: video.file_name ?? null,
      mime: video.mime_type ?? 'video/mp4',
      size: video.file_size ?? null,
    }
  }
  if (message.video_note) {
    const v = message.video_note
    return { kind: 'video', fileId: v.file_id, uniqueId: v.file_unique_id, name: null, mime: 'video/mp4', size: v.file_size ?? null }
  }
  if (message.voice) {
    const v = message.voice
    return { kind: 'voice', fileId: v.file_id, uniqueId: v.file_unique_id, name: null, mime: v.mime_type ?? 'audio/ogg', size: v.file_size ?? null }
  }
  if (message.audio) {
    const a = message.audio
    const name = a.file_name ?? ([a.performer, a.title].filter(Boolean).join(' - ') || null)
    return { kind: 'audio', fileId: a.file_id, uniqueId: a.file_unique_id, name, mime: a.mime_type ?? 'audio/mpeg', size: a.file_size ?? null }
  }
  if (message.document) {
    const d = message.document
    return {
      kind: 'file',
      fileId: d.file_id,
      uniqueId: d.file_unique_id,
      name: d.file_name ?? 'file',
      mime: d.mime_type ?? 'application/octet-stream',
      size: d.file_size ?? null,
    }
  }
  return null
}

// What happened when copying a file to R2. "failed" = worth trying again
// later (network error); "too_big" = never possible.
export type CopyResult =
  | { status: 'saved'; size: number; mime: string }
  | { status: 'too_big'; size: number | null }
  | { status: 'failed' }

// Most download errors are short: try a second time right away. Only once,
// because Telegram and Meta are waiting for our answer.
async function withSecondTry(copy: () => Promise<CopyResult>): Promise<CopyResult> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await copy()
    } catch (err) {
      console.error(`Could not copy a file to R2 (try ${attempt})`, err)
      if (attempt === 2) return { status: 'failed' }
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
}

// Downloads a Telegram file and saves it in R2 under `key`. Never throws: the
// message is saved without the file if this fails, so the chat is never blocked.
export async function copyTelegramFileToR2(
  api: Api,
  bucket: R2Bucket,
  file: Pick<TelegramFile, 'fileId' | 'mime' | 'size'>,
  key: string,
): Promise<CopyResult> {
  if (file.size !== null && file.size > MAX_FILE_SIZE) return { status: 'too_big', size: file.size }
  return withSecondTry(async () => {
    // Already saved (Telegram sent the same message again, or the same file twice).
    const existing = await bucket.head(key)
    if (existing) return { status: 'saved', size: existing.size, mime: file.mime }

    let info
    try {
      info = await api.getFile(file.fileId)
    } catch (err) {
      if (err instanceof GrammyError && err.description.includes('file is too big')) return { status: 'too_big', size: null }
      throw err
    }
    if (!info.file_path) throw new Error('Telegram gave no file path')
    const res = await fetch(`https://api.telegram.org/file/bot${api.token}/${info.file_path}`)
    if (!res.ok) throw new Error(`download answered ${res.status}`)
    const bytes = await res.arrayBuffer()
    if (bytes.byteLength > MAX_FILE_SIZE) return { status: 'too_big', size: bytes.byteLength }

    await bucket.put(key, bytes, { httpMetadata: { contentType: file.mime } })
    return { status: 'saved', size: bytes.byteLength, mime: file.mime }
  })
}

// Which kind of message a file from the app becomes when sent to Telegram.
export function kindForUpload(mime: string, size: number): Exclude<MessageKind, 'text' | 'sticker' | 'voice'> {
  // Telegram sends photos up to 10 MB; bigger ones go as a file.
  if (['image/jpeg', 'image/png', 'image/webp'].includes(mime) && size <= 10 * 1024 * 1024) return 'photo'
  if (mime === 'video/mp4') return 'video'
  if (mime === 'audio/mpeg' || mime === 'audio/mp4' || mime === 'audio/x-m4a') return 'audio'
  return 'file'
}

// A file name that is safe to store and show: no folders, no control characters.
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 255)
  return cleaned || 'file'
}

// Downloads a file from a link (e.g. a Facebook attachment) and saves it in
// R2 under `key`. Never throws (see copyTelegramFileToR2).
export async function copyUrlToR2(
  bucket: R2Bucket,
  url: string,
  key: string,
  fallbackMime: string,
): Promise<CopyResult> {
  return withSecondTry(async () => {
    // Already saved (Meta sent the same message again).
    const existing = await bucket.head(key)
    if (existing) return { status: 'saved', size: existing.size, mime: existing.httpMetadata?.contentType ?? fallbackMime }

    if (!url.startsWith('https://')) throw new Error('not an https link')
    const res = await fetch(url)
    if (!res.ok) throw new Error(`download answered ${res.status}`)
    const announced = Number(res.headers.get('content-length') ?? 0)
    if (announced > MAX_FILE_SIZE) {
      await res.body?.cancel()
      return { status: 'too_big', size: announced }
    }
    const bytes = await res.arrayBuffer()
    if (bytes.byteLength > MAX_FILE_SIZE) return { status: 'too_big', size: bytes.byteLength }

    const type = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    const mime = type && type !== 'application/octet-stream' ? type : fallbackMime
    await bucket.put(key, bytes, { httpMetadata: { contentType: mime } })
    return { status: 'saved', size: bytes.byteLength, mime }
  })
}
