import { useRef, useState, type ClipboardEvent } from 'react'
import type { PrintPicture } from '../utils/print-highlights'

// Keep one small, decoded local copy for both the preview and all PDF variants.
async function readPicture(file: File): Promise<PrintPicture> {
  const url = URL.createObjectURL(file)
  try {
    const source = new Image()
    source.src = url
    await source.decode()
    const scale = Math.min(1, 720 / source.naturalWidth, 432 / source.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(source.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(source.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    const image = new Image()
    image.src = canvas.toDataURL('image/png')
    await image.decode()
    const ratio = Math.min(0.75, 180 / canvas.width, 108 / canvas.height)
    return { image, width: canvas.width * ratio, height: canvas.height * ratio }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function usePrintPictures() {
  const [pictures, setPictures] = useState(new Map<string, PrintPicture>())
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState('')
  const requests = useRef(new Map<string, symbol>())

  function remove(id: string) {
    requests.current.delete(id)
    setPictures(previous => {
      const next = new Map(previous)
      next.delete(id)
      return next
    })
    setMessage('')
  }

  async function paste(id: string, event: ClipboardEvent) {
    const file = Array.from(event.clipboardData.files).find(f => f.type.startsWith('image/'))
    event.preventDefault()
    if (!file || file.type === 'image/svg+xml') {
      setMessage('请复制图片本身或截图，再粘贴到释义下方。')
      return
    }
    const request = Symbol()
    requests.current.set(id, request)
    setMessage('正在读取图片…')
    try {
      const picture = await readPicture(file)
      if (requests.current.get(id) !== request) return
      setPictures(previous => new Map(previous).set(id, picture))
      setMessage('')
    } catch {
      if (requests.current.get(id) === request) setMessage('无法读取图片，请试试粘贴截图。')
    } finally {
      if (requests.current.get(id) === request) requests.current.delete(id)
    }
  }

  return { pictures, adding, setAdding, message, paste, remove }
}
