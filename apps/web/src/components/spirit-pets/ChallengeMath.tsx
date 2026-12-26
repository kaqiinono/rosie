'use client'

import { useRef, useState, type ReactNode } from 'react'
import { AppDialog } from '@rosie/ui'
import { Button, Progress } from '@rosie/ui/themes'
import { RichText } from '@rosie/ui/RichText'
import NumericAnswerPanel from '@rosie/math-kit/components/shared/NumericAnswerPanel'
import ScratchPadOverlay from '@rosie/math-kit/components/shared/ScratchPad/ScratchPadOverlay'
import { PlanPrompt } from '@rosie/math-kit/components/shared/ScratchPad/ScratchPadQuestionFloat'
import type { ScratchObject } from '@rosie/math-kit/components/shared/ScratchPad/scratch-pad-types'
import type { Activity, Prompt } from '@/lib/spirit-pets'

type Props = {
  run: Activity
  question: Prompt
  answer: string
  onChange: (answer: string) => void
  onSubmit: (answer: string) => void
  busy: boolean
  error: string
  hintButton: ReactNode
  switchButton: ReactNode
  submitLabel: string
}

export default function ChallengeMath({
  run, question, answer, onChange, onSubmit, busy, error, hintButton, switchButton, submitLabel,
}: Props) {
  const [open, setOpen] = useState(true)
  const [objects, setObjects] = useState<ScratchObject[]>([])
  const trigger = useRef<HTMLButtonElement>(null)
  const id = run.id + ':' + run.position
  const title = question.math?.title || '数学挑战'
  const problem = {
    id, text: question.prompt,
    finalQ: question.math?.finalQ ?? '答案',
    finalUnit: question.math?.finalUnit ?? '',
  }
  const scratchContent = (
    <div className="plan-scratch-body min-h-0 flex-1 overflow-auto overscroll-contain">
      <div className="flex min-h-full flex-col">
        <PlanPrompt text={problem.text} />
        {!question.math && question.label && <RichText format="problem" html={question.label} />}
        <div className="plan-scratch-answers grid gap-3">
          <NumericAnswerPanel planScratch problem={problem} answer={answer} onAnswerChange={onChange}
            feedback={null} locked={busy} submitting={busy} checkLabel={submitLabel}
            onCheck={() => onSubmit(answer.replace(/^\./, '0.').replace(/^-\./, '-0.'))} trailingActions={hintButton} />
          <p role="status" className="text-text-secondary text-sm">
            {run.helped ? question.hint : '用了提示也能完成这题，但不计入独立答对。'}
          </p>
        </div>
      </div>
    </div>
  )

  return <>
    <RichText className="text-xl leading-relaxed font-bold" format="problem" html={question.prompt} />
    <Button ref={trigger} size="4" onClick={() => setOpen(true)}>打开草稿纸答题</Button>
    <AppDialog open={open} onOpenChange={setOpen} title="数学答题与草稿纸" presentation="bottom-drawer"
      chrome="none" contentLayout="fill" returnFocusRef={trigger}>
      <div className="flex shrink-0 flex-wrap items-center gap-3 px-4 py-2">
        <strong>数学 · 第 {run.position + 1} / {run.total} 题</strong>
        <div className="min-w-0 flex-1">
          <Progress color="teal" value={run.position} max={run.total} aria-label="已完成题数" />
        </div>
        {switchButton}
        <Button variant="soft" color="gray" onClick={() => setOpen(false)}>收起</Button>
      </div>
      {error && <p role="alert" className="text-app-red px-4 pb-2">{error}</p>}
      <div className="relative min-h-0 flex-1">
        <ScratchPadOverlay problem={{ id, title, scratchContent }} initialObjects={objects}
          onObjectsChange={setObjects} onClose={() => setOpen(false)} />
      </div>
    </AppDialog>
  </>
}
