import { buildSession, coverageUniverse, type CurriculumSnapshotMap } from '@rosie/calc'
import type { CalcSettings } from '@rosie/core'
import { dayOf } from '@/lib/time-tree/types'
import type { OfflineCalcHistory, OfflineOperation, OfflineState } from './store'

// IndexedDB preserves Map and Set. Retain only v1 coverage and three rounds of
// signatures, without adding any answers or individual scores to the pack.
function coverage(snapshots: CurriculumSnapshotMap, blockId: string) {
  const universe = coverageUniverse(blockId)
  if (!universe) return
  const existing = snapshots.get(blockId)
  if (existing) return existing.covered
  const covered = new Set<number>()
  snapshots.set(blockId, {
    blockId, version: universe.version, universeSize: universe.size,
    covered, withinTarget: new Set(), fluent: new Set(), mastered: new Set(), updatedAt: '',
  })
  return covered
}

export function offlineCalcHistory(
  histories: (OfflineCalcHistory | undefined)[],
  operations: OfflineOperation[],
): OfflineCalcHistory {
  const snapshots: CurriculumSnapshotMap = new Map()
  const recent = new Map<number, string[]>()
  for (const history of histories) {
    if (!history) continue
    for (const [id, snapshot] of history.snapshots) {
      const universe = coverageUniverse(id)
      if (!universe || universe.version !== snapshot.version || universe.size !== snapshot.universeSize) continue
      const indices = coverage(snapshots, id)
      for (const i of snapshot.covered) indices?.add(i)
    }
    for (const round of history.recent) recent.set(round.time, round.signatures)
  }
  for (const item of operations) {
    if (item.kind !== 'calc') continue
    const { questions } = item.draft
    recent.set(Date.parse(item.finishedAt), questions.map((q) => q.signature))
    for (const q of questions) {
      if (!q.sourceBlockId || q.selectionReason === 'mastered-recall' ||
          q.selectionReason === 'carried-mistake' || q.selectionReason === 'same-session-makeup') continue
      const index = coverageUniverse(q.sourceBlockId)?.indexOf(q.signature)
      if (index != null) coverage(snapshots, q.sourceBlockId)?.add(index)
    }
  }
  return {
    snapshots,
    recent: [...recent].sort(([a], [b]) => b - a).slice(0, 3)
      .map(([time, signatures]) => ({ time, signatures })),
  }
}

export function buildOfflineCalcQuestions(state: OfflineState, settings: CalcSettings) {
  const history = offlineCalcHistory([state.pack?.calcHistory, state.localCalcHistory], state.queue)
  return buildSession(settings, {
    problemStates: new Map(),
    curriculumSnapshots: history.snapshots,
    recentRounds: history.recent.map(({ signatures }) => ({
      questionLog: signatures.map((signature) => ({ signature })),
    })),
    today: dayOf(new Date()),
  })
}
