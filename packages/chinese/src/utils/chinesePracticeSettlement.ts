import type { ChineseLessonRow } from '../types/chineseCharData'
import type { ChineseBookSlug } from './chinese-books'
import type { CharCardItem, CharPracticeQuestion, PracticeSessionPlan, filterLessons } from './chinese-chars-session-helpers'
import type { LessonTypeStats } from './chinese-practice-session-snapshot'
import type { ChineseRoadmapPlan } from './chineseRoadmapPlanTypes'
import { isLessonCompleteForPlan, orderedPlanLessonKeys, summarizeLessonPhases } from './chineseRoadmapPlanLogic'

export function lessonKeyForCharQuestion(q: CharPracticeQuestion, cards: CharCardItem[]): string | null {
  if (q.kind === 'phrase-char') return q.item.lessonKey
  const card =
    cards.find((c) => c.charKey === q.charKey && c.lessonTitle === q.lessonTitle) ??
    cards.find((c) => c.charKey === q.charKey)
  return card?.lessonKey ?? null
}

export function phaseForCharQuestion(q: CharPracticeQuestion): string {
  if (q.kind === 'phrase-char') return 'phrase'
  return q.kind
}

function enrichPlanForPhases(plan: PracticeSessionPlan) {
  return {
    charQuestions: plan.charQuestions.map((q) => ({
      lessonKey: lessonKeyForCharQuestion(q, plan.cards) ?? '',
      kind: q.kind,
      quizType: phaseForCharQuestion(q),
    })),
    phraseItems: plan.phraseItems,
    poems: plan.poems,
    accumulationItems: plan.accumulationItems,
    blankItems: plan.blankItems,
    readingLessons: plan.readingLessons,
    pinyinWriteItems: plan.pinyinWriteItems,
  }
}

export function buildChineseSettlement(
  bookSlug: ChineseBookSlug, lessons: ChineseLessonRow[], filtered: ReturnType<typeof filterLessons>,
  plan: PracticeSessionPlan, roadmapPlan: ChineseRoadmapPlan | undefined, byLessonStats: Record<string, LessonTypeStats>,
) {
  if (!roadmapPlan) return { orderedKeys: [], runs: [] }
  const orderedKeys = orderedPlanLessonKeys(lessons, bookSlug)
  const phasePlan = enrichPlanForPhases(plan)
  const sessionLessons = filtered.map((f) => f.lesson)

  const runs = sessionLessons.map((lesson) => {
    const { presentPhases, finishedPhases } = summarizeLessonPhases({
      lessonKey: lesson.lessonKey,
      lessonKind: lesson.lessonKind,
      plan: phasePlan,
      lessonMeta: { unit: lesson.unit, lesson: lesson.lesson },
      sessionReachedDone: true,
    })
    const completed = isLessonCompleteForPlan({
      lessonKind: lesson.lessonKind,
      planQuizTypes: roadmapPlan.quizTypes,
      presentPhases,
      finishedPhases,
    })

    const byType = byLessonStats[lesson.lessonKey] ?? {}
    let total = 0
    let correct = 0
    for (const row of Object.values(byType)) {
      total += row.total
      correct += row.correct
    }
    return {
      lessonKey: lesson.lessonKey,
      completed,
      total,
      correct,
      accuracy: total > 0 ? Math.round((correct / total) * 10000) / 10000 : null,
      byType,
      quizTypes: presentPhases,
      finishedPhases,
      lessonTitle: lesson.lessonTitle ?? '',
    }
  })

  return { orderedKeys, runs }
}
