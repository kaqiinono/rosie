import { createHash } from 'node:crypto'
import { samples } from '@rosie/english/writing/coach/evaluation/samples'
import type { EvaluationCase, EvaluationRun } from '@rosie/english/writing/coach/evaluation/types'
import { localCoachHint } from '@rosie/english/writing/coach/analysis'
import { teachingPoint } from '@rosie/english/writing/coach/material'
import { dayKinds } from '@rosie/english/writing/course/types'
import { year1 } from '@rosie/english/writing/course/year1'
import { year2 } from '@rosie/english/writing/course/year2'
import { year3 } from '@rosie/english/writing/course/year3'
import { year4 } from '@rosie/english/writing/course/year4'
import { year5 } from '@rosie/english/writing/course/year5'
import { year6 } from '@rosie/english/writing/course/year6'
import { coachInstructions, writingModel } from './writing-coach'

const books = { 1: year1, 2: year2, 3: year3, 4: year4, 5: year5, 6: year6 }

// Freeze the exact sample, expected behaviour and lesson alongside each run.
// Keep the provider input separate from the human rubric.
export const evaluationCases = samples.map(sample => {
  const { grade, week, day, text } = sample
  const lesson = books[grade][week - 1]
  const point = teachingPoint(grade, week, day - 1, lesson)
  const reading = lesson.reading ? lesson.model : undefined
  const localHint = localCoachHint(text, lesson.genre, point)
  const version = createHash('sha256')
    .update(JSON.stringify(['v1', writingModel, sample, coachInstructions(point, reading), localHint]))
    .digest('hex').slice(0, 12)
  const snapshot: EvaluationCase = {
    ...sample, version, title: point.title, stage: dayKinds[point.kind],
    prompt: point.prompt, tip: point.tip, goal: point.goal, reading, localHint,
  }
  return { point, snapshot }
})

export function displayRun(run: EvaluationRun): EvaluationRun {
  // A killed worker can leave the reservation behind. Keep that attempt visible
  // without inventing a model result, duration or error from the provider.
  if (run.status === 'pending' && Date.now() - Date.parse(run.created_at) >= 90_000) {
    return { ...run, status: 'fallback', failure: 'interrupted' }
  }
  return run
}
