import { LESSONS } from '@rosie/math-kit/utils/lesson-registry'
import { loadWorksheetLesson, worksheetLessonTopics, worksheetTopic } from '@rosie/math-content/utils/g2/worksheets/catalog'
import { lessonMenu } from '@rosie/math-content/utils/g2/worksheets/model'
import ExtraPracticeBuilder from './ExtraPracticeBuilder'

export default async function Page() {
  const menus = await Promise.all(worksheetLessonTopics.map(async topic => {
    const { seq, grade } = worksheetTopic(topic)!
    return { ...lessonMenu(await loadWorksheetLesson(seq, grade)), grade }
  }))
  const available = new Set(worksheetLessonTopics)
  const unsupported = LESSONS.filter(lesson => !available.has(`g${lesson.grade}-${lesson.seq}`))
  return <ExtraPracticeBuilder menus={menus} unsupported={unsupported} />
}
