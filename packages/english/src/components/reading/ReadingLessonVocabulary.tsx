'use client'

import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
import type { QuizType, WordEntry } from '@rosie/core'
import { AppDialog, DarkScope } from '@rosie/ui'
import { Button, Tabs } from '@rosie/ui/themes'
import { useWordsContext } from '../../WordsContext'
import { wordKey } from '../../utils/english-helpers'
import { findPassage, findSentenceForWord } from '../../utils/reading-data'
import CardsGrid from '../words/CardsGrid'
import ImmersiveMode from '../words/ImmersiveMode'
import PracticeSetup from '../words/PracticeSetup'
import type { SpellButtonStyle } from '../words/SpellTiles'

interface Props {
  lessonWords: WordEntry[]
  unitWords: WordEntry[]
  vocab: WordEntry[]
  hasTextbookExercises: boolean
  children: ReactNode
}

type VocabularyDialog = { title: string; words: WordEntry[] } & (
  | { phase: 'study' | 'setup' }
  | { phase: 'preview' | 'practice'; types: QuizType[]; buttonStyle: SpellButtonStyle }
)

export default function ReadingLessonVocabulary({
  lessonWords,
  unitWords,
  vocab,
  hasTextbookExercises,
  children,
}: Props) {
  const { masteryMap, practiceButtonStyle, recordBatch } = useWordsContext()
  const [dialog, setDialog] = useState<VocabularyDialog | null>(null)
  const [flippedWords, setFlippedWords] = useState<Set<string>>(() => new Set())
  const triggerRef = useRef<HTMLButtonElement>(null)
  const flippedSet = new Set(lessonWords.flatMap((word, index) => flippedWords.has(wordKey(word)) ? [index] : []))
  const isPracticeSetup = dialog?.phase === 'setup'

  function openDialog(event: MouseEvent<HTMLButtonElement>, next: VocabularyDialog) {
    triggerRef.current = event.currentTarget
    setDialog(next)
  }

  function flipCard(index: number) {
    const key = wordKey(lessonWords[index])
    setFlippedWords((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <>
      <Tabs.Root defaultValue="study">
        <Tabs.List aria-label="词汇学习方式" className="mb-4">
          <Tabs.Trigger value="study">单词学习</Tabs.Trigger>
          <Tabs.Trigger value="application">单词应用</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="study" forceMount className="space-y-3 data-[state=inactive]:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {lessonWords.length > 0 ? (
              <h3 className="text-sm font-bold text-text-primary">本课单词（{lessonWords.length}）</h3>
            ) : (
              <p className="text-sm text-text-secondary">本课暂无单词卡。</p>
            )}
            <div className="flex flex-wrap gap-2">
              {lessonWords.length > 0 && (
                <Button
                  type="button"
                  variant="solid"
                  color="orange"
                  onClick={(event) => openDialog(event, { phase: 'setup', title: '练本课', words: lessonWords })}
                >
                  练本课
                </Button>
              )}
              {unitWords.length > 0 && (
                <Button
                  type="button"
                  variant="soft"
                  color="amber"
                  onClick={(event) => openDialog(event, { phase: 'setup', title: '练本单元', words: unitWords })}
                >
                  练本单元
                </Button>
              )}
              {lessonWords.length > 0 && (
                <Button
                  type="button"
                  variant="soft"
                  color="amber"
                  onClick={(event) => openDialog(event, { phase: 'study', title: '本课单词 · 沉浸学习', words: lessonWords })}
                >
                  沉浸学习
                </Button>
              )}
            </div>
          </div>
          {lessonWords.length > 0 && (
            <DarkScope>
              <CardsGrid words={lessonWords} flippedSet={flippedSet} onFlip={flipCard} masteryMap={masteryMap} />
            </DarkScope>
          )}
        </Tabs.Content>
        <Tabs.Content value="application" forceMount className="space-y-5 data-[state=inactive]:hidden">
          {children}
          {!hasTextbookExercises && (
            <p className="text-sm text-text-secondary">本课暂无词汇练习。</p>
          )}
        </Tabs.Content>
      </Tabs.Root>

      <DarkScope>
        <AppDialog
          open={dialog !== null}
          onOpenChange={(open) => { if (!open) setDialog(null) }}
          returnFocusRef={triggerRef}
          title={dialog?.title ?? '单词学习'}
          size="form"
          presentation={isPracticeSetup ? 'drawer' : 'fullscreen'}
          chrome={isPracticeSetup ? 'standard' : 'none'}
          contentLayout={isPracticeSetup ? 'scroll' : 'fill'}
        >
          {dialog?.phase === 'setup' && (
            <PracticeSetup
              scopeLabel={`${dialog.title}（${dialog.words.length} 词）`}
              onStart={(types, preview, buttonStyle) => setDialog({
                ...dialog, phase: preview ? 'preview' : 'practice', types, buttonStyle,
              })}
              passageAvailable={dialog.words.some((entry) => {
                const passage = findPassage(entry.stage, entry.unit, entry.lesson)
                return passage !== undefined && findSentenceForWord(passage, entry) !== null
              })}
              initialButtonStyle={practiceButtonStyle}
            />
          )}
          {dialog && dialog.phase !== 'setup' && (
            <ImmersiveMode
              key={dialog.phase}
              open
              embedded
              words={dialog.words}
              allWords={vocab}
              mode={dialog.phase === 'practice' ? 'practice' : 'vocab'}
              practiceTypes={'types' in dialog ? dialog.types : []}
              spellButtonStyle={'buttonStyle' in dialog ? dialog.buttonStyle : undefined}
              onClose={() => setDialog(null)}
              onStudyComplete={dialog.phase === 'preview' ? () => setDialog({ ...dialog, phase: 'practice' }) : undefined}
              onQuizComplete={recordBatch}
            />
          )}
        </AppDialog>
      </DarkScope>
    </>
  )
}
