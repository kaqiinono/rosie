import { randomBytes } from 'node:crypto'
import { notFound, redirect } from 'next/navigation'
import { chickenRabbitWorksheet } from '@rosie/math-content/utils/g2/chicken-rabbit-worksheet'
import { QUIZ_PRINT_STYLE } from '@rosie/math-kit/components/shared/quiz-print-style'
import WorksheetPreview from '../../WorksheetPreview'

export const metadata = { title: '鸡兔同笼练习卷 · Rosie' }

export default async function WorksheetPage({ searchParams }: {
  searchParams: Promise<{ paper?: string | string[]; saved?: string }>
}) {
  const { paper, saved } = await searchParams
  if (typeof paper !== 'string' || !/^[0-9a-f]{8}$/.test(paper)) {
    if (saved === '1') notFound()
    redirect(`/math/ny/worksheets/chicken-rabbit/print?paper=${randomBytes(4).toString('hex')}`)
  }
  const draft = saved === '1' ? null : {
    title: '鸡兔同笼',
    questions: chickenRabbitWorksheet(parseInt(paper, 16)).map(q => ({
      type: q.type, text: q.text, answer: `鸡 ${q.chickens} 只，兔 ${q.rabbits} 只`,
    })),
  }
  return <>
    <WorksheetPreview topic="chicken-rabbit" seq={10} code={paper} savedOnly={saved === '1'} draft={draft} />
    <style>{QUIZ_PRINT_STYLE}</style>
  </>
}
