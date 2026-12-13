import type { SupabaseClient } from '@supabase/supabase-js'
import type { TodayPlanSubjectKey } from '@rosie/core'
import type { Homework } from '@rosie/tasks'
import { applyTreeAction, awardGoal } from './engine'
import { resolveHomeworkBoardWords } from './homeworkBoardUnits'
import { hasMathQuestions, settleMathQuestions } from './mathQuestions'
import { reviseCustomHomeworkStart } from './periodicHomework'
import { boundPlanSubjects, matchPlanHomework, planTemplateIds } from './planBindings'
import { loadHomeworkTemplates } from './maintenance'
import { awardPlayCompletion } from './playTime'
import { bindPractice, settlePractice } from './practice'
import { dayOf, type TreeData, type WorkStep } from './types'

export function settleHomeworkAction(tree: TreeData, original: TreeData | null, step: WorkStep,
  template: Homework | null, settling: boolean, boardEdit: boolean, now: string) {
  if (settling) {
    if (hasMathQuestions(step) && (step.end || step.practice?.questions)) {
      if (step.practice && !step.practice.questions) step.practice.questions = { completed: [], added: [] }
      settleMathQuestions(tree, step, template)
    } else settlePractice(tree, step)
    if (step.end && dayOf(step.end) === tree.today) awardGoal(tree, now)
  }
  // The last repetition may close a new session created by this same check-in.
  const finished = boardEdit && step.end && step.flowers && !step.flowers.complete
    ? tree.steps.find(item => item.occurrence === step.occurrence && item.end && item.flowers?.complete) ?? step : step
  awardPlayCompletion(tree, original?.steps.find(previous => previous.id === finished.id), finished)
}

/** Both directions use the same assigned content. Homework receipts affect display only,
 * never the practice records used to decide whether to award another check-in. */
export async function autoCompleteHomework(db: SupabaseClient, owner: string, tree: TreeData, original: TreeData | null,
  scheduledTemplates: Homework[] | undefined, requested: TodayPlanSubjectKey[], now: string) {
  const templates = scheduledTemplates ?? await loadHomeworkTemplates(db, owner, planTemplateIds(tree, requested))
  const bound = boundPlanSubjects(tree, templates)
  const subjects = new Set(requested.filter(key => bound.subjects.has(key)))
  if (!subjects.size) return {}
  const { loadPlanProgress } = await import('./planProgress')
  const progress = await loadPlanProgress(db, owner, tree.today, subjects, bound)
  let matches = matchPlanHomework(tree, templates, progress)
  // A settlement can advance a legacy binding or re-deal a later math batch.
  // Re-evaluate before applying any subsequent command to that snapshot.
  const candidates = matches.actions.map(action => action.id)
  for (const id of candidates) {
    const action = matches.actions.find(item => item.id === id)
    const step = tree.steps.find(item => item.id === id)
    if (!action || !step || step.end || step.skipped || step.settled) continue
    const template = templates.find(item => item.id === step.occurrence.split('/')[0])
    if (!template) continue
    bindPractice(tree, step, template)
    if (!step.boardWords && action.unitIds.some(unit => unit.startsWith('word:')))
      step.boardWords = resolveHomeworkBoardWords(step, progress.english)
    applyTreeAction(tree, { kind: 'boardProgress', id, boardProgress: { unitIds: action.unitIds, complete: true } }, now)
    if (step.periodic?.reviseStartAfterTimer && (!step.start || step.end)) reviseCustomHomeworkStart(tree, template)
    settleHomeworkAction(tree, original, step, template, !!step.end, true, now)
    matches = matchPlanHomework(tree, templates, progress)
  }
  return matches.completed
}
