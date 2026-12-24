import type { PracticeProgress, StepPractice } from './practice'
import type { DecorationCollection, DecorationPrices, DecorationPurchase, DecorationVisibility } from './decorations'
import type { Apple, CoreSubject, SubjectKey } from '@/components/tree-demo/garden/model'

export const WEEKLY_SCHEDULE_VERSION = 2
export const PRACTICE_SCHEDULE_VERSION = 6

/** Cumulative snapshot at the end of the previous or current daily session. */
export interface FlowerProgress {
  availableFrom?: string
  collected: number
  elapsedMs: number
  complete: boolean
  answered?: string[]
}

export interface PeriodicProgress {
  mode: 'count' | 'checklist'
  target: number
  groups: { id: string; label: string; rowIds: string[]; availableFrom: string }[]
  repetitions: { id: string; day: string; flower?: true; boardUnitId?: string }[]
  checked: string[]
  /** Previously checked rows outside the current checklist, with their original labels. */
  removedChecked?: { id: string; label: string }[]
  completed: string[]
  /** Keep the occurrence and its receipts when only the remaining work moves. */
  revisedStart?: { templateDate: string; planDate: string }
  /** Reconcile an edited start after the active timer closes. */
  reviseStartAfterTimer?: true
  /** Preserve what was actually finished by the deadline, before accepting makeup. */
  atDeadline?: { repetitions: number; checked: string[]; completed: string[] }
}

export interface WorkStep {
  /** This occurrence is scheduled on weekdays only. */
  weekdaysOnly?: true
  /** Untimed plan units confirmed on the homework board. */
  boardProgress?: { unitId: string; day: string; rowIds?: string[]; problemIds?: string[] }[]
  /** Preserve a board undo when reconciling this day's practice again. */
  planUndo?: { day: string; key: string; unitIds: string[] }
  /** Date overrides for individual plan units, on the board's original step. */
  boardSchedule?: Record<string, BoardPlacement>
  /** Exact vocabulary list from the referenced weekly plan at first confirmation. */
  boardWords?: string[]
  /** This completion earned the day's all-academic-work rainbow. */
  dailyRainbow?: true
  crown?: true
  /** Number of whole occurrences planned for this multiweek period. */
  cycleTarget?: number
  flowers?: FlowerProgress
  periodic?: PeriodicProgress
  practice?: StepPractice | null
  practiceBindingKey?: string
  practiceEntryName?: string
  id: string
  occurrence: string
  name: string
  notes: string
  planNote?: string
  subject: SubjectKey
  priority: string
  minutes: number
  scheduled: string
  planned: string | null
  deadline: string
  start: string | null
  /** Server time at which the active homework clock was frozen. */
  pausedAt?: string
  /** ISO timestamp for timed work, or a Beijing calendar date for untimed completion. */
  end: string | null
  skipped?: boolean
  /** Beijing calendar date when this part was marked as skipped. */
  skippedDay?: string | null
  settled: boolean
  popped: boolean
  slot: number | null
  returned: string | null
  sun: number
  water: number
  tomatoes?: number
  playReward?: { milliseconds: number; day: string }
  stages: number[]
  audit: { at: string; previousStart: string | null; previousEnd: string | null }[]
}

export type SkippedHomeworkStep = Pick<WorkStep, 'id' | 'occurrence' | 'name' | 'subject' | 'planned' | 'scheduled' | 'skippedDay'>

export function skippedHomeworkWindowStart(today: string) {
  return shift(today, -6)
}

export function isRecentSkippedHomework(step: SkippedHomeworkStep, today: string, from = skippedHomeworkWindowStart(today)) {
  const day = step.skippedDay ?? step.planned ?? step.scheduled
  return day >= from && day <= today && (step.subject !== 'life' || step.scheduled === today)
}

export function isInstantHomework(step: WorkStep): boolean {
  return step.subject !== 'life' && step.minutes === 0 && !step.flowers
}

