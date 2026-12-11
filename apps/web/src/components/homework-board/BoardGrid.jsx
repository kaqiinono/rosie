import { createContext, Fragment, useContext, useEffect, useId, useRef, useState } from 'react'
import Image from 'next/image'
import { isHomeworkWeekend as isWeekend, shiftHomeworkDate as addDays } from '@rosie/tasks'
import { AppDialog, FormSelect } from '@rosie/ui'
import { Button, SegmentedControl, TextField } from '@rosie/ui/themes'
import { getDailyCapacity } from './capacity'
import { COLOR_THEMES, canCheckIn, canCompleteCell, canCompleteUnit, createDistributedCells, findAdvanceCell,
  formatWaterlinePercent, getOriginalPlanDate, getWeekdayLabel, isNextDayMakeup, isOptional, isPendingCell,
  remainingUnits, waterlinePercent } from './boardGridModel'

export const BoardDetailsContext = createContext(null)

const beijingMinute = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function RebalanceDialog({ plan, stale, saving, onClose, onConfirm }) {
  const dialog = useRef(null);
  const titleId = useId();
  const { dates, transfers, overloaded } = plan.summary;
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => { if (node.open) node.close(); };
  }, []);
  const minutes = value => `${Number(value.toFixed(1))}m`;
  const load = (value, percent) => percent === null ? minutes(value) : `${minutes(value)} · ${formatWaterlinePercent(percent)}`;

  return (
    <dialog ref={dialog} aria-labelledby={titleId} aria-busy={saving} onCancel={event => {
      event.preventDefault();
      if (!saving) onClose();
    }} className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-hidden rounded-3xl border-2 border-slate-200 bg-white p-0 text-slate-800 backdrop:bg-slate-900/40">
      <div className="flex max-h-[85dvh] flex-col">
        <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
          <div>
            <h2 id={titleId} className="text-base font-bold">作业重排方案</h2>
            <p className="mt-1 text-xs text-slate-600">优先使用工作日。允许周末的作业可安排在截止日以内的周六、周日。</p>
          </div>
          {dates.length > 0 && <table className="w-full text-left text-xs tabular-nums">
            <caption className="sr-only">重排前后的每日负荷</caption>
            <thead className="bg-slate-50 text-slate-600">
              <tr><th className="px-2 py-2">日期</th><th className="px-2 py-2">空余</th><th className="px-2 py-2">重排前</th><th className="px-2 py-2">重排后</th></tr>
            </thead>
            <tbody>
              {dates.map(day => <tr key={day.date} className="border-b border-slate-200">
                <th scope="row" className="whitespace-nowrap px-2 py-2 font-semibold">{day.date.slice(5)}</th>
                <td className="px-2 py-2">{day.available === undefined ? '—' : minutes(day.available)}</td>
                <td className="px-2 py-2">{load(day.was, day.beforePercent)}</td>
                <td className={`px-2 py-2 ${day.afterPercent > 100 ? 'font-semibold text-rose-700' : ''}`}>
                  {load(day.next, day.afterPercent)}
                  {day.afterPercent > 100 && day.dueMinutes > 0 && <span className="block text-[11px] font-normal">其中 {minutes(day.dueMinutes)} 当天截止</span>}
                </td>
              </tr>)}
            </tbody>
          </table>}
          {transfers.length > 0 ? <div>
            <h3 className="text-sm font-semibold">任务去向</h3>
            <ul className="mt-1 divide-y divide-slate-200">
              {transfers.map(move => <li key={move.key} className="flex items-baseline justify-between gap-2 py-1.5 text-xs">
                <span>{move.title}</span>
                <span className="shrink-0 tabular-nums text-slate-600">
                  {move.from.slice(5)} → {move.to.slice(5)} · {move.amount}{move.unit}
                </span>
              </li>)}
            </ul>
          </div> : <p className="text-sm text-slate-600">当前没有可调整的任务。</p>}
          {overloaded && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">标红日期仍超载。全局重排遵守原截止日。</p>}
        </div>
        <div className="shrink-0 border-t border-slate-200 p-3 sm:px-5">
          {!saving && (stale || plan.error) && <p role="alert" className="mb-2 text-sm text-rose-700">
            {stale ? '作业或可用时间已更新，请关闭后重新预览。' : plan.error}
          </p>}
          <div className="flex justify-end gap-2">
            <Button size="1" variant="ghost" type="button" disabled={saving} onClick={onClose}
              className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium enabled:hover:bg-slate-200 disabled:opacity-40">
              {transfers.length ? '取消' : '关闭'}
            </Button>
            {transfers.length > 0 && <Button size="1" variant="ghost" type="button" disabled={saving || stale} onClick={onConfirm}
              className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white enabled:hover:bg-indigo-700 disabled:opacity-40">
              {saving ? '正在保存…' : '确认重排'}
            </Button>}
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function HomeworkTimeLabel({ date, capacity, editable, refreshable, remainingHomework, onRefresh, onEdit }) {
  const range = getDailyCapacity(date, capacity)?.homeworkTime;
  const checkedAt = remainingHomework?.date === date ? beijingMinute.format(new Date(remainingHomework.checkedAt)) : null;
  const buttonClass = 'm-0 grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg p-0 focus-visible:outline-2 focus-visible:outline-offset-2';
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-1 text-xs font-normal text-slate-600" title={`${date}（北京时间）`}>
      <span>作业时间 <span className="whitespace-nowrap tabular-nums">{range ? `${range.start}–${range.end}` : '暂不可用'}</span></span>
      {range && editable && <Button size="1" variant="ghost" type="button" aria-label="修改今天的作业时间" aria-haspopup="dialog"
        className={`${buttonClass} bg-blue-50 hover:bg-blue-100 focus-visible:outline-blue-700`}
        onClick={event => onEdit(date, event.currentTarget)}>
        <Image src="/icons/plump/pencil-square-flat.svg" alt="" width={18} height={18} />
      </Button>}
      {range && refreshable && <Button size="1" variant="ghost" type="button" aria-label="刷新今天的剩余作业时间"
        title={checkedAt ? `刷新剩余作业时间 · 上次更新 ${checkedAt}` : '刷新剩余作业时间'}
        className={`${buttonClass} bg-emerald-50 hover:bg-emerald-100 focus-visible:outline-emerald-700`}
        onClick={onRefresh}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
          <path fill="#169679" d="M12 2.5a9.5 9.5 0 0 1 7.6 3.8V4.9a1.5 1.5 0 1 1 3 0v5a1.5 1.5 0 0 1-1.5 1.5h-5a1.5 1.5 0 1 1 0-3h1.2A6.5 6.5 0 0 0 5.9 9.8a1.5 1.5 0 1 1-2.8-1.1A9.5 9.5 0 0 1 12 2.5Z" />
          <path fill="#78D7B2" d="M12 21.5a9.5 9.5 0 0 1-7.6-3.8v1.4a1.5 1.5 0 1 1-3 0v-5a1.5 1.5 0 0 1 1.5-1.5h5a1.5 1.5 0 1 1 0 3H6.7a6.5 6.5 0 0 0 11.4-1.4 1.5 1.5 0 1 1 2.8 1.1A9.5 9.5 0 0 1 12 21.5Z" />
        </svg>
      </Button>}
    </div>
  );
}

export function CapacityWaterline({ date, capacity, load, remainingHomework, className = '', compact = false }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const day = getDailyCapacity(date, capacity);
  const spacing = compact ? 'mt-1' : 'mt-2 min-w-[104px]';
  if (!day) return <div className={`${spacing} text-[10px] text-slate-500 ${compact ? 'text-center' : ''} ${className}`}>课表容量暂不可用</div>;
  const { classPeriods, homeworkTime } = day;
  const remaining = remainingHomework?.date === date ? remainingHomework : null;
  const netMinutes = remaining?.minutes ?? day.netMinutes;
  const capacityTitle = remaining ? `截至 ${beijingMinute.format(new Date(remaining.checkedAt))} 的剩余可用时间`
    : `${homeworkTime.start}–${homeworkTime.end} 扣除课程与往返通勤`;
  const percent = waterlinePercent(load, netMinutes);
  const fill = percent > 100 ? 'bg-red-500' : percent > 85 ? 'bg-amber-500' : 'bg-emerald-500';
  const loadedMinutes = Number(load.toFixed(1));
  const percentLabel = formatWaterlinePercent(percent);
  const detailsButton = (
    <Button size="1" variant="ghost" type="button" aria-label={`查看 ${date} 的作业时间说明`} aria-haspopup="dialog" title="作业时间说明"
      className="-my-1 grid size-6 shrink-0 cursor-pointer place-items-center rounded-full text-indigo-600 hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-indigo-600"
      onClick={event => { event.stopPropagation(); setDetailsOpen(true); }}>
      <svg aria-hidden="true" className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" />
      </svg>
    </Button>
  );

  return (
    <div className={`${spacing} text-left text-[10px] text-slate-600 ${className}`}>
      {compact ? <div className="flex items-center justify-center gap-1 whitespace-nowrap text-[11px] tabular-nums" title={capacityTitle}>
        <span className="font-medium text-slate-500">{classPeriods}课</span>
        <span aria-hidden="true" className="text-slate-400">·</span>
        <span className="inline-flex items-center gap-1">
          <span className="font-semibold text-slate-700" aria-live={remaining ? 'polite' : undefined}>余{netMinutes}m</span>
          {detailsButton}
        </span>
      </div> : <div className="flex flex-wrap items-center gap-x-1" title={capacityTitle}>
        <span className="whitespace-nowrap">作业前 {classPeriods} 节课 ·</span>
        <span className="inline-flex items-center whitespace-nowrap">
          <span aria-live={remaining ? 'polite' : undefined}>{remaining ? '剩余可用' : '净空余'} {netMinutes}m</span>
          {detailsButton}
        </span>
      </div>}
      <div role="meter" aria-label="自习容量水位" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={Math.min(100, percent)} aria-valuetext={`负荷 ${loadedMinutes} 分钟，水位 ${percentLabel}`}
        className={`${compact ? 'mt-0.5' : 'my-1'} relative flex h-5 items-center rounded-full bg-slate-200`}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
          <div className={`h-full opacity-30 ${fill}`} style={{ width: `${Math.min(100, percent)}%` }} />
        </div>
        <div className={`relative flex w-full items-center justify-between whitespace-nowrap px-1.5 font-semibold tabular-nums text-slate-800 ${compact ? 'gap-1' : 'gap-2'}`}>
          <span>负荷 {loadedMinutes}m</span><span>{percentLabel}</span>
        </div>
      </div>
      {detailsOpen && <CapacityDetails date={date} homeworkTime={homeworkTime} remaining={remaining}
        available={netMinutes} load={loadedMinutes} percent={percentLabel} onClose={() => setDetailsOpen(false)} />}
    </div>
  );
}

function CapacityDetails({ date, homeworkTime, remaining, available, load, percent, onClose }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => { if (node.open) node.close(); };
  }, []);
  function dismiss(event) {
    event.stopPropagation();
    dialog.current.close();
    onClose();
  }
  const difference = Number((available - load).toFixed(1));
  const overCapacity = difference < 0;
  const rows = [
    [remaining ? '剩余可用时长' : '计划可用时长', `${available} 分钟`],
    ['待做作业预计耗时', `${load} 分钟`],
    ['负荷比例', percent],
  ];
  return (
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={event => {
      event.preventDefault();
      dismiss(event);
    }} onClick={event => {
      event.stopPropagation();
      if (event.target === event.currentTarget) dismiss(event);
    }} className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-sm overflow-y-auto rounded-3xl border-2 border-slate-200 bg-white p-0 text-left text-slate-800 backdrop:bg-slate-900/40">
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id={titleId} className="text-base font-bold">作业时间说明</h2>
            <p className="mt-0.5 text-xs text-slate-600">
              <time dateTime={date}>{date}</time>
              {homeworkTime && ` · ${homeworkTime.start}–${homeworkTime.end}`}
              {remaining && ` · 截至 ${beijingMinute.format(new Date(remaining.checkedAt))}`}
            </p>
          </div>
          <Button size="1" variant="ghost" type="button" aria-label="关闭作业时间说明" onClick={dismiss}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-slate-100 text-base text-slate-600 hover:bg-slate-200">×</Button>
        </div>
        <div className={`rounded-xl px-3 py-2.5 ${overCapacity ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900'}`}>
          <p className="text-xs font-medium">按预计用时完成作业</p>
          <p className="mt-0.5 text-sm font-semibold">
            {overCapacity ? '预计还差' : '预计可玩'} <strong className="text-2xl font-bold tabular-nums">{Math.abs(difference)}</strong> 分钟
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3">
          {rows.map(([label, value]) => <div key={label}>
            <dt className="text-xs text-slate-600">{label}</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums">{value}</dd>
          </div>)}
        </dl>
        <p className="text-xs leading-relaxed text-slate-600">
          {homeworkTime && '可用时长已扣除课程与通勤。'}负荷比例是待做作业的预计耗时占可用时长的比例。
        </p>
      </div>
    </dialog>
  );
}

