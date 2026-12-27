'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowIcon, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { useChineseContext } from '../context/ChineseContext'
import { buildReview } from '../final-review/bank'
import { exerciseBank } from '../final-review/exerciseBank'
import { ReviewIllustration } from '../final-review/ReviewIllustration'
import { groupName, isPictureWriting, needsRetry, resultOf, sectionKeys, sectionOf, sections, sourceId, type SectionKey } from '../final-review/sections'
import type { ReviewItem } from '../final-review/types'
import type { useFormalHistory } from '../final-review/useFormalHistory'
import { scopedRound } from '../final-review/scopedRound'
import { useReviewProgress } from '../final-review/useReviewProgress'
import { useTrainingRound } from '../final-review/useTrainingRound'
import { localLessonKey } from '../utils/chinese-helpers'
import WorkbookRangeFilter, { isLimited } from './WorkbookRangeFilter'
import type { WorkbookRange } from './selection'
import { kindIllustrations } from './SpecialScopeFields'
import { specialKindLabels, type WritingBook } from './types'
import WorkbookMenu, { type AdvanceSettings, type BookAction } from './WorkbookMenu'

type Section = SectionKey | 'picture'
type ProgressView = ReturnType<typeof useReviewProgress>
type ShelfProps = AdvanceSettings & {
  owner: string
  range: WorkbookRange
  onRange: (next: WorkbookRange) => void
  dailyWords?: string[][]
  history: ReturnType<typeof useFormalHistory>
  busy: boolean
  onWriting: (book: WritingBook) => void
  onRefresh: () => void
}

function BookCard({ title, image, completed, total, started, disabled, onOpen }: {
  title: string; image: ReactNode; completed: number; total: number
  started?: boolean; disabled: boolean; onOpen: () => void
}) {
  const finished = total > 0 && completed === total
  const action = !total ? '暂无题目' : finished ? '再练一轮' : started || completed ? '继续练习' : '开始练习'
  return <StickerCard size="sm" interactive={!disabled && !!total}
    className="relative flex min-w-0 flex-col gap-3 sm:p-4">
    <div className="flex min-w-0 flex-1 items-center gap-2">
      {image}
      <h4 className="min-w-0 text-base leading-snug font-black text-text-primary">{title}</h4>
    </div>
    <div className="min-w-0">
      <Progress size="2" color={finished ? 'teal' : 'orange'} radius="full"
        value={total ? completed / total * 100 : 0} aria-label={title + '进度'} />
    </div>
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <span className="text-sm font-bold whitespace-nowrap text-text-secondary tabular-nums">{completed} / {total}</span>
      <Button color={finished ? 'teal' : 'orange'} variant="ghost" m="0"
        className="static! m-0! ml-auto! max-w-full min-w-0 p-0! after:absolute after:inset-0 after:rounded-3xl"
        aria-label={`${title}，已练 ${completed} / ${total}，${action}`} disabled={disabled || !total} onClick={onOpen}>
        <Badge color={finished ? 'teal' : 'orange'} size="2" radius="full">{action}<ArrowIcon size={14} /></Badge>
      </Button>
    </div>
  </StickerCard>
}

function reviewBook(section: Section, all: ReviewItem[], state: ProgressView, range: WorkbookRange) {
  const limited = section !== 'picture' && isLimited(range)
  const items = limited ? all.filter(item => range.units.includes(item.unit) &&
    (!range.lessonKeys || (item.lessonKey && range.lessonKeys.includes(localLessonKey(item.lessonKey))))) : all
  const ids = new Set(items.map(item => sourceId(item.id)))
  const base = state.workbook(section)
  const extra = state.workbook(section, true)
  const progress = limited ? scopedRound(base, ids, all.filter(item => !ids.has(sourceId(item.id)))) : base
  const pending = progress.queue.filter(id => ids.has(sourceId(id)) && (!progress.skip || !resultOf(id, state.results)))
  const remaining = new Set(pending.map(sourceId))
  const done = (item: ReviewItem) => !remaining.has(sourceId(item.id)) && !!resultOf(item.id, state.results)
  const unpracticed = items.filter(item => !done(item))
  return {
    section, items, progress, pending, done, unpracticed, limited,
    started: !!pending.length && (!limited || pending[0] === base.queue[0]),
    extra: limited ? scopedRound(extra, ids) : extra,
    title: section === 'picture' ? '看图写话' : sections[section][0],
    completed: items.length - unpracticed.length,
  }
}

