import { notFound } from 'next/navigation'
import { ChineseFinalReviewPage } from '@rosie/chinese/final-review'
import { books } from '@rosie/workbook'
import { sheets } from '@/components/workbook-preview/sheets'

export default async function FinalReviewRoute({ params, searchParams }: {
  params: Promise<{ bookSlug: string }>
  searchParams: Promise<{ topic?: string | string[] }>
}) {
  if ((await params).bookSlug !== 'g2a') notFound()
  // 只把每日练的字词用于比对，原页和批改仍由练习册负责。
  const dailyWords: string[][] = []
  for (const page of books.find(book => book.id === 'g2a-cn')?.pages ?? []) {
    dailyWords[page.page - 1] = page.sample === 0
      ? sheets[0].questions.filter(q => q.title === '看拼音写词语').map(q => q.reference)
      : page.words.map(([word]) => word)
  }
  return <ChineseFinalReviewPage dailyWords={dailyWords} pictureOnly={(await searchParams).topic === 'picture-writing'} />
}
