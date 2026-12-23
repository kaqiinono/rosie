import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { useState } from 'react'
import { SpecialInk } from './PracticeBoard'
import { writingOrigin } from '../final-review/dailyScope'
import { isG2aDictation, isOptionalWriting, type GradedCell, type SpecialAttempt } from './types'

export const outcomeLabels: Record<GradedCell['outcome'], string> = {
  correct: '正确',
  incorrect: '有误',
  pending: '待家长批改',
  unanswered: '未作答',
  practice: '已练写',
  assisted: '辅助完成',
  skipped: '已跳过',
}

export function outcomeLabel(outcome: GradedCell['outcome'], question?: SpecialAttempt['question']) {
  return outcome === 'skipped' && question && isG2aDictation(question) ? '已给出' : outcomeLabels[outcome]
}

export function resultSummary(cells: GradedCell[] | null, question?: SpecialAttempt['question']) {
  if (!cells) return '未提交'
  const counts = { correct: 0, incorrect: 0, pending: 0, unanswered: 0, practice: 0, assisted: 0, skipped: 0 }
  for (const cell of cells) counts[cell.outcome]++
  const summary = (Object.keys(counts) as GradedCell['outcome'][])
    .filter(outcome => counts[outcome] > 0)
    .map(outcome => `${counts[outcome]} 字${outcomeLabel(outcome, question)}`)
    .join(' · ')
  const scored = counts.correct + counts.incorrect
  if (counts.pending || !(counts.practice || counts.assisted || counts.skipped)) return summary
  return scored ? `${summary} · 计分字正确率 ${Math.round(counts.correct * 100 / scored)}%` : `${summary} · 不计分`
}

function writingDescription(cell: GradedCell) {
  if (cell.outcome === 'skipped') return ''
  const aids = cell.writingAids
  if (!aids) return '书写方式未记录'
  const labels: string[] = []
  if (aids.includes('trace')) labels.push('跟着写过')
  else if (aids.includes('outline')) labels.push('看过范字')
  if (!aids.length && cell.outcome !== 'unanswered') labels.push('独立写')
  if (aids.includes('demo')) labels.push('看过笔顺')
  if (aids.includes('strokeHint')) labels.push('用过笔画提示')
  return labels.join(' · ')
}

export function CellResult({ cell, question, index }: {
  cell: GradedCell
  question: SpecialAttempt['question']
  index: number
}) {
  const colors = {
    correct: 'green', incorrect: 'red', pending: 'amber', unanswered: 'gray',
    practice: 'teal', assisted: 'orange', skipped: 'gray',
  } as const
  const g2a = isG2aDictation(question)
  const showWritingMode = question.kind === 'character' || question.unlearned?.includes(index) || (g2a && !!cell.writingAids)
  const description = showWritingMode && writingDescription(cell)
  return <>
    <Badge color={colors[cell.outcome]} radius="full">{outcomeLabel(cell.outcome, question)}{cell.manual ? ' · 家长' : ''}</Badge>
    {g2a && <span className="block text-sm text-text-secondary">
      {isOptionalWriting(question, index) ? '选写' : cell.outcome === 'skipped' ? '期末需补写' : '必写'}
      {' · '}{writingOrigin(Array.from(question.answer)[index])}
    </span>}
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
    <h2 className="text-lg font-extrabold">{resultSummary(attempt.cells, attempt.question)}</h2>
    <CompletedPrompt attempt={attempt} />
    <div className="flex flex-wrap gap-3">
      {cells.map((cell, index) => (
        <div key={index} className="flex flex-col items-center gap-1">
          <span className="text-xs">第 {index + 1} 格 · {answer[index]}</span>
          {cell.strokes.length > 0 ? <Button type="button" size="4" variant="soft" aria-label={`放大第 ${index + 1} 格笔迹`} onClick={() => setZoom(index)}>
            <span className="block size-11"><SpecialInk strokes={cell.strokes} label="原笔迹" /></span>
          </Button> : <span className="grid min-h-11 place-items-center font-bold">{cell.recognized || '—'}</span>}
          <CellResult cell={cell} question={attempt.question} index={index} />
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
