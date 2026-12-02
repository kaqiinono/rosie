import { randomBytes } from 'node:crypto'
import { assembleWorksheet } from '@rosie/math-content/utils/g2/worksheets/assemble'
import { loadWorksheetLesson, worksheetSeq } from '@rosie/math-content/utils/g2/worksheets/catalog'
import { buildExtraAnswerFields, type ExtraAnswerField } from '@rosie/math-content/utils/g2/worksheets/extra-grading'
import { lessonMenu, questionCount, type WorksheetQuestion } from '@rosie/math-content/utils/g2/worksheets/model'
import { EXTRA_PRACTICE_LIMIT, extraModeOptions, extraWorksheetSettings, isConfigurableExtraMode, type ExtraLessonSelection, type ExtraMode, type ExtraSectionView } from './model'

export type ExtraStoredQuestion = WorksheetQuestion & { id: string; fields: ExtraAnswerField[] }
export type ExtraStoredSection = Omit<ExtraSectionView, 'questions'> & { questions: ExtraStoredQuestion[] }

export async function generateExtraPracticeSections(mode: ExtraMode, selection: ExtraLessonSelection[]): Promise<ExtraStoredSection[]> {
  const seen = new Set<number>()
  const inputs = await Promise.all(selection.map(async ({ seq, groups }) => {
    if (seen.has(seq) || worksheetSeq(`g2-${seq}`) === null) throw new Error('有重复或暂未支持的讲次。')
    seen.add(seq)
    const lesson = await loadWorksheetLesson(seq)
    const menu = lessonMenu(lesson)
    const options = extraWorksheetSettings(menu, mode, groups)
    const count = questionCount(options)
    if (count < 1 || count > 200) throw new Error(`第 ${seq} 讲请选择 1～200 题。`)
    const instruction = isConfigurableExtraMode(mode) || mode === 'classic'
      ? undefined
      : extraModeOptions(menu).find(item => item.value === mode)?.description
    return { lesson, options, count, instruction }
  }))
  const total = inputs.reduce((sum, input) => sum + input.count, 0)
  if (total < 1 || total > EXTRA_PRACTICE_LIMIT) throw new Error(`每份课外题请选择 1～${EXTRA_PRACTICE_LIMIT} 题。`)

  return Promise.all(inputs.sort((a, b) => a.lesson.seq - b.lesson.seq).map(async ({ lesson, options, instruction }) => {
    const { questions } = await assembleWorksheet(lesson, randomBytes(4).toString('hex'), options)
    return {
      seq: lesson.seq,
      title: lesson.title,
      instruction,
      questions: questions.map((question, index) => ({
        ...question,
        id: `${lesson.seq}-${index + 1}`,
        fields: mode === 'grouping-practice' || mode === 'balance-couplets' || mode === 'relationship-diagram'
          ? []
          : buildExtraAnswerFields(question),
      })),
    }
  }))
}