export function BoardToolbarMore({ children, triggerContent, label, className = 'ml-auto',
  triggerClassName = 'min-h-9 px-2.5', menuClassName = 'right-4 w-64 max-w-[calc(100%_-_2rem)] md:right-6' }) {
  const menu = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    function dismiss(event) {
      if (menu.current?.open && !menu.current.contains(event.target)) menu.current.open = false;
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);
  function closeMenu() {
    menu.current.open = false;
    trigger.current.focus({ preventScroll: true });
  }
  return <details ref={menu} className={className}
    onKeyDown={event => {
      if (event.key === 'Escape' && menu.current.open) {
        event.preventDefault();
        closeMenu();
      }
    }}>
    <summary ref={trigger} aria-label={label} title={label}
      className={`flex cursor-pointer list-none items-center gap-1 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200 [&::-webkit-details-marker]:hidden ${triggerClassName}`}>
      {triggerContent ?? <>更多
      <svg aria-hidden="true" className="size-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="m3 6 5 5 5-5" />
      </svg></>}
    </summary>
    <div className={`absolute top-full mt-1 grid gap-1.5 rounded-xl border border-slate-200 bg-white p-2 ${menuClassName}`}
      onClick={event => { if (event.target.closest('button')) closeMenu(); }}>
      {children}
    </div>
  </details>;
}

