import { randomBytes } from 'node:crypto'
import { notFound, redirect } from 'next/navigation'
import { worksheetTopic } from '@rosie/math-content/utils/g2/worksheets/catalog'
import { QUIZ_PRINT_STYLE } from '@rosie/math-kit/components/shared/quiz-print-style'
import WorksheetPreview from '../../WorksheetPreview'
import { optionQuery, type PageQuery } from '../query'

export const metadata = { title: '专题随机卷 · Rosie' }

export default async function Page({ params, searchParams }: {
  params: Promise<{ topic: string }>; searchParams: Promise<PageQuery>
}) {
  const { topic } = await params
  const query = await searchParams
  const activeTopic = worksheetTopic(topic)
  const archived = topic === 'g3-2' && !activeTopic
  const address = archived ? { grade: 3, seq: 2 } : activeTopic
  if (!address) notFound()
  const { grade, seq } = address
  const options = optionQuery(query)
  const code = query.paper
  if (typeof code !== 'string' || !/^[0-9a-f]{8}$/.test(code)) {
    if (archived || query.saved === '1') notFound()
    const search = new URLSearchParams(options)
    search.set('paper', randomBytes(4).toString('hex'))
    redirect('/math/ny/worksheets/' + topic + '/print?' + search)
  }
  return <>
    <WorksheetPreview topic={topic} grade={grade} seq={seq} code={code} options={options} savedOnly={archived || query.saved === '1'} archived={archived} />
    <style>{QUIZ_PRINT_STYLE}</style>
  </>
}
