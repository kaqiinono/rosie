import { ChineseSpecialPage } from '@rosie/chinese'
import { ChineseFinalReviewPage } from '@rosie/chinese/final-review'
import { chineseDailyWords } from '@/lib/chinese-daily-words'

export default async function ChineseBookSpecialRoute({ params, searchParams }: {
  params: Promise<{ bookSlug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { bookSlug } = await params
  const options = await searchParams
  const review = options.view === 'summary' || options.view === 'training' || options.topic === 'picture-writing'
  const practice = options.mode === 'custom' || options.units || options.kinds || options.start === '1' || options.resume
  if (bookSlug !== 'g2a') return <ChineseSpecialPage params={options} />
  const dailyWords = chineseDailyWords()
  if (!review || practice) return <ChineseSpecialPage params={options} dailyWords={dailyWords} />
  return <ChineseFinalReviewPage dailyWords={dailyWords} initialStudy={options.view === 'summary'}
    pictureOnly={options.topic === 'picture-writing'} />
}
