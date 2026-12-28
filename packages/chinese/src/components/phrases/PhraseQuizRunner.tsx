'use client'

import { useCallback, useMemo, useState } from 'react'
import { useAuth } from '@rosie/core'
import { FavoriteButton } from '../../favorites/FavoriteButton'
import { useActiveChineseBook } from '../../hooks/useActiveChineseBook'
import { creditCharacters } from '../../utils/chineseRewards'
import type { PhraseQuizItem } from '../../utils/chinese-phrase-helpers'
import { buildPhraseOptions } from '../../utils/chinese-phrase-helpers'
import { hashSeed } from '../../utils/chinese-helpers'
import QuizBlankSentence, { useBlankPreview } from '../chars/QuizBlankSentence'
import { Button } from '@rosie/ui/themes'
import { PracticeCompanion, PracticeScore, StickerCard } from '@rosie/ui'

interface PhraseQuizRunnerProps {
  items: PhraseQuizItem[]
  charPool: string[]
  onComplete?: (results: { id: string; correct: boolean }[]) => void
}

export default function PhraseQuizRunner({ items, charPool, onComplete }: PhraseQuizRunnerProps) {
  const { user } = useAuth()
  const book = useActiveChineseBook()
  const [idx, setIdx] = useState(0)
  const [wrongFeedback, setWrongFeedback] = useState<{
    selected: string
    correct: string
  } | null>(null)
  const [results, setResults] = useState<{ id: string; correct: boolean }[]>([])

  const current = items[idx]
  const options = useMemo(() => {
    if (!current) return []
    const seed = hashSeed(current.id, 11)
    return buildPhraseOptions(current, charPool, seed)
  }, [current, charPool])

  const { value: preview, show } = useBlankPreview(current?.id)
  const selected = wrongFeedback?.selected ?? preview
  const locked = selected !== undefined
  const finished = idx >= items.length

  const handleSelect = useCallback(
    (choice: string) => {
      if (!current || locked) return
      const correct = choice === current.answer
      const nextResults = [...results, { id: current.id, correct }]
      setResults(nextResults)
      if (correct) {
        if (user) void creditCharacters(user.id,book,['choice:'+current.id])
          .catch(error => console.error('[chinese] 组词奖励保存失败',error))
        setWrongFeedback(null)
        show(choice, () => {
          if (idx + 1 >= items.length) onComplete?.(nextResults)
          setIdx(idx + 1)
        })
      } else {
        setWrongFeedback({ selected: choice, correct: current.answer })
      }
    },
    [current, idx, items.length, locked, onComplete, results, show, user, book],
  )

  if (items.length === 0) {
    return <p className="text-center text-sm text-text-secondary">暂无词语题目</p>
  }

  if (finished) {
    const score = results.filter((r) => r.correct).length
    return (
      <div className="mx-auto max-w-md">
        <PracticeCompanion subject="chinese" track="characters" compact />
        <StickerCard tone="success" size="lg" radius="md" className="mx-auto max-w-md text-center">
          <p className="text-lg font-bold text-emerald-800">完成！</p>
          <PracticeScore correct={score} graded={results.length} />
        </StickerCard>
      </div>
    )
  }

  if (!current) return null

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <PracticeCompanion subject="chinese" track="characters" compact />
      <div className="flex justify-center">
        <FavoriteButton question={{book, question_key:'choice:'+current.id, category:'组词', title:current.display,
          payload:{type:'choice',prompt:current.display,answer:current.answer,lesson:current.lessonKey,options}}}/>
      </div>
      <div className="text-center">
        <p className="text-xs font-semibold tracking-wide text-text-muted">
          第 {idx + 1} / {items.length} 题
          <span className="ml-2 text-violet-600">
            {current.source === 'recall' ? '读一读记一记' : '组词'}
          </span>
        </p>
        <p className="mt-3 text-sm font-semibold text-violet-700">选出虚线上应填的字</p>
        <div className="mt-4">
          <QuizBlankSentence display={current.display} selection={selected} size="lg" />
        </div>
        <p className="mt-2 text-xs text-text-muted">{current.lessonTitle}</p>
      </div>

      <div className="grid grid-cols-4 gap-3">
        {options.map((opt) => {
          const isCorrect = opt === current.answer
          const isChosen = selected === opt
          return (
            <Button
              key={opt}
              type="button"
              aria-disabled={locked}
              onClick={() => {
                if (!locked) handleSelect(opt)
              }}
              variant={!locked ? 'outline' : isCorrect || isChosen ? 'solid' : 'soft'}
              color={!locked ? 'gray' : isCorrect ? 'jade' : isChosen ? 'red' : 'gray'}
              size="4"
              radius="full"
              className="w-full"
            >
              {opt}
            </Button>
          )
        })}
      </div>

      {wrongFeedback && (
        <StickerCard tone="danger" size="sm" radius="md" className="text-center">
          <p className="text-sm font-bold text-rose-700">
            再想想看～正确答案是「{wrongFeedback.correct}」
          </p>
          <Button
            type="button"
            onClick={() => {
              setWrongFeedback(null)
              if (idx + 1 >= items.length) {
                onComplete?.(results)
                setIdx(items.length)
              } else {
                setIdx((i) => i + 1)
              }
            }}
            variant="solid"
            color="violet"
            size="3"
            className="mt-3"
          >
            {idx + 1 >= items.length ? '查看结果' : '下一题'}
          </Button>
        </StickerCard>
      )}
    </div>
  )
}