/** P0、P1 是今天要做，计入今日目标。P2 及以后可以挪到下一天。 */
export function isMustDo(priority: string): boolean {
  return priority === 'P0' || priority === 'P1'
}

export interface DiaryNote {
  id: string
  t: string
  icon: string
  text: string
}

export type TomatoSpend = { id: string; t: string; amount: number } &
  ({ kind: 'gem'; color: CoreSubject } | { kind: 'box'; prize: string } | { kind: 'focus' } | { kind: 'fox' })

export interface TomatoPrices {
  gems: Record<CoreSubject, number>
  box: number
}

export interface Rules {
  chinese: number
  math: number
  english: number
  wish: number
  wishLife?: number
  tomatoPrices?: TomatoPrices
  decorationPrices?: DecorationPrices
}
const DEFAULT_WISH_LIFE = 20
export const defaultRules: Rules = { chinese: 7, math: 4, english: 3, wish: 4, wishLife: DEFAULT_WISH_LIFE }

export function lifeWishThreshold(rules: Rules): number {
  return rules.wishLife ?? DEFAULT_WISH_LIFE
}

export interface BoxWheelItem {
  id: string
  text: string
  emoji: string
  color: string
  kind: 'reward'
  weight: number
  enabled: true
}

export interface TreeData {
  periodicCourseAnchors?: Record<string, { key: string; start: string; effective?: string }>
  weeklyScheduleVersion?: number
  practiceScheduleVersion?: number
  mathQuestionProgress?: Record<string, { firstId: string; throughDay: string; completed: string[] }>
  practiceProgress?: Record<string, PracticeProgress>
  today: string
  firstDay: string
  afterSchool: boolean
  steps: WorkStep[]
  /** Unstarted weekend occurrences excluded by their daily template; retain notes for re-enabling. */
  weekendExcludedSteps?: WorkStep[]
  apples: Apple[]
  stones: Record<SubjectKey, number>
  remainder: Record<CoreSubject, number>
  appleCount: number
  rules: Rules
  ruleHistory: { day: string; rules: Rules }[]
  upcoming: { day: string; rules: Rules } | null
  sun: number
  water: number
  decorations?: DecorationCollection
  tomatoWallet?: { earned: number; spent: number }
  playWallet?: PlayWallet
  tomatoSpends?: TomatoSpend[]
  /** 连续有完成记录的天数 */
  streak?: number
  /** 最近一次真正做完作业的日期 */
  lastDoneDay?: string | null
  /** 今日目标奖励已发放的日期 */
  goalAwardedOn?: string | null
  /** Server-issued once per day; persists after the rainbow is picked. */
  dailyRainbowDay?: string
  rainbowLeafDays?: string[]
  diary?: DiaryNote[]
  exchanges: string[]
  boxReady: boolean
  lastBox: string | null
  prize: {
    name: string
    ticket: string
    source?: 'tomato'
    wheel?: { entryId: string; emoji: string; pct: number; items: BoxWheelItem[] }
  } | null
}

export function isExhaustedPendingStep(tree: Pick<TreeData, 'practiceProgress'>, step: WorkStep): boolean {
  const exhausted = step.practice === undefined
    ? step.practiceBindingKey && tree.practiceProgress?.[step.practiceBindingKey]?.exhausted
    : step.practice?.exhausted
  return exhausted === true && step.subject !== 'life' && !step.start && !step.end && !step.skipped && !step.settled &&
    !step.audit.length && !step.boardProgress?.length && !step.practice?.questions && !step.flowers?.availableFrom && !step.flowers?.collected &&
    !step.flowers?.elapsedMs && !step.flowers?.answered?.length && !step.stages.some(stage => stage > 0)
}

