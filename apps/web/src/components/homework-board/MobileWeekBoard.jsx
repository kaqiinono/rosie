import { getDailyCapacity } from './capacity'
import { CapacityWaterline, GridAction, HabitTags, PostponeButton, TaskCell } from './BoardGrid'
import { COLOR_THEMES, canCheckIn, formatWaterlinePercent, getWeekdayLabel, isPendingCell, waterlinePercent } from './boardGridModel'

export default function MobileWeekBoard({ dates, today, selectedDate, onSelectDate, capacity, dailyLoad, remainingHomework, displayMode,
  tasks, habitTasks, renderTimeLabel, scheduleAction, onAtomicStep, onPostpone, onCellClick, onPostponeCell, onToggleStar, onToggleSkip }) {
  const date = dates.includes(selectedDate) ? selectedDate : dates.includes(today) ? today : dates[0]
  const reviewing = displayMode === 'review'
  const entries = tasks.flatMap(task => {
    const cells = task.cells.filter(cell => cell.date === date)
    return cells.filter(cell => reviewing || isPendingCell(cell)).map((cell, index) => ({
      task, cell, position: index + 1, showPlanDate: cells.length > 1,
    }))
  })
  const habits = habitTasks.flatMap(task => task.cells
    .filter(cell => cell.date === date && !cell.skipped && (date === today || (reviewing && !isPendingCell(cell))))
    .map(cell => ({ task, cell })))
  const openTasks = tasks.filter(task => task.cells.some(isPendingCell))

  return <div className="mobile-board-week min-w-0">
    <div className="grid grid-cols-7 gap-1 rounded-2xl border border-amber-100 bg-amber-50/60 p-1.5" role="group" aria-label="本周日期与负荷">
      {dates.map(day => {
        const load = dailyLoad.get(day) ?? 0
        const available = remainingHomework?.date === day ? remainingHomework.minutes : getDailyCapacity(day, capacity)?.netMinutes
        const percent = available == null ? null : waterlinePercent(load, available)
        const weekday = getWeekdayLabel(day)
        return <GridAction key={day} onClick={() => onSelectDate(day)} aria-pressed={date === day}
          aria-current={day === today ? 'date' : undefined}
          aria-label={`${day} ${weekday}${day === today ? '，今天' : ''}，负荷 ${Number(load.toFixed(1))} 分钟${percent == null ? '' : `，水位 ${formatWaterlinePercent(percent)}`}`}
          className="mobile-board-date flex min-h-12 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border border-transparent px-0.5 text-xs">
          <span className="text-xs leading-none">{weekday}</span>
          <span className="flex flex-wrap items-baseline justify-center gap-x-0.5">
            {day === today && <span className="text-xs font-bold">今天</span>}
            <time dateTime={day} className="text-sm leading-tight font-bold tabular-nums">{Number(day.slice(-2))}</time>
          </span>
          <span aria-hidden="true" className="mt-0.5 h-1 w-5/6 max-w-7 overflow-hidden rounded-full bg-amber-100">
            {percent != null && <span className={`block h-full rounded-full ${percent > 100 ? 'bg-orange-700' : percent > 85 ? 'bg-amber-500' : 'bg-emerald-500'}`}
              style={{ width: `${Math.min(100, percent)}%` }} />}
          </span>
        </GridAction>
      })}
    </div>

    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 px-1 pt-2">
      <div>
        <h2 className="text-sm font-bold text-slate-900">
          <time dateTime={date}>{date.slice(5)}</time> · {getWeekdayLabel(date)}
        </h2>
        {renderTimeLabel(date)}
      </div>
      <CapacityWaterline key={date} date={date} capacity={capacity} load={dailyLoad.get(date) ?? 0}
        remainingHomework={remainingHomework} className="w-32 max-w-full" compact />
    </div>

    {entries.length ? <ul aria-label="当天作业" className="space-y-1.5">
      {entries.map(({ task, cell, position, showPlanDate }) => <li key={`${task.id}/${cell.id}`}>
        <TaskCell task={task} cell={cell} theme={COLOR_THEMES[task.color] ?? COLOR_THEMES.blue}
          unitLabel={task.mode === 'count' ? task.quantityUnit || '题' : '分钟'} mobile showPlanDate={showPlanDate}
          today={today} position={position} scheduleAction={scheduleAction}
          onCellClick={onCellClick} onPostponeCell={onPostponeCell} onToggleStar={onToggleStar} onToggleSkip={onToggleSkip} />
      </li>)}
    </ul> : <p className="rounded-xl border border-emerald-200 bg-white px-3 py-4 text-center text-sm text-emerald-900">
      {reviewing ? '当天暂无作业记录' : '当天暂无待完成作业'}
    </p>}

    {!!habits.length && <HabitTags habits={habits} compact onComplete={onCellClick} />}

    {!!openTasks.length && <details className="mt-2 rounded-xl border border-slate-200 bg-white px-2.5">
      <summary className="min-h-11 cursor-pointer py-3 text-xs font-semibold text-slate-700">科目打卡与顺延</summary>
      <ul className="divide-y divide-slate-100">
        {openTasks.map(task => <li key={task.id} className="flex items-center gap-2 py-1 text-sm">
          <span className="min-w-0 flex-1 wrap-anywhere font-semibold text-slate-900">{task.title}</span>
          <GridAction onClick={() => onAtomicStep(task.id, { date })}
            disabled={!task.cells.some(cell => isPendingCell(cell) && canCheckIn(cell))}
            aria-label={`${task.title} 打卡`}
            className="min-h-11 shrink-0 rounded-lg bg-indigo-50 px-2 text-xs font-bold text-indigo-800 enabled:cursor-pointer disabled:opacity-40">
            +{task.atomicStep}{task.mode === 'count' ? task.quantityUnit || '题' : 'm'}
          </GridAction>
          <PostponeButton task={task} today={today} scheduleAction={scheduleAction} large onPostpone={onPostpone} />
        </li>)}
      </ul>
    </details>}
  </div>
}
