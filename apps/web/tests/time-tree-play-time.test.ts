import { expect, it } from 'vitest'
import { newTree } from '@/lib/time-tree/engine'
import { awardPlayCompletion, playRewardMs, playWalletView, updatePlayWallet } from '@/lib/time-tree/playTime'
import type { PlayWallet, WorkStep } from '@/lib/time-tree/types'

const minute = 60_000
const day = '2026-12-01'
const start = Date.parse(`${day}T18:00:00+08:00`)

it('credits the completion and measured-work rewards, each at most one twelfth of the estimate', () => {
  expect(playRewardMs(30, 0)).toBe(150_000)
  expect(playRewardMs(0, 5 * minute)).toBe(0)
  expect(playRewardMs(30, 5 * minute)).toBe(175_000)
  expect(playRewardMs(30, 20 * minute)).toBe(250_000)
  expect(playRewardMs(30, 30 * minute)).toBe(300_000)
  expect(playRewardMs(30, 50 * minute)).toBe(300_000)
})

it('earns ten minutes for one planned hour and twenty for two planned hours', () => {
  expect(playRewardMs(60, 0)).toBe(5 * minute)
  expect(playRewardMs(60, 30 * minute)).toBe(450_000)
  expect(playRewardMs(60, 45 * minute)).toBe(525_000)
  expect(playRewardMs(60, 60 * minute)).toBe(10 * minute)
  expect(playRewardMs(120, 120 * minute)).toBe(20 * minute)
  expect(playRewardMs(60, 180 * minute)).toBe(10 * minute)
})

it.each([
  { flowers: undefined, rewardMs: 5 * minute },
  { flowers: { collected: 6, complete: true, elapsedMs: 0 }, rewardMs: 5 * minute },
  { flowers: { collected: 6, complete: true, elapsedMs: 30 * minute }, rewardMs: 450_000 },
])('awards the completion reward and adds any saved session time', ({ flowers, rewardMs }) => {
  const tree = newTree(day)
  const step: WorkStep = {
    id: 'reading', occurrence: 'book/daily/2026-12-01', name: '阅读', subject: 'chinese', priority: 'P2',
    notes: '', minutes: 60, scheduled: day, planned: day, deadline: day, start: null,
    end: day, settled: false, popped: false, slot: null, returned: null,
    sun: 0, water: 0, stages: [], audit: [], flowers,
  }
  tree.steps.push(step)
  awardPlayCompletion(tree, undefined, step)
  expect(tree.playWallet?.earnedMs).toBe(rewardMs)
})

it('adds to the same round, clips to the balance, and spends only elapsed time', () => {
  const initial: PlayWallet = { earnedMs: 12 * minute, spentMs: 0 }
  const first = updatePlayWallet(initial, { kind: 'playAdd' }, start)!
  const second = updatePlayWallet(first, { kind: 'playAdd' }, start + minute)!
  const third = updatePlayWallet(second, { kind: 'playAdd' }, start + minute)!
  expect(playWalletView(first, start).left).toBe(5 * minute)
  expect(playWalletView(second, start + minute).left).toBe(9 * minute)
  expect(playWalletView(third, start + minute).left).toBe(11 * minute)
  const id = third.round?.id
  const paused = updatePlayWallet(third, { kind: 'playPause', playRoundId: id }, start + 3 * minute)!
  expect(playWalletView(paused, start + 7 * minute)).toMatchObject({ balance: 9 * minute, left: 9 * minute })
  const resumed = updatePlayWallet(paused, { kind: 'playResume', playRoundId: id }, start + 7 * minute)!
  expect(playWalletView(resumed, start + 16 * minute)).toMatchObject({ balance: 0, left: null, endedAt: start + 16 * minute })
})

it.each([
  { firstMinutes: 15, secondMinutes: 15, rewardMs: 350_000 },
  { firstMinutes: null, secondMinutes: 5, rewardMs: 225_000 },
  { firstMinutes: 22, secondMinutes: 5, rewardMs: 325_000 },
  { firstMinutes: 180, secondMinutes: 5, rewardMs: 325_000 },
])('credits a split assignment once with $firstMinutes and $secondMinutes minutes recorded', ({ firstMinutes, secondMinutes, rewardMs }) => {
  const tree = newTree(day)
  const firstEnd = new Date(start + (firstMinutes ?? 0) * minute).toISOString()
  const first: WorkStep = {
    id: 'first', occurrence: 'book/daily/2026-12-01', name: '练习（1/2）', subject: 'math', priority: 'P2',
    notes: '', minutes: 20, scheduled: day, planned: day, deadline: day, start: firstMinutes === null ? null : new Date(start).toISOString(),
    end: firstMinutes === null ? day : firstEnd, settled: false, popped: false, slot: null,
    returned: null, sun: 0, water: 0, stages: [], audit: [],
  }
  const next = { ...first, id: 'second', name: '练习（2/2）', start: firstEnd, end: null }
  tree.steps.push(first, next)
  awardPlayCompletion(tree, { ...first, end: null }, first)
  expect(tree.playWallet).toBeUndefined()
  const finished = { ...next, end: new Date(Date.parse(firstEnd) + secondMinutes * minute).toISOString() }
  tree.steps[1] = finished
  awardPlayCompletion(tree, next, finished)
  awardPlayCompletion(tree, next, finished)
  expect(tree.playWallet?.earnedMs).toBe(rewardMs)
})
