'use client'

import { useRef, useState } from 'react'
import type { Problem } from '@rosie/core'
import ProblemFigureImage from '@rosie/math-kit/components/shared/ProblemFigureImage'
import { useProblemImageUrl } from '@rosie/math-kit/hooks/useProblemImageUrl'
import {
  getProblemAnswerMode,
  hasScratchExportableVisual,
} from '@rosie/math-kit/utils/problem-answer-mode'
import { sanitizeProblemText } from '@rosie/math-kit/utils/sanitize-problem-text'
import ScratchPadInsertFigureButton from './ScratchPadInsertFigureButton'
import ScratchPadAnswerPanel from './ScratchPadAnswerPanel'
import PracticeAttemptTimeline from './PracticeAttemptTimeline'
import { Button } from '@rosie/ui/themes'

const floatTop = 'max(12px, env(safe-area-inset-top))'

type ScratchPadQuestionFloatProps = {
  problem: Problem
  planPractice?: boolean
  onDontKnow?: () => Promise<void>
  onOpenDetails?: () => void
  onInsertFigure?: (src: string, naturalW: number, naturalH: number) => void
  expandedDefault?: boolean
  mistakeHint?: string
  section?: string
  attemptRefreshKey?: number
  showAnswerPanel?: boolean
  answerMode?: 'practice' | 'quiz'
  initialAnswer?: unknown
  onAnswerDraftChange?: (snapshot: unknown) => void
  onSubmitResult?: (correct: boolean, snapshot: unknown) => void | Promise<void>
}

// Keep authored markup intact. Plain word problems can emphasize quantities without editing the bank.
function PlanPrompt({ text }: { text: string }) {
  if (/[<&]/.test(text)) {
    return <div className="plan-scratch-prompt" dangerouslySetInnerHTML={{ __html: sanitizeProblemText(text) }} />
  }
  const lines = text.match(/[^。；？\n]+[。；？]?|[。；？]/gu) ?? [text]
  const quantity = /((?:每天吃|每人分|缺少|还差|剩下|多出)?\d+(?:\.\d+)?(?:千米|厘米|分钟|小时|千克|公斤|个|天|人|本|只|辆|盒|张|支|枝|颗|元|米|克|岁|倍))/gu
  return (
    <div className="plan-scratch-prompt">
      {lines.map((line, i) => (
        <p key={i}>
          {line.split(quantity).map((part, j) => j % 2 ? <mark key={j}>{part}</mark> : part)}
        </p>
      ))}
    </div>
  )
}

