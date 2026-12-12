import { CHINESE_BOOKS, type ChineseBookSlug } from './chinese-books'

function storageKey(userId: string): string {
  return `rosie:chinese:preferred-book:${userId}`
}

export function readPreferredChineseBook(userId: string): ChineseBookSlug | null {
  try {
    const stored = localStorage.getItem(storageKey(userId))
    return CHINESE_BOOKS.find((book) => book.slug === stored && book.isOpen)?.slug ?? null
  } catch {
    return null
  }
}

export function savePreferredChineseBook(userId: string, bookSlug: ChineseBookSlug): void {
  try {
    localStorage.setItem(storageKey(userId), bookSlug)
  } catch {
    // Book navigation still works when browser storage is unavailable.
  }
}
