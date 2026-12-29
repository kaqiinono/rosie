import { books } from '@rosie/workbook'
import { sheets } from '@/components/workbook-preview/sheets'

// 每日练的原页和批改仍由练习册负责。题面和家长核对共用同一个词序。
export function chineseDailyWords() {
  const dailyWords: string[][] = []
  for (const page of books.find(book => book.id === 'g2a-cn')?.pages ?? []) {
    dailyWords[page.page - 1] = page.sample === 0
      ? sheets[0].questions.filter(q => q.title === '看拼音写词语').map(q => q.reference)
      : page.words.map(([word]) => word)
  }
  return dailyWords
}