function Reader({ book, state, onClose, onRefresh, autoAdvance, onAutoAdvance, trigger }: AdvanceSettings & {
  book: ReturnType<typeof reviewBook>; state: ProgressView; onClose: () => void
  onRefresh: () => void; trigger: HTMLElement | null
}) {
  const { items, progress, title, completed } = book
  const [menuOpen, setMenuOpen] = useState(false)
  const extra = useTrainingRound(items, book.extra, false, onRefresh, { autoAdvance })
  async function act(action: BookAction) {
    if (action.type === 'restart') {
      await progress.save(exerciseBank(items).map(item => item.id), {}, false)
    } else if (action.type === 'practice') {
      const keys = new Set(action.keys)
      extra.practiceInOrder(items.filter(item => keys.has(item.id)), false)
    } else {
      const at = progress.queue.findIndex(id => sourceId(id) === sourceId(action.key))
      if (at < 0) {
        extra.practiceInOrder(items.filter(item => item.id === action.key), false)
        return
      }
      await progress.save([...progress.queue.slice(at), ...progress.queue.slice(0, at)], {}, progress.skip, undefined, true)
    }
  }
  const round = useTrainingRound(items, progress, false, onRefresh, {
    autoAdvance: autoAdvance && !menuOpen && !extra.open,
    workbook: {
      title, completed, onClose, trigger,
      menu: (active, disabled) => <>
        {!!extra.remaining && <Button color="teal" variant="soft" disabled={disabled}
          onClick={extra.resume}>继续加练 · 剩 {extra.remaining} 题</Button>}
        <WorkbookMenu limited={book.limited} disabled={disabled} current={sourceId(active.id)}
          autoAdvance={autoAdvance} onAutoAdvance={onAutoAdvance} onOpenChange={setMenuOpen}
          rows={items.map(item => ({
            key: item.id, unit: item.unit, lessonKey: item.lessonKey,
            group: item.story ? undefined : groupName(item), done: book.done(item), wrong: needsRetry(item, state.results),
          }))} onAction={action => void act(action)} />
      </>,
    },
  })
  return <>{round.dialogs}{extra.dialogs}</>
}

const grid = 'grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 sm:gap-4'
const icon = 'size-10 shrink-0 object-contain sm:size-12'

