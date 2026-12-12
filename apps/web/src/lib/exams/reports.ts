import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ExamLearningReport, ExamReportAttempt, ExamReportEvidence, ExamWordReport } from '@rosie/exams'
import { ExamApiError } from './http'
import { buildExamInsights, collectExamEvidence, INSIGHT_THRESHOLDS, reportWindow, shanghaiDate, withinReport,
  type ReportAttempt, type ReportRevisionRow } from './insights'
import { buildExamRecommendations } from './recommendations'
import { readReportInputs } from './reportQueries'
import { readExamRounds } from './attemptProgress'

function status(attempt: ReportAttempt): ExamReportAttempt['status'] {
  if (Object.values(attempt.state.sections).some(section => section.status !== 'submitted')) return 'unfinished'
  return Object.values(attempt.state.results).some(result => result.outcome === 'pending') ? 'pending_review' : 'completed'
}

function summarizeAttempt(attempt: ReportAttempt, revision: ReportRevisionRow, window: ExamLearningReport['window']): ExamReportAttempt {
  const parts: ExamReportAttempt['parts'] = []
  for (const group of revision.content.groups.filter(item => attempt.state.groupIds.includes(item.id))) {
    const section = attempt.state.sections[group.sectionId]
    if (section?.status !== 'submitted' || !section.submittedAt || !withinReport(section.submittedAt, window)) continue
    let part = parts.find(item => item.sectionId === group.sectionId && item.partNumber === group.partNumber)
    if (!part) {
      part = { sectionId: group.sectionId, partNumber: group.partNumber, objectivePoints: 0, objectiveMaximum: 0,
        unanswered: 0, pendingManual: 0, helpCount: 0, interrupted: section.technicalInterruption, timedOut: section.timedOut, groups: [] }
      parts.push(part)
    }
    part.groups.push({ id: group.id, activeMs: attempt.state.groupActiveMs[group.id] ?? 0 })
    for (const question of group.questions) {
      const result = attempt.state.results[question.id]
      if (question.scoring.kind === 'objective' && result && result.points !== null && result.maxPoints !== null) {
        part.objectivePoints += result.points
        part.objectiveMaximum += result.maxPoints
        if (result.outcome === 'unanswered') part.unanswered += 1
      }
      if (result?.outcome === 'pending') part.pendingManual += 1
      if (attempt.state.helpQuestionIds.includes(question.id)) part.helpCount += 1
    }
  }
  const submittedAt = Object.values(attempt.state.sections).flatMap(section => section.submittedAt ? [section.submittedAt] : []).sort().at(-1) ?? null
  return { id: attempt.id, title: revision.set_snapshot.title, mode: attempt.state.mode, status: status(attempt), submittedAt, parts }
}

function tally(items: readonly ExamReportEvidence[], exclusion: ExamReportEvidence['exclusions'][number]) {
  const selected = items.filter(item => !item.exclusions.includes('not_objective') && !item.exclusions.includes('missing_result') && item.exclusions.includes(exclusion))
  return { correct: selected.filter(item => item.correct).length, total: selected.length }
}

function wordReport(inputs: Awaited<ReturnType<typeof readReportInputs>>, examEvidence: readonly ExamReportEvidence[],
  revisions: ReadonlyMap<string, ReportRevisionRow>, window: ExamLearningReport['window']): ExamWordReport {
  const { batches, wordItems: items, wordEvidence: finished, completions, transferByAttempt } = inputs
  const completedAt = new Map(completions.map(row => [`${row.batch_id}:${row.word_entry_id}`, Date.parse(row.completed_at)]))
  const pending = new Set(batches.filter(batch => batch.status !== 'completed').map(batch => batch.id))
  const words = new Set(finished.map(row => row.word_entry_id))
  const applications = new Set<string>()
  for (const item of examEvidence.filter(row => row.included && row.correct && withinReport(row.submittedAt, window))) {
    const batch = transferByAttempt.get(item.attemptId)
    if (!batch) continue
    const revision = revisions.get(item.contentRevisionId)
    for (const link of revision?.content.vocabularyLinks ?? []) {
      if (link.role !== 'key' || link.review.status === 'blocked' || !link.questionIds.some(id => id === item.questionId)) continue
      const time = completedAt.get(`${batch}:${link.wordEntryId}`)
      if (time !== undefined && time < Date.parse(item.submittedAt)) applications.add(link.wordEntryId)
    }
  }
  const phase = (key: 'meaning' | 'spelling') => {
    const values = finished.map(row => row.evidence[key])
    return { independentCorrect: values.filter(value => value.firstIndependent === true && value.firstCorrect === true).length,
      independentAttempts: values.filter(value => value.firstIndependent === true && value.firstCorrect !== null).length,
      attempts: values.reduce((sum, value) => sum + value.attempts, 0), helpClicks: values.reduce((sum, value) => sum + value.helpClicks, 0) }
  }
  return { completedBatches: batches.filter(batch => batch.completed_at && withinReport(batch.completed_at, window)).length,
    completedWords: words.size, pendingWords: new Set(items.filter(item => pending.has(item.batch_id)).map(item => item.word_entry_id)).size,
    meaning: phase('meaning'), spelling: phase('spelling'), applicationWords: applications.size,
    awaitingVerificationWords: [...words].filter(id => !applications.has(id)).length }
}

