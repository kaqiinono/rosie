'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useHydrated } from '@rosie/core'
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
import BoardView, { type BoardDetailActions, type BoardProgressRequest, type BoardWriteResult } from './BoardView'
import type { DayCapacity } from './capacity'

const storagePrefix = 'rosie-homework-board'

type BoardSeed = ReturnType<typeof makeBoardTasks>
type FormalSeed = ReturnType<typeof makeFormalBoardTasks>
type Timetable = Parameters<typeof homeworkAvailabilityMinutes>[0]
type CapacitySource = { timetable: Timetable | null; days: Map<string, DayCapacity> }
type DetailRequest = { homeworkId: string; date: string; taskId: string; cellId: string; skipped: boolean; planDate?: string; planMinutes?: number; cellSummary?: string; boardStepId?: string; canComplete?: boolean }
type BoardStar = { boardSourceId: string; boardUnits: string[]; isStarred: true }
type PanelProps = { account: string; today: string; timetable: Timetable | null; homework: Homework[]; scene: TreeController } & (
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
  const planDate = isCapacityDate(data.planDate) ? data.planDate : cell.date
  return { homeworkId: task.homeworkId, date: cell.originalDate, planDate, taskId, cellId, skipped, boardStepId }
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

function remainingHomeworkTime(timetable: Timetable | null, today: string, clockOffsetMs: number) {
  const now = Date.now() + clockOffsetMs
  if (!timetable || dayOf(new Date(now)) !== today) return null
  const availableMs = homeworkAvailabilityWindows(timetable, today).reduce((total, { from, to }) =>
    total + Math.max(0, to - Math.max(now, from)), 0)
  return { date: today, minutes: Math.floor(availableMs / 60_000), checkedAt: new Date(now).toISOString() }
}

export const defaultBoardDates = (today: string) => Array.from({ length: 21 }, (_, index) => shift(today, index - 2))

export default function BoardPanel(props: PanelProps) {
  const { account, seed, today, timetable, homework, scene } = props
  const formal = props.mode === 'formal'
  const storageKey = formal ? `${storagePrefix}/formal/stars/v1/${account}` : `${storagePrefix}/${account}`
  const [initial] = useState(seed)
  const latest = useRef(props)
  const hydrated = useHydrated()
  const [detail, setDetail] = useState<{ request: DetailRequest; act: BoardDetailActions } | null>(null)
  const [editingTime, setEditingTime] = useState<{ date: string; range: HomeworkTimeRange } | null>(null)
  const timeTrigger = useRef<HTMLElement>(null)
  const { toast, showRewards } = useFlowerRewardToast()
  const template = detail ? homework.find(item => item.id === detail.request.homeworkId) : undefined

  useEffect(() => { latest.current = props }, [props])

  const saved = useMemo(() => {
    if (!hydrated) return null
    let value: unknown
    try {
      const stored = localStorage.getItem(storageKey) ?? (formal ? localStorage.getItem(`${storagePrefix}/formal/v1/${account}`) : null)
      value = JSON.parse(stored ?? 'null')
    } catch { /* Start from the current seed if the saved view cannot be read. */ }
    return { value: formal ? readStars(value) : value }
  }, [account, formal, hydrated, storageKey])

  const saveView = useCallback((value: unknown) => {
    try {
      if (formal) {
        localStorage.setItem(storageKey, JSON.stringify(readStars(value)))
      } else {
        const seededCounts = initial.tasks.flatMap(task => task.mode === 'count' && !task.optional
          ? task.cells.map(cell => cell.id) : [])
        localStorage.setItem(storageKey, JSON.stringify({ tasks: value, seededCounts }))
      }
    } catch { /* Keep the board usable when browser storage is unavailable. */ }
  }, [formal, initial, storageKey])

  const getCapacities = useMemo(() => {
    const source: CapacitySource = { timetable, days: new Map() }
    return (dates: string[]) => capacitiesFor(source, dates.filter(isCapacityDate))
  }, [timetable])
  const { clockOffsetMs } = scene
  const readRemainingTime = useCallback(() => remainingHomeworkTime(timetable, today, clockOffsetMs), [timetable, today, clockOffsetMs])
  const { revision, availableTime } = useMemo(() => ({
    revision: scene.revision,
    availableTime: readRemainingTime(),
  }), [scene.revision, readRemainingTime])

  async function applyProgress({ stepId, boardSourceId, unitIds, complete }: BoardProgressRequest): Promise<BoardWriteResult> {
    const current = latest.current
    if (current.mode !== 'formal') return { ok: false }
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
      return { ok: false, message: '作业排期已更新，请重新选择作业格。' }
    }

    const actualStepId = cells[0].boardStepId
    const done = new Set(cells.flatMap(cell => cell.boardCompleted))
    const units = [...new Set<string>(unitIds)].filter(id => !complete || !done.has(id))
    if (!units.length) {
      return { ok: true, tasks: tasksBefore, today: before?.today, revision: snapshot?.revision, savedUnitIds: [] }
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
        return { ok: true, tasks: project(committed.tree), today: committed.tree.today, revision: committed.revision, savedUnitIds: units }
      }

      // Check the persisted record before rolling back a timed-out write.
      const confirmed = await current.scene.readCompletion(actualStepId, cells[0].originalDate)
      const tasks = project(confirmed)
      const revision = current.scene.getCommittedScene()?.revision ?? current.scene.revision
      const confirmedStep = confirmed.steps.find(step => step.id === actualStepId)
      if (confirmedStep && boardProgressRecorded(confirmedStep, confirmed.steps.filter(peer => peer.occurrence === confirmedStep.occurrence), units, complete)) {
        if (complete) showRewards(earnedHomeworkRewards(before, confirmed, confirmedStep.occurrence))
        return { ok: true, tasks, today: confirmed.today, revision, savedUnitIds: units }
      }
      if (!accepted) {
        return { ok: false, tasks, today: confirmed.today, revision,
          message: failureMessage || '服务器未记录此次打卡，请重试。' }
      }
    } catch { /* A later scene refresh can still confirm an interrupted write. */ }
    if (accepted) return { ok: true, savedUnitIds: units }
    return { ok: false, message: failureMessage || '暂时无法确认作业进度，请刷新后查看。' }
  }

  async function applySchedule({ schedule, revision }: { schedule: BoardSchedule; revision: number }): Promise<BoardWriteResult> {
    const current = latest.current
    if (current.mode !== 'formal') return { ok: false }
    let failure: string | undefined
    try {
      const saved = await current.scene.run({ kind: 'boardSchedule', boardSchedule: schedule },
        revision, undefined, message => { failure = message })
      const committed = current.scene.getCommittedScene()
      const view = latest.current.mode === 'formal' ? latest.current : current
      return { ok: !!saved, tasks: committed ? view.project(committed.tree).tasks : undefined,
        today: committed?.tree.today, revision: committed?.revision,
        message: saved ? undefined : failure ?? '未能保存作业排期，请查看最新排期后重试。' }
    } catch {
      return { ok: false, message: failure ?? '未能保存作业排期，请查看最新排期后重试。' }
    }
  }

  function openDetails(data: Record<string, unknown>, act: BoardDetailActions) {
    const current = latest.current
    const request = current.mode === 'formal' ? readFormalDetail(data, current.seed) : readDetailRequest(data)
    const planMinutes = typeof data.planMinutes === 'number' && Number.isFinite(data.planMinutes) && data.planMinutes >= 0
      ? data.planMinutes : undefined
    const cellSummary = typeof data.cellSummary === 'string' ? data.cellSummary : undefined
    if (request) setDetail({ request: { ...request, planMinutes, cellSummary }, act })
  }

  function editHomeworkTime(date: string, trigger: HTMLElement) {
    if (props.mode !== 'formal' || date !== today || !timetable) return
    timeTrigger.current = trigger
    setEditingTime({ date, range: homeworkTimeRange(timetable, date) })
  }

  async function saveHomeworkTime(range: HomeworkTimeRange, scope: HomeworkTimeScope) {
    const current = latest.current
    const today = dayOf(new Date(Date.now() + current.scene.clockOffsetMs))
    if (current.mode !== 'formal' || !editingTime || editingTime.date !== today) {
      throw new Error('日期已更新，请重新打开作业时间设置。')
    }
    await current.onSaveHomeworkTime(editingTime.date, range, scope)
  }

  const closeDetail = () => setDetail(null)
  function runDetailAction(kind: Parameters<BoardDetailActions>[0]) {
    if (!detail) return
    detail.act(kind, detail.request)
    closeDetail()
  }

  const request = detail?.request
  const detailActions = !formal && request && <>
    {request.canComplete && <Button type="button" disabled={scene.busy}
      onClick={() => runDetailAction('complete')}>标记此格完成</Button>}
    <Button type="button" variant="soft" color={request.skipped ? 'gray' : 'red'}
      onClick={() => runDetailAction('skip')}>{request.skipped ? '恢复看板作业格' : '此格标为不做'}</Button>
  </>

  return (
    <section aria-label="作业看板" className={formal ? 'relative h-[max(32rem,calc(100dvh_-_10rem))]' : 'relative h-dvh'}>
      {toast}
      {saved ? <BoardView seed={formal ? seed : initial} today={today} formal={formal} revision={revision}
        savedTasks={saved.value} getCapacities={getCapacities} availableTime={availableTime} readRemainingTime={readRemainingTime}
        onSave={saveView} onDetails={openDetails} onProgress={applyProgress} onSchedule={applySchedule} onEditTime={editHomeworkTime}
        onAdd={props.mode === 'formal' ? props.onAdd : undefined}
        onVisibleDates={props.mode === 'formal' ? props.onVisibleDates : undefined} /> :
        <LoadingOverlay visible placement="content" />}
      {editingTime && <HomeworkTimeDialog date={editingTime.date} range={editingTime.range} returnFocusRef={timeTrigger}
        onSave={saveHomeworkTime} onClose={() => setEditingTime(null)} />}
      {request && (template || request.boardStepId ? <BoardHomeworkDetail key={request.cellId} api={scene} homework={template}
        date={request.date} planDate={request.planDate} planMinutes={request.planMinutes} boardStepId={request.boardStepId}
        cellSummary={request.cellSummary} allowSkip={!formal} actions={detailActions} onClose={closeDetail} />
        : <AppDialog open title="作业详情" onOpenChange={open => { if (!open) closeDetail() }}>
          <p className="mb-3">未找到这项作业。</p>
          {detailActions}
        </AppDialog>)}
    </section>
  )
}
