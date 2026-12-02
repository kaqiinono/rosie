import { LESSONS } from '@rosie/math-kit/utils/lesson-registry'
import { loadWorksheetLesson, worksheetLessonSequences } from '@rosie/math-content/utils/g2/worksheets/catalog'
import { lessonMenu } from '@rosie/math-content/utils/g2/worksheets/model'
import ExtraPracticeBuilder from './ExtraPracticeBuilder'

export default async function Page() {
  const menus = await Promise.all(worksheetLessonSequences.map(async seq => lessonMenu(await loadWorksheetLesson(seq))))
  const available = new Set(worksheetLessonSequences)
  const unsupported = LESSONS.filter(lesson => lesson.grade !== 2 || !available.has(lesson.seq))
  return <ExtraPracticeBuilder menus={menus} unsupported={unsupported} />
}
