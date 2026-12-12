'use client'

import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, SegmentedControl } from '@rosie/ui/themes'
import type { MathWeeklyPlan, MathPlanProblem, ProblemSet } from '@rosie/core'
import {
  PlanPreviewCalendar,
  mondayWeekDates,
  dayLabel,
  fmtDate,
  uniqueDayTypeChips,
} from './math-weekly-plan-shared'
import { isPlanProblemDone } from '@rosie/math-kit/utils/math-helpers'

export type MapMode = 'week' | 'month'

type Props = {
  plan: MathWeeklyPlan
  problemSets?: Record<string, ProblemSet>
  selectedDate: string | null
  onSelectDate: (date: string) => void
  today: string
  mode?: MapMode
  onModeChange?: (mode: MapMode) => void
  onPracticeProblem?: (prob: MathPlanProblem, dayProblems: MathPlanProblem[]) => void
  heading?: React.ReactNode
  /** Extra element rendered in the header row, next to the 周/月 tabs (e.g. "跳到今天" shortcut). */
  headerExtra?: React.ReactNode
}

function WeekDayChips({ chips }: { chips: string[] }) {
  if (!chips.length) return null
  return (
    <span className="mt-1 hidden w-full flex-col items-center gap-1 px-1 md:flex">
      {chips.slice(0, 2).map((chip) => (
        <Badge key={chip} color="gray" variant="soft" radius="full" className="max-w-full">
          <span title={chip} className="truncate">
            {chip}
          </span>
        </Badge>
      ))}
      {chips.length > 2 && <span className="text-xs">+{chips.length - 2}</span>}
    </span>
  )
}

