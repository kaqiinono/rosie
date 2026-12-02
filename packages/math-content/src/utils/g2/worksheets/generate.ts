'use client'

import { assembleWorksheet } from './assemble'
import { loadWorksheetLesson } from './catalog'
import { loadWorksheetBank } from './banks'
import { originalContent } from './original'
import { isGeneratedPractice, readSettings } from './model'

export async function generateWorksheet(seq: number, code: string, query: string) {
  const lesson = await loadWorksheetLesson(seq)
  const options = readSettings(lesson, new URLSearchParams(query))
  if (options.source === 'generated' || isGeneratedPractice(options.mode)) {
    return assembleWorksheet(lesson, code, options)
  }
  const bank = await loadWorksheetBank(seq)
  return assembleWorksheet(lesson, code, options, {
    has: id => bank.has(id),
    read: (id, answer) => {
      const problem = bank.get(id)
      return problem ? originalContent(problem, answer) : Promise.resolve(null)
    },
  })
}
