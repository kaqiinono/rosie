import type { WeeklyPlan, WordEntry } from '@rosie/core'
import { parsePlanLessons } from './weeklyPlanPayload'
import { wordKey } from './english-helpers'

type DailySelection = NonNullable<WeeklyPlan['dailySelection']>

export function dailySelectionFromPlan(plan: WeeklyPlan, vocab: WordEntry[]): DailySelection {
  if (plan.dailySelection) return plan.dailySelection

  // The old editor accepted one stage and stored only unit/lesson labels and word keys.
  const lessonKey = (unit: string, lesson: string) => JSON.stringify([unit, lesson])
  const savedLessons = new Set(parsePlanLessons(plan).map(({ unit, lesson }) => lessonKey(unit, lesson)))
  const assigned = new Set(plan.days.flatMap(day => day.newWordKeys))
  const byStage = new Map<string, {
    lessons: Map<string, DailySelection['lessons'][number]>
    matches: Set<string>
    remaining: Set<string>
  }>()

  for (const entry of vocab) {
    const key = wordKey(entry)
    const lesson = lessonKey(entry.unit, entry.lesson)
    if (!assigned.has(key) && !savedLessons.has(lesson)) continue
    const stage = entry.stage ?? ''
    let candidate = byStage.get(stage)
    if (!candidate) {
      candidate = { lessons: new Map(), matches: new Set(), remaining: new Set() }
      byStage.set(stage, candidate)
    }
    candidate.lessons.set(lesson, { stage, unit: entry.unit, lesson: entry.lesson })
    if (assigned.has(key)) candidate.matches.add(key)
    else candidate.remaining.add(key)
  }

  // When stages share labels, prefer the one whose words reproduce the saved assignment.
  // An exact tie preserves the catalogue order used by the old lesson picker.
  const best = [...byStage.entries()].sort(([, a], [, b]) =>
    b.matches.size - a.matches.size || b.lessons.size - a.lessons.size ||
    (assigned.size ? a.remaining.size - b.remaining.size : 0),
  )[0]
  if (!best) return { stages: [], units: [], lessons: [] }
  const [stage, candidate] = best
  const lessons = [...candidate.lessons.values()]
  const units = [...new Set(lessons.map(lesson => lesson.unit))].map(unit => ({ stage, unit }))
  return { stages: [stage], units, lessons }
}