export default function MathPlanMap({
  plan,
  problemSets,
  selectedDate,
  onSelectDate,
  today,
  mode: controlledMode,
  onModeChange,
  onPracticeProblem,
  heading,
  headerExtra,
}: Props) {
  const [internalMode, setInternalMode] = useState<MapMode>('week')
  const mode = controlledMode ?? internalMode
  const setMode = (next: MapMode) => {
    onModeChange?.(next)
    if (controlledMode == null) setInternalMode(next)
  }
  const weekDates = useMemo(() => mondayWeekDates(today), [today])
  const weekLabel = `本周 · ${fmtDate(weekDates[0]!)} – ${fmtDate(weekDates[6]!)}`
  const dayByDate = useMemo(
    () => new Map(plan.days.map((d) => [d.date, d])),
    [plan.days],
  )
  const deferredSourceIds = useMemo(
    () => new Set((plan.deferredBatches ?? []).flatMap((batch) => batch.sourceAssignmentIds)),
    [plan.deferredBatches],
  )

  function renderDayCell(date: string) {
    const day = dayByDate.get(date)
    const problems = day?.problems ?? []
    const total = problems.length
    const doneKeys = plan.progress[date]?.doneKeys ?? []
    const done = problems.filter((problem) => isPlanProblemDone(problem, date, doneKeys)).length
    const isToday = date === today
    const isSelected = date === selectedDate && Boolean(day)
    const isComplete = total > 0 && done === total
    const isDeferred = problems.some((problem) => problem.isDeferred)
    const isSource = problems.some((problem) =>
      deferredSourceIds.has(problem.assignmentId ?? `${date}::${problem.key}`),
    )
    const isOverdue = date < today && !plan.randomMode && !isSource && total > done

    let status = '待做'
    let color = 'text-text-secondary'
    if (!day || !total) {
      status = day ? '休息' : '无计划'
    } else if (isComplete) {
      status = '已完成'
      color = 'text-green-800'
    } else if (isSource) {
      status = '已延期'
      color = 'text-violet-800'
    } else if (isOverdue) {
      status = '待补做'
      color = 'text-red-700'
    } else if (date < today && plan.randomMode) {
      status = '续做'
      color = 'text-indigo-800'
    } else if (isDeferred) {
      status = '延期题'
      color = 'text-violet-800'
    } else if (done > 0) {
      status = '进行中'
    }

    const label = [
      fmtDate(date),
      dayLabel(date),
      isToday && '今天',
      total > 0 && `完成 ${done} / ${total} 题`,
      isComplete && isDeferred ? '延期完成' : status,
    ].filter(Boolean).join('，')

    return (
      // native-ok: 周月历共用的日期格，日期、完成数、状态和讲次分行显示。
      <button
        key={date}
        type="button"
        disabled={!day}
        aria-current={isToday ? 'date' : undefined}
        aria-pressed={isSelected}
        aria-label={label}
        title={label}
        onClick={() => onSelectDate(date)}
        className={clsx(
          'flex min-w-0 flex-col items-center rounded-xl border-2 text-center text-xs font-bold tabular-nums sm:rounded-2xl',
          'ease-spring transition duration-200 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 enabled:cursor-pointer motion-safe:enabled:hover:-translate-y-0.5 motion-safe:enabled:active:translate-y-0.5 motion-reduce:transition-none',
          mode === 'week' ? 'gap-1 py-2 sm:py-3' : 'gap-0.5 py-1',
          !day
            ? 'border-transparent bg-slate-50 text-text-secondary'
            : isSelected
              ? 'border-indigo-600 bg-indigo-50 text-indigo-950 shadow-[0_3px_0_var(--color-indigo-700)]'
              : isComplete
                ? 'border-green-200 bg-green-50 text-green-900'
                : isToday
                  ? 'border-amber-400 bg-amber-50 text-amber-950'
                  : 'border-kid-line bg-kid-paper text-text-primary enabled:hover:border-kid-line-strong',
        )}
      >
        <span
          className={clsx(
            'grid place-items-center rounded-full font-extrabold',
            mode === 'week' ? 'size-7 text-lg sm:size-9 sm:text-xl' : 'size-6 text-base sm:size-7',
            isToday ? 'bg-amber-300 text-amber-950' : isSelected && 'bg-indigo-600 text-white',
          )}
        >
          {Number(date.slice(-2))}
        </span>
        <span className="max-w-full leading-4 tracking-tight wrap-anywhere sm:text-sm">
          {total > 0 ? `${done}/${total}` : '—'}
        </span>
        {day && <span className={clsx('leading-4 tracking-tight', color)}>{status}</span>}
        {mode === 'week' && total > 0 && (
          <WeekDayChips chips={uniqueDayTypeChips(problems, problemSets)} />
        )}
      </button>
    )
  }

  return (
    <StickerCard as="section" size="none" className="min-w-0 px-2 py-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1.5 sm:px-0">
        <div className="min-w-0 flex-1 basis-full wrap-anywhere sm:basis-48">
          {heading ?? (
            <h2 className="flex items-center gap-2 text-base font-bold text-text-primary">
              <LearningIcon name="plan" size={24} />
              计划地图
            </h2>
          )}
        </div>
        <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
          {mode === 'week' && (
            <span className="text-text-secondary mr-auto text-xs font-bold tabular-nums sm:mr-1 sm:text-sm">
              {weekLabel}
            </span>
          )}
          {headerExtra}
          <SegmentedControl.Root
            aria-label="计划视图"
            value={mode}
            onValueChange={(v) => setMode(v as MapMode)}
            size="3"
            radius="full"
          >
            <SegmentedControl.Item value="week">周</SegmentedControl.Item>
            <SegmentedControl.Item value="month">月</SegmentedControl.Item>
          </SegmentedControl.Root>
        </div>
      </div>

      {mode === 'week' ? (
        <>
          <div className="mb-2 grid grid-cols-7 gap-0.5 text-center text-xs font-bold text-text-secondary sm:gap-2 sm:text-sm">
            {weekDates.map((date) => (
              <span key={date} className={date === today ? 'text-amber-800' : undefined}>
                {dayLabel(date)}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5 sm:gap-2">{weekDates.map(renderDayCell)}</div>
        </>
      ) : (
        <PlanPreviewCalendar
          plan={plan}
          problemSets={problemSets}
          selectedDate={selectedDate}
          onSelectDate={(date) => {
            if (date) onSelectDate(date)
          }}
          showDayDetail={false}
          onPracticeProblem={onPracticeProblem}
          renderDayCell={renderDayCell}
        />
      )}
    </StickerCard>
  )
}
