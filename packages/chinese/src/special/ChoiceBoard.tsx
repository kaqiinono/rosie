'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { CharacterJson } from 'hanzi-writer'
import { Check, RotateCw, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { loadWritingCharacter, WritingGrid, WritingLayers } from '../components/chars/WritingLayers'
import { strokeNames } from '../utils/strokeName'
import type { CharacterChoice } from './characterChoices'
import type { SpecialCell } from './types'

function ChoiceCharacter({ char, choice, answered, onCompare }: {
  char: string
  choice: CharacterChoice
  answered: boolean
  onCompare: () => void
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
  return <div className="flex flex-col items-center gap-2">
    <WritingGrid reference width="clamp(7rem, 22dvh, 11rem)">
      {data ? <WritingLayers char={char} characterData={data} label={focus === undefined ? char : `${char}的第${choice.strokeNumber}笔`}
        strokes={[]} view="reference" focusStroke={focus} hintStroke={playing ? focus : undefined}
        replay={playing && focus !== undefined ? { run, onEnd: finish } : undefined} />
        : <span className="absolute inset-0 grid place-items-center text-[clamp(5rem,16dvh,8rem)] leading-none text-orange-900">{char}</span>}
    </WritingGrid>
    {focus !== undefined && (data ? <Button type="button" size="2" variant="soft" color="orange"
      onClick={() => { onCompare(); setRun(value => value + 1); setPlaying(true) }}>
      <RotateCw size={16} /> 再看第 {choice.strokeNumber} 笔
    </Button> : <span className="text-sm text-text-secondary">{data === null ? '笔画演示暂不可用' : '正在加载笔画…'}</span>)}
  </div>
}

export default function ChoiceBoard({ char, choice, saved, disabled, onSubmit, onCompare, footer }: {
  char: string
  choice: CharacterChoice
  saved?: string
  disabled: boolean
  onSubmit: (prepare: () => Promise<SpecialCell[]>) => Promise<void>
  onCompare: () => void
  footer: ReactNode
}) {
  const [picked, setPicked] = useState<string>()
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const selection = saved ?? picked
  const answered = selection !== undefined
  const { strokeNumber, correct, options } = choice
  async function submit(value: string) {
    if (disabled || submitting.current || saved || (picked && picked !== value)) return
    submitting.current = true
    setPicked(value)
    setError('')
    try {
      await onSubmit(async () => [{ selection: value, strokes: [], recognized: null }])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '答案未保存，请重试。')
    } finally { submitting.current = false }
  }

  return <StickerCard className="mx-auto max-w-xl space-y-4">
    <h2 className="text-center text-xl font-extrabold text-text-primary">
      「{char}」的{strokeNumber ? <>第 <strong className="text-orange-700">{strokeNumber}</strong> 笔</> : '部首'}是什么？
    </h2>
    <ChoiceCharacter char={char} choice={choice} answered={answered} onCompare={onCompare} />
    <div className="grid grid-cols-2 gap-3">
      {options.map(value => {
        const right = answered && value === correct
        const wrong = selection === value && !right
        return <Button key={value} type="button" size="4" radius="large"
          className="min-h-16 min-w-0 px-1 sm:px-4" variant={right || wrong ? 'solid' : 'soft'}
          color={right ? 'green' : wrong ? 'red' : answered ? 'gray' : 'orange'}
          aria-pressed={selection === value} aria-disabled={answered || disabled}
          onClick={() => { if (!answered) void submit(value) }}>
          {right && <Check className="hidden sm:block" size={20} />}
          <span className={strokeNumber ? 'text-lg font-bold sm:text-xl' : 'text-3xl font-bold'}>{value}</span>
        </Button>
      })}
    </div>
    {answered && <p role="status" className="text-center text-lg font-bold">
      {selection === correct ? <span className="text-emerald-700">答对了！</span>
        : <span className="text-rose-700">你选了「{selection}」</span>}
      <span className="text-emerald-700"> 正确答案是「{correct}」</span>
    </p>}
    {error && picked ? <div role="alert" className="flex items-center justify-between gap-2">
      <span className="text-rose-700">{error}</span>
      <Button color="orange" onClick={() => void submit(picked)}>重新保存</Button>
    </div> : answered && footer}
  </StickerCard>
}