export type ActionKind =
  | 'sync'
  | 'playAdd'
  | 'playPause'
  | 'playResume'
  | 'playStop'
  | 'regenerate'
  | 'addCrown'
  | 'preparePractice'
  | 'school'
  | 'start'
  | 'pause'
  | 'resume'
  | 'stop'
  | 'collectFlowers'
  | 'periodicProgress'
  | 'boardProgress'
  | 'boardSchedule'
  | 'editMathQuestion'
  | 'answerHomeworkQuestion'
  | 'finish'
  | 'completeUntimed'
  | 'completeOffline'
  | 'skip'
  | 'unskip'
  | 'pop'
  | 'return'
  | 'move'
  | 'nextDay'
  | 'record'
  | 'saveNotes'
  | 'water'
  | 'magic'
  | 'pick'
  | 'exchange'
  | 'exchangeGems'
  | 'exchangeTomatoes'
  | 'buyDecoration'
  | 'setDecorationShown'
  | 'settings'
  | 'openBox'
  | 'openTomatoBox'
  | 'acceptBox'
export type BoardPlacement = { date: string; catchUp?: true }
export type BoardSchedule = {
  today: string
  mode: 'overdueToday' | 'nextDay' | 'defer' | 'deferCell' | 'deferDaily' | 'history' | 'all' | 'undo'
  changes: (BoardPlacement & { stepId: string; unitIds: string[]; from: BoardPlacement })[]
}

export interface TreeAction {
  kind: ActionKind
  gemCost?: { academic: number; life: number }
  decorationPurchase?: DecorationPurchase
  decorationVisibility?: DecorationVisibility
  playRoundId?: string
  tomatoPrice?: number
  name?: string
  flowerSelection?: { complete: boolean }
  periodicEdit?: 'repeat' | 'saveRepeat' | 'undoRepeat' | 'check' | 'uncheck' | 'finishGroup'
  boardProgress?: { unitIds: string[]; complete: boolean }
  boardSchedule?: BoardSchedule
  expectedCount?: number
  questionEdit?: 'complete' | 'undo' | 'append' | 'remove'
  rowId?: string
  problemId?: string
  popOnFinish?: boolean
  regenerate?: { from: string; through: string; expectedCount: number }
  notes?: { id: string; previous: string; value: string }[]
  id?: string
  day?: string | null
  start?: string
  end?: string
  color?: CoreSubject
  rules?: Rules
  pin?: string
  offlineProof?: string
}
export type PlayRound = { id: string } & (
  { startedAt: number; endsAt: number } | { pausedMs: number }
)
export type PlayWallet = { earnedMs: number; spentMs: number; round?: PlayRound }
export interface Snapshot {
  historyMinutes?: Record<string, { completed: number; total: number }>
  clockOffsetMs?: number
  revision: number
  /** Template revision sampled by the full sync that produced this snapshot. */
  homeworkRevision?: string
  syncDeferred?: boolean
  tree: TreeData
}

export const timeZone = 'Asia/Shanghai'
const dates = new Intl.DateTimeFormat('en-CA', {
  timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
export function dayOf(value: string | Date) {
  return dates.format(new Date(value instanceof Date ? value.getTime() : value))
}
export function shift(day: string, n: number) {
  return new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
}
export function elapsed(start: string, end: string) {
  return Math.ceil((Date.parse(end) - Date.parse(start)) / 60000)
}
export function clock(value: string) {
  return new Date(value).toLocaleTimeString('zh-CN', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}
export function timing(step: WorkStep) {
  if (!step.end) return ''
  if (step.flowers) return step.flowers.complete ? '整份做完' : '本次已收工'
  if (!step.start) return '已完成 · 未计时'
  const delta = elapsed(step.start, step.end) - step.minutes
  return delta === 0 ? '按时完成' : delta < 0 ? `提前 ${-delta} 分钟` : `超时 ${delta} 分钟`
}

export const SUN_MAGIC_COST = 8

export function canGrowWithSun(step: WorkStep) {
  return !!step.end && step.popped && !step.settled && step.stages.some(stage => stage < 3)
}
