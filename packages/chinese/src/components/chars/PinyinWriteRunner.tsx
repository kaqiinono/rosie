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

type WordResult = boolean | 'practice'
type Cell = { mistakes: number | null; assisted: boolean; attempt: number }

interface PinyinWriteRunnerProps {
  item: PinyinWriteQuizItem
  onComplete: (result: WordResult) => void
}

export default function PinyinWriteRunner(props: PinyinWriteRunnerProps) {
  const { id, word, pinyin } = props.item
  return <WriteItem key={JSON.stringify([id, word, pinyin])} {...props} />
}

function WriteItem({ item, onComplete }: PinyinWriteRunnerProps) {
  const segments = useMemo(() => splitWordChars(item.word, item.pinyin), [item.word, item.pinyin])
  const size = writerSize(segments.length)

  const [cells, setCells] = useState<Cell[]>(() =>
    segments.map(() => ({ mistakes: null, assisted: false, attempt: 0 })),
  )
  const doneCount = cells.filter(cell => cell.mistakes !== null).length
  const practice = cells.some(cell => cell.assisted)
  const result = !cells.length || doneCount < cells.length ? null
    : practice ? 'practice' : cells.every(cell => cell.mistakes === 0)
  const finishedRef = useRef(false)
  const completeRef = useRef(onComplete)
  useEffect(() => { completeRef.current = onComplete }, [onComplete])

  const finish = useCallback((outcome: WordResult) => {
    if (finishedRef.current) return
    finishedRef.current = true
    completeRef.current(outcome)
  }, [])

  // Wrong answers reveal the word in place and keep flowing: auto-advance after
  // 3s (same rule as 专项练习); the button still allows continuing immediately.
  useEffect(() => {
    if (result === null) return
    if (result !== false) return finish(result)
    const timer = window.setTimeout(() => finish(false), 3000)
    return () => window.clearTimeout(timer)
  }, [result, finish])

  function handleCharComplete(index: number, mistakes: number, assisted: boolean) {
    setCells(prev => prev.map((cell, i) => i === index
      ? { ...cell, mistakes, assisted: cell.assisted || assisted } : cell))
  }

  function retryChar(index: number) {
    // Rewriting clears this grid's ink but keeps help used on the same word.
    setCells(prev => prev.map((cell, i) => i === index
      ? { ...cell, mistakes: null, attempt: cell.attempt + 1 } : cell))
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <StickerCard tone="mint" radius="md" className="text-center">
        <p className="text-sm font-semibold text-teal-700">看拼音，按笔顺写出词语</p>
        <p className="mt-2 text-2xl font-black tracking-wide text-teal-900 sm:text-3xl">
          {item.pinyin}
        </p>
        <p className="mt-2 text-xs font-semibold text-teal-800">
          已写 {doneCount} / {segments.length} 字
          {practice && ' · 辅助练习，整词不计分'}
        </p>
      </StickerCard>

      <div
        className={clsx(
          'flex flex-wrap justify-center gap-3 sm:gap-4',
          segments.length > 4 && 'gap-2',
        )}
      >
        {segments.map((seg, index) => {
          const { mistakes, assisted, attempt } = cells[index]
          const done = mistakes !== null

          return (
            <div
              key={`${item.id}::${index}::${seg.char}`}
              className={clsx(
                'flex flex-col items-center rounded-2xl border-2 p-2 transition',
                done && !practice && mistakes === 0 && 'border-emerald-300 bg-emerald-50',
                done && !practice && mistakes > 0 && 'border-amber-300 bg-amber-50',
                (!done || practice) && 'border-teal-200 bg-white',
              )}
            >
              <p className="mb-1 min-h-5 text-sm font-black text-teal-800">{seg.pinyin}</p>
              <CharWriter
                key={`${item.id}::${index}::${attempt}`}
                char={seg.char}
                mode="quiz"
                showOutline={false}
                size={size}
                onQuizComplete={({ totalMistakes, assisted }) => handleCharComplete(index, totalMistakes, assisted)}
              />
              {done && (
                <div className="flex flex-col items-center gap-1">
                  <p className="text-[10px] font-bold text-text-secondary">
                    {assisted ? '辅助练习完成' : practice || mistakes === 0 ? '写好了' : `有 ${mistakes} 处笔误`}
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
              )}
            </div>
          )
        })}
      </div>

      {result === false && (
        <StickerCard tone="danger" size="sm" radius="md" className="text-center">
          <p className="text-sm font-bold text-rose-700">再想想看～正确答案是「{item.word}」</p>
          <p role="status" className="mt-1 text-xs font-bold text-rose-400">3 秒后自动进入下一题</p>
          <Button
            type="button"
            onClick={() => finish(false)}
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
