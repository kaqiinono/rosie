import { useEffect, useRef, useState } from 'react'
import type { TreeAction, TreeData, WorkStep } from '@/lib/time-tree/types'
import { boardProgressRecorded } from '@/lib/time-tree/homeworkBoardUnits'
import { earnedHomeworkRewards } from '@/lib/time-tree/rewards'
import type { TreeController } from './useTimeTree'

type Attempt = {
  operationId: string
  action: TreeAction
  revision?: number
  status: 'saving' | 'checking' | 'unconfirmed' | 'failed'
}

function recorded(step: WorkStep, action: TreeAction, tree: TreeData) {
  if (step.skipped) return false
  if (action.boardProgress) return boardProgressRecorded(step, tree.steps.filter(peer => peer.occurrence === step.occurrence),
    action.boardProgress.unitIds, action.boardProgress.complete)
  if (action.periodicEdit === 'repeat' || action.periodicEdit === 'saveRepeat')
    return (step.periodic?.repetitions.length ?? 0) > (action.expectedCount ?? 0)
  if (action.periodicEdit === 'finishGroup') return !!action.rowId && !!step.periodic?.completed.includes(action.rowId)
  return !!step.end && (!step.flowers || step.flowers.complete)
}

export function completionPreview(step: WorkStep, attempt?: Attempt) {
  const { periodic } = step
  const action = attempt && attempt.status !== 'failed' ? attempt.action : undefined
  let complete = !!step.end && !step.skipped
  let count: number | undefined
  if (action && !action.boardProgress && !step.skipped && !complete) {
    if (periodic && (action.periodicEdit === 'repeat' || action.periodicEdit === 'saveRepeat')) {
      count = Math.max(periodic.repetitions.length, (action.expectedCount ?? 0) + 1)
      complete = count >= periodic.target
    } else if (periodic && action.periodicEdit === 'finishGroup' && action.rowId) {
      count = periodic.completed.length + Number(!periodic.completed.includes(action.rowId))
      complete = count >= periodic.groups.length
    } else {
      complete = true
    }
  }
  return { complete, count }
}

export function useTaskCompletions(api: TreeController,
  onFinished: (step: WorkStep, tree: TreeData, bloom: boolean, awards?: WorkStep[]) => void) {
  const [attempts, setAttempts] = useState<Record<string, Attempt>>({})
  const inFlight = useRef(new Set<string>())
  const owner = api.user?.id
  const activeOwner = useRef(owner)
  useEffect(() => {
    activeOwner.current = owner
    return () => { activeOwner.current = undefined }
  }, [owner])
  const keyFor = (step: WorkStep) => `${owner}/${step.id}`

  // Polling may confirm a write after both the POST and the read-back timed out.
  useEffect(() => {
    const tree = api.tree
    if (!tree || !Object.keys(attempts).length) return
    const confirmed = tree.steps.filter(step => {
      const attempt = attempts[`${owner}/${step.id}`]
      return (attempt?.status === 'unconfirmed' || attempt?.status === 'failed') && recorded(step, attempt.action, tree)
    })
    if (!confirmed.length) return
    setAttempts(previous => {
      const next = { ...previous }
      for (const step of confirmed) delete next[`${owner}/${step.id}`]
      return next
    })
    for (const step of confirmed) if (step.end) onFinished(step, tree, false)
  }, [api.tree, owner, attempts, onFinished])

  function attemptFor(step: WorkStep) {
    const attempt = attempts[keyFor(step)]
    if (!attempt || (attempt.status !== 'saving' && attempt.status !== 'checking' && api.tree && recorded(step, attempt.action, api.tree))) return undefined
    return attempt
  }

  async function complete(step: WorkStep, action: TreeAction) {
    const key = keyFor(step)
    if (!api.user || api.busy || inFlight.current.has(key)) return
    inFlight.current.add(key)
    const prior = attemptFor(step)
    // A write can finish after the read-back. Retry the original command with the same operation ID.
    const attempt: Attempt = prior && (prior.status === 'unconfirmed' ||
      (prior.action.kind === action.kind && prior.action.periodicEdit === action.periodicEdit &&
        prior.action.rowId === action.rowId && prior.action.expectedCount === action.expectedCount &&
        prior.action.boardProgress?.unitIds.join('\n') === action.boardProgress?.unitIds.join('\n')))
      ? { ...prior, revision: prior.status === 'failed' ? api.revision : prior.revision, status: 'saving' }
      : { action, operationId: crypto.randomUUID(), revision: api.revision, status: 'saving' }
    function mark(status: Attempt['status']) {
      setAttempts(previous => ({ ...previous, [key]: { ...attempt, status } }))
    }
    mark('saving')
    try {
      const before = api.getCommittedScene()?.tree ?? api.tree
      let snapshot = await api.run({ ...attempt.action, id: step.id }, attempt.revision, attempt.operationId)
      let saved = snapshot?.steps.find(item => item.id === step.id)
      if (!snapshot || !saved || !recorded(saved, attempt.action, snapshot)) {
        mark('checking')
        snapshot = await api.readCompletion(step.id, step.planned ?? step.scheduled)
        saved = snapshot.steps.find(item => item.id === step.id)
      }
      if (!snapshot || !saved || !recorded(saved, attempt.action, snapshot)) {
        mark('failed')
        return
      }
      setAttempts(previous => {
        const next = { ...previous }
        delete next[key]
        return next
      })
      if (saved.end && activeOwner.current === owner) onFinished(saved, snapshot, saved.popped && step.slot !== null,
        earnedHomeworkRewards(before, snapshot, saved.occurrence))
    } catch {
      mark('unconfirmed')
    } finally {
      inFlight.current.delete(key)
    }
  }
  return { attemptFor, complete }
}

export type TaskCompletions = ReturnType<typeof useTaskCompletions>
