import { expect, it } from 'vitest'
import { newTree } from '@/lib/time-tree/engine'
import { awardPlayCompletion, playRewardMs, playWalletView, updatePlayWallet } from '@/lib/time-tree/playTime'
import type { PlayWallet, WorkStep } from '@/lib/time-tree/types'

const minute = 60_000
const day = '2026-12-01'
const start = Date.parse(`${day}T18:00:00+08:00`)

it('weights elapsed work more than the estimate without rewarding a rush or excess time', () => {
  expect(playRewardMs(30, 0)).toBe(3 * minute)
  expect(playRewardMs(30, 5 * minute)).toBe(225_000)
  expect(playRewardMs(30, 20 * minute)).toBe(390_000)
  expect(playRewardMs(30, 30 * minute)).toBe(450_000)
  expect(playRewardMs(30, 50 * minute)).toBe(450_000)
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

it('credits a split assignment once after all parts finish', () => {
  const tree = newTree(day)
  const first: WorkStep = {
    id: 'first', occurrence: 'book/daily/2026-12-01', name: '练习（1/2）', subject: 'math', priority: 'P2',
    notes: '', minutes: 20, scheduled: day, planned: day, deadline: day, start: new Date(start).toISOString(),
    end: new Date(start + 15 * minute).toISOString(), settled: false, popped: false, slot: null,
    returned: null, sun: 0, water: 0, stages: [], audit: [],
  }
  const next = { ...first, id: 'second', name: '练习（2/2）', start: first.end, end: null }
  tree.steps.push(first, next)
  awardPlayCompletion(tree, { ...first, end: null }, first)
  expect(tree.playWallet).toBeUndefined()
  const finished = { ...next, end: new Date(start + 30 * minute).toISOString() }
  tree.steps[1] = finished
  awardPlayCompletion(tree, next, finished)
  awardPlayCompletion(tree, next, finished)
  expect(tree.playWallet?.earnedMs).toBe(playRewardMs(40, 30 * minute))
})
