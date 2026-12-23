import Link from 'next/link'
import { StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { specialPracticeHref, type SpecialScope } from '../special/selection'
import { useWritingOptions } from '../writing-options'
import { guide, topicKeys } from './guide'
import { PictureStory } from './PictureStory'
import { PictureWritingGroup } from './PictureWriting'
import { topics, type ReviewItem, type ReviewTopic } from './types'
import type { Results } from './useReviewProgress'

export const statusLabels = { correct: '答对', self: '自评会了', weak: '再练' }
const special: Partial<Record<ReviewTopic, SpecialScope['kinds']>> = {
  writing: ['character', 'pinyin', 'radical', 'stroke-order'],
  words: ['word', 'extension'],
  recite: ['accumulation', 'poem'],
}

export type StudyActions = {
  results: Results
  disabled: boolean
  practice: (items: ReviewItem[], exact?: boolean) => void
}
type TopicProps = StudyActions & { topic: ReviewTopic; items: ReviewItem[]; units: number[] }

export function groupItems(items: ReviewItem[]) {
  const groups = new Map<string, ReviewItem[]>()
  for (const item of items) {
    const name = item.topic === 'words' ? item.group + ' · 第' + item.unit + '单元' : item.group
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name)!.push(item)
  }
  return [...groups]
}

function Row({ item, results, disabled, practice }: StudyActions & { item: ReviewItem }) {
  const { showMarks } = useWritingOptions()
  const { topic, title, study, priority, tip, source, id } = item
  const result = results[id]
  const readOnlyWord = !!item.dailySyllables && !item.ink
  const compact = topic === 'recognize' || topic === 'words'
  const writing = topic === 'writing'
  return <li className="flex break-inside-avoid items-start gap-2 py-3">
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <h5 className={writing || topic === 'recognize' ? 'text-2xl font-black' : 'text-lg font-bold'}>{title}</h5>
        {item.frequent ? <Badge color="orange">样题复现</Badge> :
          priority === 'core' && <Badge color="orange">先掌握</Badge>}
        {priority === 'extra' && <Badge color="violet">选练</Badge>}
        {showMarks && item.outside && <Badge color="orange">
          {readOnlyWord ? '只认读' : item.dailySyllables ? '选写“' + item.outside + '”' : '已给出“' + item.outside + '”'}
        </Badge>}
        {result && <Badge color={result === 'weak' ? 'red' : 'teal'}>{readOnlyWord ? '已读' : statusLabels[result]}</Badge>}
      </div>
      {id === 'picture-story' && <PictureStory />}
      {item.passage && topic !== 'reading' && <p className="my-2 whitespace-pre-line text-text-secondary">{item.passage}</p>}
      <p className="mt-1 text-base leading-7 whitespace-pre-line">{study}</p>
      {!compact && <p className="mt-1 text-sm leading-6 text-orange-900">
        <strong>{writing ? '笔顺' : '提醒'}</strong>　{tip}
      </p>}
      {topic === 'words' && !tip.startsWith('把“') && <p className="text-sm leading-6 text-orange-900">{tip}</p>}
      {source && !writing && <p className="mt-1 text-xs leading-5 text-text-secondary">
        第 {item.unit} 单元 · {source}
      </p>}
      {(topic === 'expression' || topic === 'reading' || topic === 'text') &&
        <details className="mt-2 text-sm leading-6">
          <summary className="cursor-pointer font-bold text-teal-800">看问法与参考回答</summary>
          <p className="my-1 font-bold">{item.prompt}</p>
          <p className="whitespace-pre-line">{item.answer}</p>
        </details>}
    </div>
    <Button variant="soft" color="teal" disabled={disabled} className="min-h-10 min-w-10 print:hidden!"
      aria-label={`练习${title}`} onClick={() => practice([item], true)}>{readOnlyWord ? '读' : '练'}</Button>
  </li>
}

export function TopicSheet({ topic, items, units, ...actions }: TopicProps) {
  const { learn, ask, trap } = guide[topic]
  const daily = topic === 'words' && !!items[0]?.dailySyllables
  const kinds = daily ? undefined : special[topic]
  const groups = groupItems(items)
  const index = topicKeys.indexOf(topic) + 1
  return <section id={topic} className="scroll-mt-20 space-y-4">
    <StickerCard tone="paper" elevation="flat" className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-black sm:text-2xl">{String(index).padStart(2, '0')}　{topics[topic][0]}</h2>
        <Badge color="teal">已练 {items.filter(i => actions.results[i.id]).length} / {items.length}</Badge>
        <Button className="ml-auto print:hidden!" color="orange" disabled={actions.disabled} onClick={() => actions.practice(items)}>练此专项</Button>
      </div>
      {!daily && <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 leading-7">
        <dt className="font-bold">会什么</dt><dd>{learn}</dd>
        <dt className="font-bold text-teal-800">怎么问</dt><dd>{ask}</dd>
        <dt className="font-bold text-orange-900">易错点</dt><dd>{trap}</dd>
      </dl>}
      {kinds && <div className="flex flex-wrap items-center gap-2 text-sm text-text-secondary print:hidden">
        <Button asChild variant="soft" color="teal">
          <Link prefetch={false} href={specialPracticeHref({ book: 'g2a', kinds, units, order: 'kind', skipPracticed: true })}>
            去专项练{topic === 'writing' ? '部首和笔顺' : '手写批改'}
          </Link>
        </Button>
        沿用所选单元，正式专项单独记进度
      </div>}
      {groups.length > 1 && <nav aria-label={topics[topic][0] + '分组'} className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-bold text-teal-800 print:hidden">
        {groups.map(([group], i) => <a key={group} href={`#${topic}-${i}`} className="underline underline-offset-4">{group}</a>)}
      </nav>}
    </StickerCard>
    {groups.map(([group, rows], i) => <StickerCard key={group} as="section" id={`${topic}-${i}`} className="scroll-mt-20" elevation="sm">
      <header className="flex flex-wrap items-center gap-2 border-b border-orange-100 pb-3">
        <h3 className="flex-1 text-lg font-black">{group}</h3>
        <span className="text-sm text-text-secondary">{rows.length} 项</span>
        <Button color="orange" variant="soft" className="print:hidden!" disabled={actions.disabled}
          onClick={() => actions.practice(rows)}>只练这组</Button>
      </header>
      {topic === 'reading' && <p className="my-3 text-lg leading-9 whitespace-pre-line">{rows[0].passage}</p>}
      {rows[0].story ? <div className="py-3">
        <PictureWritingGroup items={rows} {...actions} />
      </div> : <ul className={topic === 'recognize' ? 'grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3'
        : topic === 'words' || topic === 'writing' ? 'grid gap-x-6 sm:grid-cols-2' : 'divide-y divide-orange-100'}>
        {rows.map(item => <Row key={item.id} item={item} {...actions} />)}
      </ul>}
      <a href="#review-menu" className="text-sm font-bold text-teal-800 print:hidden">↑ 回到专项目录</a>
    </StickerCard>)}
  </section>
}
