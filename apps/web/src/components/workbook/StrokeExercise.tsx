'use client'

import { useCallback, useEffect, useState } from 'react'
import { CharacterChoiceExercise } from '@rosie/chinese'
import { Button } from '@rosie/ui/themes'
import type { Entry } from '../workbook-preview/practice'
import type { Question } from '../workbook-preview/sheets'

// 用同一方格画出笔形，避免依赖设备的 CJK 笔画字体。
const paths: Record<string, string> = {
  横: 'M5 21L35 19',
  竖: 'M20 5V35',
  提: 'M7 30L33 10',
  撇: 'M30 5Q26 24 7 34',
  捺: 'M6 6Q18 30 34 33',
  点: 'M14 12Q22 17 25 27',
  撇折: 'M23 5L7 29L34 24',
  撇点: 'M23 5L10 22Q23 25 32 34',
  竖折: 'M8 6V32L34 31',
  横折: 'M6 9L32 8L30 33',
  横撇: 'M6 9L33 8Q26 26 9 34',
  横钩: 'M5 14L35 12L27 23',
  竖钩: 'M22 5V34L14 28',
  横折钩: 'M5 9L33 8Q32 27 28 34L20 28',
  竖弯钩: 'M9 5V24Q9 33 17 33H30Q34 33 34 22',
  竖折撇: 'M12 5L9 15L32 14Q29 28 12 35',
  竖折折钩: 'M10 5L8 16L33 15Q32 28 28 35L21 30',
}

function strokeOption(name: string) {
  return <span className="flex items-center gap-1 text-base font-bold sm:gap-3 sm:text-xl">
    <svg viewBox="0 0 40 40" aria-hidden className="size-8 shrink-0 sm:size-10">
      <path d={paths[name]} stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    </svg>
    {name}
  </span>
}

function shuffle(options: string[]) {
  const result = [...options]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const previous = result[i]
    result[i] = result[j]
    result[j] = previous
  }
  return result
}

export default function StrokeExercise({ question, entry, disabled, onSubmit, onRetry, onCompare, onAdvance }: {
  question: Question
  entry?: Entry
  disabled: boolean
  onSubmit: (value: string, options: string[]) => void
  onRetry: () => void
  onCompare: () => void
  onAdvance?: () => void
}) {
  const selection = entry?.text
  const [options, setOptions] = useState(() => {
    const pool = question.fields[0].options!
    const saved = entry?.strokeOptions
    return saved?.length === pool.length && pool.every(name => saved.includes(name)) ? saved : shuffle(pool)
  })
  const [finished, setFinished] = useState(false)
  const finish = useCallback(() => setFinished(true), [])
  const correct = question.reference
  useEffect(() => {
    if (!finished || !selection || !onAdvance || disabled) return
    const timer = window.setTimeout(onAdvance, selection === correct ? 1000 : 3000)
    return () => window.clearTimeout(timer)
  }, [finished, selection, correct, onAdvance, disabled])

  const { char, number, tip } = question.stroke!
  return <div className="mx-auto max-w-xl">
    <CharacterChoiceExercise char={char} choice={{ options, correct, strokeNumber: number }}
      saved={selection} disabled={disabled} onSubmit={value => onSubmit(value, options)} onCompare={onCompare}
      renderOption={strokeOption} onSequenceEnd={finish}
      footer={<div className="space-y-2 text-center">
        {selection !== correct && <p className="text-base font-bold text-orange-900">{tip}</p>}
        <Button variant="soft" color="orange" disabled={disabled} onClick={() => {
          setOptions(shuffle(options))
          setFinished(false)
          onRetry()
        }}>清空这题重新练</Button>
      </div>}
    />
  </div>
}
