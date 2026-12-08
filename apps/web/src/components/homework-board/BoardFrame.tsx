'use client'

import { useEffect, useRef, useState } from 'react'
import { homeworkAvailabilityMinutes, homeworkAvailabilityWindows, homeworkTimeRange, previewOccurrences, type Homework, type HomeworkTimeRange, type HomeworkTimeScope } from '@rosie/tasks'
import { AppDialog, LoadingOverlay } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { TreeController } from '@/components/time-tree/useTimeTree'
import { useFlowerRewardToast } from '@/components/time-tree/useFlowerRewardToast'
import { boardProgressRecorded } from '@/lib/time-tree/homeworkBoardUnits'
import { earnedHomeworkRewards } from '@/lib/time-tree/rewards'
import { dayOf, shift, type BoardSchedule, type TreeData } from '@/lib/time-tree/types'
import type { makeFormalBoardTasks } from './formalPlan'
import type { makeBoardTasks } from './plan'
import BoardHomeworkDetail from './BoardHomeworkDetail'
import HomeworkTimeDialog from './HomeworkTimeDialog'

const channel = 'rosie-homework-board'

type BoardSeed = ReturnType<typeof makeBoardTasks>
type FormalSeed = ReturnType<typeof makeFormalBoardTasks>
type Timetable = Parameters<typeof homeworkAvailabilityMinutes>[0]
type DayCapacity = { classPeriods: number; netMinutes: number; homeworkTime: HomeworkTimeRange }
type CapacitySource = { timetable: Timetable | null; days: Map<string, DayCapacity> }
type DetailRequest = { homeworkId: string; date: string; taskId: string; cellId: string; skipped: boolean; planDate?: string; boardStepId?: string; canUndoBoard?: boolean; canComplete?: boolean; unitIds?: string[] }
type BoardStar = { boardSourceId: string; boardUnits: string[]; isStarred: true }
type FrameProps = { account: string; today: string; timetable: Timetable | null; homework: Homework[]; scene: TreeController } & (
  | { mode?: 'preview'; seed: BoardSeed }
  | { mode: 'formal'; seed: FormalSeed; project: (tree: TreeData) => FormalSeed; onAdd: () => void; onVisibleDates: (dates: string[]) => void;
      onSaveHomeworkTime: (date: string, range: HomeworkTimeRange, scope: HomeworkTimeScope) => Promise<void> }
)

function isCapacityDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value <= '0001-01-01' || value >= '9999-12-30') return false
  const time = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

function readDetailRequest(data: Record<string, unknown>): DetailRequest | null {
  const { sourceId, taskId, cellId, skipped } = data
  if (typeof sourceId !== 'string' || typeof taskId !== 'string' || typeof cellId !== 'string' || typeof skipped !== 'boolean') return null
  const [homeworkId, date, extra] = sourceId.split('/')
  if (!homeworkId || extra !== undefined || !isCapacityDate(date) || !taskId.startsWith(`${homeworkId}/`)) return null
  if (cellId !== sourceId && (!cellId.startsWith(`${sourceId}~`) || !/^\d+$/.test(cellId.slice(sourceId.length + 1)))) return null
  return { homeworkId, date, taskId, cellId, skipped, planDate: isCapacityDate(data.planDate) ? data.planDate : date,
    canComplete: !skipped && data.canComplete === true }
}

function readFormalDetail(data: Record<string, unknown>, seed: FormalSeed): DetailRequest | null {
  const { sourceId, taskId, cellId, skipped, boardStepId } = data
  if (typeof sourceId !== 'string' || typeof taskId !== 'string' || typeof cellId !== 'string' ||
    typeof skipped !== 'boolean' || typeof boardStepId !== 'string') return null
  if (cellId !== sourceId && (!cellId.startsWith(`${sourceId}~`) || !/^\d+$/.test(cellId.slice(sourceId.length + 1)))) return null
  const task = seed.tasks.find(item => item.id === taskId)
  const cell = task?.cells.find(item => item.id === sourceId && item.boardStepId === boardStepId)
  if (!task || !cell) return null
  const canUndoBoard = !cell.boardLocked && cell.boardUndoable.length > 0 && data.canUndoBoard === true
  const allowed = new Set((cell.boardAvailable ?? cell.boardUnits).filter(id => !cell.boardCompleted.includes(id)))
  const unitIds = data.unitIds
  const canComplete = data.canComplete === true && !cell.boardLocked && !cell.skipped && Array.isArray(unitIds) &&
    unitIds.length > 0 && unitIds.every(id => typeof id === 'string' && allowed.has(id))
  const planDate = isCapacityDate(data.planDate) ? data.planDate : cell.date
  return { homeworkId: task.homeworkId, date: cell.originalDate, planDate, taskId, cellId, skipped, boardStepId, canUndoBoard,
    canComplete, unitIds: canComplete ? unitIds : undefined }
}

