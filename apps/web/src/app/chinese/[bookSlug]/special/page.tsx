import { ChineseSpecialPage } from '@rosie/chinese'
import { ChineseFinalReviewPage } from '@rosie/chinese/final-review'
import { books } from '@rosie/workbook'
import { sheets } from '@/components/workbook-preview/sheets'

export default async function ChineseBookSpecialRoute({ params, searchParams }: {
  params: Promise<{ bookSlug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { bookSlug } = await params
  const options = await searchParams
  // 计划直达、最近练习及按课配置继续使用原有的手写作答和家长批改。
  if (bookSlug !== 'g2a' || options.mode === 'custom' || options.units || options.kinds || options.resume) {
    return <ChineseSpecialPage params={options} />
  }
  // 只把每日练的字词用于比对，原页和批改仍由练习册负责。
  const dailyWords: string[][] = []
  for (const page of books.find(book => book.id === 'g2a-cn')?.pages ?? []) {
    dailyWords[page.page - 1] = page.sample === 0
      ? sheets[0].questions.filter(q => q.title === '看拼音写词语').map(q => q.reference)
      : page.words.map(([word]) => word)
  }
  return <ChineseFinalReviewPage dailyWords={dailyWords} initialStudy={options.view === 'summary'}
    pictureOnly={options.topic === 'picture-writing'} />
}