export async function readExamReport(db: SupabaseClient, userId: string, days: 14 | 28, now = Date.now()): Promise<ExamLearningReport> {
  const window = reportWindow(days, now)
  const insightWindow = reportWindow(28, now)
  const inputs = await readReportInputs(db, userId, window, insightWindow)
  const { attempts, revisions, published, exposures, context, batches, wordItems, transferredBatches } = inputs
  const allEvidence = collectExamEvidence(attempts, revisions, exposures, insightWindow, context.priorQuestions)
  const insightEvidence = allEvidence.filter(item => withinReport(item.submittedAt, insightWindow))
  if (insightEvidence.length > 10_000) throw new ExamApiError('exam_report_limit', 503)
  const evidence = insightEvidence.filter(item => withinReport(item.submittedAt, window))
  const valid = evidence.filter(item => item.included)
  const insights = buildExamInsights(allEvidence, insightWindow)
  const summaries = attempts.flatMap(attempt => {
    const revision = revisions.get(attempt.content_revision_id)
    if (!revision) return []
    const summary = summarizeAttempt(attempt, revision, window)
    return summary.parts.length ? [summary] : []
  }).sort((a, b) => (b.submittedAt ?? '').localeCompare(a.submittedAt ?? '') || a.id.localeCompare(b.id))
  const words = wordReport(inputs, evidence, revisions, window)
  const recommendations = await buildExamRecommendations(db, {
    recentUnfinished: context.recentUnfinished, lastPractice: context.lastPractice,
    batches, published, seenFamilies: context.seenFamilies, insights, evidence,
    verificationBatches: batches.filter(batch => batch.status === 'completed' && batch.completed_at && withinReport(batch.completed_at, insightWindow)
      && !transferredBatches.has(batch.id)).map(batch => ({ id: batch.id,
      wordEntryIds: wordItems.filter(item => item.batch_id === batch.id).map(item => item.word_entry_id) })) })
  const practice = recommendations.flatMap(item => item.practice && !item.practice.wordReviewBatchId ? [item.practice] : [])
  const round = await readExamRounds(db, userId, 'practice', practice)
  for (const target of practice) target.progress = round(target)?.progress
  const daysRows: ExamLearningReport['days'] = []
  for (let time = Date.parse(window.from); time <= now; time += 86_400_000) {
    const date = shanghaiDate(time)
    const daily = evidence.filter(item => shanghaiDate(item.submittedAt) === date && !item.exclusions.includes('not_objective'))
    const independent = daily.filter(item => item.included)
    daysRows.push({ date, numerator: independent.filter(item => item.correct).length, denominator: independent.length, submittedQuestions: daily.length })
  }
  const gaps: string[] = []
  if (evidence.some(item => item.exclusions.includes('missing_exposure'))) gaps.push('部分题组缺少可核实的材料家族接触记录，已从独立样本中排除。')
  if (words.awaitingVerificationWords) gaps.push('部分补练词尚无新材料中的独立应用证据，等待新题验证。')
  if (inputs.limitedCandidates) gaps.push('推荐候选范围限于前 100 个已发布训练版本；报告统计未截断。')
  return { ruleVersion: 'insights-v1', generatedAt: new Date(now).toISOString(), window, insightWindow, thresholds: INSIGHT_THRESHOLDS,
    progress: { completedSessions: summaries.filter(item => item.status !== 'unfinished').length,
      questionCount: new Set(evidence.filter(item => item.outcome !== 'unscored').map(item => item.questionId)).size,
      groupCount: new Set(evidence.map(item => `${revisions.get(item.contentRevisionId)?.content.contentSetId}:${item.groupId}`)).size,
      unfinishedSessions: context.unfinishedCount,
      pendingManual: summaries.reduce((sum, attempt) => sum + attempt.parts.reduce((total, part) => total + part.pendingManual, 0), 0) },
    performance: { numerator: valid.filter(item => item.correct).length, denominator: valid.length,
      helped: tally(evidence, 'help'), repeated: tally(evidence, 'repeated_question'), seen: tally(evidence, 'seen_material'), interrupted: tally(evidence, 'technical_interruption'),
      questionTypes: [...new Set(evidence.map(item => item.questionTypeId))].sort(), knowledgePoints: [...new Set(evidence.flatMap(item => item.knowledgePointIds))].sort() },
    days: daysRows, evidence, insights, attempts: summaries, manualEvaluations: context.manualEvaluations, words, recommendations, gaps }
}
