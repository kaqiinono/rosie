'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { BookOpen, ChevronDown, Star, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import AnalysisGuideBadgeForProblem from '@rosie/math-kit/components/shared/AnalysisGuideBadgeForProblem'
import FavoriteHeart from '@rosie/math-kit/components/shared/FavoriteHeart'
import {
  ProblemWorkspaceRuntimeProvider,
  type ProblemWorkspaceRuntimeValue,
} from '@rosie/math-kit/components/shared/ProblemWorkspaceRuntime'
import type { PracticeQueueItem } from '@rosie/math-kit/utils/practice-queue-types'
import { problemDisplayId } from '@rosie/math-kit/utils/problem-display-id'
import { labelText, problemSetSectionLabel } from '@rosie/math-kit/utils/problem-set-helpers'
import { SEA_LESSON_MAP } from '@rosie/math/utils/sea-data'
import { PlanExamples } from './PracticeHelpPanel'
import './plan-practice.css'

const WIDE_LAYOUT = '(min-width: 1024px)'

function PlanProblemHeading({ item }: { item: PracticeQueueItem }) {
  const { problem, lessonId, section } = item
  const lesson = SEA_LESSON_MAP[lessonId]
  // Authored titles often combine the original book position and the actual question name.
  const parts = problem.title.match(/^(.+?)\s+·\s+(.+)$/)
  const source = parts?.[1] ?? labelText(problemSetSectionLabel(section, lessonId))
  const title = parts?.[2] ?? problem.title

  return (
    <header className="border-border-light mb-4 border-b pb-3">
      <div className="flex items-center gap-2.5">
        <Badge size="2" color="gray" variant="soft" className="shrink-0">
          {problemDisplayId(problem)}
        </Badge>
        <h2 className="text-text-primary min-w-0 flex-1 text-xl leading-snug font-bold wrap-anywhere sm:text-2xl">
          {title}
        </h2>
        <div className="flex size-11 shrink-0 items-center justify-center [&>button]:m-0 [&>button]:box-border [&>button]:size-11">
          <FavoriteHeart problemId={problem.id} variant="toolbar" />
        </div>
      </div>
      <div className="text-text-secondary mt-0.5 text-sm leading-relaxed">
        {lesson && <>{lesson.title}<span className="mx-2 opacity-60">/</span></>}
        {source}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {problem.tagLabel && <Badge color="teal" size="2" variant="soft">{problem.tagLabel}</Badge>}
        <AnalysisGuideBadgeForProblem problem={problem} variant="metadata" size="md" />
        <span
          role="img"
          aria-label={`难度 ${problem.difficulty} 星，满星 5 星`}
          title={`难度 ${problem.difficulty} / 5`}
          className="flex items-center gap-0.5"
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              size={17}
              aria-hidden="true"
              className={n <= problem.difficulty ? 'fill-amber-400 text-amber-600' : 'text-stone-400'}
            />
          ))}
        </span>
      </div>
    </header>
  )
}

export default function PlanPracticeSheet({
  item,
  runtime,
  children,
}: {
  item: PracticeQueueItem
  runtime: ProblemWorkspaceRuntimeValue
  children: ReactNode
}) {
  const { helpProblems = [], lessonId } = item
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_LAYOUT).matches)
  const [expanded, setExpanded] = useState<boolean>()
  const [exampleIndex, setExampleIndex] = useState(0)
  useEffect(() => {
    const media = window.matchMedia(WIDE_LAYOUT)
    const update = () => setWide(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const open = helpProblems.length > 0 && (expanded ?? wide)
  const sideBySide = wide && open
  const examples = open ? (
    <PlanExamples
      helpProblems={helpProblems}
      lessonId={lessonId}
      index={exampleIndex}
      onChange={setExampleIndex}
      onClose={() => setExpanded(false)}
    />
  ) : helpProblems.length > 0 ? (
    <Button
      type="button"
      color="amber"
      variant="soft"
      size="3"
      radius="large"
      className="min-h-12 w-full"
      aria-expanded={false}
      onClick={() => setExpanded(true)}
    >
      <BookOpen size={20} aria-hidden="true" />
      同类例题
      <span className="text-sm">{helpProblems.length} 道</span>
      <ChevronDown className="ml-auto" size={20} aria-hidden="true" />
    </Button>
  ) : null

  return (
    <ProblemWorkspaceRuntimeProvider
      value={{ ...runtime, planPractice: true, afterQuestion: sideBySide ? null : examples }}
    >
      <div
        className={sideBySide
          ? 'grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start gap-5'
          : 'mx-auto max-w-[760px]'}
      >
        <StickerCard as="article" size="md" className="plan-practice-sheet min-w-0">
          <PlanProblemHeading item={item} />
          {children}
        </StickerCard>
        {sideBySide && examples}
      </div>
    </ProblemWorkspaceRuntimeProvider>
  )
}