function readStars(value: unknown): BoardStar[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    if (!item || typeof item !== 'object') return []
    const { boardSourceId, boardUnits, isStarred } = item
    if (isStarred !== true || typeof boardSourceId !== 'string' || !Array.isArray(boardUnits) ||
      !boardUnits.length || !boardUnits.every(unit => typeof unit === 'string')) return []
    return [{ boardSourceId, boardUnits, isStarred: true }]
  })
}

function capacitiesFor({ timetable, days }: CapacitySource, dates: string[]) {
  if (!timetable) return null
  return Object.fromEntries(dates.map(date => {
    let capacity = days.get(date)
    if (!capacity) {
      const midnight = Date.parse(`${date}T00:00:00+08:00`)
      const homeworkTime = homeworkTimeRange(timetable, date)
      const homeworkStart = Date.parse(`${date}T${homeworkTime.start}:00+08:00`)
      const classPeriods = previewOccurrences(timetable, date, date).filter(occurrence => {
        const start = Date.parse(occurrence.starts_at)
        return occurrence.status !== 'cancelled' && start >= midnight && start < homeworkStart
      }).length
      capacity = { classPeriods, netMinutes: homeworkAvailabilityMinutes(timetable, date), homeworkTime }
      days.set(date, capacity)
    }
    return [date, capacity]
  }))
}

function remainingHomeworkTime({ timetable, today, scene }: FrameProps) {
  const now = Date.now() + scene.clockOffsetMs
  if (!timetable || dayOf(new Date(now)) !== today) return null
  const availableMs = homeworkAvailabilityWindows(timetable, today).reduce((total, { from, to }) =>
    total + Math.max(0, to - Math.max(now, from)), 0)
  return { date: today, minutes: Math.floor(availableMs / 60_000), checkedAt: new Date(now).toISOString() }
}

export const defaultBoardDates = (today: string) => Array.from({ length: 21 }, (_, index) => shift(today, index - 2))

