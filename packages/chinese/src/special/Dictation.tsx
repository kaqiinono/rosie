'use client'

import { useState } from 'react'
import { BookOpen, StickerCard, Volume2, type HandwritingStroke } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { alignWordPinyin } from '../utils/chinese-word-pinyin'
import { speakChinese } from '../utils/speak-chinese'
import type { SpecialQuestion } from './bank'
import MultiWritingPads from './MultiWritingPads'
import type { SpecialCell } from './types'

type Props = {
  question: SpecialQuestion
  cells: readonly SpecialCell[]
  locked: boolean
  onInk: (index: number, strokes: readonly HandwritingStroke[]) => void
  onDrawingChange: (drawing: boolean) => void
}

export default function Dictation({ question, cells, locked, onInk, onDrawingChange }: Props) {
  const { idiom, answer, before, after, hint, kind } = question
  const [hintLevel, setHintLevel] = useState(idiom?.showInitial ? 1 : 0)
  const [speechError, setSpeechError] = useState(false)
  const pinyin = idiom?.pinyin ?? (kind === 'word' ? hint : undefined)
  const sounds = pinyin ? alignWordPinyin(answer, pinyin) : null
  const syllables = idiom
    ? sounds?.map((sound, index) => hintLevel === 2 || (hintLevel === 1 && index === 0) ? sound : '')
    : sounds ?? undefined

  function listen() {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setSpeechError(true)
      return
    }
    speakChinese(answer)
  }

  return <>
    <StickerCard variant="soft" tone="peach" size="sm" radius="md" className="w-full max-w-3xl space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm font-bold text-text-secondary">
        <span className="flex items-center gap-1">
          <BookOpen size={15} aria-hidden="true" />
          {question.title}
        </span>
        <span className="shrink-0 tabular-nums">已写 {cells.filter(item => item.strokes.length).length} / {cells.length} 字</span>
      </div>
      {idiom ? <>
        <p className="text-center text-xl leading-relaxed font-bold">{idiom.meaning}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" size="3" variant="soft" color="orange" disabled={locked || hintLevel === 2}
            onClick={() => setHintLevel(level => level + 1)}>
            {hintLevel === 0 ? '提示首字拼音' : hintLevel === 1 ? '提示完整拼音' : '已显示完整拼音'}
          </Button>
          <Button type="button" size="3" variant="soft" color="orange" disabled={locked} onClick={listen}>
            <Volume2 size={18} aria-hidden="true" />听成语
          </Button>
        </div>
        {speechError && <p role="status" className="text-center text-sm">当前设备无法朗读，可以点拼音提示。</p>}
      </> : kind === 'word' ? (
        hint && !sounds && <p className="text-center text-lg font-bold">{hint}</p>
      ) : <>
        {hint && <p className="text-center text-base font-bold">{hint}</p>}
        <p className="text-center text-xl leading-relaxed font-bold whitespace-pre-line sm:text-2xl">
          {before}<span className="whitespace-nowrap text-orange-700" aria-hidden="true">
            {(question.answerText ?? answer).replace(/[\u3400-\u9fff]/g, '□')}
          </span>
          <span className="sr-only">请补写 {cells.length} 个字</span>{after}
        </p>
      </>}
    </StickerCard>
    <MultiWritingPads cells={cells} syllables={syllables} answer={answer} unlearned={question.unlearned}
      locked={locked} onInk={onInk} onDrawingChange={onDrawingChange} />
  </>
}
