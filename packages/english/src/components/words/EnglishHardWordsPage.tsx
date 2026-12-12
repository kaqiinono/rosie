'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { BookOpen, Check, DarkScope, LoadingOverlay, Play, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { useWordsContext } from '../../WordsContext'
import { useEnglishWrong } from '../../hooks/useEnglishWrong'
import { useHardWords } from '../../hooks/useHardWords'
import { useHardWordReviews } from '../../hooks/useHardWordReviews'
import { englishPlanToday } from '../../utils/englishPlanDate'
import {
  reviewQuestion, savedForReview, todayReview, wrongForReview,
  type HardReviewItem, type HardReviewProgress, type ReviewQuestionData,
} from '../../utils/hard-word-review'
import { vocabularyEvidence } from './useQuizRunner'
import Notebook from './hard/Notebook'
import ReviewRound from './hard/ReviewRound'

const emptyProgress = new Map<string, HardReviewProgress>()

function DailyPractice({ plan, nextDate, hasWords, studied, corrected, onStart }: {
  plan: ReturnType<typeof todayReview>
  nextDate?: string
  hasWords: boolean
  studied: number
  corrected: number
  onStart: () => void
}) {
  const count = plan.group.length
  const title = count ? '今天练 ' + count + ' 个词' : hasWords ? '今天的复习完成啦！' : '收下第一个难词吧'
  return <DarkScope appearance="light">
    <StickerCard as="section" tone="danger" elevation="lg"
      className="grid grid-cols-[auto_1fr] items-center gap-4 sm:grid-cols-[auto_1fr_auto] sm:gap-6">
      <Image src="/english-adventure/notebook.webp" width={108} height={108} alt="" unoptimized
        className="size-16 -rotate-6 sm:size-24" />
      <div className="min-w-0 space-y-2">
        <h2 className="text-2xl font-bold text-rose-950 sm:text-3xl">{title}</h2>
        {(studied > 0 || corrected > 0) && <p className="flex items-center gap-2 text-sm font-bold text-emerald-800">
          <Check size={18} className="shrink-0" aria-hidden />
          今天{[studied && '已练 ' + studied + ' 个收藏词', corrected && '改正 ' + corrected + ' 个错词']
            .filter(Boolean).join(' · ')}
        </p>}
        {count > 0 ? <>
          {!studied && !corrected && <p className="text-sm text-rose-900">先自己想一想，卡住了再听提示。</p>}
          <div className="flex flex-wrap items-center gap-2">
            {plan.due > 0 && <Badge radius="full" color="orange" size="2">到期 {plan.due}</Badge>}
            {plan.mistakes > 0 && <Badge radius="full" color="ruby" size="2">本册待改 {plan.mistakes}</Badge>}
            {plan.fresh > 0 && <Badge radius="full" color="blue" size="2">未练收藏 {plan.fresh}</Badge>}
          </div>
        </> : <p className="text-sm text-rose-900">
          {!hasWords ? '读故事、看电影或学课文时，选中不熟悉的词就能收藏。'
            : nextDate ? '下次复习在 ' + nextDate.slice(5).replace('-', '/') + '，也可以自己选词练习。'
              : '本册错词都已改正，可以去故事屋读一读。'}
        </p>}
      </div>
      {count > 0 ? <Button type="button" color="ruby" size="4" className="col-span-2 sm:col-span-1" onClick={onStart}>
        <Play size={19} fill="currentColor" aria-hidden />开始复习
      </Button> : <Button asChild size="3" color="ruby" className="col-span-2 sm:col-span-1">
        <Link href="/stories"><BookOpen size={18} aria-hidden />去故事屋</Link>
      </Button>}
    </StickerCard>
  </DarkScope>
}

function LoadError({ label, retry }: { label: string; retry: () => void }) {
  return <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--orange-11)]">
    {label}暂时无法读取
    <Button type="button" variant="soft" onClick={retry}>重试</Button>
  </div>
}