export default function BoardFrame(props: FrameProps) {
  const { account, seed, today, timetable, homework, scene } = props
  const formal = props.mode === 'formal'
  const frame = useRef<HTMLIFrameElement>(null)
  const initial = useRef({ ...seed, today })
  const latest = useRef(props)
  const capacitySource = useRef<CapacitySource>({ timetable, days: new Map() })
  const readyWindow = useRef<Window | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [generation, setGeneration] = useState(0)
  const [detail, setDetail] = useState<DetailRequest | null>(null)
  const [editingTime, setEditingTime] = useState<{ date: string; range: HomeworkTimeRange } | null>(null)
  const { toast, showRewards } = useFlowerRewardToast()
  const template = detail ? homework.find(item => item.id === detail.homeworkId) : undefined

  useEffect(() => { latest.current = props }, [props])

  useEffect(() => {
    if (capacitySource.current.timetable === timetable) return
    capacitySource.current = { timetable, days: new Map() }
    const target = frame.current?.contentWindow
    if (target && target === readyWindow.current) {
      target.postMessage({ channel, type: 'capacity-reset',
        capacities: capacitiesFor(capacitySource.current, defaultBoardDates(latest.current.today)),
        remainingHomework: remainingHomeworkTime(latest.current) }, '*')
    }
  }, [timetable])

  useEffect(() => {
    const target = frame.current?.contentWindow
    if (formal && target && target === readyWindow.current) {
      target.postMessage({ channel, type: 'formal-state', tasks: seed.tasks, today, revision: scene.revision,
        remainingHomework: remainingHomeworkTime(latest.current) }, '*')
    }
  }, [formal, seed, today, scene.revision])

  useEffect(() => {
    const storageKey = formal ? `${channel}/formal/stars/v1/${account}` : `${channel}/${account}`
    const timer = window.setTimeout(() => setStatus('error'), 15_000)

    async function applyProgress(target: Window, data: Record<string, unknown>, current: Extract<FrameProps, { mode: 'formal' }>) {
      const { requestId, stepId, boardSourceId, unitIds, complete } = data
      if (typeof requestId !== 'string') return
      function reply(result: { ok: boolean; tasks?: FormalSeed['tasks']; today?: string; revision?: number;
        message?: string; savedUnitIds?: string[] }) {
        if (frame.current?.contentWindow === target && readyWindow.current === target) {
          target.postMessage({ channel, type: 'board-progress-result', requestId, ...result }, '*')
        }
      }

      const snapshot = current.scene.getCommittedScene()
      const before = snapshot?.tree ?? current.scene.tree
      const project = (tree: TreeData) => {
        const view = latest.current
        return (view.mode === 'formal' ? view : current).project(tree).tasks
      }
      // A preceding check-in may have opened a new step for the same homework occurrence.
      const tasksBefore = typeof boardSourceId === 'string' && before ? project(before) : current.seed.tasks
      const cells = tasksBefore.flatMap(task => task.cells.filter(cell => typeof boardSourceId === 'string'
        ? cell.boardSourceId === boardSourceId : cell.boardStepId === stepId))
      const allowed = new Set(cells.flatMap(cell => cell.boardUnits))
      if (typeof stepId !== 'string' || typeof complete !== 'boolean' || !Array.isArray(unitIds) ||
        !unitIds.length || unitIds.length > 2048 || !unitIds.every(id => typeof id === 'string' && allowed.has(id))) {
        return reply({ ok: false, message: '作业排期已更新，请重新选择作业格。' })
      }

      const actualStepId = cells[0].boardStepId
      const done = new Set(cells.flatMap(cell => cell.boardCompleted))
      const units = [...new Set<string>(unitIds)].filter(id => !complete || !done.has(id))
      if (!units.length) {
        return reply({ ok: true, tasks: tasksBefore, today: before?.today, revision: snapshot?.revision, savedUnitIds: [] })
      }
      let accepted = false
      let failureMessage: string | undefined
      try {
        const tree = await current.scene.run({ kind: 'boardProgress', id: actualStepId, boardProgress: { unitIds: units, complete } },
          undefined, crypto.randomUUID(), message => { failureMessage = message })
        accepted = !!tree
        const committed = current.scene.getCommittedScene()
        const saved = committed?.tree.steps.find(step => step.id === actualStepId)
        if (accepted && committed && saved) {
          if (complete) showRewards(earnedHomeworkRewards(before, committed.tree, saved.occurrence))
          return reply({ ok: true, tasks: project(committed.tree), today: committed.tree.today, revision: committed.revision, savedUnitIds: units })
        }

        // Check the persisted record before rolling back a timed-out write.
        const confirmed = await current.scene.readCompletion(actualStepId, cells[0].originalDate)
        const tasks = project(confirmed)
        const revision = current.scene.getCommittedScene()?.revision ?? current.scene.revision
        const confirmedStep = confirmed.steps.find(step => step.id === actualStepId)
        if (confirmedStep && boardProgressRecorded(confirmedStep, confirmed.steps.filter(peer => peer.occurrence === confirmedStep.occurrence), units, complete)) {
          if (complete) showRewards(earnedHomeworkRewards(before, confirmed, confirmedStep.occurrence))
          return reply({ ok: true, tasks, today: confirmed.today, revision, savedUnitIds: units })
        }
        if (!accepted) {
          return reply({ ok: false, tasks, today: confirmed.today, revision,
            message: failureMessage || '服务器未记录此次打卡，请重试。' })
        }
      } catch { /* A later scene refresh can still confirm an interrupted write. */ }
      if (accepted) return reply({ ok: true, savedUnitIds: units })
      return reply({ ok: false, message: failureMessage || '暂时无法确认作业进度，请刷新后查看。' })
    }

    async function applySchedule(target: Window, data: Record<string, unknown>, current: Extract<FrameProps, { mode: 'formal' }>) {
      const { requestId, schedule, revision } = data
      if (typeof requestId !== 'string') return
      const valid = typeof revision === 'number' && Number.isSafeInteger(revision) && schedule && typeof schedule === 'object'
      let failure: string | undefined
      const saved = valid ? await current.scene.run({ kind: 'boardSchedule', boardSchedule: schedule as BoardSchedule },
        revision, undefined, message => { failure = message }) : null
      if (frame.current?.contentWindow !== target || readyWindow.current !== target) return
      const committed = current.scene.getCommittedScene()
      const view = latest.current.mode === 'formal' ? latest.current : current
      target.postMessage({ channel, type: 'board-schedule-result', requestId, ok: !!saved,
        tasks: committed && view.project(committed.tree).tasks, today: committed?.tree.today, revision: committed?.revision,
        message: saved ? undefined : failure ?? '未能保存作业排期，请查看最新排期后重试。' }, '*')
    }

    function receive(event: MessageEvent) {
      const target = frame.current?.contentWindow
      if (!target || event.source !== target || event.origin !== 'null' || event.data?.channel !== channel) return
      const current = latest.current
      if (event.data.type === 'ready') {
        if (readyWindow.current === target) return
        let saved: unknown
        try {
          const stored = localStorage.getItem(storageKey) ?? (formal ? localStorage.getItem(`${channel}/formal/v1/${account}`) : null)
          saved = JSON.parse(stored ?? 'null')
        } catch { /* An unreadable demo state can be initialized again. */ }
        const seed = current.mode === 'formal' ? { ...current.seed, today: current.today } : initial.current
        // The sandboxed renderer has an opaque origin. Send only the board's display data.
        target.postMessage({ channel, type: 'init', ...seed, formal, revision: current.scene.revision,
          saved: formal ? readStars(saved) : saved,
          remainingHomework: remainingHomeworkTime(current),
          capacities: capacitiesFor(capacitySource.current, defaultBoardDates(seed.today)) }, '*')
        readyWindow.current = target
        window.clearTimeout(timer)
        setStatus('ready')
      } else if (event.data.type === 'capacity-request' && typeof event.data.requestId === 'string') {
        const { requestId, dates } = event.data
        const capacities = Array.isArray(dates) && dates.length <= 62 && dates.every(isCapacityDate)
          ? capacitiesFor(capacitySource.current, [...new Set<string>(dates)]) : null
        target.postMessage({ channel, type: 'capacity-result', requestId, capacities }, '*')
      } else if (event.data.type === 'refresh-homework-time' && target === readyWindow.current) {
        const { date, requestId } = event.data
        if (date === current.today || typeof requestId === 'string') {
          const remainingHomework = remainingHomeworkTime(current)
          target.postMessage({ channel, type: 'homework-time-refreshed', requestId,
            ok: !!remainingHomework && remainingHomework.date === date, remainingHomework }, '*')
        }
      } else if (event.data.type === 'task-detail' && target === readyWindow.current) {
        const request = current.mode === 'formal' ? readFormalDetail(event.data, current.seed) : readDetailRequest(event.data)
        if (request) setDetail(request)
      } else if (event.data.type === 'save' && target === readyWindow.current) {
        try {
          if (formal && Array.isArray(event.data.preferences)) {
            localStorage.setItem(storageKey, JSON.stringify(readStars(event.data.preferences)))
          } else if (!formal && Array.isArray(event.data.tasks)) {
            const seededCounts = initial.current.tasks.flatMap(task => task.mode === 'count' && !task.optional
              ? task.cells.map(cell => cell.id) : [])
            localStorage.setItem(storageKey, JSON.stringify({ tasks: event.data.tasks, seededCounts }))
          }
        } catch { /* Keep the active demo usable when browser storage is full. */ }
      } else if (current.mode === 'formal' && target === readyWindow.current) {
        if (event.data.type === 'board-progress') void applyProgress(target, event.data, current)
        else if (event.data.type === 'board-schedule') void applySchedule(target, event.data, current)
        else if (event.data.type === 'add-homework') current.onAdd()
        else if (event.data.type === 'edit-homework-time' && event.data.date === current.today && current.timetable) {
          setEditingTime({ date: current.today, range: homeworkTimeRange(current.timetable, current.today) })
        } else if (event.data.type === 'visible-dates' && Array.isArray(event.data.dates) && event.data.dates.length <= 21 && event.data.dates.every(isCapacityDate)) {
          current.onVisibleDates(event.data.dates)
        }
      }
    }
    window.addEventListener('message', receive)
    return () => {
      readyWindow.current = null
      window.removeEventListener('message', receive)
      window.clearTimeout(timer)
    }
  }, [account, formal, generation, showRewards])

  async function saveHomeworkTime(range: HomeworkTimeRange, scope: HomeworkTimeScope) {
    const current = latest.current
    const today = dayOf(new Date(Date.now() + current.scene.clockOffsetMs))
    if (current.mode !== 'formal' || !editingTime || editingTime.date !== today) {
      throw new Error('日期已更新，请重新打开作业时间设置。')
    }
    await current.onSaveHomeworkTime(editingTime.date, range, scope)
  }

  const closeDetail = () => setDetail(null)
  const detailActions = detail && <>
    {detail.canComplete && <Button type="button" disabled={scene.busy} onClick={() => {
      frame.current?.contentWindow?.postMessage({ channel, type: 'complete-board-cell', taskId: detail.taskId,
        cellId: detail.cellId, stepId: detail.boardStepId, planDate: detail.planDate, unitIds: detail.unitIds }, '*')
      closeDetail()
    }}>标记此格完成</Button>}
    {detail.canUndoBoard && <Button type="button" variant="soft" onClick={() => {
      frame.current?.contentWindow?.postMessage({ channel, type: 'undo-board-cell', taskId: detail.taskId, cellId: detail.cellId }, '*')
      closeDetail()
    }}>撤销此格打卡</Button>}
    {!formal && <Button type="button" variant="soft" color={detail.skipped ? 'gray' : 'red'} onClick={() => {
      frame.current?.contentWindow?.postMessage({ channel, type: 'set-cell-skipped', taskId: detail.taskId,
        cellId: detail.cellId, skipped: !detail.skipped }, '*')
      closeDetail()
    }}>{detail.skipped ? '恢复看板作业格' : '此格标为不做'}</Button>}
  </>

  return (
    <section aria-label="作业看板" className={formal ? 'relative h-[max(32rem,calc(100dvh_-_10rem))]' : 'relative h-dvh'}>
      {toast}
      <iframe key={generation} ref={frame} src="/homework-density-board-demo-v3.html?rosie=1&capacity=course&cells=50&defer=today"
        title="作业密度燃尽看板" sandbox="allow-scripts allow-downloads" referrerPolicy="origin"
        className="block size-full border-0" style={{ visibility: status === 'ready' ? 'visible' : 'hidden' }} />
      {status === 'loading' && <div className="absolute inset-0 flex flex-col">
        <LoadingOverlay visible placement="content" />
      </div>}
      {status === 'error' && <div role="alert" className="absolute inset-0 grid place-content-center gap-3 text-center">
        <p>看板载入失败。</p>
        <Button type="button" onClick={() => { setStatus('loading'); setGeneration(value => value + 1) }}>重试</Button>
      </div>}
      {editingTime && <HomeworkTimeDialog date={editingTime.date} range={editingTime.range} returnFocusRef={frame}
        onSave={saveHomeworkTime} onClose={() => setEditingTime(null)} />}
      {detail && (template || detail.boardStepId ? <BoardHomeworkDetail key={detail.cellId} api={scene} homework={template}
        date={detail.date} planDate={detail.planDate} boardStepId={detail.boardStepId} allowSkip={!formal} actions={detailActions} onClose={closeDetail} />
        : <AppDialog open title="作业详情" onOpenChange={open => { if (!open) closeDetail() }}>
          <p className="mb-3">未找到这项作业。</p>
          {detailActions}
        </AppDialog>)}
    </section>
  )
}
