'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { BookOpen, StickerCard } from '@rosie/ui'
import { RewriteCharacter } from './InkFeedback'
import { Badge, Button } from '@rosie/ui/themes'
import { WritingGrid, WritingLayers } from '../components/chars/WritingLayers'
import type { SpecialQuestion } from './bank'
import { isG2aDictation, practiceOutcome, type GradedCell, type SpecialCell } from './types'

type ReviewCell = SpecialCell & Partial<Pick<GradedCell, 'outcome' | 'manual'>>

function WritingComparison({ chars, cells, overlay, heading, poem, g2a, refining }: {
  refining?: boolean
  chars: string[]
  cells: readonly ReviewCell[]
  overlay: boolean
  heading: ReactNode
  poem: boolean
  g2a: boolean
}) {
  const [available, setAvailable] = useState<Partial<Record<number, boolean>>>({})
  const entries = chars.map((char, index) => ({
    char, index, cell: cells[index], strokes: cells[index]?.strokes ?? [],
  }))
  const overlays = entries.filter(entry => entry.strokes.length).map(entry => available[entry.index])
  const ready = overlays.some(Boolean)
  const grid = poem && chars.length === 5
    ? 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,3.25rem),1fr))] gap-2'
    : 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.5rem),1fr))] gap-2'
  // 给导航、进度、对照提示和操作区预留高度，两排方格平分余高，列间距与 gap-2 一致。
  const maxWidth = poem && chars.length >= 5
    ? `calc(${chars.length} * max(4.5rem, (100dvh - 31rem) / 2) + ${(chars.length - 1) * 0.5}rem)`
    : undefined

  return (
    <>
      <div style={{ maxWidth }} className={clsx('grid', poem ? 'mx-auto gap-2' : 'gap-2.5 sm:gap-4',
        chars.length === 1 ? 'grid-cols-2' : 'grid-cols-1',
        chars.length >= 2 && chars.length <= 3 && 'sm:grid-cols-2', chars.length === 4 && 'md:grid-cols-2')}>
        <div className="min-w-0 space-y-1.5">
          {heading}
          <div className={grid}>
            {entries.map(({ index, char }) => (
              <WritingGrid key={index} reference>
                <WritingLayers char={char} strokes={[]} view="reference" label={`范字 ${char}`}
                  onStrokeCount={count => setAvailable(prev => ({ ...prev, [index]: count > 0 }))} />
              </WritingGrid>
            ))}
          </div>
        </div>
        <div className="min-w-0 space-y-1.5">
          <p className="text-text-secondary text-center text-sm font-bold sm:text-base">你的笔迹</p>
          <div className={grid}>
            {entries.map(({ index, char, cell, strokes }) => (
              <div key={index} className="min-w-0 space-y-1 text-center">
                <WritingGrid>
                  {strokes.length > 0 ? (
                    <WritingLayers char={char} strokes={strokes} view={overlay ? 'overlay' : 'ink'}
                      label={`第 ${index + 1} 格原笔迹`} />
                  ) : (
                    <span className="text-text-secondary absolute inset-0 grid place-items-center px-2 text-center text-sm">
                      {cell?.skipped ? g2a ? '已给出' : '已跳过' : cell?.recognized ? `识别记录：${cell.recognized}` : '未书写'}
                    </span>
                  )}
                </WritingGrid>
                {cell?.outcome === 'correct' && <Badge color="green">答对了</Badge>}
                {cell?.outcome === 'incorrect' && <div className="flex flex-wrap justify-center gap-1">
                  <Badge color="red">{cell.recognized && !cell.manual ? `写成了「${cell.recognized}」` : '再想想'}</Badge>
                  <RewriteCharacter char={char} index={index} />
                </div>}
                {cell?.outcome === 'pending' && <Badge color="orange">
                  {refining && !cell.evidence?.complete ? '核对中…' : '待家长核对'}
                </Badge>}
              </div>
            ))}
          </div>
        </div>
      </div>

      {overlay && <p className="text-text-secondary text-center text-sm" role="status">
        {ready ? '橙色是范字，蓝色是你的笔迹' : overlays.includes(undefined)
          ? '正在准备叠加对照…' : '暂时没有笔顺数据，可以直接对照范字。'}
        {ready && overlays.includes(false) && ' 部分字暂时无法叠加。'}
      </p>}
    </>
  )
}

