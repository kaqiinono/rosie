'use client'

import { useCallback, useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { AppDialog } from '@rosie/ui'
import { Spinner, Tabs } from '@rosie/ui/themes'
import { useGrammarMastery } from '../hooks/useGrammarMastery'
import { useGrammarUnit } from '../hooks/useGrammarUnit'
import { grammarPageImageUrl, type GrammarBookId } from '../types'
import { ExerciseView, summarizeExerciseResults } from './ExerciseView'
import { GrammarOriginalPages } from './GrammarOriginalPages'
import { GrammarScanImage } from './GrammarScanImage'
import { LessonView } from './LessonView'

export default function GrammarUnitDetails({ book, unitNumber }: {
  book: GrammarBookId
  unitNumber: number
}) {
  const { user } = useAuth()
  const { unit, isLoading } = useGrammarUnit(unitNumber, book)
  const { recordPractice } = useGrammarMastery(user)
  const results = useRef(new Map<number, { correct: number; total: number }>())
  const [score, setScore] = useState('')
  const [preview, setPreview] = useState<{ page: number; path: string } | null>(null)

  const report = useCallback((index: number, correct: number, total: number) => {
    if (!unit) return
    results.current.set(index, { correct, total })
    const summary = summarizeExerciseResults(unit.exercises, results.current)
    if (!summary) return
    setScore(`${summary.correct}/${summary.total}`)
    void recordPractice(unitNumber, summary.correct, summary.total, book)
  }, [unit, book, unitNumber, recordPractice])

  if (isLoading) return <p role="status"><Spinner /> 正在加载语法单元…</p>
  if (!unit) return <p role="alert">暂时无法读取这个语法单元。</p>

  const viewProps = {
    isAdmin: false,
    pageImages: unit.pageImages,
    onPreviewFigure: setPreview,
    onPageClick: (page: number) => setPreview(unit.pageImages.find(image => image.page === page) ?? null),
  }
  const practiceFirst = unit.category === 'supplementary' || unit.category === 'study_guide'
  return (
    <div className="mx-auto max-w-4xl">
      <h3 className="text-xl font-black">{unit.title}</h3>
      {unit.titleZh && <p className="text-text-secondary mt-1">{unit.titleZh}</p>}
      <Tabs.Root defaultValue={practiceFirst ? 'practice' : 'lesson'}>
        <Tabs.List color="jade" aria-label="语法单元内容" className="bg-surface sticky top-0 z-10 mb-4">
          {!practiceFirst && <Tabs.Trigger value="lesson">讲解</Tabs.Trigger>}
          <Tabs.Trigger value="practice">练习</Tabs.Trigger>
          <Tabs.Trigger value="original">原书</Tabs.Trigger>
        </Tabs.List>
        {!practiceFirst && (
          <Tabs.Content value="lesson">
            <LessonView data={unit.lesson} {...viewProps} />
          </Tabs.Content>
        )}
        <Tabs.Content value="practice" forceMount className="data-[state=inactive]:hidden">
          <ExerciseView groups={unit.exercises} onGroupResult={report} {...viewProps} />
          {score && <p role="status" className="mt-4 text-center font-bold">本单元练习 {score}</p>}
        </Tabs.Content>
        <Tabs.Content value="original">
          <GrammarOriginalPages images={unit.pageImages} />
        </Tabs.Content>
      </Tabs.Root>
      {preview && (
        <AppDialog open presentation="bottom-drawer" size="preview" title={`原书 p.${preview.page}`}
          onOpenChange={open => { if (!open) setPreview(null) }}>
          <GrammarScanImage src={grammarPageImageUrl(preview.path)} alt={`原书 p.${preview.page}`}
            className="mx-auto max-w-full" />
        </AppDialog>
      )}
    </div>
  )
}