export default function ScratchPadQuestionFloat({
  problem,
  planPractice = false,
  onDontKnow,
  onOpenDetails,
  onInsertFigure,
  expandedDefault = false,
  mistakeHint,
  attemptRefreshKey = 0,
  showAnswerPanel = true,
  answerMode = 'practice',
  initialAnswer,
  onAnswerDraftChange,
  onSubmitResult,
}: ScratchPadQuestionFloatProps) {
  const [expanded, setExpanded] = useState(expandedDefault)
  const figureHostRef = useRef<HTMLDivElement>(null)
  const answerExportRef = useRef<HTMLDivElement>(null)
  const [padSlotEl, setPadSlotEl] = useState<HTMLDivElement | null>(null)
  const figureUrl = useProblemImageUrl(problem, 'figure')
  const hasQuestionFigure = Boolean(figureUrl || problem.figureNode)
  const showPadFooter =
    showAnswerPanel &&
    getProblemAnswerMode(problem) === 'custom-widget' &&
    Boolean(problem.verticalPuzzle && !problem.verticalPuzzle.readonly)
  const canInsertToCanvas = Boolean(onInsertFigure && (figureUrl || hasScratchExportableVisual(problem)))
  const floating = Boolean(onInsertFigure) || !expandedDefault

  if (!expanded) {
    return (
      // native-ok: 画布左上角的题目悬浮胶囊，多段内容（图标 + 截断标题 + 展开提示）绝对定位，Radix Button 会挤压截断
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="shadow-sticker absolute top-3 left-3 z-20 flex max-w-[min(72vw,280px)] cursor-pointer items-center gap-2 rounded-2xl border border-white/60 bg-white px-3 py-2 text-left transition-transform active:scale-[0.98]"
        style={{ top: floatTop }}
      >
        <span className="text-base leading-none">📋</span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-700">
          {problem.title}
        </span>
        <span className="shrink-0 text-[11px] font-medium text-indigo-500">展开</span>
      </button>
    )
  }

  const insertButton = canInsertToCanvas && (
    <ScratchPadInsertFigureButton
      problem={problem}
      onInsertFigure={onInsertFigure!}
      figureHostRef={figureHostRef}
      answerExportRef={answerExportRef}
      header={!planPractice}
    />
  )

  const body = (
    <div className="flex min-h-0 flex-1 flex-col">
      {showPadFooter && (
        <div
          ref={setPadSlotEl}
          className="border-kid-line order-2 max-h-[60%] overflow-y-auto overscroll-contain border-t bg-white px-3 py-2"
        />
      )}
      <div className={planPractice
        ? 'plan-scratch-body order-1 min-h-0 flex-1 overflow-auto overscroll-contain'
        : 'order-1 min-h-0 flex-1 overflow-auto overscroll-contain px-3.5 py-3'}
      >
        <div className={planPractice ? 'flex min-h-full flex-col' : undefined}>
          {planPractice ? <PlanPrompt text={problem.text} /> : (
            <div
              className="text-[14px] leading-relaxed text-slate-600 [&>strong]:font-bold [&>strong]:text-slate-800"
              dangerouslySetInnerHTML={{ __html: sanitizeProblemText(problem.text) }}
            />
          )}
          {hasQuestionFigure && (
            <div ref={figureHostRef} className="mt-3">
              <ProblemFigureImage problem={problem} />
            </div>
          )}
          {planPractice && insertButton}
          {showAnswerPanel && onAnswerDraftChange && (
            <ScratchPadAnswerPanel
              problem={problem}
              mode={answerMode}
              planPractice={planPractice}
              onDontKnow={onDontKnow}
              onOpenDetails={onOpenDetails}
              initialAnswer={initialAnswer}
              onAnswerDraftChange={onAnswerDraftChange}
              onSubmitResult={onSubmitResult}
              exportHostRef={answerExportRef}
              padSlot={showPadFooter ? padSlotEl : undefined}
            />
          )}
        </div>
        {answerMode === 'practice' && (
          <PracticeAttemptTimeline problemId={problem.id} refreshKey={attemptRefreshKey} />
        )}
      </div>
    </div>
  )
  if (planPractice) return body

  return (
    <div
      data-scratch-question=""
      className={`shadow-sticker z-20 flex min-h-0 max-w-[420px] flex-col overflow-hidden rounded-2xl border border-white/70 bg-white ${
        floating ? 'absolute left-3 w-[calc(100%_-_24px)]' : 'relative mx-auto w-full'
      }`}
      style={floating
        ? { top: floatTop, maxHeight: `min(70vh, 540px, calc(100% - ${floatTop} - 12px))` }
        : { maxHeight: 'min(100%, 540px)' }}
    >
      <div className="border-kid-line flex shrink-0 items-center gap-2 border-b px-3.5 py-2.5">
        <span className="text-base">📋</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-bold text-slate-800">{problem.title}</div>
          {mistakeHint && (
            <div className="truncate text-[10px] font-medium text-rose-500">{mistakeHint}</div>
          )}
        </div>
        {insertButton}
        <Button
          type="button"
          onClick={() => setExpanded(false)}
          variant="soft"
          color="gray"
          size="1"
          className="shrink-0"
        >
          收起
        </Button>
      </div>

      {body}
    </div>
  )
}
