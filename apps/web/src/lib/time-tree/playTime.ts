import { cycleAvailableFrom, taskLeafDay } from './cycleHomework'
import { savedCountFlowerToday } from './flowers'
import { dayOf, isExhaustedPendingStep, type ActionKind, type PlayWallet, type TreeAction, type TreeData, type WorkStep } from './types'

const minute = 60_000
export const PLAY_INCREMENT_MS = 5 * minute

export function playRewardMs(estimateMinutes: number, actualMs: number, allowEarly = true) {
  const estimate = estimateMinutes * minute
  const actual = Math.max(0, actualMs)
  const early = allowEarly ? Math.max(0, Math.min(2 * minute, (estimate - actual) * 0.1, (actual - estimate / 2) * 0.1)) : 0
  return Math.round((estimate * 0.1 + Math.min(actual, estimate) * 0.15 + early) / 1000) * 1000
}

function occurrenceName(step: WorkStep) {
  return step.name.replace(/（[12]\/2）$/, '')
}

function actualMilliseconds(step: WorkStep) {
  return step.start && step.end ? Math.max(0, Date.parse(step.end) - Date.parse(step.start)) : 0
}

/** Record the first whole completion in the same commit as the homework. */
export function awardPlayCompletion(tree: TreeData, before: WorkStep | undefined, step: WorkStep) {
  if (before?.end || step.subject === 'life' || !step.end || step.skipped || (step.flowers && !step.flowers.complete)) return
  const parts = tree.steps.filter(part => part.occurrence === step.occurrence)
  if (parts.some(part => part.playReward)) return
  if (!step.flowers && parts.some(part => !part.end || part.skipped)) return
  const planned = step.flowers ? step.minutes : parts.reduce((sum, part) => sum + part.minutes, 0)
  const actual = step.flowers?.elapsedMs ?? parts.reduce((sum, part) => sum + actualMilliseconds(part), 0)
  const timed = step.flowers ? actual > 0 : parts.every(part => !!part.start)
  const milliseconds = playRewardMs(planned, actual, timed)
  step.playReward = { milliseconds, day: dayOf(step.end) }
  if (!milliseconds) return
  const wallet = tree.playWallet ??= { earnedMs: 0, spentMs: 0 }
  wallet.earnedMs += milliseconds
}

export function playHomeworkRows(tree: TreeData, plannedToday = (step: WorkStep) =>
  !savedCountFlowerToday(step, tree.today) && taskLeafDay(step, tree.today) === tree.today) {
  const groups = new Map<string, WorkStep[]>()
  for (const step of tree.steps) {
    if (step.subject === 'life') continue
    const parts = groups.get(step.occurrence) ?? []
    parts.push(step)
    groups.set(step.occurrence, parts)
  }
  return [...groups].flatMap(([id, parts]) => {
    const paid = parts.find(part => part.playReward)?.playReward
    if (paid) return paid.day === tree.today ? [{ id, name: occurrenceName(parts[0]), milliseconds: paid.milliseconds, received: true }] : []
    const next = parts.find(part => !part.end && !part.skipped && !isExhaustedPendingStep(tree, part) &&
      (part.start || plannedToday(part)))
    if (!next || (!next.start && cycleAvailableFrom(next) > tree.today)) return []
    const estimate = next.flowers ? next.minutes : parts.reduce((sum, part) => sum + (part.skipped ? 0 : part.minutes), 0)
    if (!next.flowers && parts.some(part => part.skipped)) return []
    return [{ id, name: occurrenceName(next), milliseconds: playRewardMs(estimate, estimate * minute), received: false }]
  })
}

export function isPlayAction(kind: ActionKind) {
  return kind === 'playAdd' || kind === 'playPause' || kind === 'playResume' || kind === 'playStop'
}

export function playWalletView(wallet: PlayWallet | undefined, now: number) {
  const round = wallet?.round
  const runningRound = round && 'endsAt' in round ? round : undefined
  const elapsed = runningRound ? Math.max(0, Math.min(now, runningRound.endsAt) - runningRound.startedAt) : 0
  const endsAt = runningRound?.endsAt
  const length = runningRound ? runningRound.endsAt - runningRound.startedAt : 0
  const left = runningRound ? length - elapsed : round && 'pausedMs' in round ? round.pausedMs : 0
  const endedAt = endsAt !== undefined && left === 0 ? endsAt : undefined
  const balance = Math.max(0, (wallet?.earnedMs ?? 0) - (wallet?.spentMs ?? 0) - elapsed)
  return { balance, elapsed, left: left || null, fraction: length && left ? left / length : null,
    running: !!runningRound && left > 0, roundId: left ? round?.id : undefined, endsAt, endedAt }
}

export function updatePlayWallet(wallet: PlayWallet | undefined, action: TreeAction, now: number): PlayWallet | undefined {
  const current = wallet ?? { earnedMs: 0, spentMs: 0 }
  const view = playWalletView(current, now)
  if (action.kind !== 'playAdd' && (!view.roundId || view.roundId !== action.playRoundId)) return wallet
  const left = view.left ?? 0
  if (action.kind === 'playPause' && !view.running) return wallet
  if (action.kind === 'playResume' && view.running) return wallet
  const next = { earnedMs: current.earnedMs, spentMs: current.spentMs + view.elapsed }
  if (action.kind === 'playPause' && view.roundId) {
    return { ...next, round: { id: view.roundId, pausedMs: left } }
  }
  if (action.kind === 'playStop') return next
  const length = Math.min(view.balance, left + (action.kind === 'playAdd' ? PLAY_INCREMENT_MS : 0))
  if (!length || (view.running && length === left)) return wallet
  return { ...next, round: { id: view.roundId ?? crypto.randomUUID(), startedAt: now, endsAt: now + length } }
}
