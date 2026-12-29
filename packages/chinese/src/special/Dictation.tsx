'use client'

import { useState } from 'react'
import { BookOpen, StickerCard, Volume2, type HandwritingStroke } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import PoemPrompt from '../components/poems/PoemPrompt'
import { QuizBlankText } from '../components/chars/QuizBlankSentence'
import type { WritingAid } from '../types/chineseCharData'
import { alignWordPinyin } from '../utils/chinese-word-pinyin'
import type { PoemEntry } from '../utils/g1b/types'
import { speakChinese } from '../utils/speak-chinese'
import type { SpecialQuestion } from './bank'
import MultiWritingPads, { type PadOptions } from './MultiWritingPads'
import { currentWritingScope, isG2aDictation, type SpecialCell } from './types'
import type { InkFeedback } from './InkFeedback'
import type { LessonProgress } from './writingDraft'

type Props = {
  feedback: InkFeedback
  options?: PadOptions
  lessons?: (LessonProgress | null)[]
  onLessonChange?: (index: number, progress: LessonProgress) => void
  question: SpecialQuestion
  poem?: PoemEntry
  cells: readonly SpecialCell[]
  locked: boolean
  onInk: (index: number, strokes: readonly HandwritingStroke[]) => void
  onSkipChange: (index: number, skipped: boolean) => void
  onDrawingChange: (drawing: boolean) => void
  onAidShown: (index: number, aid: WritingAid) => void
}

export default function Dictation({ feedback, question, poem, cells, locked, onInk, onSkipChange, onDrawingChange, lessons, onLessonChange, onAidShown, options }: Props) {
  const { idiom, answer, before, after, hint, kind } = question
  const [hintLevel, setHintLevel] = useState(idiom?.showInitial ? 1 : 0)
  const [speechError, setSpeechError] = useState(false)
  const isWord = kind === 'word' || kind === 'extension'
  const isPoem = kind === 'poem'
  const unlearned = isG2aDictation(question) || isPoem || kind === 'accumulation' ? currentWritingScope(question).unlearned : undefined
  const writtenCount = cells.filter(cell => cell.strokes.length > 0).length
  const skippedCount = cells.filter((cell, index) =>
    unlearned?.includes(index) && cell.skipped && !cell.strokes.length).length
  const progress = <span className="tabular-nums" role="status">
    已写 {writtenCount} / {cells.length} 字
    {(isPoem ? skippedCount > 0 : !!unlearned?.length) && <> · {options ? '已给出' : '已跳过'} {skippedCount} 字</>}
  </span>
  const poemLine = poem && isPoem ? poem.lines.findIndex((line, index) =>
    poem.lines.slice(0, index).join('') === before && line.startsWith(question.answerText ?? answer)) : -1
  const pinyin = idiom?.pinyin ?? (isWord ? hint : undefined)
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
    {poem && poemLine >= 0 ? <PoemPrompt poem={poem} currentLine={poemLine} progress={progress} /> :
    <StickerCard variant="soft" tone="peach" size="sm" radius="md" className="w-full max-w-3xl space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-text-secondary">
        <span className="flex items-center gap-1">
          <BookOpen size={15} aria-hidden="true" />
          {question.title}
        </span>
        {progress}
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
      </> : isWord ? (
        hint && !sounds && <p className="text-center text-lg font-bold">{hint}</p>
      ) : <>
        {hint && <p className="text-center text-base font-bold">{hint}</p>}
        <p className="text-center text-xl leading-relaxed font-bold whitespace-pre-line sm:text-2xl">
          {before}<span className="text-orange-700" aria-hidden="true">
            <QuizBlankText display={(question.answerText ?? answer).replace(/[\u3400-\u9fff]/g, '□')} />
          </span>
          <span className="sr-only">请补写 {cells.length} 个字</span>{after}
        </p>
      </>}
    </StickerCard>}
    {(!isPoem || options) && !!unlearned?.length && (
      <p className="text-center text-sm font-semibold text-orange-800">
        {options ? <>选写字可以{options.allowChallenge && !options.preview ? '跳过、跟着写或挑战' : '跳过或跟着写'}，不计入本题正确率。</> :
          '还没学写的字可以点「学写这个字」跟着写，也可以跳过。这些字不计入正确率。'}
      </p>
    )}
    <MultiWritingPads feedback={feedback} options={options} lessons={lessons} onLessonChange={onLessonChange} cells={cells} syllables={syllables} answer={answer} unlearned={unlearned} compact={isPoem}
      locked={locked} onInk={onInk} onSkipChange={onSkipChange} onDrawingChange={onDrawingChange} onAidShown={onAidShown} />
  </>
}
