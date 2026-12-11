import { useContext, useState } from 'react'
import Image from 'next/image'
import { StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'
import { BoardDetailsContext, CapacityWaterline, GridAction, HabitTags, PostponeGlyph,
  SkipGlyph, StarGlyph, TaskCell, TaskCellDetails } from './BoardGrid'
import { COLOR_THEMES, canCheckIn, canCompleteCell, canCompleteUnit, findAdvanceCell,
  getWeekdayLabel, isNextDayMakeup, isPendingCell, remainingUnits } from './boardGridModel'

const taskGrid = 'grid items-start gap-2.5 md:grid-cols-2 md:gap-3.5'

function DayTaskCard({ item, selectedDate, today, borrowAfter, onAtomicStep, onPostponeCell, onCellClick,
  onCompleteDay, onToggleDayStar, onToggleSkip, onSkipDay }) {
  const { task, cells, pending, visibleCells, advanceCell } = item
  const [detailOpen, setDetailOpen] = useState(false)
  const openTaskDetails = useContext(BoardDetailsContext)
  const theme = COLOR_THEMES[task.color] || COLOR_THEMES.blue
  const unit = task.mode === 'count' ? task.quantityUnit || '题' : '分钟'
  const remaining = task.cells.reduce((total, cell) => total + remainingUnits(cell), 0)
  const detailCell = pending[0] ?? visibleCells[0] ?? advanceCell
  const postponeCell = pending.find(cell => !isNextDayMakeup(cell)) ?? pending[0]
  const starred = pending.length > 0 && pending.every(cell => cell.isStarred)
  const hasPending = pending.length > 0
  const showFooter = hasPending && (visibleCells.length > 1 || onSkipDay)
  const deadline = detailCell.endDate || task.endDate
  const advancing = !visibleCells.length
  const starLabel = starred ? '取消重点' : '标为重点'
  const advanceAmount = advancing && Math.min(task.atomicStep, advanceCell.boardStepId
    ? advanceCell.boardUnits.filter(id => canCompleteUnit(advanceCell, id)).length : remainingUnits(advanceCell))
  const batchAmount = cells.length > 1 && {
    done: cells.reduce((sum, cell) => sum + Math.min(cell.completed, cell.capacity), 0),
    total: cells.reduce((sum, cell) => sum + cell.capacity, 0),
  }
  const checkIn = hasPending && <GridAction onClick={() => onAtomicStep(task.id, { date: selectedDate })}
    disabled={!pending.some(canCheckIn)} aria-label={`${task.title} 打卡 +${task.atomicStep} ${unit}`}
    className="day-check-in shrink-0 flex-col gap-0 leading-tight">
    <span>+{task.atomicStep} {unit}</span>
    <span className="text-[10px] font-medium">打卡</span>
  </GridAction>

  return <StickerCard as="li" className="min-w-0 p-2.5 sm:p-3" radius="md" size="none" elevation="sm">
    <div className="flex min-w-0 items-start gap-1.5">
      <div className="min-w-0 flex-1">
        <h3>
          <GridAction disabled={detailCell.boardSaving} aria-haspopup="dialog" aria-label={`查看 ${task.title} 详情`}
            onClick={() => openTaskDetails(task, detailCell, () => setDetailOpen(true))}
            className="day-task-name grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-x-1.5 rounded-lg px-1 py-0.5 text-left enabled:cursor-pointer">
            <span aria-hidden="true" className={`mt-1.5 size-2 rounded-full ${theme.dot}`} />
            <span className="min-w-0">
              <span className="block wrap-anywhere text-sm leading-snug font-bold text-slate-900 sm:text-base">{task.title}</span>
              <span className="mt-0.5 block wrap-anywhere text-xs font-normal text-slate-600">
                {task.subject} · 总剩 {remaining} {unit}
                {batchAmount && ` · 当天 ${batchAmount.done} / ${batchAmount.total} ${unit}`}
              </span>
            </span>
          </GridAction>
        </h3>
      </div>
      {hasPending && <div className="day-task-actions flex shrink-0" role="group" aria-label={`${task.title} 的当日操作`}>
        <GridAction className="board-cell-action board-postpone-action" disabled={postponeCell.boardSaving}
          aria-label={`顺延 ${task.title}`} title="按空余时间顺延此格"
          onClick={() => void onPostponeCell(task.id, postponeCell.id)}>
          <PostponeGlyph className="board-action-glyph" />
        </GridAction>
        <GridAction className="board-cell-action board-star-action" aria-pressed={starred}
          aria-label={`${starLabel} ${task.title}`} title={starLabel}
          onClick={() => onToggleDayStar(task.id, selectedDate)}>
          <StarGlyph starred={starred} />
        </GridAction>
      </div>}
    </div>

    {advancing ? <GridAction onClick={() => onAtomicStep(task.id, { borrowAfter })}
      aria-label={`提前做 ${task.title}，${advanceCell.date.slice(5)} 的 ${advanceAmount} ${unit}`}
      className="day-check-in mt-1 w-full">
      提前做 {advanceAmount} {unit} · {advanceCell.date.slice(5)}
    </GridAction> : <>
      <div className="mt-1.5 grid gap-1.5">
        {visibleCells.map(cell => <div className="flex min-w-0 items-stretch gap-1.5" key={cell.id}>
          <div className="min-w-0 flex-1">
            <TaskCell task={task} cell={cell} theme={theme} unitLabel={unit} day today={today} showPlanDate={cells.length > 1}
              onCellClick={onCellClick} onToggleSkip={onToggleSkip} />
          </div>
          {visibleCells.length === 1 && checkIn}
        </div>)}
      </div>
      {showFooter && (
        <div className="mt-1.5 flex flex-wrap items-center justify-end gap-1.5">
          {onSkipDay && <GridAction aria-label={`当日不做 ${task.title}`} onClick={() => onSkipDay(task.id, selectedDate)}
            className="day-secondary-action">
            <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><SkipGlyph /></svg>
            不做
          </GridAction>}
          {pending.length > 1 && <GridAction disabled={!pending.every(canCompleteCell)}
            aria-label={`完成 ${task.title} 当日全部作业`}
            onClick={event => onCompleteDay(task.id, selectedDate, event.currentTarget)}
            className="day-secondary-action">完成当日</GridAction>}
          {visibleCells.length > 1 && checkIn}
        </div>
      )}
    </>}
    {detailOpen && <TaskCellDetails task={task} cell={detailCell} theme={theme} unitLabel={unit}
      isOverdue={isPendingCell(detailCell) && !isNextDayMakeup(detailCell) && (today > deadline || detailCell.date > deadline)}
      onComplete={onCellClick} onToggleSkip={onToggleSkip} onClose={() => setDetailOpen(false)} />}
  </StickerCard>
}

export default function DayExecutionView({ selectedDate, todayStr, homeworkTimeLabel, remainingHomework,
  capacity, dailyLoad, tasks, habits, displayMode, ...actions }) {
  const reviewing = displayMode === 'review'
  const borrowAfter = selectedDate > todayStr ? selectedDate : todayStr
  const items = tasks.map(task => {
    const cells = task.cells.filter(cell => cell.date === selectedDate)
    const pending = cells.filter(isPendingCell)
    return { task, cells, pending, visibleCells: reviewing ? cells : pending }
  })
  const scheduled = items.filter(item => item.visibleCells.length)
  const pendingCount = items.filter(item => item.pending.length).length
  const completedCount = items.filter(item => !item.pending.length && item.cells.some(cell => !cell.skipped)).length
  const hasPlans = items.some(item => item.cells.length)
  const advance = reviewing && !pendingCount ? items.flatMap(item => {
    if (item.visibleCells.length) return []
    const advanceCell = findAdvanceCell(item.task.cells, borrowAfter)
    return advanceCell ? [{ ...item, advanceCell }] : []
  }) : []
  const renderTask = item => <DayTaskCard key={item.task.id} item={item} selectedDate={selectedDate} today={todayStr}
    borrowAfter={borrowAfter} {...actions} />

  return <div className="mx-auto w-full max-w-5xl">
    <StickerCard as="section" aria-label="当日作业概况" tone="paper" elevation="flat" radius="md"
      size="none" className="mb-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 px-3 py-2 sm:px-4">
      <div>
        <h2 className="flex flex-wrap items-center gap-x-2 text-base font-bold text-slate-900 sm:text-lg">
          <time dateTime={selectedDate}>{selectedDate.slice(5)}</time>
          <span className="text-sm font-semibold text-slate-700">{getWeekdayLabel(selectedDate)}</span>
          {selectedDate === todayStr && <Badge size="1" color="green" radius="full">今天</Badge>}
        </h2>
        {homeworkTimeLabel}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex flex-wrap items-center gap-1.5" aria-live="polite">
          <Badge color="amber" radius="full" className="tabular-nums">待做 {pendingCount} 项</Badge>
          <Badge color="green" radius="full" className="tabular-nums">已完成 {completedCount} 项</Badge>
        </div>
        <CapacityWaterline date={selectedDate} capacity={capacity} load={dailyLoad.get(selectedDate) ?? 0}
          remainingHomework={remainingHomework} className="w-32 sm:w-40" compact />
      </div>
    </StickerCard>

    {scheduled.length ? <ul aria-label={reviewing ? '当天作业记录' : '当天待做作业'} className={taskGrid}>{scheduled.map(renderTask)}</ul>
      : <StickerCard tone={hasPlans ? 'mint' : 'paper'} elevation="flat" size="sm"
        className="flex items-center justify-center gap-3">
        {hasPlans && <Image src="/home-stickers/rosie-star.webp" alt="" width={52} height={45} unoptimized />}
        <p className="text-sm font-bold text-slate-800">
          {hasPlans ? '当天作业清零啦！' : reviewing ? '当天暂无作业记录' : '当天没有安排学科作业'}
        </p>
      </StickerCard>}

    {!!advance.length && <section aria-label="可提前做" className="mt-3">
      <h2 className="mb-1.5 px-1 text-sm font-bold text-slate-800">可提前做</h2>
      <ul className={taskGrid}>{advance.map(renderTask)}</ul>
    </section>}

    {!!habits.length && <HabitTags habits={habits} compact onComplete={actions.onCellClick} />}
  </div>
}
