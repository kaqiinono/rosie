'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, StickerCard } from '@rosie/ui'
import { homeworkTomatoReward, isEarly } from '@/lib/time-tree/rewards'
import type { WorkStep } from '@/lib/time-tree/types'

export function useFlowerRewardToast(placement: 'top' | 'bottom' = 'bottom') {
  const [receipts, setReceipts] = useState<readonly WorkStep[]>([])
  const showReward = useCallback((step: WorkStep) => setReceipts([step]), [])
  const showRewards = useCallback((steps: readonly WorkStep[]) => { if (steps.length) setReceipts(steps) }, [])
  const reward = receipts.at(-1)
  const gained = receipts.reduce((sum, step) => ({
    flowers: sum.flowers + step.stages.length,
    sun: sum.sun + step.sun,
    water: sum.water + step.water,
    tomatoes: sum.tomatoes + (step.tomatoes ?? 0),
  }), { flowers: 0, sun: 0, water: 0, tomatoes: 0 })
  useEffect(() => {
    if (!receipts.length) return
    const timer = window.setTimeout(() => setReceipts([]), 3000)
    return () => window.clearTimeout(timer)
  }, [receipts])

  const top = placement === 'top'
  const position = top
    ? 'tg-toast top-[calc(env(safe-area-inset-top)+0.75rem)]'
    : 'bottom-[max(1.5rem,env(safe-area-inset-bottom))]'
  const toast = reward && createPortal(
    <div key={reward.id} role="status" className={`pointer-events-none fixed inset-x-2 z-[120] flex justify-center ${position}`}>
      <StickerCard size="sm" tone={top ? 'success' : 'white'} elevation={top ? 'sm' : 'md'} radius={top ? 'md' : 'lg'}>
        {(top || reward.periodic) && (
          <div className="mb-1 flex items-center gap-2 text-sm font-bold">
            <Check aria-hidden="true" className="size-5 shrink-0 rounded-full bg-green-600 p-0.5 text-white" />
            {receipts.some(step => step.dailyRainbow) ? '收获彩虹果！' : reward.periodic ? reward.flowers?.complete ? '周期作业完成啦！' : '本次收工，进度已保存' : isEarly(reward) ? '提前完成，奖励翻倍！' : '完成啦！'}
          </div>
        )}
        <div className={`flex flex-wrap gap-x-3 tabular-nums ${top ? 'text-sm' : 'justify-center font-bold'}`}>
          <span><span aria-hidden="true">🌸</span>{reward.periodic ? '时间花' : <span className="sr-only">花朵</span>} +{gained.flowers}</span>
          <span><span aria-hidden="true">☀️</span><span className="sr-only">阳光</span> +{gained.sun}</span>
          <span><span aria-hidden="true">💧</span><span className="sr-only">水滴</span> +{gained.water}</span>
          {(!top || !!gained.tomatoes) && (
            <span><span aria-hidden="true">🍅</span><span className="sr-only">番茄</span> +{gained.tomatoes}
              {!!reward.tomatoes && reward.tomatoes === homeworkTomatoReward(reward.minutes, true) && '（双倍）'}
            </span>
          )}
        </div>
      </StickerCard>
    </div>, document.body)
  return { toast, showReward, showRewards }
}
