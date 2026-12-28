'use client'

import { FavoriteButton } from '../../favorites/FavoriteButton'
import { useActiveChineseBook } from '../../hooks/useActiveChineseBook'
import { soundFavorite } from '../../favorites/questions'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { buildPinyinOptions, hashSeed } from '../../utils/chinese-helpers'
import { Button } from '@rosie/ui/themes'
import { PracticeScore, StickerCard } from '@rosie/ui'

export interface CharQuizItem {
  char: string
  pinyin: string
  charKey: string
  phrases?: string[]
  alternatives?: string[]
  track?: 'recognize' | 'write'
  lessonTitle?: string
}

type CharQuizAnswer = { charKey: string; correct: boolean; answeredAt: string }

interface CharQuizRunnerProps {
  items: CharQuizItem[]
  /** Pool of pinyin strings for distractors; defaults to all item pinyins. */
  pinyinPool?: string[]
  onAnswer?: (result: CharQuizAnswer) => void
  onComplete?: (results: CharQuizAnswer[]) => void
}

export default function CharQuizRunner({ items, pinyinPool, onAnswer, onComplete }: CharQuizRunnerProps) {
  const book = useActiveChineseBook()
  const pool = pinyinPool ?? items.map((i) => i.pinyin)
  const [idx, setIdx] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [results, setResults] = useState<CharQuizAnswer[]>([])

  const current = items[idx]
  const options = useMemo(() => {
    if (!current) return []
    const seed = hashSeed(current.charKey, 7)
    return buildPinyinOptions(current, pool, seed)
  }, [current, pool])

  const answered = selected !== null
  const finished = idx >= items.length

  const handleSelect = useCallback(
    (choice: string) => {
      if (!current || answered) return
      setSelected(choice)
      const correct = choice === current.pinyin
      const answeredAt = new Date().toISOString()
      const answer = { charKey:current.charKey, correct, answeredAt }
      onAnswer?.(answer)
      setResults((prev) => [...prev, answer])
    },
    [answered, current, onAnswer],
  )

  const handleNext = useCallback(() => {
    const nextResults = results
    if (idx + 1 >= items.length) {
      onComplete?.(nextResults)
      setIdx(items.length)
      return
    }
    setIdx((i) => i + 1)
    setSelected(null)
  }, [idx, items.length, onComplete, results])

  useEffect(() => {
    if (!current || selected !== current.pinyin) return
    const timer = window.setTimeout(handleNext, 500)
    return () => window.clearTimeout(timer)
  }, [current, selected, handleNext])

  if (items.length === 0) {
    return <p className="text-center text-sm text-text-secondary">暂无测验题目</p>
  }

  if (finished) {
    const score = results.filter((r) => r.correct).length
    return (
      <StickerCard tone="success" size="lg" radius="md" className="mx-auto max-w-md text-center">
        <p className="text-lg font-bold text-emerald-800">完成！</p>
        <PracticeScore correct={score} graded={results.length} />
      </StickerCard>
    )
  }

  if (!current) return null

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <div className="flex justify-center"><FavoriteButton question={soundFavorite(book,current,pool,options)} /></div>
      <div className="text-center">
        <p className="text-xs font-semibold tracking-wide text-text-muted">
          第 {idx + 1} / {items.length} 题
        </p>
        <p className="mt-3 text-sm text-text-secondary">
          {current.phrases?.length ? '选出这个字在词里的读音'
            : current.track && current.lessonTitle
              ? `《${current.lessonTitle}》· 选出${current.track === 'write' ? '写字表' : '识字表'}的单字读音`
              : '选出正确的拼音'}
        </p>
        <div className="mt-4 flex justify-center">
          <span className="cn-grid-cell cn-grid-cell-quiz">{current.char}</span>
        </div>
        {current.phrases && current.phrases.length > 0 && (
          <div className="mt-3 flex flex-wrap justify-center gap-2" aria-label="组词提示">
            {current.phrases.slice(0, 3).map((phrase) => (
              <span
                key={phrase}
                className="rounded-full border-2 border-sky-200 bg-sky-50 px-3 py-1 text-base font-extrabold text-sky-900"
              >
                {phrase}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {options.map((opt) => {
          const isCorrect = opt === current.pinyin
          const isChosen = selected === opt
          return (
            <Button
              key={opt}
              type="button"
              aria-disabled={answered}
              onClick={() => {
                if (!answered) handleSelect(opt)
              }}
              variant={!answered ? 'outline' : isCorrect || isChosen ? 'solid' : 'soft'}
              color={!answered ? 'gray' : isCorrect ? 'jade' : isChosen ? 'red' : 'gray'}
              size="3"
              radius="full"
              className="w-full"
            >
              {opt}
            </Button>
          )
        })}
      </div>

      {answered && (
        <Button type="button" onClick={handleNext} variant="solid" color="sky" size="3">
          {idx + 1 >= items.length ? '查看结果' : '下一题'}
        </Button>
      )}
    </div>
  )
}
