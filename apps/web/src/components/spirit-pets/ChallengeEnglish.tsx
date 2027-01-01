'use client'

import { useState } from 'react'
import { DarkScope } from '@rosie/ui'
import { Badge, Button, SegmentedControl, Spinner } from '@rosie/ui/themes'
import ContextChoices from '@rosie/english/components/words/ContextChoices'
import SpellTiles from '@rosie/english/components/words/SpellTiles'
import SpellingComparison from '@rosie/english/components/words/SpellingComparison'
import type { Prompt } from '@/lib/spirit-pets'

type Props = {
  question: Prompt
  busy: boolean
  submitted: string
  correct?: boolean
  solution?: string
  last: boolean
  onSubmit: (value: string) => void
  onNext: () => void
}

export default function ChallengeEnglish({ question, busy, submitted, correct, solution, last, onSubmit, onNext }: Props) {
  const [mode, setMode] = useState('spell')
  const { english, label, prompt, choices } = question
  if (!english) return null
  const pending = !!submitted && correct === undefined
  const locked = busy || pending || correct !== undefined

  return <div className="grid min-w-0 gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Badge color="violet" size="2">{label}</Badge>
      {correct === undefined && choices && <SegmentedControl.Root size="2" value={mode} disabled={locked}
        aria-label="答题方式" onValueChange={setMode}>
        <SegmentedControl.Item value="spell">拼写</SegmentedControl.Item>
        <SegmentedControl.Item value="choose">选词</SegmentedControl.Item>
      </SegmentedControl.Root>}
    </div>
    <div lang="en" className="text-xl leading-relaxed font-bold wrap-anywhere">{prompt}</div>
    {english.clue && <p className="text-text-secondary wrap-anywhere">{english.clue}</p>}
    {correct === undefined ? <>
      {/* Keep the spelling draft when looking at the word choices or requesting a hint. */}
      <div hidden={mode !== 'spell'} inert={locked} className="min-w-0 rounded-2xl bg-slate-900 p-3">
        <DarkScope>
          <SpellTiles letterPool={english.letters} spellingLevel={6} hideSpellingLength buttonStyle="jelly"
            externalFeedback answered={false} isCorrect={null} onSubmit={onSubmit} />
        </DarkScope>
      </div>
      {mode === 'choose' && choices && <ContextChoices options={choices} disabled={locked}
        selected={submitted} onAnswer={onSubmit} />}
      {pending && (busy ? <Spinner aria-label="正在确认答案" /> :
        <Button size="3" onClick={() => onSubmit(submitted)}>重新提交答案</Button>)}
    </> : correct ? <p role="status" className="font-bold text-green-800">答对啦！ {submitted}</p> : <>
      {solution && <div role="status" className="rounded-2xl bg-slate-900 p-4">
        <SpellingComparison word={solution} submitted={submitted} />
      </div>}
      <Button size="4" disabled={busy} onClick={onNext}>{last ? '查看成绩' : '下一题'}</Button>
    </>}
  </div>
}
