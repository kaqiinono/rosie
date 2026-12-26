'use client'

import type { WeekDayProgress } from '@rosie/core'
import { Button } from '@rosie/ui/themes'

type WeeklyPlanActionsProps = {
  progress?: WeekDayProgress
  configured: boolean
  daily: boolean
  consolidateCount: number
  previewCount: number
  mixPreview?: boolean
  onStart: (task: 'all' | 'consolidate' | 'preview') => void
}

export default function WeeklyPlanActions({
  progress, configured, daily, consolidateCount, previewCount, mixPreview, onStart,
}: WeeklyPlanActionsProps) {
  const requiredFirst = configured && consolidateCount > 0
  const both = consolidateCount > 0 && previewCount > 0
  const done = progress?.quizDone === true
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button
        onClick={() => onStart(requiredFirst ? 'consolidate' : 'all')}
        className="min-h-11 w-full bg-[#ffcf52]! font-bold text-[#422600]! hover:bg-[#ffdb78]! sm:w-auto sm:min-w-36"
        variant="solid"
        color="amber"
        size="2"
      >
        {mixPreview ? '巩固和预习' : requiredFirst ? (done ? '重练必做' : '开始必做') : done ? '🔄 重新练习' : '🚀 开始练习'}
      </Button>
      {configured && both && (
        <Button className="min-h-11 w-full sm:w-auto" color="orange" variant="soft" size="2" onClick={() => onStart('preview')}>
          练习预习词
        </Button>
      )}
      {both && !configured && !daily && (
        <>
          <span className="text-[.7rem] font-bold text-[var(--wm-text-dim)] opacity-30 select-none">
            |
          </span>
          <Button
            onClick={() => onStart('consolidate')}
            variant="soft"
            color={progress?.consolidateDone === true ? 'green' : 'blue'}
            size="1"
          >
            {progress?.consolidateDone === true
              ? `✓ 必记${progress.consolidateScore !== undefined ? ' ' + progress.consolidateScore + '%' : ''}`
              : `📘 必记 (${consolidateCount})`}
          </Button>
          <Button
            onClick={() => onStart('preview')}
            variant="soft"
            color={progress?.previewDone === true ? 'green' : 'orange'}
            size="1"
          >
            {progress?.previewDone === true
              ? `✓ 预习${progress.previewScore !== undefined ? ' ' + progress.previewScore + '%' : ''}`
              : `🔖 预习 (${previewCount})`}
          </Button>
        </>
      )}
    </div>
  )
}
