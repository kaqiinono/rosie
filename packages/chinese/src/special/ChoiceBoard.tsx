'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { CharacterJson } from 'hanzi-writer'
import { Check, RotateCw, StickerCard, X } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { loadWritingCharacter, WritingGrid, WritingLayers } from '../components/chars/WritingLayers'
import StrokeDemo from '../components/chars/StrokeDemo'
import { strokeNames } from '../utils/strokeName'
import type { CharacterChoice } from './characterChoices'
import StrokeOption from './StrokeOption'

function ChoiceCharacter({ char, choice, answered, reviewMs, onCompare, onSequenceEnd }: {
  char: string
  choice: CharacterChoice
  answered: boolean
  reviewMs?: number
  onCompare: () => void
  onSequenceEnd?: () => void
}) {
  const [data, setData] = useState<CharacterJson | null>()
  const [playing, setPlaying] = useState(() => typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const [run, setRun] = useState(0)
  const finish = useCallback(() => setPlaying(false), [])
  const index = choice.strokeNumber === undefined ? undefined : choice.strokeNumber - 1
  useEffect(() => {
    if (index === undefined) return
    let active = true
    loadWritingCharacter(char).then(value => {
      if (active) setData(strokeNames(char, value)[index] === choice.correct ? value : null)
    }).catch(() => { if (active) setData(null) })
    return () => { active = false }
  }, [char, choice.correct, index])

  const focus = answered ? index : undefined
  useEffect(() => {
    if (answered && data === null) onSequenceEnd?.()
  }, [answered, data, onSequenceEnd])
  if (data && focus !== undefined && onSequenceEnd) {
    return <div onClickCapture={onCompare}>
      <StrokeDemo char={char} data={data} size={128} edgeToEdge={false} startIndex={0}
        target={focus} onFinish={onSequenceEnd} />
    </div>
  }
  return <div className="flex flex-col items-center gap-2">
    <WritingGrid reference width="clamp(7rem, 22dvh, 11rem)">
      {data ? <WritingLayers char={char} characterData={data} label={focus === undefined ? char : `${char}的第${choice.strokeNumber}笔`}
        strokes={[]} view="reference" focusStroke={focus} hintStroke={playing ? focus : undefined}
        replay={playing && focus !== undefined ? {
          run, onEnd: finish, drawWithinMs: !run && reviewMs ? reviewMs * 0.8 : undefined,
        } : undefined} />
        : <span className="absolute inset-0 grid place-items-center text-[clamp(5rem,16dvh,8rem)] leading-none text-orange-900">{char}</span>}
    </WritingGrid>
    {focus !== undefined && (data ? <Button type="button" size="2" variant="soft" color="orange"
      onClick={() => { onCompare(); setRun(value => value + 1); setPlaying(true) }}>
      <RotateCw size={16} /> 再看第 {choice.strokeNumber} 笔
    </Button> : <span className="text-sm text-text-secondary">{data === null ? '笔画演示暂不可用' : '正在加载笔画…'}</span>)}
  </div>
}

type ChoiceProps = {
  char: string
  choice: CharacterChoice
  saved?: string
  reviewMs?: number
  nextStrokeChar?: string
  strokeRetryKey?: string
  disabled: boolean
  onSubmit: (selection: string) => void
  onCompare: () => void
  footer: ReactNode
  renderOption?: (value: string) => ReactNode
  onSequenceEnd?: () => void
}

export default function ChoiceBoard(props: ChoiceProps) {
  return <StickerCard className="mx-auto max-w-xl"><CharacterChoiceExercise {...props} /></StickerCard>
}

export function CharacterChoiceExercise({ char, choice, saved: selection, reviewMs, nextStrokeChar, strokeRetryKey, disabled,
  onSubmit, onCompare, footer, renderOption, onSequenceEnd }: ChoiceProps) {
  const answered = selection !== undefined
  const { strokeNumber, correct, options } = choice
  const [firstMiss, setFirstMiss] = useState(() => {
    if (!strokeRetryKey || answered) return
    try {
      const value = sessionStorage.getItem(strokeRetryKey)
      if (value && value !== correct && options.includes(value)) return value
    } catch { /* 本页仍可重试。 */ }
  })

  function choose(value: string) {
    // 首错只给提示，不揭示答案，也不进入提交和计分队列。
    if (strokeRetryKey && !firstMiss && value !== correct) {
      setFirstMiss(value)
      try { sessionStorage.setItem(strokeRetryKey, value) } catch { /* 存储不可用时保留本页状态。 */ }
      return
    }
    if (strokeRetryKey && firstMiss) {
      try { sessionStorage.removeItem(strokeRetryKey) } catch { /* 不阻塞提交。 */ }
    }
    onSubmit(value)
  }

  useEffect(() => {
    if (nextStrokeChar) void loadWritingCharacter(nextStrokeChar).catch(() => { /* Retry when displayed. */ })
  }, [nextStrokeChar])

  return <div className="space-y-4">
    <h2 className="text-center text-xl font-extrabold text-text-primary">
      「{char}」的{strokeNumber ? <>第 <strong className="text-orange-700">{strokeNumber}</strong> 笔</> : '部首'}是什么？
    </h2>
    <ChoiceCharacter char={char} choice={choice} answered={answered} reviewMs={reviewMs} onCompare={onCompare}
      onSequenceEnd={onSequenceEnd} />
    <div className="grid grid-cols-2 gap-3">
      {options.map(value => {
        const right = answered && value === correct
        const picked = (selection ?? firstMiss) === value
        const wrong = picked && !right
        const locked = answered || disabled || value === firstMiss
        return <Button key={value} type="button" size="4" radius="large"
          className="min-h-16 min-w-0 px-1 sm:px-4" variant={right || wrong ? 'solid' : 'soft'}
          color={right ? 'green' : wrong ? 'red' : answered ? 'gray' : 'orange'}
          aria-pressed={picked} aria-disabled={locked}
          onClick={() => { if (!locked) choose(value) }}>
          {wrong && !answered && <X size={18} aria-hidden="true" />}
          {right && !renderOption && <Check className="hidden sm:block" size={20} />}
          {renderOption ? renderOption(value)
            : strokeNumber ? <StrokeOption name={value} />
            : <span className="text-3xl font-bold">{value}</span>}
        </Button>
      })}
    </div>
    {!answered && firstMiss && <p role="status" className="text-center font-bold text-rose-700">
      这笔不对，换一个再试一次。
    </p>}
    {answered && <p role="status" className="text-center text-lg font-bold">
      {selection === correct ? <span className="text-emerald-700">答对了！</span>
        : <span className="text-rose-700">你选了「{selection}」</span>}
      <span className="text-emerald-700"> 正确答案是「{correct}」</span>
    </p>}
    {answered && footer}
  </div>
}
