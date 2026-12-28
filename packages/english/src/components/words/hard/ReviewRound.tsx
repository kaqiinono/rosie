'use client'

import { useEffect, useRef, useState } from 'react'
import { AppDialog, Check, LearningIcon, RotateCw, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import {
  blankSentence, reviewQuestion, type HardReviewItem, type HardReviewProgress, type ReviewQuestionData, type WrongReviewItem,
} from '../../../utils/hard-word-review'
import SpeakButton from '../SpeakButton'
import ReviewQuestion, { type HardReviewQuizType } from './ReviewQuestion'

type Props = {
  initial: ReviewQuestionData[]
  pool: string[]
  save: (termKey: string, independent: boolean) => Promise<HardReviewProgress>
  onTextbook: (item: WrongReviewItem, correct: boolean, assisted: boolean, type: HardReviewQuizType) => void
  onClose: () => void
}

type Answer = { item: HardReviewItem; type: HardReviewQuizType; correct: boolean; independent: boolean }
type SaveState = 'idle' | 'pending' | 'failed' | HardReviewProgress

function Summary({ answers, count }: { answers: Answer[]; count: number }) {
  const first = answers.slice(0, count)
  const passed = first.filter(answer => answer.independent)
  const missed = first.filter(answer => !answer.independent)
  const repeated = answers.slice(count)
  return <div className="space-y-5">
    <div className="flex items-center justify-center gap-3 py-3">
      <LearningIcon name={missed.length ? 'wordCards' : 'crown'} size={44} />
      <h3 className="text-2xl font-bold">{missed.length ? '这一组练完啦' : '全部独立答对！'}</h3>
    </div>
    {[missed, passed].map(group => {
      if (!group.length) return null
      const needsWork = group === missed
      return <section key={String(needsWork)}>
        <h4 className="mb-2 flex items-center gap-2 font-bold">
          {needsWork ? <RotateCw size={18} /> : <Check size={18} />}
          {needsWork ? '还要再练' : '独立答对'} · {group.length}
        </h4>
        <StickerCard variant="quote" size="sm">
          <ul className="divide-y divide-[var(--gray-6)]">
            {group.map(({ item }, index) => <li key={item.id} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1 text-lg font-bold [overflow-wrap:anywhere]" lang="en">{item.term}</span>
              {needsWork && <Badge variant="soft" radius="full" color={repeated[index]?.independent ? 'jade' : 'amber'}>
                {repeated[index]?.independent ? '再练答对了' : '再想一想'}
              </Badge>}
              <SpeakButton entry={item.kind === 'wrong' ? item.entry : undefined} word={item.term} size="3" />
            </li>)}
          </ul>
        </StickerCard>
      </section>
    })}
    {missed.length > 0 && <p className="text-sm text-[var(--gray-11)]">
      只算第一次独立答对的词。再练帮你记牢，下一组再试试。
    </p>}
  </div>
}

export default function ReviewRound({ initial, pool, save, onTextbook, onClose }: Props) {
  const [queue, setQueue] = useState(initial)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [saving, setSaving] = useState<SaveState>('idle')
  const top = useRef<HTMLDivElement>(null)
  const current = queue[index]
  const retry = index >= initial.length
  const answer = answers[index]
  const total = retry ? queue.length - initial.length : initial.length
  const position = index + 1 - (retry ? initial.length : 0)

  useEffect(() => {
    top.current?.focus({ preventScroll: true })
    top.current?.scrollIntoView({ block: 'start' })
  }, [index, answer])

  useEffect(() => {
    if (!answer?.correct || answer.type === 'C' || saving === 'pending' || saving === 'failed') return
    const timer = window.setTimeout(() => {
      setIndex(index + 1)
      setSaving('idle')
    }, 500)
    return () => window.clearTimeout(timer)
  }, [answer, index, saving])

  async function persist({ item, independent }: Answer) {
    setSaving('pending')
    try {
      setSaving(await save(item.id, independent))
    } catch {
      setSaving('failed')
    }
  }

  function submit(correct: boolean, assisted: boolean, type: HardReviewQuizType) {
    if (answer) return
    const { item } = current
    const result = { item, type, correct, independent: correct && !assisted }
    setAnswers(previous => [...previous, result])
    // Exactly one reinforcement pass. Seeing the answer must not advance mastery.
    if (retry) return
    if (!result.independent) {
      const extra = reviewQuestion(item, pool, 0, true)
      setQueue(previous => [...previous, extra])
    }
    if (item.kind === 'saved') void persist(result)
    else onTextbook(item, correct, assisted, type)
  }

  function next() {
    setIndex(index + 1)
    setSaving('idle')
  }

  return <AppDialog open size="form" mobileFullscreen title={current ? '难词练习' : '本轮回顾'}
    icon={<LearningIcon name="learn" size={24} />} closeDisabled={saving === 'pending'}
    onOpenChange={open => { if (!open) onClose() }}
    footer={!current ? <Button type="button" size="3" onClick={onClose}>回到难词本</Button>
      : answer && <div className="space-y-3">
        {saving === 'failed' ? <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-sm text-[var(--red-11)]">这个词的进度没能保存。</p>
          <Button type="button" onClick={() => void persist(answer)}>重试保存</Button>
        </div> : <>
          {typeof saving === 'object' && <p role="status" className="text-center text-sm text-[var(--gray-11)]">
            下次复习 · {saving.due_on.slice(5).replace('-', '/')}
          </p>}
          <Button type="button" size="3" className="w-full" loading={saving === 'pending'} onClick={next}>
            {index + 1 === queue.length ? '看本轮结果' : index + 1 === initial.length ? '再练一次' : '下一题'}
          </Button>
        </>}
      </div>}>
    <div ref={top} tabIndex={-1} className="space-y-5 outline-none">
      {current ? <>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-sm text-[var(--gray-11)]">
            <span className="min-w-0 truncate">{current.item.kind === 'saved'
              ? answer ? current.item.sources[0].title : blankSentence(current.item.sources[0].title, current.item.term)
              : [current.item.entry.stage, current.item.entry.unit, current.item.entry.lesson].join(' · ')}</span>
            <span className="shrink-0 font-bold tabular-nums">{retry ? '再练' : '本轮'} {position} / {total}</span>
          </div>
          <Progress aria-label="练习进度" value={(position - (answer ? 0 : 1)) * 100 / total}
            size="2" color={retry ? 'violet' : 'amber'} />
        </div>
        <ReviewQuestion key={index} {...current} retry={retry} onAnswer={submit} />
      </> : <Summary answers={answers} count={initial.length} />}
    </div>
  </AppDialog>
}
