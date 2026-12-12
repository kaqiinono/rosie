import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { useState } from 'react'
import { SpecialInk } from './PracticeBoard'
import type { GradedCell, SpecialAttempt } from './types'

const outcomeLabels: Record<GradedCell['outcome'], string> = {
  correct: '正确',
  incorrect: '有误',
  pending: '待家长批改',
  unanswered: '未作答',
}

export function resultSummary(cells: GradedCell[] | null) {
  if (!cells) return '未提交'
  const counts = { correct: 0, incorrect: 0, pending: 0, unanswered: 0 }
  for (const cell of cells) counts[cell.outcome]++
  return (Object.keys(counts) as GradedCell['outcome'][])
    .filter(outcome => counts[outcome] > 0)
    .map(outcome => `${counts[outcome]} 字${outcomeLabels[outcome]}`)
    .join(' · ')
}

function writingDescription(cell: GradedCell) {
  const aids = cell.writingAids
  if (!aids) return '书写方式未记录'
  const labels: string[] = []
  if (aids.includes('outline')) labels.push(cell.outcome === 'unanswered' ? '看过范字轮廓' : '跟着写')
  else if (cell.outcome !== 'unanswered') labels.push('独立写')
  if (aids.includes('demo')) labels.push('看过笔顺')
  if (aids.includes('strokeHint')) labels.push('用过笔画提示')
  return labels.join(' · ')
}

export function CellResult({ cell, showWritingMode }: { cell: GradedCell; showWritingMode: boolean }) {
  const colors = { correct: 'green', incorrect: 'red', pending: 'amber', unanswered: 'gray' } as const
  const description = showWritingMode && writingDescription(cell)
  return <>
    <Badge color={colors[cell.outcome]} radius="full">{outcomeLabels[cell.outcome]}{cell.manual ? ' · 家长' : ''}</Badge>
    {description && <span className="block text-sm text-text-secondary">{description}</span>}
  </>
}

export function CompletedPrompt({ attempt }: { attempt: SpecialAttempt }) {
  const q = attempt.question
  return <p className="whitespace-pre-line text-lg leading-loose">
    <span className="block text-sm font-bold text-text-secondary">正确答案</span>
    {q.before}<strong className="text-amber-800 underline decoration-2 underline-offset-4">{q.answerText ?? q.answer}</strong>{q.after}
  </p>
}

export default function SpecialResult({ attempt }: { attempt: SpecialAttempt }) {
  const [zoom, setZoom] = useState<number | null>(null)
  const cells = attempt.cells ?? []
  const answer = Array.from(attempt.question.answer)
  const selected = zoom === null ? null : cells[zoom]
  return <StickerCard className="space-y-4">
    <h2 className="text-lg font-extrabold">{resultSummary(attempt.cells)}</h2>
    <CompletedPrompt attempt={attempt} />
    <div className="flex flex-wrap gap-3">
      {cells.map((cell, index) => (
        <div key={index} className="flex flex-col items-center gap-1">
          <span className="text-xs">第 {index + 1} 格 · {answer[index]}</span>
          {cell.strokes.length > 0 ? <Button type="button" size="4" variant="soft" aria-label={`放大第 ${index + 1} 格笔迹`} onClick={() => setZoom(index)}>
            <span className="block size-11"><SpecialInk strokes={cell.strokes} label="原笔迹" /></span>
          </Button> : <span className="grid min-h-11 place-items-center font-bold">{cell.recognized || '—'}</span>}
          <CellResult cell={cell} showWritingMode={attempt.question.kind === 'character'} />
          {cell.guided && <span className="text-xs text-text-secondary">{cell.mistakes ? `重试 ${cell.mistakes} 次` : '一次写成'}</span>}
          {!cell.guided && cell.recognized && <span className="text-xs text-text-secondary">识别为「{cell.recognized}」</span>}
        </div>
      ))}
    </div>
    {attempt.question.source?.startsWith('https://') && <a href={attempt.question.source} target="_blank" rel="noopener noreferrer"
      className="inline-block text-sm font-bold text-amber-800 underline underline-offset-4">查看原题参考</a>}
    <AppDialog title={`第 ${(zoom ?? 0) + 1} 格笔迹`} open={zoom !== null} onOpenChange={open => { if (!open) setZoom(null) }}>
      {selected && <div className="mx-auto aspect-square w-full max-w-sm"><SpecialInk strokes={selected.strokes} label="孩子提交的原笔迹" /></div>}
    </AppDialog>
  </StickerCard>
}