export function GridAction({ type = 'button', ...props }) {
  // native-ok: dense table and date controls share the grid's hit areas and pressed states.
  return <button type={type} {...props} />;
}

export function DateTabArrow({ label, next = false, onClick }) {
  return <GridAction type="button" aria-label={label} title={label} onClick={onClick}
    className={`date-tab-arrow grid min-h-7 w-8 cursor-pointer place-items-center ${next ? 'rounded-r-md' : 'rounded-l-md'}`}>
    <span className="date-tab-arrow-icon grid size-6 place-items-center rounded-full transition-colors motion-reduce:transition-none">
      <svg aria-hidden="true" className="size-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={next ? 'm6 3 5 5-5 5' : 'm10 3-5 5 5 5'} />
      </svg>
    </span>
  </GridAction>;
}

export function PostponeButton({ task, enabled, onPostpone, iconOnly = false, large = false }) {
  const hint = enabled ? '顺延待做格，保留原截止日' : '没有待顺延的格子';
  return (
    <span className="inline-flex" title={hint}>
    <GridAction
      type="button"
      aria-label={enabled ? `顺延 ${task.title}` : `顺延 ${task.title}，${hint}`}
      disabled={!enabled}
      onClick={() => onPostpone(task.id)}
      className={`inline-flex items-center justify-center rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-40 ${iconOnly
        ? 'size-6 bg-slate-100 text-slate-600 enabled:hover:bg-slate-200'
        : `${large ? 'min-h-11 px-2' : 'h-6 px-1.5'} w-full gap-1 whitespace-nowrap border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800 enabled:hover:bg-amber-100`}`}
    >
      <PostponeGlyph className="size-3.5" />
      {!iconOnly && '顺延'}
    </GridAction>
    </span>
  );
}

function PostponeGlyph({ className }) {
  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 14l5-5-5-5M4 20v-7a4 4 0 0 1 4-4h12" />
  </svg>;
}

function SkipGlyph() {
  return <><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>;
}

function TaskDetailsIcon({ className }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
      <path d="M14 3v6h6M8 13h8M8 17h8" />
    </svg>
  );
}

