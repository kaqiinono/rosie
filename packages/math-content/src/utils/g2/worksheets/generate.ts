'use client'

import { assembleWorksheet } from './assemble'
import { loadWorksheetLesson } from './catalog'
import { loadWorksheetBank } from './banks'
import { loadLessonImageMap, resolveStoredImageUrl } from '@rosie/math-kit/hooks/useMathProblemImages'
import { originalContent } from './original'
import { isGeneratedPractice, readSettings } from './model'

export async function generateWorksheet(seq: number, code: string, query: string, grade = 2) {
  const lesson = await loadWorksheetLesson(seq, grade)
  const options = readSettings(lesson, new URLSearchParams(query))
  if (options.source === 'generated' || isGeneratedPractice(options.mode)) {
    return assembleWorksheet(lesson, code, options)
  }
  const [bank, images] = await Promise.all([loadWorksheetBank(seq, grade), loadLessonImageMap(`${grade}-${seq}`)])
  return assembleWorksheet(lesson, code, options, {
    has: id => bank.has(id),
    read: (id, answer) => {
      const problem = bank.get(id)
      return problem ? originalContent(problem, answer, {
        figure: resolveStoredImageUrl(images, id, 'figure'),
        analysis: resolveStoredImageUrl(images, id, 'analysis'),
      }) : Promise.resolve(null)
    },
  })
}