export default function WorkbookShelf({ owner, range, onRange, history, dailyWords, busy, onWriting, onRefresh, ...advance }: ShelfProps) {
  const { lessonGroups, chars, reviewHolds, isCharDataReady, charDataError } = useChineseContext()
  const state = useReviewProgress(owner, false, history.sharedIds)
  const [active, setActive] = useState<{ section: Section; trigger: HTMLElement | null }>()
  const catalog = useMemo(() => {
    if (!isCharDataReady) return []
    const bank = buildReview(lessonGroups, chars, reviewHolds, dailyWords ?? [])
    const rows = [...bank.items, ...bank.words.optional]
    return [...sectionKeys, 'picture' as const].map(section => {
      const items = rows.filter(item => isPictureWriting(item) ? section === 'picture' : sectionOf(item.topic) === section)
      if (section !== 'picture') items.sort((a, b) => a.unit - b.unit)
      return { section, items: [...new Map(items.map(item => [sourceId(item.id), item])).values()] }
    })
  }, [isCharDataReady, lessonGroups, chars, reviewHolds, dailyWords])
  // Older single-topic and mixed queues stay available under their original run IDs.
  const customItems = useMemo(() => [
    ...catalog.filter(book => book.section !== 'picture').flatMap(book => book.items),
    ...history.mistakes, ...history.missed,
  ], [catalog, history.mistakes, history.missed])
  const custom = useTrainingRound(customItems, state, !!history.loading || !!history.error, onRefresh, { autoAdvance: advance.autoAdvance })
  const books = catalog.map(({ section, items }) => reviewBook(section, items, state, range))
  const opened = books.find(book => book.section === active?.section)
  const blocked = busy || state.saving || !!active
  async function open(book: ReturnType<typeof reviewBook>) {
    const trigger = document.activeElement as HTMLElement
    if (!book.pending.length) {
      const skip = book.unpracticed.length > 0
      const ids = exerciseBank(skip ? book.unpracticed : book.items).map(item => item.id)
      if (!await book.progress.save(ids, {}, skip)) return
    }
    setActive({ section: book.section, trigger })
  }
  function card(book: ReturnType<typeof reviewBook>) {
    return <BookCard key={book.section} title={book.title} image={<ReviewIllustration name={book.section} className={icon} />}
      completed={book.completed} total={book.items.length} started={book.started}
      disabled={blocked} onOpen={() => void open(book)} />
  }
  const ready = isCharDataReady && state.ready && !history.loading && !history.error
  return <>
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="mr-auto text-xl font-black">专项练习册</h2>
      <Button asChild color="orange" size="3"><Link href="/chinese/g2a/special?mode=custom" prefetch={false}>
        <LearningIcon name="plan" size={20} />自定义练习
      </Link></Button>
      <Button asChild color="orange" variant="soft" size="3"><Link href="/chinese/g2a/special?view=summary" prefetch={false}>全册总结</Link></Button>
    </div>
    <WorkbookRangeFilter owner={owner} range={range} onChange={onRange} disabled={blocked} />
    {state.error && !opened && !custom.open && <p role="alert" className="flex items-center gap-2 text-red-800">
      {state.error}<Button variant="soft" color="red" onClick={state.retry}>重新加载</Button>
    </p>}
    <section className="space-y-3">
      <h3 className="text-lg font-black">手写练习</h3>
      {history.loading && <p role="status">正在读取练习记录…</p>}
      <div className={grid}>
        {history.books?.map(book => <BookCard key={book.kind} title={specialKindLabels[book.kind]}
          image={<Image src={kindIllustrations[book.kind]} alt="" width={48} height={48} unoptimized className={icon} />}
          completed={book.questions.filter(row => row.done).length} total={book.questions.length} started={!!book.resumeId}
          disabled={blocked} onOpen={() => onWriting(book)} />)}
      </div>
    </section>
    <section className="space-y-3">
      <h3 className="text-lg font-black">综合练习</h3>
      {ready ? <div className={grid}>{books.filter(book => book.section !== 'picture').map(card)}</div>
        : !history.error && !state.error && <p role="status">{charDataError ?? '正在读取题目和进度…'}</p>}
    </section>
    {ready && <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-black">看图写话</h3>
        <Button asChild color="orange" variant="soft"><Link href="/chinese/g2a/special?topic=picture-writing" prefetch={false}>选图、范文与作品集</Link></Button>
      </div>
      <div className={grid}>{books.filter(book => book.section === 'picture').map(card)}</div>
    </section>}
    {ready && !isLimited(range) && !!custom.remaining && <StickerCard as="section" size="sm" className="flex flex-wrap items-center gap-3">
      <div className="min-w-32 flex-1">
        <h3 className="font-black">上次自定义自测</h3>
        <p className="text-sm text-text-secondary">{custom.nextItem?.title} · 剩 {custom.remaining} 题</p>
      </div>
      <Button color="orange" variant="soft" disabled={blocked} onClick={custom.resume}>继续原题单</Button>
    </StickerCard>}
    {custom.dialogs}
    {opened && <Reader book={opened} state={state} onClose={() => setActive(undefined)}
      trigger={active?.trigger ?? null} onRefresh={onRefresh} {...advance} />}
  </>
}