function TaskCellDetails({ task, cell, theme, unitLabel, isOverdue, onComplete, onToggleSkip, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  const planDate = getOriginalPlanDate(task, cell);
  const deadline = cell.endDate || task.endDate;
  const status = cell.skipped ? '不做' : !isPendingCell(cell) ? '已完成'
    : isOverdue ? '逾期' : cell.completed > 0 ? '进行中' : '待完成';
  return (
    <dialog ref={dialogRef} onClose={onClose} aria-labelledby={titleId}
      onClick={event => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="task-cell-drawer fixed inset-x-0 bottom-0 top-auto mx-auto my-0 h-fit max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] border-2 border-slate-200 bg-white p-0 text-slate-800 backdrop:bg-slate-900/40 md:inset-0 md:m-auto md:max-h-[88dvh] md:w-[calc(100%_-_2rem)] md:rounded-[28px]">
      <div className="space-y-4 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start gap-3">
          <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${theme.light} ${theme.text}`}>
            <TaskDetailsIcon className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 id={titleId} className="break-words text-lg font-bold">{task.title}</h2>
              {task.priority && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700" aria-label={`优先级 ${task.priority}`}>{task.priority}</span>}
            </div>
            <p className={`text-sm ${isOverdue ? 'text-rose-700' : 'text-slate-600'}`}>{task.subject} · {status}</p>
          </div>
          <GridAction type="button" aria-label="关闭作业格详情" onClick={() => dialogRef.current.close()}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600">
            <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </GridAction>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-slate-50 p-3 text-sm">
          <div><dt className="text-xs text-slate-600">完成进度</dt><dd className="font-semibold tabular-nums">{cell.completed}/{cell.capacity}{unitLabel}</dd></div>
          <div><dt className="text-xs text-slate-600">排期</dt><dd className="font-semibold tabular-nums"><time dateTime={cell.date}>{cell.date.slice(5)}</time></dd></div>
          <div><dt className="text-xs text-slate-600">截止</dt><dd className="font-semibold tabular-nums"><time dateTime={deadline}>{deadline.slice(5)}</time></dd></div>
          {planDate && planDate !== cell.date && (
            <div><dt className="text-xs text-slate-600">原计划</dt><dd className="font-semibold tabular-nums"><time dateTime={planDate}>{planDate.slice(5)}</time></dd></div>
          )}
        </dl>
        {onComplete && isPendingCell(cell) && canCheckIn(cell) && <GridAction type="button" onClick={() => {
          dialogRef.current.close();
          onComplete(task.id, cell.id);
        }} className="min-h-11 rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white">标记此格完成</GridAction>}
        {onToggleSkip && (cell.skipped || isPendingCell(cell)) && <div className="flex justify-end">
          <GridAction type="button" onClick={event => {
            dialogRef.current.close();
            onToggleSkip(event, task.id, cell.id);
          }} className={`min-h-11 rounded-full px-3 text-sm font-semibold ${cell.skipped ? 'bg-indigo-50 text-indigo-700' : 'bg-rose-50 text-rose-700'}`}>
            {cell.skipped ? '恢复作业格' : '标为不做'}
          </GridAction>
        </div>}
      </div>
    </dialog>
  );
}

function quantityTimeSuffix(task, cells, skippedOnly = false) {
  if (task.mode !== 'count') return '';
  let total = 0;
  for (const cell of cells) {
    const perUnit = cell.minutesPerUnit ?? task.minutesPerUnit;
    if (!Number.isFinite(perUnit) || perUnit <= 0) return '';
    total += (skippedOnly ? cell.capacity - cell.completed : cell.capacity) * perUnit;
  }
  return total > 0 ? `·${Math.max(1, Math.round(total))}m` : '';
}

export function CompletionSeal({ done = false, partial = false }) {
  return <span aria-hidden="true" className="completion-seal" data-done={done} data-partial={partial}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      {done ? <path d="m6.5 12 3.5 3.5 7.5-7.5" /> : partial ? <path d="M8 12h8" />
        : <circle cx="12" cy="12" r="3.5" strokeWidth="1.5" opacity=".55" />}
    </svg>
  </span>;
}

export function TaskCell({ task, cell, theme, unitLabel, day = false, mobile = false, whiteBackground = false,
  showOverdueLabel = true, showPlanDate = false, summary, progress, onCellClick, onPostponeCell, onToggleStar, onToggleSkip }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const openTaskDetails = useContext(BoardDetailsContext);
  const openDetails = () => openTaskDetails(task, cell, () => setDetailsOpen(true));
  const done = !cell.skipped && !isPendingCell(cell);
  const pending = isPendingCell(cell);
  const canComplete = !!onCellClick && canCompleteCell(cell);
  const completeCell = event => void onCellClick(task.id, cell.id, { completeOnly: true, stamp: event.currentTarget });
  const makeup = isNextDayMakeup(cell);
  const overdue = pending && cell.date > (cell.endDate || task.endDate);
  const pct = progress ?? Math.round((cell.completed / cell.capacity) * 100);
  const unit = mobile && task.mode !== 'count' ? '分钟' : unitLabel;
  const suffix = summary ? '' : quantityTimeSuffix(task, [cell], cell.skipped);
  const estimate = mobile && suffix ? ` · 约 ${suffix.slice(1, -1)} 分钟` : suffix;
  const amount = cell.skipped ? cell.capacity - cell.completed : cell.capacity;
  const amountLabel = pending && (day || cell.completed > 0)
    ? `${cell.completed}${mobile ? ' / ' : '/'}${amount}` : String(amount);
  const label = summary || `${amountLabel}${mobile ? ' ' : ''}${unit}${estimate}`;
  const note = cell.skipped ? '不做' : makeup ? '补做'
    : overdue && showOverdueLabel ? '逾期' : cell.isCatchUp && pending ? '补' : '';
  const planDate = showPlanDate ? getOriginalPlanDate(task, cell) ?? cell.date : null;
  const status = mobile && done ? '已完成' : note;
  const color = done ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
    : cell.skipped ? 'border-dashed border-slate-300 bg-slate-100 text-slate-600'
    : overdue ? 'border-dashed border-rose-400 bg-rose-50 text-rose-700'
    : cell.isStarred ? 'border-amber-400 bg-amber-50 text-slate-800'
    : `${whiteBackground ? 'bg-white' : theme.light} ${theme.border} ${theme.text}`;
  const progressFill = pending && pct > 0 && <span aria-hidden="true"
    className="pointer-events-none absolute inset-y-0 left-0 rounded-l-xl bg-emerald-300/30 motion-safe:transition-[width]"
    style={{ width: `${Math.min(100, pct)}%` }} />;

  if (day) {
    const dayLabel = `${done ? '✓ ' : ''}${note ? `${note} ` : ''}${label}`;
    return <div aria-busy={cell.boardSaving}
      className={`relative flex h-8 w-full items-center justify-center overflow-hidden rounded-xl border px-1.5 text-xs font-semibold ${color}`}>
      {progressFill}
      <GridAction disabled={!canComplete} aria-label={`${canComplete ? '完成 ' : ''}${task.title}，${dayLabel}`}
        onClick={completeCell} className="absolute inset-0 z-10 enabled:cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600" />
      <span className="pointer-events-none relative truncate text-center tabular-nums">{dayLabel}</span>
    </div>;
  }

  const postponeLabel = '按空余时间顺延此格';
  const starLabel = cell.isStarred ? '取消重点' : '标为重点';
  return (
    <div aria-busy={cell.boardSaving} data-mobile={mobile}
      className={`board-task-cell relative grid w-full items-center rounded-xl border ${color}`}>
      {progressFill}
      {done ? <span className="board-cell-action" role="img" aria-label="已完成"><CompletionSeal done /></span>
        : pending ? <GridAction className="board-cell-action board-completion-action" disabled={!canComplete}
          aria-label={`完成 ${task.title}，${cell.date}`}
          title={canComplete ? '完成此格' : '此格暂不能全部完成'} onClick={completeCell}>
          <CompletionSeal partial={cell.completed > 0} />
        </GridAction> : <span aria-hidden="true" />}

      <GridAction disabled={cell.boardSaving} aria-label={`查看 ${task.title} ${label} 详情`} aria-haspopup="dialog" onClick={openDetails}
        className="board-cell-details relative min-w-0 text-left enabled:cursor-pointer">
        {mobile && <span className="mb-0.5 flex items-baseline gap-1.5 text-sm font-bold text-slate-900">
          <span aria-hidden="true" className={`relative -top-px size-1.5 shrink-0 rounded-full ${theme.dot}`} />
          <span className="min-w-0 wrap-anywhere">{task.title}</span>
        </span>}
        <span className="flex flex-wrap items-baseline gap-x-1 text-[11px] font-semibold tabular-nums">
          {status && <span className={overdue ? 'text-rose-700' : 'font-bold'}>{status}</span>}
          <span className={mobile ? 'text-xs leading-snug' : 'leading-tight'}>{label}</span>
          {planDate && <span className="text-[10px] font-medium text-slate-600">原计划 {planDate.slice(5)}</span>}
        </span>
      </GridAction>

      {pending && !isOptional(task) && <GridAction className="board-cell-action board-postpone-action" title={postponeLabel}
        aria-label={`${task.title}，${postponeLabel}`} disabled={cell.boardSaving}
        onClick={() => void onPostponeCell(task.id, cell.id)}>
        <PostponeGlyph className="board-action-glyph" />
      </GridAction>}
      {pending && <GridAction className="board-cell-action board-star-action" aria-label={`${starLabel} ${task.title}`}
        title={starLabel} aria-pressed={!!cell.isStarred} disabled={cell.boardSaving}
        onClick={event => onToggleStar(event, task.id, cell.id)}>
        <svg aria-hidden="true" className="board-action-glyph" viewBox="0 0 24 24" fill={cell.isStarred ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1 6.2-5.6-3-5.6 3 1-6.2-4.5-4.4 6.3-.9Z" />
        </svg>
      </GridAction>}
      {detailsOpen && <TaskCellDetails task={task} cell={cell} theme={theme} unitLabel={unitLabel} isOverdue={overdue}
        onComplete={onCellClick} onToggleSkip={onToggleSkip} onClose={() => setDetailsOpen(false)} />}
    </div>
  );
}

export function HabitTags({ habits, dayView, compact = false, onComplete }) {
  const titleId = useId();
  const completed = habits.filter(({ cell }) => !isPendingCell(cell)).length;
  const tags = <ul className={`custom-scrollbar flex min-w-0 flex-1 gap-1.5 px-0.5 pb-0.5 ${compact ? 'flex-wrap pt-1' : 'overflow-x-auto'}`}>
    {habits.map(({ task, cell }) => {
      const done = !isPendingCell(cell);
      return (
        <li key={`${task.id}/${cell.id}`} className="shrink-0">
          <GridAction type="button" data-done={done} disabled={done || !canCheckIn(cell)}
            aria-label={done ? `${task.title}，已完成` : `完成习惯：${task.title}`}
            onClick={() => void onComplete(task.id, cell.id)}
            className="habit-cookie inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 text-xs font-semibold enabled:cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-700 motion-safe:transition motion-safe:enabled:active:translate-y-0.5">
            <span aria-hidden="true" className={`shrink-0 leading-none ${done ? 'text-emerald-700' : 'text-emerald-600'}`}>
              {done ? '✓' : '✿'}
            </span>
            <span>{task.title}</span>
          </GridAction>
        </li>
      );
    })}
  </ul>;

  if (compact) return <details className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 pb-0.5">
    <summary className="min-h-11 cursor-pointer py-3 text-xs font-bold text-emerald-900">习惯 · 已完成 {completed}/{habits.length}</summary>
    {tags}
  </details>;

  return (
    <section aria-labelledby={titleId} className={`mt-2.5 flex w-full shrink-0 items-center gap-2 ${dayView ? 'mx-auto max-w-2xl' : ''}`}>
      <h2 id={titleId} className="shrink-0 whitespace-nowrap text-xs font-semibold text-emerald-800">习惯<span className="sr-only"> · 选做</span></h2>
      {tags}
    </section>
  );
}

// ==================== 周 / 多周矩阵密度视图 ====================
export function MatrixBoardView({
  freezeHeader,
  emptyMessage,
  visibleDates,
  todayStr,
  homeworkTimeLabel,
  remainingHomework,
  capacity,
  dailyLoad,
  renderedTasks,
  completedTasks,
  displayMode,
  onAtomicStep,
  onPostpone,
  onPostponeCell,
  onCellClick,
  onToggleStar,
  onToggleSkip,
  onSelectDate,
}) {
  const weekendDates = new Set(visibleDates.filter(isWeekend));
  return (
    <div className={`bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden ${freezeHeader ? 'week-matrix-card flex min-h-0 flex-col' : ''}`}>
      <div className={`isolate custom-scrollbar ${freezeHeader ? 'min-h-0 overflow-auto' : 'overflow-x-auto'}`}
        tabIndex={freezeHeader ? 0 : undefined} role={freezeHeader ? 'region' : undefined}
        aria-label={freezeHeader ? '周视图作业表' : undefined}>
        <table className={`board-matrix text-left ${freezeHeader ? 'week-matrix' : ''}`} style={{ '--matrix-day-count': visibleDates.length }}>
          <colgroup>
            <col className="task-name-col" />
            <col span={visibleDates.length} />
          </colgroup>
          <thead>
            <tr className="bg-slate-50/80">
              <th className="sticky left-0 z-30 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600">
                作业科目与原子打卡
                {homeworkTimeLabel}
              </th>
              {visibleDates.map((dateStr) => {
                const isToday = dateStr === todayStr;
                const isPast = dateStr < todayStr;
                const isWeekend = weekendDates.has(dateStr);
                const headerBackground = isToday ? 'bg-[#F0F7FF]' : isWeekend ? 'bg-[#F7F5F0]' : freezeHeader
                  ? isPast ? 'bg-slate-100' : 'bg-slate-50'
                  : isPast ? 'bg-slate-100/50' : '';
                const reviewCells = displayMode === 'review'
                  ? renderedTasks.flatMap(task => task.cells.filter(cell => cell.date === dateStr && !cell.skipped))
                  : [];

                return (
                  <th
                    key={dateStr}
                    aria-current={isToday ? 'date' : undefined}
                    className={`task-date-heading px-2 py-2 text-left align-top transition ${headerBackground} ${
                      isToday ? 'hover:bg-[#E5F1FF]' : isWeekend ? 'hover:bg-[#F1EDE5]' : freezeHeader ? 'hover:bg-indigo-50' : 'hover:bg-indigo-50/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      <GridAction onClick={() => onSelectDate(dateStr)} aria-label={`查看 ${dateStr} 日视图`}
                        className="inline-flex min-h-6 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-1 focus-visible:outline-indigo-600">
                        <time dateTime={dateStr} className={`text-xs font-bold tabular-nums ${isToday ? 'text-indigo-700' : 'text-slate-800'}`}>{dateStr.slice(5)}</time>
                        <span className="text-[11px] font-medium text-slate-500">{getWeekdayLabel(dateStr)}</span>
                      </GridAction>
                      {displayMode === 'review' && (
                        <span className="whitespace-nowrap rounded-full bg-emerald-50 px-1 py-0.5 text-[10px] font-medium tabular-nums text-emerald-700">
                          {reviewCells.filter(cell => !isPendingCell(cell)).length}/{reviewCells.length}块
                        </span>
                      )}
                    </div>
                    <CapacityWaterline date={dateStr} capacity={capacity} load={dailyLoad.get(dateStr) ?? 0}
                      remainingHomework={remainingHomework} compact />
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {renderedTasks.map((task) => {
              const optional = isOptional(task);
              const theme = COLOR_THEMES[optional ? 'emerald' : task.color] || COLOR_THEMES.blue;
              const totalDone = task.cells.reduce((acc, c) => acc + c.completed, 0);
              const remaining = task.cells.reduce((sum, cell) => sum + remainingUnits(cell), 0);
              const totalCap = totalDone + remaining;
              const isAllDone = remaining === 0;
              const unitLabel = task.mode === 'count' ? (task.quantityUnit || '题') : 'm';
              const canMove = !optional && !isAllDone;
              const deadline = task.cells.find(isPendingCell)?.endDate || task.endDate;
              const reviewing = displayMode === 'review';
              const status = reviewing
                ? totalCap ? `战绩 ${totalDone}/${totalCap}${unitLabel} (${Math.round(totalDone / totalCap * 100)}%)` : '本项不做'
                : `剩${remaining}${unitLabel}`;

              return (
                <tr key={task.id} className={`group transition ${optional ? 'bg-emerald-50/60 hover:bg-emerald-50' : 'hover:bg-slate-50/50'}`}>
                  <td className={`sticky left-0 z-30 px-2 py-2.5 align-middle md:px-3 ${optional ? 'bg-emerald-50' : 'bg-white group-hover:bg-slate-50'}`}>
                    <div className="flex items-center gap-1">
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-1">
                          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${theme.dot}`} />
                          <span className="line-clamp-2 min-w-0 flex-1 wrap-anywhere text-sm font-bold leading-tight text-slate-800" title={task.title}>{task.title}</span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-0.5 whitespace-nowrap text-[11px] text-slate-500">
                          <span className={`min-w-0 truncate rounded-full px-1 py-0.5 text-[10px] font-semibold leading-none tabular-nums ${reviewing ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}
                            title={status}>{status}</span>
                          <span className="size-0.5 shrink-0 rounded-full bg-slate-400" aria-hidden="true" />
                          <span className="shrink-0" title={`${deadline}截止`}><time dateTime={deadline}>{deadline.slice(5)}</time>止</span>
                        </div>
                      </div>

                      {!isAllDone ? (
                        <div className="flex shrink-0 items-center gap-0.5">
                          <GridAction
                            type="button"
                            onClick={() => onAtomicStep(task.id)}
                            disabled={!task.cells.some(cell => isPendingCell(cell) && canCheckIn(cell))}
                            className="h-6 min-w-6 whitespace-nowrap rounded-lg bg-slate-900 px-1 text-[11px] font-semibold tabular-nums text-white transition enabled:hover:bg-indigo-600 enabled:active:scale-95 disabled:opacity-40"
                          >
                            +{task.atomicStep}{unitLabel}
                          </GridAction>
                          <PostponeButton task={task} enabled={canMove} onPostpone={onPostpone} iconOnly />
                        </div>
                      ) : (
                        <span className="shrink-0 whitespace-nowrap rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-600">
                          {totalCap ? '已清零' : '不做'}
                        </span>
                      )}
                    </div>
                  </td>

                  {visibleDates.map((dateStr) => {
                    const isToday = dateStr === todayStr;
                    const isWeekend = weekendDates.has(dateStr);
                    const dayCells = task.cells.filter((c) => c.date === dateStr);
                    const shownCells =
                      displayMode === 'focus'
                        ? dayCells.filter(isPendingCell)
                        : dayCells;

                    return (
                      <td
                        key={dateStr}
                        className={`px-1 py-1.5 align-middle ${
                          isToday ? 'bg-[#F0F7FF]' : isWeekend ? 'bg-[#F7F5F0]' : ''
                        }`}
                      >
                        <div className="flex flex-col gap-1.5">
                          {shownCells.map(cell => <TaskCell key={cell.id} task={task} cell={cell} theme={theme}
                            unitLabel={unitLabel} whiteBackground={isWeekend} onCellClick={onCellClick}
                            onPostponeCell={onPostponeCell} onToggleStar={onToggleStar} onToggleSkip={onToggleSkip} />)}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {emptyMessage && <p className="shrink-0 border-t border-slate-200 px-4 py-5 text-center text-sm text-slate-500">
        {emptyMessage}
      </p>}

      {displayMode === 'focus' && completedTasks.length > 0 && (
        <div className="shrink-0 bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-semibold text-emerald-600">🎉 已清零折叠 ({completedTasks.length})：</span>
          {completedTasks.map((t) => (
            <span key={t.id} className={`px-2 py-0.5 rounded-md border ${isOptional(t) ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-white border-slate-200 text-slate-600'}`}>
              {t.title}{isOptional(t) ? ' · 选做' : ''} ✓
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function DayTaskBadge({ hasSchedule, hasPendingToday, dayDone, daySkipped }) {
  let label = '当日已完成';
  let tone = 'bg-emerald-50 text-emerald-700';
  if (!hasSchedule) {
    label = '当日无排期';
    tone = 'bg-slate-100 text-slate-600';
  } else if (hasPendingToday) {
    label = dayDone ? '进行中' : '待完成';
    tone = 'bg-indigo-50 text-indigo-700';
  } else if (daySkipped) {
    label = dayDone ? '部分完成' : '当日不做';
    tone = dayDone ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-700';
  }
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`}>{label}</span>;
}

// ==================== 单日沉浸执行视图 ====================
export function DayExecutionView({
  selectedDate,
  todayStr,
  homeworkTimeLabel,
  remainingHomework,
  capacity,
  dailyLoad,
  tasks,
  displayMode,
  onAtomicStep,
  onPostponeCell,
  onCellClick,
  onCompleteDay,
  onToggleDayStar,
  onToggleSkip,
  onSkipDay,
}) {
  const [dayDetail, setDayDetail] = useState(null);
  const openTaskDetails = useContext(BoardDetailsContext);
  const isToday = selectedDate === todayStr;
  const borrowAfter = selectedDate > todayStr ? selectedDate : todayStr;

  const taskItems = tasks.map((task) => {
      const cells = task.cells.filter((c) => c.date === selectedDate);
      const pending = cells.filter(isPendingCell);
      const postponeCell = pending.find(cell => !isNextDayMakeup(cell)) ?? pending[0];
      const dayDone = cells.reduce((sum, cell) => sum + Math.min(cell.completed, cell.capacity), 0);
      return {
        task,
        cells,
        hasSchedule: cells.length > 0,
        hasPendingToday: pending.length > 0,
        canCheckInToday: pending.some(canCheckIn),
        canCompleteToday: pending.length > 0 && pending.every(canCompleteCell),
        dayTotal: cells.reduce((sum, cell) => sum + cell.capacity, 0),
        dayDone,
        daySkipped: cells.reduce((sum, cell) => sum + (cell.skipped ? Math.max(0, cell.capacity - cell.completed) : 0), 0),
        dayStarred: pending.length > 0 && pending.every(cell => cell.isStarred),
        visibleCells: displayMode === 'focus' ? pending : cells,
        postponeCell,
        advanceCell: findAdvanceCell(task.cells, borrowAfter),
      };
    });
  const scheduledItems = taskItems.filter(item => item.visibleCells.length > 0);
  const requiredWorkDone = !scheduledItems.some(item => item.hasPendingToday && !isOptional(item.task));
  const advanceItems = displayMode === 'review' && requiredWorkDone
    ? taskItems.filter(item => !item.visibleCells.length && item.advanceCell)
    : [];
  const dayItems = [...scheduledItems, ...advanceItems];

  return (
    <div className="max-w-2xl mx-auto">
      {dayDetail && <TaskCellDetails {...dayDetail} onComplete={onCellClick} onToggleSkip={onToggleSkip}
        onClose={() => setDayDetail(null)} />}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            {selectedDate} · {getWeekdayLabel(selectedDate)}
            {isToday && <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700">今天</span>}
          </h2>
          {homeworkTimeLabel}
        </div>
        <CapacityWaterline date={selectedDate} capacity={capacity} load={dailyLoad.get(selectedDate) ?? 0}
          remainingHomework={remainingHomework} className="w-full max-w-[174px]" />
      </div>

      {dayItems.length > 0 ? (
        <div className="space-y-2">
          {dayItems.map(({ task, cells, hasSchedule, hasPendingToday, canCheckInToday, canCompleteToday, dayTotal, dayDone, daySkipped, dayStarred, visibleCells, postponeCell, advanceCell }, index) => {
            const optional = isOptional(task);
            const theme = COLOR_THEMES[optional ? 'emerald' : task.color] || COLOR_THEMES.blue;
            const unitLabel = task.mode === 'count' ? (task.quantityUnit || '题') : 'm';
            const advanceAmount = advanceCell && Math.min(task.atomicStep, advanceCell.boardStepId
              ? advanceCell.boardUnits.filter(id => canCompleteUnit(advanceCell, id)).length
              : advanceCell.capacity - advanceCell.completed);
            const remaining = task.cells.reduce((total, cell) => total + remainingUnits(cell), 0);
            const dayProgress = dayTotal ? dayDone / dayTotal * 100 : 0;
            const skipProgress = dayTotal ? daySkipped / dayTotal * 100 : 0;
            const skipSummary = daySkipped ? ` · 不做 ${daySkipped}${unitLabel}` : '';
            const summary = `${isToday ? '今日' : '当日'} ${dayDone}/${dayTotal}${unitLabel}${quantityTimeSuffix(task, cells)}${skipSummary} · 总余 ${remaining}${unitLabel}`;
            const useCellForSummary = visibleCells.length === 1 && !daySkipped;
            const showPlanDates = visibleCells.length > 1;
            const detailCell = visibleCells.find(isPendingCell) ?? visibleCells[0] ?? advanceCell;
            const showDetails = cell => openTaskDetails(task, cell, () => setDayDetail({ task, cell, theme, unitLabel }));

            return (
              <Fragment key={task.id}>
              {index === scheduledItems.length && <h2 className="pt-1 text-sm font-bold text-slate-700">可提前做</h2>}
              <div className={`rounded-2xl border px-3 py-2.5 shadow-xs ${optional ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className={`w-3 h-3 shrink-0 rounded-full ${theme.dot}`}></span>
                    <h3 className="font-bold leading-tight text-slate-800">
                      <GridAction type="button" aria-label={`查看 ${task.title} 详情`} aria-haspopup="dialog"
                        disabled={detailCell.boardSaving} onClick={() => showDetails(detailCell)}
                        className="enabled:cursor-pointer">{task.title}</GridAction>
                    </h3>
                    <span className="text-xs text-slate-400">({task.subject})</span>
                    {optional && <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">选做</span>}
                    <DayTaskBadge hasSchedule={hasSchedule} hasPendingToday={hasPendingToday} dayDone={dayDone} daySkipped={daySkipped} />
                  </div>
                  <div className="flex max-w-[65%] shrink-0 flex-wrap items-center justify-end gap-1.5">
                    <PostponeButton task={task} enabled={!!postponeCell && !optional && !postponeCell.boardSaving}
                      onPostpone={taskId => onPostponeCell(taskId, postponeCell.id)} />
                    {onSkipDay && hasPendingToday && (
                      <GridAction
                        type="button"
                        title="将本项作业当日未完成格标为不做"
                        aria-label={`当日不做 ${task.title}`}
                        onClick={() => onSkipDay(task.id, selectedDate)}
                        className="day-skip-action inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-lg bg-slate-100 px-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700"
                      >
                        <svg aria-hidden="true" className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <SkipGlyph />
                        </svg>
                        不做
                      </GridAction>
                    )}
                    {hasPendingToday && (
                      <GridAction
                        type="button"
                        aria-pressed={dayStarred}
                        onClick={() => onToggleDayStar(task.id, selectedDate)}
                        className={`inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors ${dayStarred ? 'bg-amber-100 text-amber-800 hover:bg-amber-200' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                      >
                        <span aria-hidden="true" className="text-amber-500">{dayStarred ? '★' : '☆'}</span>
                        {dayStarred ? '取消重点' : '标为重点'}
                      </GridAction>
                    )}
                    {hasPendingToday ? (
                      <GridAction
                        type="button"
                        onClick={() => onAtomicStep(task.id, { date: selectedDate })}
                        disabled={!canCheckInToday}
                        className="whitespace-nowrap rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors enabled:hover:bg-indigo-700 disabled:opacity-40"
                      >
                        +{task.atomicStep}{unitLabel} 打卡
                      </GridAction>
                    ) : requiredWorkDone && advanceCell ? (
                      <GridAction
                        type="button"
                        title={`从 ${advanceCell.date.slice(5)} 提前完成 ${advanceAmount}${unitLabel}`}
                        aria-label={`提前做 ${task.title}，${advanceCell.date.slice(5)} 的 ${advanceAmount}${unitLabel}`}
                        onClick={() => onAtomicStep(task.id, { borrowAfter })}
                        className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-100 px-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200"
                      >
                        <svg aria-hidden="true" className="shrink-0" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 5v14M5 12h14" />
                        </svg>
                        <span>{advanceAmount}{unitLabel} ({advanceCell.date.slice(5)})</span>
                      </GridAction>
                    ) : null}
                  </div>
                </div>

                {visibleCells.length > 0 && <div className={`mt-2 grid gap-1.5 ${visibleCells.length === 1 ? 'grid-cols-1' : visibleCells.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
                  {visibleCells.map(cell => {
                    const makeup = isNextDayMakeup(cell);
                    const planDate = showPlanDates || makeup ? getOriginalPlanDate(task, cell) ?? cell.date : undefined;
                    const deadline = cell.endDate || task.endDate;
                    const overdue = !makeup && showPlanDates && isPendingCell(cell) && (todayStr > deadline || cell.date > deadline);
                    return <div key={cell.id} className="min-w-0">
                      <TaskCell task={task} cell={cell} theme={theme} unitLabel={unitLabel} day
                        showOverdueLabel={!showPlanDates} summary={useCellForSummary ? summary : undefined}
                        progress={useCellForSummary ? dayProgress : undefined}
                        onCellClick={onCellClick} />
                      {(planDate || overdue) && (
                        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-1.5 text-xs leading-tight text-slate-600">
                          {planDate && <GridAction aria-haspopup="dialog" disabled={cell.boardSaving}
                            aria-label={`查看 ${task.title} ${planDate.slice(5)} 详情`} onClick={() => showDetails(cell)}
                            className="enabled:cursor-pointer">
                            <time dateTime={planDate}>{makeup ? '原截止' : '原计划'} {planDate.slice(5)}</time>
                          </GridAction>}
                          {overdue && <span className="font-bold text-rose-700" title={`截止 ${deadline}`}>逾期</span>}
                        </div>
                      )}
                    </div>;
                  })}
                </div>}
                {dayTotal > 0 && !useCellForSummary && (
                  <GridAction disabled={!canCompleteToday} aria-label={`${canCompleteToday ? '完成 ' : ''}${task.title}，${summary}`}
                    onClick={() => onCompleteDay(task.id, selectedDate)}
                    className="relative mt-2 flex h-6 w-full items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-xs font-semibold tabular-nums text-slate-800 enabled:cursor-pointer focus-visible:outline-indigo-600">
                    <div className="absolute inset-y-0 left-0 bg-emerald-400/40" style={{ width: `${dayProgress}%` }} />
                    {daySkipped > 0 && <div className="absolute inset-y-0 bg-slate-300" style={{ left: `${dayProgress}%`, width: `${skipProgress}%` }} />}
                    <span className="relative">{summary}</span>
                  </GridAction>
                )}
                {!dayTotal && <p className="mt-1.5 text-right text-xs font-medium tabular-nums text-slate-600">
                  总余 <strong className="text-slate-800">{remaining}{unitLabel}</strong>
                </p>}
              </div>
              </Fragment>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <div className="text-2xl mb-2">✨</div>
          <div className="font-bold text-slate-800">当日学科作业已全部清零！</div>
        </div>
      )}
    </div>
  );
}

// ==================== 新建作业双轨换算弹窗 ====================
export function AddTaskModal({ todayStr, onClose, onAdd }) {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('数学');
  const [color, setColor] = useState('blue');
  const [mode, setMode] = useState('count');
  const [totalAmount, setTotalAmount] = useState(12);
  const [unitPerBlock, setUnitPerBlock] = useState(3);
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(addDays(todayStr, 4));

  const handleModeChange = (newMode) => {
    setMode(newMode);
    if (newMode === 'count') {
      setTotalAmount(12);
      setUnitPerBlock(3);
    } else {
      setTotalAmount(60);
      setUnitPerBlock(20);
    }
  };

  const previewBlocks = Math.max(1, Math.ceil(totalAmount / Math.max(1, unitPerBlock)));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const safeEnd = endDate < startDate ? startDate : endDate;
    const cells = createDistributedCells(
      Number(totalAmount),
      Number(unitPerBlock),
      startDate,
      safeEnd
    );

    onAdd({
      id: `task_${Date.now()}`,
      title: title.trim(),
      subject: subject.trim() || '综合',
      color,
      mode,
      totalAmount: Number(totalAmount),
      unitPerBlock: Number(unitPerBlock),
      atomicStep: mode === 'count' ? 1 : 10,
      minutesPerUnit: mode === 'count' ? 10 : 1,
      startDate,
      endDate: safeEnd,
      cells,
    });
  };

  const fieldId = useId();
  const blockOptions = mode === 'count' ? [
    { value: '1', label: '1 题 / 格 (大题/压轴题)' },
    { value: '3', label: '3 题 / 格 (常规解答题)' },
    { value: '5', label: '5 题 / 格 (选择/填空题)' },
    { value: '10', label: '10 题 / 格 (单词/口算)' },
  ] : [
    { value: '10', label: '10 分钟 / 格' },
    { value: '20', label: '20 分钟 / 格 (标准单元)' },
    { value: '30', label: '30 分钟 / 格' },
    { value: '45', label: '45 分钟 / 格 (整套试卷)' },
  ];

  return (
    <AppDialog open title="新建自动均分作业" onOpenChange={open => { if (!open) onClose(); }}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <label htmlFor={`${fieldId}-title`} className="block text-sm font-semibold">作业名称</label>
          <TextField.Root id={`${fieldId}-title`} required value={title} onChange={event => setTitle(event.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0 space-y-1">
            <label htmlFor={`${fieldId}-subject`} className="block text-sm font-semibold">学科标签</label>
            <TextField.Root id={`${fieldId}-subject`} value={subject} onChange={event => setSubject(event.target.value)} />
          </div>
          <div className="space-y-1">
            <span id={`${fieldId}-color`} className="block text-sm font-semibold">卡片颜色</span>
            <div role="group" aria-labelledby={`${fieldId}-color`} className="flex flex-wrap items-center gap-2">
              {Object.entries(COLOR_THEMES).map(([key, theme]) => (
                <GridAction key={key} aria-label={theme.name} aria-pressed={color === key} onClick={() => setColor(key)}
                  className={`size-6 rounded-full ${theme.dot} ${color === key ? 'ring-2 ring-offset-2 ring-slate-800' : ''}`} />
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-1">
          <span id={`${fieldId}-mode`} className="block text-sm font-semibold">度量换算模式</span>
          <SegmentedControl.Root aria-labelledby={`${fieldId}-mode`} value={mode} onValueChange={handleModeChange}>
            <SegmentedControl.Item value="count">按题目数量</SegmentedControl.Item>
            <SegmentedControl.Item value="duration">按预估耗时</SegmentedControl.Item>
          </SegmentedControl.Root>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0 space-y-1">
            <label htmlFor={`${fieldId}-total`} className="block text-sm font-semibold">{mode === 'count' ? '总题目数量' : '总预估耗时（分钟）'}</label>
            <TextField.Root id={`${fieldId}-total`} type="number" min="1" max="500" required value={totalAmount}
              onChange={event => setTotalAmount(event.target.value)} />
          </div>
          <div className="min-w-0 space-y-1">
            <span className="block text-sm font-semibold">{mode === 'count' ? '每格题数' : '每格时长'}</span>
            <FormSelect ariaLabel={mode === 'count' ? '每格题数' : '每格时长'} value={String(unitPerBlock)}
              options={blockOptions} onValueChange={value => setUnitPerBlock(Number(value))} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0 space-y-1">
            <label htmlFor={`${fieldId}-start`} className="block text-sm font-semibold">开始日期</label>
            <TextField.Root id={`${fieldId}-start`} type="date" required value={startDate} onChange={event => setStartDate(event.target.value)} />
          </div>
          <div className="min-w-0 space-y-1">
            <label htmlFor={`${fieldId}-end`} className="block text-sm font-semibold">截止日期</label>
            <TextField.Root id={`${fieldId}-end`} type="date" required min={startDate} value={endDate}
              onChange={event => setEndDate(event.target.value)} />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-indigo-50 px-3 py-2 text-sm text-indigo-800">
          <span>按空余时间排程</span><strong>共 {previewBlocks} 格</strong>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="soft" color="gray" onClick={onClose}>取消</Button>
          <Button type="submit">生成计划格子</Button>
        </div>
      </form>
    </AppDialog>
  );
}