export default function AnswerReview({ question, cells, onCompare, footer, refining, inlinePoem = false }: {
  refining?: boolean
  question: SpecialQuestion
  cells: readonly ReviewCell[]
  onCompare?: () => void
  footer?: ReactNode
  inlinePoem?: boolean
}) {
  const followed = cells.some(item => item.strokes.length > 0 && item.writingAids?.includes('outline'))
  const [overlay, setOverlay] = useState<boolean>()
  const container = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const chars = Array.from(question.answer)
  const poem = question.kind === 'poem'
  const g2a = isG2aDictation(question)
  // The immediate review precedes grading. Historical attempts keep their saved decisions.
  const outcomes = cells.map((cell, index) => cell.outcome ??
    (cell.skipped ? 'skipped' : practiceOutcome(question, index, cell.writingAids, cell.guided)))
  const practiceCount = outcomes.filter(value => value === 'practice' || value === 'assisted').length
  const skippedCount = outcomes.filter(value => value === 'skipped').length
  const hasInk = cells.some(cell => cell.strokes.length > 0)
  const showOverlay = hasInk && (overlay ?? (followed || cells.some(cell => cell.guided)))
  const pauseOnOpen = useRef(followed)

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    container.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  useEffect(() => {
    if (pauseOnOpen.current && onCompare) {
      pauseOnOpen.current = false
      onCompare()
    }
  }, [onCompare])

  const passage = (question.before || question.after || question.hint || question.idiom) && (
    <p className={clsx('whitespace-pre-line leading-relaxed', inlinePoem
      ? 'min-w-0 text-lg font-semibold text-text-primary sm:text-xl'
      : 'max-h-20 overflow-y-auto text-sm text-text-secondary')}>
      {question.idiom && <span className="block">{question.idiom.pinyin} · {question.idiom.meaning}</span>}
      {question.hint && <span className="mr-2 font-semibold">{question.hint}</span>}
      {(question.before || question.after) && <>
        {question.before}<strong className="font-black text-orange-800">{question.answerText ?? question.answer}</strong>{question.after}
      </>}
    </p>
  )

  return (
    <div ref={container} className={clsx('mx-auto w-full scroll-mt-4', chars.length === 1 && 'max-w-xl')}>
      <StickerCard as="section" aria-label="答案对照" size="sm" radius="lg" elevation="sm"
        className={poem ? 'space-y-2' : 'space-y-3'}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-text-secondary flex min-w-0 items-center gap-1.5 text-sm font-semibold">
            <BookOpen size={15} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{question.title}</span>
          </p>
          {hasInk && <div className="shrink-0">
            <Button type="button" variant={showOverlay ? 'solid' : 'soft'} color="orange" size="3"
              aria-pressed={showOverlay} onClick={() => { setOverlay(!showOverlay); onCompare?.() }}>
              叠加对照
            </Button>
          </div>}
        </div>

        <WritingComparison refining={refining} chars={chars} cells={cells} overlay={showOverlay} poem={poem} g2a={g2a} heading={
            <h2 ref={heading} tabIndex={-1} className="text-center text-sm font-black text-orange-800 sm:text-base">
              正确答案<span className="sr-only">，{question.answer}</span>
            </h2>
          } />
        {(practiceCount > 0 || skippedCount > 0) && (
          <p className="text-center text-sm font-semibold text-text-secondary">
            {question.kind === 'character' ? (outcomes[0] === 'practice' ? '已练写，这次不计分。' : '辅助练写完成，这次不计分。') : <>
              {practiceCount > 0 && `练写了 ${practiceCount} 个字`}
              {practiceCount > 0 && skippedCount > 0 && '，'}
              {skippedCount > 0 && `${g2a ? '已给出' : '跳过了'} ${skippedCount} 个字`}，这些字不计分。
            </>}
          </p>
        )}
        {inlinePoem ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-kid-line pt-3">
            {passage}
            {footer}
          </div>
        ) : <>{passage}{footer}</>}
      </StickerCard>
    </div>
  )
}
