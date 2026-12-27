import { useEffect, useState } from 'react'
import { getWorkerFile } from '@/lib/worker'

// Chat photos and files are stored privately. The app gets each one from the
// Worker (which checks you can see that message) and shows it from a local
// "blob:" address. Each file is fetched once per page load.
const fileUrls = new Map<string, Promise<string>>()

function getFileUrl(messageId: string): Promise<string> {
  let url = fileUrls.get(messageId)
  if (!url) {
    url = getWorkerFile(`/files/${messageId}`).then((blob) => URL.createObjectURL(blob))
    // On error, forget it so the next try fetches again.
    url.catch(() => fileUrls.delete(messageId))
    fileUrls.set(messageId, url)
  }
  return url
}

// Profile photos: the same, once per customer. null = no photo.
const photoUrls = new Map<string, Promise<string | null>>()

function getCustomerPhotoUrl(customerId: string): Promise<string | null> {
  let url = photoUrls.get(customerId)
  if (!url) {
    // On error the letter stays; it is asked again after a page reload.
    url = getWorkerFile(`/customers/${customerId}/photo`)
      .then((blob) => (blob.size > 0 ? URL.createObjectURL(blob) : null))
      .catch(() => null)
    photoUrls.set(customerId, url)
  }
  return url
}

export function useCustomerPhoto(customerId: string, enabled: boolean): string | null {
  const [photo, setPhoto] = useState<{ id: string; url: string | null } | null>(null)

  useEffect(() => {
    if (!enabled) return
    let active = true
    getCustomerPhotoUrl(customerId).then((url) => active && setPhoto({ id: customerId, url }))
    return () => {
      active = false
    }
  }, [customerId, enabled])

  return photo && photo.id === customerId ? photo.url : null
}

type FileUrlState = { url: string | null; error: string | null }

// The local address of a message's file (null while loading or if enabled is false).
export function useFileUrl(messageId: string, enabled: boolean): FileUrlState {
  const [state, setState] = useState<FileUrlState & { id: string | null }>({ id: null, url: null, error: null })

  useEffect(() => {
    if (!enabled) return
    let active = true
    getFileUrl(messageId)
      .then((url) => active && setState({ id: messageId, url, error: null }))
      .catch((err) => active && setState({ id: messageId, url: null, error: err instanceof Error ? err.message : 'Could not load the file.' }))
    return () => {
      active = false
    }
  }, [messageId, enabled])

  return state.id === messageId ? state : { url: null, error: null }
}

// Saves a message's file to the device. It is always downloaded, never opened
// as a page (a file from a customer could contain scripts).
export async function downloadFile(messageId: string, name: string): Promise<void> {
  const link = document.createElement('a')
  link.href = await getFileUrl(messageId)
  link.download = name
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

// "820 KB", "3.4 MB"
export function formatFileSize(bytes: number | null): string {
  if (bytes === null) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// The same limit as the Worker (a Telegram bot can't download bigger files).
export const MAX_FILE_SIZE = 20 * 1024 * 1024
