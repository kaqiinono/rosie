'use client'

import type { CalcProblemState } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import { signatureToDisplay } from '../utils/calc-ast'
import { isWeakFormula } from '../utils/calc-scheduling'

interface DrillSummaryWeakProps {
  type: 'weak-formulas'
  problemStates: Map<string, CalcProblemState>
  /** Signatures that were targeted this drill round */
  targetSignatures: string[]
  round: number
  onContinue: () => void
  onExit: () => void
}

interface DrillSummaryBreakthroughProps {
  type: 'breakthrough'
  blockLabel: string
  avgSec: number
  accuracy: number
  tierLabel: string | null
  onRetry: () => void
  onExit: () => void
}

type DrillSummaryProps = DrillSummaryWeakProps | DrillSummaryBreakthroughProps | {
  type: 'coverage'
  label: string
  count: number
  onExit: () => void
}

export default function DrillSummary(props: DrillSummaryProps) {
  if (props.type === 'coverage') {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 p-6">
        <h2 className="text-2xl font-black text-violet-800">{props.label}完成</h2>
        <p>本轮练了 {props.count} 道不同的题</p>
        <Button onClick={props.onExit}>返回覆盖地图</Button>
      </div>
    )
  }
  if (props.type === 'weak-formulas') {
    const { targetSignatures, problemStates, round, onContinue, onExit } = props

    const improved = targetSignatures.filter((sig) => {
      const s = problemStates.get(sig)
      return s && !isWeakFormula(s)
    })
    const remaining = targetSignatures.filter((sig) => {
      const s = problemStates.get(sig)
      return !s || isWeakFormula(s)
    })
    const allDone = remaining.length === 0

    return (
      <div className="flex flex-col items-center gap-6 p-6 min-h-[60vh] justify-center">
        {allDone ? (
          <>
            <div className="text-5xl">🎉</div>
            <h2 className="text-2xl font-bold text-green-600">本轮完成！</h2>
            <p className="text-gray-600 text-center">本轮的算式都已移出薄弱清单</p>
            <div className="flex flex-wrap gap-2 justify-center max-w-sm">
              {improved.map((sig) => (
                <span key={sig} className="px-3 py-1 rounded-full bg-green-100 text-green-700 text-sm font-mono">
                  ✓ {signatureToDisplay(sig)}
                </span>
              ))}
            </div>
            <Button
              onClick={onExit}
              className="px-8 py-3 rounded-xl bg-green-500 text-white font-bold text-lg"
            >
              返回报告
            </Button>
          </>
        ) : (
          <>
            <div className="text-4xl">💪</div>
            <h2 className="text-xl font-bold text-gray-800">第 {round} 轮完成</h2>

            <div className="w-full max-w-xs">
              <div className="flex justify-between text-sm text-gray-500 mb-1">
                <span>已改善</span>
                <span>{improved.length} / {targetSignatures.length}</span>
              </div>
              <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full transition-all"
                  style={{ width: `${targetSignatures.length > 0 ? Math.round((improved.length / targetSignatures.length) * 100) : 0}%` }}
                />
              </div>
            </div>

            {improved.length > 0 && (
              <div className="flex flex-wrap gap-2 justify-center max-w-sm">
                {improved.map((sig) => (
                  <span key={sig} className="px-2 py-1 rounded-full bg-green-100 text-green-700 text-xs font-mono">
                    ✓ {signatureToDisplay(sig)}
                  </span>
                ))}
              </div>
            )}

            {remaining.length > 0 && (
              <div>
                <p className="text-sm text-gray-500 text-center mb-2">还需要继续练</p>
                <div className="flex flex-wrap gap-2 justify-center max-w-sm">
                  {remaining.map((sig) => (
                    <span key={sig} className="px-2 py-1 rounded-full bg-red-100 text-red-700 text-xs font-mono">
                      {signatureToDisplay(sig)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <Button
                onClick={onContinue}
                className="px-6 py-3 rounded-xl bg-blue-500 text-white font-bold"
              >
                继续攻克
              </Button>
              <Button
                onClick={onExit}
                className="px-6 py-3 rounded-xl bg-gray-200 text-gray-700 font-bold"
              >
                暂时退出
              </Button>
            </div>
          </>
        )}
      </div>
    )
  }

  const { blockLabel, avgSec, accuracy, tierLabel, onRetry, onExit } = props
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 p-6">
      <h2 className="text-2xl font-black text-violet-800">{blockLabel} 突破练习完成</h2>
      <p className="text-center text-gray-700">
        首答正确率 {Math.round(accuracy * 100)}%，平均每题 {avgSec} 秒
        {tierLabel && <><br />本轮达到{tierLabel}档</>}
      </p>
      <div className="flex gap-3">
        <Button onClick={onRetry}>再练一轮</Button>
        <Button onClick={onExit} variant="soft">返回报告</Button>
      </div>
    </div>
  )
}
