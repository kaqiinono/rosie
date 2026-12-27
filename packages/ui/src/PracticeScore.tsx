import { Badge } from './themes'

type Props = {
  correct: number
  /** Only include items with a definite result. */
  graded: number
  pending?: number
  unscored?: number
  unit?: '题' | '字' | '条'
  wrongLabel?: '答错' | '未答对'
  showRate?: boolean
}

export function PracticeScore({ correct, graded, pending = 0, unscored = 0, unit = '题',
  wrongLabel = '答错', showRate = true }: Props) {
  return <div role="status" aria-label="答题情况"
    className="flex flex-wrap items-center justify-center gap-2 text-sm font-bold tabular-nums">
    {graded > 0 ? <>
      <Badge size="3" color="teal">答对 {correct} {unit}</Badge>
      <Badge size="3" color={graded === correct ? 'gray' : 'red'}>{wrongLabel} {graded - correct} {unit}</Badge>
      {showRate && <span>正确率 {Math.round(100 * correct / graded)}%</span>}
    </> : <span>暂无计分结果</span>}
    {pending > 0 && <Badge size="3" color="orange">待批 {pending} {unit}</Badge>}
    {unscored > 0 && <Badge size="3" color="gray">不计分 {unscored} {unit}</Badge>}
  </div>
}
