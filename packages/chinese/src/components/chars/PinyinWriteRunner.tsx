'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import type { PinyinWriteQuizItem } from '../../utils/chinese-pinyin-write-helpers'
import { alignWordPinyin } from '../../utils/chinese-word-pinyin'
import CharWriter from './CharWriter'
import { Button } from '@rosie/ui/themes'
import { StickerCard } from '@rosie/ui'

function splitWordChars(word: string, pinyin: string): { char: string; pinyin: string }[] {
  const chars = [...word]
  const syllables = alignWordPinyin(word, pinyin)
  return chars.map((char, i) => ({ char, pinyin: syllables?.[i] ?? '' }))
}

function writerSize(charCount: number): number {
  if (charCount <= 2) return 168
  if (charCount <= 4) return 140
  return 112
}

interface PinyinWriteRunnerProps {
  item: PinyinWriteQuizItem
  onComplete: (correct: boolean) => void
}

export default function PinyinWriteRunner(props: PinyinWriteRunnerProps) {
  const { id, word, pinyin } = props.item
  return <WriteItem key={JSON.stringify([id, word, pinyin])} {...props} />
}

function WriteItem({ item, onComplete }: PinyinWriteRunnerProps) {
  const segments = useMemo(() => splitWordChars(item.word, item.pinyin), [item.word, item.pinyin])
  const size = writerSize(segments.length)

  /** null = not yet written; number = mistake count for that char */
  const [charMistakes, setCharMistakes] = useState<(number | null)[]>(() =>
    segments.map(() => null),
  )
  const [writerAttempts, setWriterAttempts] = useState<number[]>(() => segments.map(() => 0))
  const [showWrongSummary, setShowWrongSummary] = useState(false)
  const finishedRef = useRef(false)
  const autoAdvanceFired = useRef(false)

  // Wrong answers reveal the word in place and keep flowing: auto-advance after
  // 3s (same rule as 专项练习); the button still allows continuing immediately.
  useEffect(() => {
    if (!showWrongSummary) return
    autoAdvanceFired.current = false
    const timer = window.setTimeout(() => {
      if (autoAdvanceFired.current) return
      autoAdvanceFired.current = true
      onComplete(false)
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [showWrongSummary, onComplete])

  const handleCharComplete = useCallback(
    (index: number, totalMistakes: number) => {
      setCharMistakes((prev) => {
        const next = [...prev]
        next[index] = totalMistakes
        const allDone = next.every((m) => m !== null)
        if (allDone && !finishedRef.current) {
          finishedRef.current = true
          const correct = next.every((m) => m === 0)
          if (correct) {
            onComplete(true)
          } else {
            setShowWrongSummary(true)
          }
        }
        return next
      })
    },
    [onComplete],
  )

  const retryChar = useCallback((index: number) => {
    finishedRef.current = false
    setCharMistakes((prev) => {
      const next = [...prev]
      next[index] = null
      return next
    })
    setWriterAttempts((prev) => {
      const next = [...prev]
      next[index] += 1
      return next
    })
  }, [])

  const doneCount = charMistakes.filter((m) => m !== null).length

  return (
    <div className="flex flex-1 flex-col gap-4">
      <StickerCard tone="mint" radius="md" className="text-center">
        <p className="text-sm font-semibold text-teal-700">看拼音，按笔顺写出词语</p>
        <p className="mt-2 text-2xl font-black tracking-wide text-teal-900 sm:text-3xl">
          {item.pinyin}
        </p>
        <p className="mt-2 text-xs font-semibold text-teal-800">
          已写 {doneCount} / {segments.length} 字
        </p>
      </StickerCard>

      <div
        className={clsx(
          'flex flex-wrap justify-center gap-3 sm:gap-4',
          segments.length > 4 && 'gap-2',
        )}
      >
        {segments.map((seg, index) => {
          const mistakes = charMistakes[index]
          const done = mistakes !== null

          return (
            <div
              key={`${item.id}::${index}::${seg.char}`}
              className={clsx(
                'flex flex-col items-center rounded-2xl border-2 p-2 transition',
                done && mistakes === 0 && 'border-emerald-300 bg-emerald-50',
                done && mistakes > 0 && 'border-amber-300 bg-amber-50',
                !done && 'border-teal-200 bg-white',
              )}
            >
              <p className="mb-1 min-h-5 text-sm font-black text-teal-800">{seg.pinyin}</p>
              {done ? (
                <div className="flex flex-col items-center gap-1">
                  <span
                    className={clsx(
                      'flex items-center justify-center rounded-xl border-2 bg-white text-4xl font-black',
                      mistakes === 0
                        ? 'border-emerald-300 text-emerald-800'
                        : 'border-amber-300 text-amber-800',
                    )}
                    style={{ width: size + 24, height: size + 24 }}
                  >
                    {seg.char}
                  </span>
                  <p className="text-[10px] font-bold text-text-secondary">
                    {mistakes === 0 ? '写好了' : `有 ${mistakes} 处笔误`}
                  </p>
                  <Button
                    type="button"
                    onClick={() => retryChar(index)}
                    variant="ghost"
                    color="teal"
                    size="1"
                  >
                    重写
                  </Button>
                </div>
              ) : (
                <CharWriter
                  key={`${item.id}::${index}::${writerAttempts[index]}`}
                  char={seg.char}
                  mode="quiz"
                  size={size}
                  onQuizComplete={({ totalMistakes }) => handleCharComplete(index, totalMistakes)}
                />
              )}
            </div>
          )
        })}
      </div>

      {showWrongSummary && (
        <StickerCard tone="danger" size="sm" radius="md" className="text-center">
          <p className="text-sm font-bold text-rose-700">再想想看～正确答案是「{item.word}」</p>
          <p role="status" className="mt-1 text-xs font-bold text-rose-400">3 秒后自动进入下一题</p>
          <Button
            type="button"
            onClick={() => {
              autoAdvanceFired.current = true
              onComplete(false)
            }}
            variant="solid"
            color="orange"
            size="2"
            className="mt-3"
          >
            下一题
          </Button>
        </StickerCard>
      )}
    </div>
  )
}
