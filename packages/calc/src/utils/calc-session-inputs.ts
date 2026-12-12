import type { CalcMode, CalcProblemState, CalcSettings } from '@rosie/core'
import { calcCurriculumSnapshotStore } from './calc-curriculum-snapshot'
import { CALC_FEATURES } from './calc-features'
import { enumerateFinite, isFiniteBlock } from './calc-finite'
import type { BuildCtx, DrillParams } from './calc-helpers'
import {
  fetchProblemStatesBySignatures, fetchRecallCandidates, fetchWeakFormulas,
} from './calc-problem-state-store'
import { reportBlockProgression, reportSnapshotMap } from './calc-report-summary'
import { ruleSignatures } from './calc-rule-coverage'
import { getCalcReportSummary, getCalcRuntimeRevision, prepareCalcSession } from './calc-server-api'
import { calcSessionSourceScope } from './calc-session-source-scope'

async function loadProgress(
  userId: string, open: boolean, selected: string[],
): Promise<Pick<BuildCtx, 'curriculumSnapshots' | 'structureCells' | 'progressions'>> {
  if (open && CALC_FEATURES.serverReport) {
    try {
      const summary = await getCalcReportSummary()
      if (summary.projection.complete) {
        const structureCells = new Map<string, Set<string>>()
        for (const cell of summary.structures) {
          if (!cell.covered) continue
          const cells = structureCells.get(cell.modelId) ?? new Set<string>()
          cells.add(cell.cellKey)
          structureCells.set(cell.modelId, cells)
        }
        // Finite sources use their exact signature history, even if the last
        // practice was attributed to another overlapping source.
        const progressions = new Map(summary.blocks
          .filter((block) => block.healthStatus === 'healthy' &&
            (!isFiniteBlock(block.blockId) || !selected.includes(block.blockId)))
          .map((block) => [block.blockId, reportBlockProgression(block)] as const))
        return { curriculumSnapshots: reportSnapshotMap(summary), structureCells, progressions }
      }
    } catch (error) {
      console.warn('[calc] using curriculum snapshots for selection', error)
    }
  }
  await calcCurriculumSnapshotStore.refreshInBackground(userId)
  return { curriculumSnapshots: calcCurriculumSnapshotStore.getSessionData(userId) ?? new Map() }
}

/** Finite curricula have a bounded, known set of signatures. Only open-ended
 * sources need the server's priority window and a separate recall window. */
export async function loadSessionInputs(
  userId: string, settings: CalcSettings, mode: CalcMode, drill: DrillParams | null, count: number,
  loadAll: () => Promise<Map<string, CalcProblemState>>,
): Promise<BuildCtx> {
  if (!CALC_FEATURES.serverSelection) return { problemStates: await loadAll() }
  if (mode === 'mistakes') return { problemStates: new Map() }
  if (drill?.type === 'weak-formulas') return { problemStates: await fetchWeakFormulas(userId) }
  if (drill?.type === 'rules') {
    return { problemStates: await fetchProblemStatesBySignatures(userId, ruleSignatures()) }
  }

  const scope = calcSessionSourceScope(settings)
  const selected = drill?.blockId ? [drill.blockId] : settings.selectedBlocks.map((b) => b.id)
  const mixedOpIds = drill ? [] : scope.mixedOpIds
  if (!selected.length && !mixedOpIds.length) selected.push('add:10')
  const blockIds = selected.filter((id) => !isFiniteBlock(id))
  const open = blockIds.length + mixedOpIds.length > 0
  async function candidates(): Promise<CalcProblemState[]> {
    if (!open) return []
    const prepared = await prepareCalcSession({
      blockIds, mixedOpIds, mode,
      count: Math.min(200, Math.max(80, count * 4)),
      expectedRevision: await getCalcRuntimeRevision(),
    })
    return prepared.candidates.map((candidate) => candidate.state)
  }
  try {
    const [problemStates, hot, recallCandidates, progress] = await Promise.all([
      fetchProblemStatesBySignatures(userId, selected.flatMap(enumerateFinite)),
      candidates(),
      fetchRecallCandidates(userId, blockIds, mixedOpIds),
      loadProgress(userId, open, selected),
    ])
    for (const state of [...hot, ...recallCandidates]) {
      if (!problemStates.has(state.signature)) problemStates.set(state.signature, state)
    }
    return { ...progress, problemStates }
  } catch (error) {
    console.warn('[calc] using full problem history for selection', error)
    const [problemStates, progress] = await Promise.all([loadAll(), loadProgress(userId, false, selected)])
    return { ...progress, problemStates }
  }
}