function HardWords({ userId }: { userId: string }) {
  const { user, vocab, masteryMap, recordBatch, isVocabLoading, selStage, entryScopeError, entryScopeIndexReady } = useWordsContext()
  const mistakes = useEnglishWrong(user)
  const collection = useHardWords()
  const reviews = useHardWordReviews(userId)
  const { today } = reviews
  const progress = reviews.progress ?? emptyProgress
  const [practiced, setPracticed] = useState(() => new Set<string>())
  const [round, setRound] = useState<{ initial: ReviewQuestionData[]; pool: string[] }>()
  const saved = useMemo(() => savedForReview(collection.savedWords, progress, today),
    [collection.savedWords, progress, today])
  const wrong = useMemo(() => wrongForReview(mistakes.rows, vocab, masteryMap), [mistakes.rows, vocab, masteryMap])
  const plan = todayReview(saved, wrong, progress, today, practiced)
  const studied = saved.filter(item => progress.get(item.id)?.reviewed_on === today).length
  const corrected = wrong.filter(({ row }) => row.resolved && row.resolvedAt && englishPlanToday(new Date(row.resolvedAt)) === today).length

  function start(items: HardReviewItem[]) {
    const pool = [...saved.map(item => item.term), ...vocab.map(word => word.word)]
    const initial = items.map(item => reviewQuestion(item, pool, item.kind === 'saved' ? progress.get(item.id)?.streak ?? 0 : 0))
    setRound({ initial, pool })
  }

  const pending = (collection.isLoading && !saved.length) || mistakes.isLoading || (!reviews.progress && !reviews.failed)
    || (!entryScopeError && isVocabLoading && (!entryScopeIndexReady || !!selStage))
  const error = Boolean(collection.error || mistakes.error || entryScopeError || reviews.failed)
  const hasWords = !!(saved.length || wrong.length)

  return <div className="relative z-1 mx-auto max-w-[1280px] pt-3 pb-16">
    <h1 className="sr-only">难词本</h1>
    {collection.failures.map(failure => <LoadError key={failure.label} {...failure} />)}
    {reviews.failed && <LoadError label="收藏词复习进度" retry={reviews.retry} />}
    {Boolean(mistakes.error) && <LoadError label="本册错词" retry={mistakes.refetch} />}
    {Boolean(entryScopeError) && <LoadError label="教材" retry={() => window.location.reload()} />}
    {pending ? <div className="flex min-h-[50vh]"><LoadingOverlay visible placement="content" appearance="quiet" /></div> : <>
      {collection.isLoading && <p role="status" className="text-sm text-[var(--gray-11)]">正在加载其余收藏…</p>}
      {!collection.isLoading && !error && <DailyPractice plan={plan} hasWords={hasWords} nextDate={progress.get(saved[0]?.id)?.due_on}
        studied={studied} corrected={corrected} onStart={() => start(plan.group)} />}
      {(hasWords || !error) && <Notebook key={selStage} saved={saved} wrong={wrong} today={today} progress={progress}
        progressUnavailable={reviews.failed} onStart={start} onRemove={mistakes.removeWrong} />}
    </>}
    {round && <ReviewRound {...round} save={reviews.save} onClose={() => setRound(undefined)}
      onTextbook={({ id, entry }, correct, assisted, type) => {
        setPracticed(previous => new Set(previous).add(id))
        if (assisted) return
        const answeredAt = new Date().toISOString()
        const evidence = vocabularyEvidence({ word: entry, type }, { finalCorrect: correct, usedRetry: false, answeredAt }, false)
        recordBatch([{ entry, correct, answeredAt, evidence }])
      }} />}
  </div>
}

export default function EnglishHardWordsPage() {
  const { user } = useWordsContext()
  return user ? <div className="px-3 md:px-4">
    <HardWords key={user.id} userId={user.id} />
  </div> : null
}
