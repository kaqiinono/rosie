import type { ReactElement } from 'react'
import type { BoardSchedule } from '@/lib/time-tree/types'
import type { DayCapacities } from './capacity'
import type { makeFormalBoardTasks } from './formalPlan'
import type { makeBoardTasks } from './plan'

type FormalSeed = ReturnType<typeof makeFormalBoardTasks>
type PreviewSeed = ReturnType<typeof makeBoardTasks>
type RemainingTime = { date: string; minutes: number; checkedAt: string } | null
type Detail = { taskId: string; cellId: string; skipped: boolean; planDate?: string }
export type BoardDetailActions = (kind: 'complete' | 'skip', detail: Detail) => void
export type BoardProgressRequest = { stepId: string; boardSourceId?: string; unitIds: string[]; complete: boolean }
export type BoardWriteResult = {
  ok: boolean
  tasks?: FormalSeed['tasks']
  today?: string
  revision?: number
  message?: string
  savedUnitIds?: string[]
}

type Props = {
  seed: FormalSeed | PreviewSeed
  today: string
  formal: boolean
  revision: number | null | undefined
  savedTasks: unknown
  getCapacities: (dates: string[]) => DayCapacities
  availableTime: RemainingTime
  readRemainingTime: () => RemainingTime
  onSave: (saved: unknown) => void
  onDetails: (request: Record<string, unknown>, act: BoardDetailActions) => void
  onProgress: (request: BoardProgressRequest) => Promise<BoardWriteResult>
  onSchedule: (request: { schedule: BoardSchedule; revision: number }) => Promise<BoardWriteResult>
  onEditTime: (date: string, trigger: HTMLElement) => void
  onAdd?: () => void
  onVisibleDates?: (dates: string[]) => void
}

export default function BoardView(props: Props): ReactElement
